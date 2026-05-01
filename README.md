# Sleep When It Hurts

A quiet chat companion at sleepwhenithurts.com for people awake in the 3am hours with chronic pain, anxiety, depression, and the loop they make together.

Not therapy. Not toxic positivity. Not a guru. Just company.

## What it is

- Single-page chat at sleepwhenithurts.com
- Powered by Claude (Anthropic) with a strict brand-voice system prompt
- Surfaces matching YouTube meditations from the channel library when relevant
- Soft crisis detection — surfaces 988 + Crisis Text Line in conversation
- Optional email capture after ~5 helpful turns (pushes to GoHighLevel via webhook)

## Stack

- Express + Vite + React + Tailwind + shadcn/ui (webapp template)
- Drizzle + better-sqlite3 (local persistence)
- `@anthropic-ai/sdk` (claude_sonnet_4_6 with tool use)

## Local dev

```bash
npm install
npm run dev
```

Server runs at http://localhost:5000 (frontend + backend on the same port).

You'll need an `ANTHROPIC_API_KEY` in your env or via the `llm-api` proxy. For Claude Code on the desktop, paste your key into `/path/to/repo/.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
GHL_WEBHOOK_URL=https://services.leadconnectorhq.com/hooks/...   # optional
```

## Deploy

Build the static frontend and run the Node server in production:

```bash
npm run build
NODE_ENV=production node dist/index.cjs
```

The site is currently deployed via Perplexity Computer's `deploy_website` (S3 + sandbox proxy).

## Architecture decisions

- **Server-side state only.** The chat lives inside an iframe sandbox that blocks localStorage, sessionStorage, and cookies. Conversation history is keyed off a `conversationId` returned by the server.
- **Voice rules are non-negotiable.** See `server/systemPrompt.ts`. Every reply must validate before instruct, never use the banned word list, and end with permission rather than homework.
- **Crisis detection is dual-layered.** Server-side regex on user input adds an explicit "follow CRISIS HANDLING" instruction to the system prompt for that turn, and a post-hoc safety net guarantees 988 / Crisis Text Line resources appear in the reply if the model somehow omits them.
- **Tool use, not RAG.** The 12-video launch library is small and structured; the agent calls a `suggest_video` tool with a short query and surfaces up to 2 cards per turn.

## Brand voice (do not violate)

- Validate before instruct
- Quiet authority, never preachy
- Pain-aware language ("whatever your breath is doing is fine")
- Name the spiral (anxiety, depression, chronic pain, the 3am loop)
- Permission, not prescription

Words we never use: manifest, abundance, vibration, frequency, the universe, heal, cure, fix, transform, transcend, bliss, push through, fight, just (as in "just breathe"), simply, easy, should, must, need to, perfect peace.

— Nikki Dowdell
