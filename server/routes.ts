import type { Express, Request, Response } from "express";
import { createServer } from "node:http";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { storage } from "./storage";
import { SYSTEM_PROMPT } from "./systemPrompt";
import { VIDEO_LIBRARY, searchVideos } from "./videoLibrary";
import { chatRequestSchema, subscribeRequestSchema } from "@shared/schema";
import type { VideoCard } from "@shared/schema";

const CRISIS_PATTERN = /\b(suicid(e|al)|kill(ing)? (myself|my self)|end(ing)? (it|it all|my life|my own life)|don'?t want to (be (alive|here)|live)|want(ing)? to die|self.?harm|hurt(ing)? myself|cut(ting)? myself|overdose|jump off|hang(ing)? myself|no reason to (live|be here)|better off dead|take my (own )?life)\b/i;

const CRISIS_RESOURCES = `\n\n— if you're in danger right now —\n• 988 — suicide & crisis lifeline (call or text, 24/7)\n• text HOME to 741741 — crisis text line (24/7)\n• if you're in immediate danger, please call 911 or go to your nearest ER.\n\ni'm still here. you don't have to leave this chat.`;

// Anthropic tool definition for the YouTube library search
const SUGGEST_VIDEO_TOOL = {
  name: "suggest_video",
  description: "Search the Sleep When It Hurts YouTube library for a meditation or sleep companion that matches the user's situation. Only call this when the user has described a specific situation (e.g. chronic pain at night, depressive morning, anxiety spiral, panic, can't sleep). Returns up to 3 matching videos. Do not call this in your first reply or to flood the user with options.",
  input_schema: {
    type: "object" as const,
    properties: {
      query: {
        type: "string",
        description: "A short phrase describing what the user needs — e.g. 'chronic pain at 3am', 'depressive morning', 'anxiety spiral', '8 hour sleep'.",
      },
    },
    required: ["query"],
  },
};

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  const anthropic = new Anthropic();

  // POST /api/chat — non-streaming for simplicity (streaming + tool-use server-side is complex
  // and the UI feels fine with a typing indicator on Claude Sonnet's latency).
  app.post("/api/chat", async (req: Request, res: Response) => {
    try {
      const parsed = chatRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid request" });
      }
      const { message } = parsed.data;
      let { conversationId } = parsed.data;
      const now = Date.now();

      // Create or load conversation
      let conversation = conversationId ? await storage.getConversation(conversationId) : undefined;
      if (!conversation) {
        conversationId = randomUUID();
        conversation = await storage.createConversation({
          id: conversationId,
          email: null,
          isYoutubeSubscriber: false,
          emailPromptedAt: null,
          createdAt: now,
          lastMessageAt: now,
        });
      }

      // Persist user message
      await storage.addMessage({
        conversationId: conversation.id,
        role: "user",
        content: message,
        videoRefs: null,
        createdAt: now,
      });

      // Crisis pre-check: if matched, append a permanent system note for this turn
      const isCrisis = CRISIS_PATTERN.test(message);

      // Pull conversation history for context (cap at last 30 turns)
      const history = await storage.getMessages(conversation.id);
      const trimmed = history.slice(-30);

      // Build Anthropic messages from history
      const apiMessages = trimmed.map(m => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));

      const systemForTurn = isCrisis
        ? SYSTEM_PROMPT + "\n\n# THIS TURN — CRISIS DETECTED\nThe user's last message contains language suggesting they may be in crisis or thinking about suicide / self-harm. Follow the CRISIS HANDLING section exactly. Validate first, surface 988 and Crisis Text Line in your reply, and ask one gentle question to keep them with you. Do not call the suggest_video tool this turn."
        : SYSTEM_PROMPT;

      // Agentic loop: model may call suggest_video; we run a max of 2 tool turns.
      let assistantText = "";
      const surfacedVideos: VideoCard[] = [];
      let runningMessages: Anthropic.MessageParam[] = [...apiMessages];

      for (let step = 0; step < 3; step++) {
        const resp = await anthropic.messages.create({
          model: "claude_sonnet_4_6",
          max_tokens: 1024,
          system: systemForTurn,
          tools: isCrisis ? [] : [SUGGEST_VIDEO_TOOL],
          messages: runningMessages,
        });

        // Collect text + tool uses from this step
        const toolUses: Anthropic.ToolUseBlock[] = [];
        for (const block of resp.content) {
          if (block.type === "text") {
            assistantText += (assistantText ? "\n\n" : "") + block.text;
          } else if (block.type === "tool_use") {
            toolUses.push(block);
          }
        }

        if (toolUses.length === 0 || resp.stop_reason !== "tool_use") {
          break;
        }

        // Append assistant turn that issued the tool calls
        runningMessages.push({ role: "assistant", content: resp.content });

        // Run each tool call
        const toolResults: Anthropic.ToolResultBlockParam[] = [];
        for (const tu of toolUses) {
          if (tu.name === "suggest_video") {
            const q = (tu.input as { query?: string })?.query ?? message;
            const matches = searchVideos(q, 2);
            for (const m of matches) {
              if (!surfacedVideos.find(v => v.id === m.id)) {
                surfacedVideos.push(m);
              }
            }
            toolResults.push({
              type: "tool_result",
              tool_use_id: tu.id,
              content: JSON.stringify({
                results: matches.map(v => ({
                  id: v.id,
                  title: v.title,
                  duration: v.duration,
                  description: v.description,
                  status: v.status,
                  publishDate: v.publishDate,
                })),
                note: matches.length === 0
                  ? "no matching video in the library yet."
                  : "these are upcoming videos (channel launches in May). offer the user the email list so they hear when this one goes live.",
              }),
            });
          }
        }
        runningMessages.push({ role: "user", content: toolResults });
      }

      // Crisis safety net: if for any reason the model didn't include resources, append them.
      if (isCrisis && !/988|741741|crisis text/i.test(assistantText)) {
        assistantText = (assistantText || "what you're carrying tonight is heavy, and i'm glad you said it out loud.") + CRISIS_RESOURCES;
      }

      const assistantNow = Date.now();
      await storage.addMessage({
        conversationId: conversation.id,
        role: "assistant",
        content: assistantText || "i'm here. take your time.",
        videoRefs: surfacedVideos.length > 0 ? JSON.stringify(surfacedVideos.map(v => v.id)) : null,
        createdAt: assistantNow,
      });
      await storage.updateConversation(conversation.id, { lastMessageAt: assistantNow });

      // Decide whether to invite email capture this turn (after 5+ user messages, only once)
      const userMessageCount = await storage.countUserMessages(conversation.id);
      const inviteEmail = !conversation.email
        && !conversation.emailPromptedAt
        && userMessageCount >= 5
        && !isCrisis;
      if (inviteEmail) {
        await storage.updateConversation(conversation.id, { emailPromptedAt: assistantNow });
      }

      res.json({
        conversationId: conversation.id,
        reply: assistantText || "i'm here. take your time.",
        videos: surfacedVideos,
        inviteEmail,
        isCrisis,
      });
    } catch (err: any) {
      console.error("[/api/chat] error:", err?.message || err);
      res.status(500).json({ error: "something went wrong on our side. try again in a moment." });
    }
  });

  // GET /api/conversation/:id — load history (for sign-in cross-device sync, if added later)
  app.get("/api/conversation/:id", async (req, res) => {
    const conv = await storage.getConversation(req.params.id);
    if (!conv) return res.status(404).json({ error: "not found" });
    const history = await storage.getMessages(conv.id);
    res.json({
      conversation: conv,
      messages: history.map(m => ({
        role: m.role,
        content: m.content,
        videoIds: m.videoRefs ? JSON.parse(m.videoRefs) : [],
        createdAt: m.createdAt,
      })),
    });
  });

  // POST /api/subscribe — capture email; push to GHL via webhook if configured
  app.post("/api/subscribe", async (req, res) => {
    const parsed = subscribeRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid email" });
    const { email, conversationId } = parsed.data;
    const now = Date.now();

    let sub = await storage.getSubscriberByEmail(email);
    if (!sub) {
      sub = await storage.createSubscriber({
        email,
        conversationId: conversationId ?? null,
        source: "chat",
        createdAt: now,
      });
    }

    if (conversationId) {
      const conv = await storage.getConversation(conversationId);
      if (conv) {
        await storage.updateConversation(conversationId, { email });
      }
    }

    // Best-effort GHL webhook push
    const webhook = process.env.GHL_WEBHOOK_URL;
    if (webhook) {
      try {
        await fetch(webhook, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, source: "sleepwhenithurts.chat", conversationId }),
        });
      } catch (e) {
        console.warn("[subscribe] GHL webhook failed:", (e as Error).message);
      }
    }

    res.json({ ok: true });
  });

  // POST /api/youtube-subscriber — self-attest honor system
  app.post("/api/youtube-subscriber", async (req, res) => {
    const conversationId = (req.body as { conversationId?: string })?.conversationId;
    if (!conversationId) return res.status(400).json({ error: "missing conversationId" });
    const conv = await storage.getConversation(conversationId);
    if (!conv) return res.status(404).json({ error: "not found" });
    await storage.updateConversation(conversationId, { isYoutubeSubscriber: true });
    res.json({ ok: true });
  });

  // GET /api/videos — full library (for any future "browse" UI)
  app.get("/api/videos", async (_req, res) => {
    res.json(VIDEO_LIBRARY);
  });

  return httpServer;
}
