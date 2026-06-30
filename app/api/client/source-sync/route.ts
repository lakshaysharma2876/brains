import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { syncClientSources } from "@/lib/server/client-os";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isAuthorizedSyncRequest(request)) {
    return NextResponse.json({ error: "Unauthorized source sync request." }, { status: 401 });
  }
  return NextResponse.json(await syncClientSources());
}

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  return NextResponse.json(await syncClientSources());
}

function isAuthorizedSyncRequest(request: Request): boolean {
  const authorization = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authorization === `Bearer ${cronSecret}`) {
    return true;
  }
  const adminToken = process.env.CLIENT_ADMIN_API_TOKEN;
  if (adminToken && authorization === `Bearer ${adminToken}`) {
    return true;
  }
  return isTongClientAuthorized(request);
}
