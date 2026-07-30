import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { createChatSession, listChatSessions } from "@/lib/server/chat-memory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "MFA-secured client session required." }, { status: 401 });
  }
  try {
    return NextResponse.json({ sessions: await listChatSessions() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load chat history." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "MFA-secured client session required." }, { status: 401 });
  }
  try {
    const body = (await request.json().catch(() => null)) as { sessionId?: string } | null;
    return NextResponse.json({ session: await createChatSession(body?.sessionId) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not create chat." }, { status: 500 });
  }
}
