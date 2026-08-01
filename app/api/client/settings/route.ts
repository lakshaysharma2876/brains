import { NextResponse } from "next/server";
import { getClientSettings, saveClientSettings } from "@/lib/server/client-os";
import { isTongClientAuthorized } from "@/lib/server/client-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  return NextResponse.json({ settings: await getClientSettings() });
}

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  const body = (await request.json()) as {
    assistantName?: string;
    dailySyncEnabled?: boolean;
    syncCadence?: "hourly" | "daily" | "weekly" | "manual";
    selfLearningEnabled?: boolean;
    forcedLearningEnabled?: boolean;
  };
  return NextResponse.json({ settings: await saveClientSettings(body) });
}
