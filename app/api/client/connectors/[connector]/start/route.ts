import { NextResponse } from "next/server";
import {
  buildConnectorAuthorizationUrl,
  clientBaseUrl,
  clientOAuthRedirectUri,
  createConnectorState,
  getClientPath,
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
    return NextResponse.redirect(new URL(`${getClientPath()}?settings=files`, request.url));
  }
  if (!isConnectorConfigured(connector)) {
    return NextResponse.json({ error: `${connector.label} OAuth is not configured on this deployment.` }, { status: 409 });
  }
  const baseUrl = clientBaseUrl(request);
  const redirectUri = clientOAuthRedirectUri(connector.id);
  const state = createConnectorState(connector.id, `${getClientPath()}?settings=connected`, baseUrl);
  return NextResponse.redirect(buildConnectorAuthorizationUrl(connector, redirectUri, state));
}
