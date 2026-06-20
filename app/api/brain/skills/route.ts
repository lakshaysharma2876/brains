import { NextResponse } from "next/server";
import { getBrainStore } from "@/lib/server/store";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ skills: getBrainStore().getSkills() });
}

export async function POST(request: Request) {
  const body = (await request.json()) as { markdown?: string };
  return NextResponse.json({ skills: getBrainStore().updateSkills(body.markdown ?? "") });
}
