import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { saveForcedLearningMemory } from "@/lib/server/chat-memory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "MFA-secured client session required." }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as { content?: unknown } | null;
  if (typeof body?.content !== "string") {
    return NextResponse.json({ error: "A memory is required." }, { status: 400 });
  }
  try {
    const learning = await saveForcedLearningMemory(body.content);
    return NextResponse.json({ learning }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save that memory." }, { status: 400 });
  }
}
