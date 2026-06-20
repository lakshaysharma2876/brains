import { NextResponse } from "next/server";
import { getBrainStore } from "@/lib/server/store";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(getBrainStore().snapshot());
}
