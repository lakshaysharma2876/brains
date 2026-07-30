import { NextRequest, NextResponse } from "next/server";

import {
    deleteOpenAIApiKey,
    getClientChatAccess,
    saveOpenAIApiKey
} from "@/lib/server/client-os";

export async function GET() {
  const access = await getClientChatAccess();
  return NextResponse.json({
    ...access,
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";

  if (!apiKey.startsWith("sk-") || apiKey.length < 20) {
    return NextResponse.json(
      { error: "Invalid OpenAI API key." },
      { status: 400 }
    );
  }

  await saveOpenAIApiKey(apiKey);

  return NextResponse.json({
    success: true,
  });
}

export async function DELETE() {
  await deleteOpenAIApiKey();

  return NextResponse.json({
    success: true,
  });
}