import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Conversations: anonymous server-side sessions, optionally linked to email
export const conversations = sqliteTable("conversations", {
  id: text("id").primaryKey(), // uuid
  email: text("email"),
  isYoutubeSubscriber: integer("is_yt_subscriber", { mode: "boolean" }).default(false),
  emailPromptedAt: integer("email_prompted_at"), // unix ms
  createdAt: integer("created_at").notNull(),
  lastMessageAt: integer("last_message_at").notNull(),
});

// Messages
export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  conversationId: text("conversation_id").notNull(),
  role: text("role").notNull(), // 'user' | 'assistant'
  content: text("content").notNull(),
  // Optional JSON-encoded array of video card refs surfaced with this message
  videoRefs: text("video_refs"),
  createdAt: integer("created_at").notNull(),
});

// Subscribers (email capture) — pushed to GHL via webhook
export const subscribers = sqliteTable("subscribers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  conversationId: text("conversation_id"),
  source: text("source").default("chat"),
  createdAt: integer("created_at").notNull(),
});

export const insertConversationSchema = createInsertSchema(conversations);
export const insertMessageSchema = createInsertSchema(messages).omit({ id: true });
export const insertSubscriberSchema = createInsertSchema(subscribers).omit({ id: true });

export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Subscriber = typeof subscribers.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type InsertSubscriber = z.infer<typeof insertSubscriberSchema>;

// API request/response types
export const chatRequestSchema = z.object({
  conversationId: z.string().optional(),
  message: z.string().min(1).max(4000),
});
export type ChatRequest = z.infer<typeof chatRequestSchema>;

export const subscribeRequestSchema = z.object({
  email: z.string().email(),
  conversationId: z.string().optional(),
});
export type SubscribeRequest = z.infer<typeof subscribeRequestSchema>;

// Video library shape
export type VideoCard = {
  id: string;
  title: string;
  duration: string;
  description: string;
  tags: string[];
  youtubeId?: string; // null until published
  status: "live" | "upcoming";
  publishDate?: string;
};
