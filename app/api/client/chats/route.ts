import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { listChatSessions } from "@/lib/server/chat-memory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  try {
    return NextResponse.json({ sessions: await listChatSessions() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load chat history." }, { status: 500 });
  }
}
