import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { recordStorageUpgradeRequest } from "@/lib/server/client-platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  try {
    const body = (await request.json()) as { planId?: string };
    if (!body.planId) {
      return NextResponse.json({ error: "Storage plan is required." }, { status: 400 });
    }
    return NextResponse.json({ requestedPlan: await recordStorageUpgradeRequest(body.planId) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not request storage upgrade." }, { status: 500 });
  }
}
