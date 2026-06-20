import { NextResponse } from "next/server";
import { getBrainStore } from "@/lib/server/store";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const detail = getBrainStore().nodeDetail(decodeURIComponent(id));
  if (!detail) {
    return NextResponse.json({ error: "Node not found." }, { status: 404 });
  }
  return NextResponse.json(detail);
}
