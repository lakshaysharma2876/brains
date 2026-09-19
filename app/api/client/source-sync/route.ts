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
  if (!isAuthorizedSyncRequest(request)) {
    return NextResponse.json({ error: "Unauthorized source sync request." }, { status: 401 });
  }
  return NextResponse.json(await syncClientSources());
}

function isAuthorizedSyncRequest(request: Request): boolean {
  const authorization = request.headers.get("authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "").trim();
  const validTokens = [
    process.env.CLIENT_SOURCE_SECRET?.trim(),
    process.env.CLIENT_OS_ADMIN_TOKEN?.trim(),
    process.env.CRON_SECRET?.trim(),
    process.env.CLIENT_ADMIN_API_TOKEN?.trim(),
    process.env.BRAINHQ_CLIENT_AUTH_SECRET?.trim()
  ].filter(Boolean) as string[];

  if (token && validTokens.includes(token)) {
    return true;
  }
  return isTongClientAuthorized(request);
}
