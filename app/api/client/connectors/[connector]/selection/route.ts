import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { isClientConnectorId, publicConnectorStatuses, saveConnectorSelection, type GmailImportScope } from "@/lib/server/client-os";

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

  try {
    const connectionId = new URL(request.url).searchParams.get("connectionId") ?? undefined;
    const body = (await request.json()) as {
      mode?: "all" | "selected";
      resourceIds?: string[];
      resourceSnapshot?: Array<{ id: string; label: string; type: string; description?: string; parentId?: string; count?: number }>;
      gmailScope?: GmailImportScope;
    };
    const connection = await saveConnectorSelection(connector, {
      connectionId,
      mode: body.mode,
      resourceIds: Array.isArray(body.resourceIds) ? body.resourceIds : [],
      resourceSnapshot: Array.isArray(body.resourceSnapshot)
        ? body.resourceSnapshot
            .filter((resource) => typeof resource.id === "string" && typeof resource.label === "string")
            .map((resource) => ({
              id: resource.id,
              label: resource.label,
              type: resourceType(resource.type),
              description: resource.description,
              parentId: resource.parentId,
              count: resource.count
            }))
        : [],
      gmailScope: connector === "gmail" ? body.gmailScope : undefined
    });
    const status = publicConnectorStatuses([connection]).find((candidate) => candidate.id === connector);
    return NextResponse.json({ connector: status });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save source selection." }, { status: 409 });
  }
}

function resourceType(value: string): "all" | "folder" | "label" | "channel" | "team" | "board" | "file" {
  if (["all", "folder", "label", "channel", "team", "board", "file"].includes(value)) {
    return value as "all" | "folder" | "label" | "channel" | "team" | "board" | "file";
  }
  return "file";
}
