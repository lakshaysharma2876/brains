import { NextResponse } from "next/server";
import {
  clientBaseUrl,
  exchangeConnectorCode,
  getClientPath,
  getSourceConnector,
  isClientConnectorId,
  resolveConnectorRedirectUri,
  upsertClientConnection,
  verifyConnectorState
} from "@/lib/server/client-os";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ connector: string }> }) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const { connector: connectorId } = await context.params;
  const redirect = new URL(`${getClientPath()}?settings=connect-error`, clientBaseUrl(request));

  try {
    if (error) {
      throw new Error(error);
    }
    if (!code || !state || !isClientConnectorId(connectorId)) {
      throw new Error("Missing connector callback data.");
    }
    const verified = verifyConnectorState(state);
    if (verified.connectorId !== connectorId) {
      throw new Error("Connector state mismatch.");
    }
    const connector = getSourceConnector(connectorId);
    if (!connector) {
      throw new Error("Unknown connector.");
    }
    const redirectUri = resolveConnectorRedirectUri(request, connector.id, url.searchParams.get("oauthRedirectUri"));
    await upsertClientConnection(await exchangeConnectorCode(connector, code, redirectUri));
    const successUrl = new URL(verified.returnTo, clientBaseUrl(request));
    successUrl.searchParams.set("source", connector.id);
    return NextResponse.redirect(successUrl);
  } catch (callbackError) {
    redirect.searchParams.set("message", callbackError instanceof Error ? callbackError.message : "Connection failed.");
    return NextResponse.redirect(redirect);
  }
}
