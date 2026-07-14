import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { loadChatMemoryContext, normalizeClientHistory, rememberChatTurn, type ChatMemoryContext } from "@/lib/server/chat-memory";
import { getBrainStore, isChatModel } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fallbackChatMemory(sessionId: string | undefined, history: unknown): ChatMemoryContext {
  const normalizedSessionId = sessionId?.trim();
  return {
    sessionId: normalizedSessionId && /^[a-zA-Z0-9._:-]{8,120}$/.test(normalizedSessionId) ? normalizedSessionId : `chat-${randomUUID()}`,
    summary: "",
    durableMemories: [],
    recentMessages: normalizeClientHistory(history)
  };
}

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "MFA-secured client session required." }, { status: 401 });
  }
  const body = (await request.json()) as { question?: string; model?: string; sessionId?: string; simulationTheme?: string; history?: unknown };
  if (!body.question?.trim()) {
    return NextResponse.json({ error: "Query requires a question." }, { status: 400 });
  }

  const model = body.model && isChatModel(body.model) ? body.model : "gpt-5.5";
  const store = await getBrainStore();
  let chatMemory: ChatMemoryContext;
  let chatPersistenceWarning: string | undefined;
  try {
    chatMemory = await loadChatMemoryContext({
      sessionId: body.sessionId,
      fallbackMessages: normalizeClientHistory(body.history)
    });
  } catch (error) {
    console.error("[brain-query] durable chat could not be loaded", {
      message: error instanceof Error ? error.message : "unknown error"
    });
    chatMemory = fallbackChatMemory(body.sessionId, body.history);
    chatPersistenceWarning = "Your answer is ready. This conversation will resume saving once the private memory store reconnects.";
  }
  const result = await store.query(body.question, model, chatMemory, body.simulationTheme);
  let learning = null;
  try {
    learning = await rememberChatTurn({
      sessionId: chatMemory.sessionId,
      question: body.question,
      answer: result.answer,
      citations: result.citations,
      cost: result.cost
    });
  } catch (error) {
    console.error("[brain-query] durable chat could not be saved", {
      message: error instanceof Error ? error.message : "unknown error"
    });
    chatPersistenceWarning = "Your answer is ready. This conversation could not be saved yet; your private memory store is reconnecting.";
  }
  return NextResponse.json({ ...result, sessionId: chatMemory.sessionId, learning, chatPersistenceWarning });
}
