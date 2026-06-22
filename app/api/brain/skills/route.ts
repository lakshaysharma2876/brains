import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { getBrainStore } from "@/lib/server/store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  const store = await getBrainStore();
  return NextResponse.json({ skills: store.getSkills() });
}

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  const body = (await request.json()) as { markdown?: string };
  const store = await getBrainStore();
  return NextResponse.json({ skills: store.updateSkills(body.markdown ?? "") });
}
