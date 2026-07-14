import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { loadChatMemoryContext, normalizeClientHistory, rememberChatTurn, type ChatMemoryContext } from "@/lib/server/chat-memory";
import { getBrainStore, isChatModel } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  try {
    chatMemory = await loadChatMemoryContext({
      sessionId: body.sessionId,
      fallbackMessages: normalizeClientHistory(body.history)
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Persistent chat is unavailable." }, { status: 503 });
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
    return NextResponse.json({ error: error instanceof Error ? error.message : "Chat response could not be saved." }, { status: 503 });
  }
  return NextResponse.json({ ...result, sessionId: chatMemory.sessionId, learning });
}
