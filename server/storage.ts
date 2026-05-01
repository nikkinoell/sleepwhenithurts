import { conversations, messages, subscribers } from "@shared/schema";
import type {
  Conversation,
  InsertConversation,
  Message,
  InsertMessage,
  Subscriber,
  InsertSubscriber,
} from "@shared/schema";
import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq, asc } from "drizzle-orm";

const sqlite = new Database("data.db");
sqlite.pragma("journal_mode = WAL");

export const db = drizzle(sqlite);

// Manual migration on boot (no drizzle-kit at runtime)
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    email TEXT,
    is_yt_subscriber INTEGER DEFAULT 0,
    email_prompted_at INTEGER,
    created_at INTEGER NOT NULL,
    last_message_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    video_refs TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);
  CREATE TABLE IF NOT EXISTS subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    conversation_id TEXT,
    source TEXT DEFAULT 'chat',
    created_at INTEGER NOT NULL
  );
`);

export interface IStorage {
  createConversation(c: InsertConversation): Promise<Conversation>;
  getConversation(id: string): Promise<Conversation | undefined>;
  updateConversation(id: string, patch: Partial<InsertConversation>): Promise<void>;
  getMessages(conversationId: string): Promise<Message[]>;
  addMessage(m: InsertMessage): Promise<Message>;
  countUserMessages(conversationId: string): Promise<number>;
  createSubscriber(s: InsertSubscriber): Promise<Subscriber>;
  getSubscriberByEmail(email: string): Promise<Subscriber | undefined>;
}

export class DatabaseStorage implements IStorage {
  async createConversation(c: InsertConversation): Promise<Conversation> {
    return db.insert(conversations).values(c).returning().get();
  }
  async getConversation(id: string): Promise<Conversation | undefined> {
    return db.select().from(conversations).where(eq(conversations.id, id)).get();
  }
  async updateConversation(id: string, patch: Partial<InsertConversation>): Promise<void> {
    db.update(conversations).set(patch).where(eq(conversations.id, id)).run();
  }
  async getMessages(conversationId: string): Promise<Message[]> {
    return db.select().from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.createdAt))
      .all();
  }
  async addMessage(m: InsertMessage): Promise<Message> {
    return db.insert(messages).values(m).returning().get();
  }
  async countUserMessages(conversationId: string): Promise<number> {
    const rows = db.select().from(messages)
      .where(eq(messages.conversationId, conversationId))
      .all();
    return rows.filter(r => r.role === "user").length;
  }
  async createSubscriber(s: InsertSubscriber): Promise<Subscriber> {
    return db.insert(subscribers).values(s).returning().get();
  }
  async getSubscriberByEmail(email: string): Promise<Subscriber | undefined> {
    return db.select().from(subscribers).where(eq(subscribers.email, email)).get();
  }
}

export const storage = new DatabaseStorage();
