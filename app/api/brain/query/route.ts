import { NextResponse } from "next/server";
import { getBrainStore, isChatModel } from "@/lib/server/store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json()) as { question?: string; model?: string };
  if (!body.question?.trim()) {
    return NextResponse.json({ error: "Query requires a question." }, { status: 400 });
  }

  const model = body.model && isChatModel(body.model) ? body.model : "gpt-5.5";
  const store = await getBrainStore();
  return NextResponse.json(await store.query(body.question, model));
}
