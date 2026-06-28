import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { isClientConnectorId, syncClientSources } from "@/lib/server/client-os";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ connector: string }> }) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  const { connector } = await context.params;
  if (!isClientConnectorId(connector)) {
    return NextResponse.json({ error: "Unknown source connector." }, { status: 404 });
  }
  const connectionId = new URL(request.url).searchParams.get("connectionId") ?? undefined;
  const result = await syncClientSources(connector, connectionId);
  if (result.syncedConnections === 0 && result.errors.length === 0) {
    return NextResponse.json({ error: "Connect this source before syncing it." }, { status: 409 });
  }
  return NextResponse.json(result);
}
