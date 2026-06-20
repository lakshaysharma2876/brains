import { NextResponse } from "next/server";
import { getBrainStore } from "@/lib/server/store";

export const runtime = "nodejs";

export async function GET() {
  const store = await getBrainStore();
  return NextResponse.json({ skills: store.getSkills() });
}

export async function POST(request: Request) {
  const body = (await request.json()) as { markdown?: string };
  const store = await getBrainStore();
  return NextResponse.json({ skills: store.updateSkills(body.markdown ?? "") });
}
