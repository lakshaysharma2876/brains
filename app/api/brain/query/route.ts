import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { loadChatMemoryContext, normalizeClientHistory, rememberChatTurn } from "@/lib/server/chat-memory";
import { getBrainStore, isChatModel } from "@/lib/server/store";
import { getClientChatAccess, recordChatUsageEvent } from "@/lib/server/client-os";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  const body = (await request.json()) as { question?: string; model?: string; sessionId?: string; simulationTheme?: string; history?: unknown };
  if (!body.question?.trim()) {
    return NextResponse.json({ error: "Query requires a question." }, { status: 400 });
  }

  const access = await getClientChatAccess();
  if (access.billingMode === "free" && access.freeRequestsRemaining <= 0) {
    return NextResponse.json(
      {
        error: "You have used all 10 free assistant chat requests. Please add your OpenAI API key or buy a plan in Brains Settings.",
        code: "CHAT_ALLOWANCE_EXHAUSTED",
        freeRequestsUsed: access.freeRequestsUsed,
        freeRequestsRemaining: access.freeRequestsRemaining
      },
      { status: 402 }
    );
  }

  const model = body.model && isChatModel(body.model) ? body.model : "gpt-5.5";
  const store = await getBrainStore();
  const chatMemory = await loadChatMemoryContext({
    sessionId: body.sessionId,
    fallbackMessages: normalizeClientHistory(body.history)
  });
  const result = await store.query(body.question, model, chatMemory, body.simulationTheme);

  void recordChatUsageEvent({
    model,
    inputTokens: result.cost?.inputTokens ?? 0,
    outputTokens: result.cost?.outputTokens ?? 0
  }).catch(() => undefined);

  try {
    await rememberChatTurn({
      sessionId: chatMemory.sessionId,
      question: body.question,
      answer: result.answer,
      citations: result.citations,
      cost: result.cost
    });
  } catch (error) {
    console.warn("Chat memory persistence failed", error);
  }
  return NextResponse.json({ ...result, sessionId: chatMemory.sessionId });
}
