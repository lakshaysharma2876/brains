import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { isClientConnectorId, listClientConnections, listConnectorResources } from "@/lib/server/client-os";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ connector: string }> }) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  const { connector } = await context.params;
  if (!isClientConnectorId(connector)) {
    return NextResponse.json({ error: "Unknown source connector." }, { status: 404 });
  }

  try {
    const connectionId = new URL(request.url).searchParams.get("connectionId") ?? undefined;
    const [resources, connections] = await Promise.all([listConnectorResources(connector, connectionId), listClientConnections()]);
    const connection =
      connections.find((candidate) => (candidate.id ?? `${candidate.provider}:${candidate.providerAccountId}`) === connectionId) ??
      connections.find((candidate) => candidate.provider === connector);
    return NextResponse.json({
      resources,
      selection: {
        mode: connection?.resourceSelectionMode ?? "all",
        resourceIds: connection?.selectedResourceIds ?? []
      }
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load source resources." }, { status: 409 });
  }
}
