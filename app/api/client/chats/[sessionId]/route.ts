import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { deleteChatSession, loadStoredChatSession } from "@/lib/server/chat-memory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ sessionId: string }> }) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "MFA-secured client session required." }, { status: 401 });
  }
  try {
    const { sessionId } = await context.params;
    return NextResponse.json(await loadStoredChatSession(sessionId));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load chat." }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ sessionId: string }> }) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  try {
    const { sessionId } = await context.params;
    const deleted = await deleteChatSession(sessionId);
    return NextResponse.json({ success: deleted });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not delete chat." }, { status: 500 });
  }
}
