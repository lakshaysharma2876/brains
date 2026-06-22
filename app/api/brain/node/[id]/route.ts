import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { getBrainStore } from "@/lib/server/store";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  const { id } = await context.params;
  const store = await getBrainStore();
  const detail = store.nodeDetail(decodeURIComponent(id));
  if (!detail) {
    return NextResponse.json({ error: "Node not found." }, { status: 404 });
  }
  return NextResponse.json(detail);
}
