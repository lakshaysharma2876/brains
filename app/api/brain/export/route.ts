import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { getBrainStore } from "@/lib/server/store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "finetune" ? "finetune" : "rag";
  const store = await getBrainStore();
  return new NextResponse(store.export(format), {
    headers: {
      "content-type": "application/jsonl; charset=utf-8",
      "content-disposition": `attachment; filename="second-brain-${format}.jsonl"`
    }
  });
}
