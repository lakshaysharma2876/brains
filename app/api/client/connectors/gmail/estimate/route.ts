import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { estimateGmailImport, type GmailImportScope } from "@/lib/server/client-os";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  try {
    const body = (await request.json().catch(() => null)) as { connectionId?: string; scope?: GmailImportScope } | null;
    return NextResponse.json({ estimate: await estimateGmailImport(body?.connectionId, body?.scope) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not estimate Gmail storage." }, { status: 409 });
  }
}
