import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { ChatCitation } from "@/lib/core/chat";
import type { CostEstimate } from "@/lib/core/types";
import { getClientId } from "./client-os";

export type ChatMemoryMessage = {
  role: "user" | "assistant";
  content: string;
  citations?: ChatCitation[];
  cost?: CostEstimate;
  createdAt?: string;
};

export type ChatMemoryContext = {
  sessionId: string;
  summary: string;
  durableMemories: string[];
  recentMessages: ChatMemoryMessage[];
};

type ChatSessionRow = {
  id: string;
  client_id: string;
  title: string | null;
  summary: string | null;
  created_at: string;
  updated_at: string;
  last_message_at: string;
};

type ChatMessageRow = {
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

type ChatMessageFullRow = ChatMessageRow & {
  id: string;
  citations: ChatCitation[] | null;
  cost: CostEstimate | null;
};

type AssistantMemoryRow = {
  content: string;
};

type LocalSession = ChatSessionRow & {
  messages: ChatMemoryMessage[];
  durableMemories: string[];
};

const localSessions = new Map<string, LocalSession>();
const LOCAL_CHATS_FILE_PATH = resolve(process.cwd(), "data/private/chat-sessions.json");
let localSessionsLoaded = false;

function loadLocalSessionsFromDisk(): void {
  if (localSessionsLoaded) {
    return;
  }
  localSessionsLoaded = true;
  try {
    if (existsSync(LOCAL_CHATS_FILE_PATH)) {
      const raw = readFileSync(LOCAL_CHATS_FILE_PATH, "utf8");
      const list = JSON.parse(raw) as LocalSession[];
      if (Array.isArray(list)) {
        for (const session of list) {
          if (session && typeof session.id === "string") {
            localSessions.set(session.id, session);
          }
        }
      }
    }
  } catch (error) {
    console.warn("Failed to load local chat sessions from disk", error);
  }
}

function persistLocalSessionsToDisk(): void {
  try {
    const list = Array.from(localSessions.values());
    const dir = dirname(LOCAL_CHATS_FILE_PATH);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(LOCAL_CHATS_FILE_PATH, JSON.stringify(list, null, 2), "utf8");
  } catch (error) {
    console.warn("Failed to persist local chat sessions to disk", error);
  }
}

export async function loadChatMemoryContext(input: { sessionId?: string; fallbackMessages?: ChatMemoryMessage[] }): Promise<ChatMemoryContext> {
  const sessionId = normalizeSessionId(input.sessionId);
  const clientId = getClientId();
  const supabase = getSupabaseConfig();
  if (!supabase) {
    const session = getLocalSession(sessionId);
    return {
      sessionId,
      summary: session.summary ?? "",
      durableMemories: session.durableMemories,
      recentMessages: selectRecentMessages([...session.messages, ...(input.fallbackMessages ?? [])])
    };
  }

  try {
    const session = await ensureRemoteSession(sessionId, supabase);
    const [messages, durableMemories] = await Promise.all([
      supabaseRequest<ChatMessageRow[]>(
        `/rest/v1/client_chat_messages?session_id=eq.${encodeURIComponent(sessionId)}&select=role,content,created_at&order=created_at.asc&limit=120`,
        { method: "GET" },
        supabase
      ),
      supabaseRequest<AssistantMemoryRow[]>(
        `/rest/v1/client_assistant_memories?client_id=eq.${encodeURIComponent(clientId)}&select=content&order=importance.desc,updated_at.desc&limit=12`,
        { method: "GET" },
        supabase
      )
    ]);

    return {
      sessionId,
      summary: session.summary ?? "",
      durableMemories: durableMemories.map((memory) => memory.content).filter(Boolean),
      recentMessages: selectRecentMessages([
        ...messages.map((message) => ({ role: message.role, content: message.content, createdAt: message.created_at })),
        ...(input.fallbackMessages ?? [])
      ])
    };
  } catch (error) {
    console.warn("Supabase chat memory unavailable; using local session memory", error);
    const session = getLocalSession(sessionId);
    return {
      sessionId,
      summary: session.summary ?? "",
      durableMemories: session.durableMemories,
      recentMessages: selectRecentMessages([...session.messages, ...(input.fallbackMessages ?? [])])
    };
  }
}

export async function createChatSession(sessionId?: string): Promise<ChatSessionSummary> {
  const normalizedSessionId = normalizeSessionId(sessionId);
  const supabase = getSupabaseConfig();
  if (!supabase) {
    const session = getLocalSession(normalizedSessionId);
    persistLocalSessionsToDisk();
    return sessionSummaryFromRow(session);
  }

  const existing = await ensureRemoteSession(normalizedSessionId, supabase);
  return sessionSummaryFromRow(existing);
}

export async function rememberChatTurn(input: {
  sessionId: string;
  question: string;
  answer: string;
  citations?: ChatCitation[];
  cost?: CostEstimate;
}): Promise<void> {
  const supabase = getSupabaseConfig();
  const clientId = getClientId();
  const now = new Date().toISOString();
  const summary = updateRollingSummary("", [
    { role: "user", content: input.question, createdAt: now },
    { role: "assistant", content: input.answer, createdAt: now }
  ]);

  if (!supabase) {
    const session = getLocalSession(input.sessionId);
    session.messages.push(
      { role: "user", content: input.question, createdAt: now },
      { role: "assistant", content: input.answer, citations: input.citations, cost: input.cost, createdAt: now }
    );
    session.summary = updateRollingSummary(session.summary ?? "", session.messages);
    if (!session.title || session.title === "New conversation") {
      session.title = titleFromQuestion(input.question);
    }
    session.updated_at = now;
    session.last_message_at = now;
    maybeCaptureDurableMemory(session, input.question);
    persistLocalSessionsToDisk();
    return;
  }

  const existing = await ensureRemoteSession(input.sessionId, supabase);
  const recentMessages = await supabaseRequest<ChatMessageRow[]>(
    `/rest/v1/client_chat_messages?session_id=eq.${encodeURIComponent(input.sessionId)}&select=role,content,created_at&order=created_at.asc&limit=160`,
    { method: "GET" },
    supabase
  );
  const nextMessages = [
    ...recentMessages.map((message) => ({ role: message.role, content: message.content, createdAt: message.created_at })),
    { role: "user" as const, content: input.question, createdAt: now },
    { role: "assistant" as const, content: input.answer, createdAt: now }
  ];
  const nextSummary = updateRollingSummary(existing.summary ?? summary, nextMessages);

  await supabaseRequest(
    "/rest/v1/client_chat_messages",
    {
      method: "POST",
      body: JSON.stringify([
        {
          session_id: input.sessionId,
          client_id: clientId,
          role: "user",
          content: input.question,
          metadata: {}
        },
        {
          session_id: input.sessionId,
          client_id: clientId,
          role: "assistant",
          content: input.answer,
          citations: input.citations ?? [],
          cost: input.cost ?? null,
          metadata: {}
        }
      ])
    },
    supabase
  );
  const updatedTitle = (!existing.title || existing.title === "New conversation") ? titleFromQuestion(input.question) : existing.title;
  await supabaseRequest(
    `/rest/v1/client_chat_sessions?id=eq.${encodeURIComponent(input.sessionId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        title: updatedTitle,
        summary: nextSummary,
        updated_at: now,
        last_message_at: now
      })
    },
    supabase
  );
  await maybeCaptureRemoteDurableMemory(supabase, input.sessionId, input.question);
}

export type ChatSessionSummary = {
  id: string;
  title: string;
  summary: string;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
};

export type StoredChatSession = {
  session: ChatSessionSummary;
  messages: Array<{
    id: string;
    role: "user" | "assistant";
    content: string;
    citations?: ChatCitation[];
    cost?: CostEstimate;
    createdAt: string;
  }>;
};

export async function listChatSessions(limit = 30): Promise<ChatSessionSummary[]> {
  const supabase = getSupabaseConfig();
  const clientId = getClientId();
  if (!supabase) {
    loadLocalSessionsFromDisk();
    return Array.from(localSessions.values())
      .sort((left, right) => new Date(right.last_message_at).getTime() - new Date(left.last_message_at).getTime())
      .slice(0, limit)
      .map(sessionSummaryFromRow);
  }

  const rows = await supabaseRequest<ChatSessionRow[]>(
    `/rest/v1/client_chat_sessions?client_id=eq.${encodeURIComponent(clientId)}&select=id,client_id,title,summary,created_at,updated_at,last_message_at&order=last_message_at.desc&limit=${limit}`,
    { method: "GET" },
    supabase
  );
  return rows.map(sessionSummaryFromRow);
}

export async function loadStoredChatSession(sessionId: string): Promise<StoredChatSession> {
  if (!isValidSessionId(sessionId)) {
    throw new Error("Invalid chat session.");
  }
  const supabase = getSupabaseConfig();
  const clientId = getClientId();
  if (!supabase) {
    const session = getLocalSession(sessionId);
    return {
      session: sessionSummaryFromRow(session),
      messages: session.messages.map((message, index) => ({
        id: `${sessionId}-${index}`,
        role: message.role,
        content: message.content,
        citations: message.citations,
        cost: message.cost,
        createdAt: message.createdAt ?? session.created_at
      }))
    };
  }

  const [sessions, messages] = await Promise.all([
    supabaseRequest<ChatSessionRow[]>(
      `/rest/v1/client_chat_sessions?id=eq.${encodeURIComponent(sessionId)}&client_id=eq.${encodeURIComponent(clientId)}&select=id,client_id,title,summary,created_at,updated_at,last_message_at&limit=1`,
      { method: "GET" },
      supabase
    ),
    supabaseRequest<ChatMessageFullRow[]>(
      `/rest/v1/client_chat_messages?session_id=eq.${encodeURIComponent(sessionId)}&client_id=eq.${encodeURIComponent(clientId)}&select=id,role,content,citations,cost,created_at&order=created_at.asc&limit=120`,
      { method: "GET" },
      supabase
    )
  ]);
  const session = sessions[0];
  if (!session) {
    throw new Error("Chat session was not found.");
  }
  return {
    session: sessionSummaryFromRow(session),
    messages: messages.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      citations: message.citations ?? undefined,
      cost: message.cost ?? undefined,
      createdAt: message.created_at
    }))
  };
}

export async function deleteChatSession(sessionId: string): Promise<boolean> {
  if (!isValidSessionId(sessionId)) {
    throw new Error("Invalid chat session.");
  }
  const supabase = getSupabaseConfig();
  const clientId = getClientId();
  if (!supabase) {
    loadLocalSessionsFromDisk();
    const deleted = localSessions.delete(sessionId);
    if (deleted) {
      persistLocalSessionsToDisk();
    }
    return deleted;
  }

  await supabaseRequest(
    `/rest/v1/client_chat_messages?session_id=eq.${encodeURIComponent(sessionId)}&client_id=eq.${encodeURIComponent(clientId)}`,
    { method: "DELETE" },
    supabase
  );
  await supabaseRequest(
    `/rest/v1/client_chat_sessions?id=eq.${encodeURIComponent(sessionId)}&client_id=eq.${encodeURIComponent(clientId)}`,
    { method: "DELETE" },
    supabase
  );
  return true;
}

export function normalizeClientHistory(value: unknown): ChatMemoryMessage[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((message): message is { role: "user" | "assistant"; content: string } => {
      return (
        message &&
        typeof message === "object" &&
        (message as { role?: unknown }).role !== undefined &&
        ((message as { role?: unknown }).role === "user" || (message as { role?: unknown }).role === "assistant") &&
        typeof (message as { content?: unknown }).content === "string"
      );
    })
    .map((message) => ({
      role: message.role,
      content: message.content.slice(0, 4000)
    }))
    .slice(-40);
}

function normalizeSessionId(value: string | undefined): string {
  const trimmed = value?.trim();
  return trimmed && isValidSessionId(trimmed) ? trimmed : `chat-${randomUUID()}`;
}

function isValidSessionId(value: string): boolean {
  return /^[a-zA-Z0-9._:-]{8,120}$/.test(value);
}

function sessionSummaryFromRow(row: ChatSessionRow): ChatSessionSummary {
  return {
    id: row.id,
    title: row.title ?? "New conversation",
    summary: row.summary ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastMessageAt: row.last_message_at
  };
}

async function ensureRemoteSession(sessionId: string, config: SupabaseConfig): Promise<ChatSessionRow> {
  const clientId = getClientId();
  const rows = await supabaseRequest<ChatSessionRow[]>(
    `/rest/v1/client_chat_sessions?id=eq.${encodeURIComponent(sessionId)}&select=id,client_id,title,summary,created_at,updated_at,last_message_at&limit=1`,
    { method: "GET" },
    config
  );
  const existing = rows[0];
  if (existing) {
    return existing;
  }
  const now = new Date().toISOString();
  await supabaseRequest(
    "/rest/v1/client_chat_sessions",
    {
      method: "POST",
      body: JSON.stringify([
        {
          id: sessionId,
          client_id: clientId,
          title: "New conversation",
          summary: "",
          created_at: now,
          updated_at: now,
          last_message_at: now
        }
      ])
    },
    config
  );
  return {
    id: sessionId,
    client_id: clientId,
    title: "New conversation",
    summary: "",
    created_at: now,
    updated_at: now,
    last_message_at: now
  };
}

function getLocalSession(sessionId: string): LocalSession {
  loadLocalSessionsFromDisk();
  const clientId = getClientId();
  const now = new Date().toISOString();
  const existing = localSessions.get(sessionId);
  if (existing) {
    return existing;
  }
  const created: LocalSession = {
    id: sessionId,
    client_id: clientId,
    title: "New conversation",
    summary: "",
    created_at: now,
    updated_at: now,
    last_message_at: now,
    messages: [],
    durableMemories: []
  };
  localSessions.set(sessionId, created);
  return created;
}

function selectRecentMessages(messages: ChatMemoryMessage[]): ChatMemoryMessage[] {
  const deduped = Array.from(new Map(messages.map((message, index) => [`${message.role}:${message.content}:${message.createdAt ?? index}`, message])).values());
  return deduped
    .filter((message) => message.content.trim())
    .slice(-60)
    .map((message) => ({ ...message, content: message.content.slice(0, 4000) }));
}

function updateRollingSummary(previous: string, messages: ChatMemoryMessage[]): string {
  const meaningful = messages.filter((message) => message.content.trim()).slice(-40);
  const preferenceLines = meaningful
    .filter((message) => message.role === "user" && /\b(remember|call me|my name|prefer|always|don't|do not|important|follow up|remind)\b/i.test(message.content))
    .map((message) => `- ${message.content.replace(/\s+/g, " ").slice(0, 260)}`);
  const latestLines = meaningful.slice(-16).map((message) => `- ${message.role}: ${message.content.replace(/\s+/g, " ").slice(0, 360)}`);
  return [
    previous ? `Prior summary: ${previous.replace(/\s+/g, " ").slice(0, 2400)}` : "",
    preferenceLines.length ? `Persistent user preferences/instructions:\n${preferenceLines.join("\n")}` : "",
    `Recent conversation:\n${latestLines.join("\n")}`
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(-6000);
}

function titleFromQuestion(question: string): string {
  return question.replace(/\s+/g, " ").trim().slice(0, 80) || "New conversation";
}

function maybeCaptureDurableMemory(session: LocalSession, question: string): void {
  const memory = extractDurableMemory(question);
  if (memory && !session.durableMemories.includes(memory)) {
    session.durableMemories.unshift(memory);
    session.durableMemories = session.durableMemories.slice(0, 20);
  }
}

async function maybeCaptureRemoteDurableMemory(config: SupabaseConfig, sessionId: string, question: string): Promise<void> {
  const memory = extractDurableMemory(question);
  if (!memory) {
    return;
  }
  await supabaseRequest(
    "/rest/v1/client_assistant_memories",
    {
      method: "POST",
      body: JSON.stringify([
        {
          client_id: getClientId(),
          session_id: sessionId,
          memory_type: "preference",
          content: memory,
          importance: 4,
          metadata: { capturedFrom: "chat" }
        }
      ])
    },
    config
  );
}

function extractDurableMemory(question: string): string | null {
  const normalized = question.replace(/\s+/g, " ").trim();
  if (!/\b(remember|call me|my name is|i prefer|always|do not|don't|important)\b/i.test(normalized)) {
    return null;
  }
  return normalized.slice(0, 500);
}

type SupabaseConfig = { url: string; key: string };

function getSupabaseConfig(): SupabaseConfig | null {
  const url = process.env.CLIENT_SETTINGS_SUPABASE_URL ?? process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.CLIENT_SETTINGS_SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url: url.replace(/\/$/, ""), key } : null;
}

async function supabaseRequest<T>(path: string, init: RequestInit, config: SupabaseConfig): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("apikey", config.key);
  headers.set("authorization", `Bearer ${config.key}`);
  headers.set("content-type", headers.get("content-type") ?? "application/json");
  const response = await fetch(`${config.url}${path}`, { ...init, headers, cache: "no-store" });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Supabase chat memory request failed: ${response.status} ${message.slice(0, 300)}`);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  const text = await response.text();
  return text ? (JSON.parse(text) as T) : (undefined as T);
}
