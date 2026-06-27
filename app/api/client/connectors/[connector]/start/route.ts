import { NextResponse } from "next/server";
import {
  buildConnectorAuthorizationUrl,
  clientBaseUrl,
  createConnectorState,
  getSourceConnector,
  isConnectorConfigured,
  isClientConnectorId
} from "@/lib/server/client-os";
import { isTongClientAuthorized } from "@/lib/server/client-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ connector: string }> }) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  const { connector: connectorId } = await context.params;
  if (!isClientConnectorId(connectorId)) {
    return NextResponse.json({ error: "Unknown source connector." }, { status: 404 });
  }
  const connector = getSourceConnector(connectorId);
  if (!connector) {
    return NextResponse.json({ error: "Unknown source connector." }, { status: 404 });
  }
  if (connector.id === "files") {
    return NextResponse.redirect(new URL("mailto:krishna@themisty.com?subject=Tony%20G%20training%20data%20request"));
  }
  if (!isConnectorConfigured(connector)) {
    return NextResponse.json({ error: `${connector.label} OAuth is not configured on this deployment.` }, { status: 409 });
  }
  const baseUrl = clientBaseUrl(request);
  const redirectUri = `${baseUrl}/api/client/connectors/${connector.id}/callback`;
  const state = createConnectorState(connector.id);
  return NextResponse.redirect(buildConnectorAuthorizationUrl(connector, redirectUri, state));
}
