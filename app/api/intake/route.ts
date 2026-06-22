import { NextRequest, NextResponse } from "next/server";
import { isOwnerPortalEnabled } from "@/lib/admin/owner-portal";

export const runtime = "nodejs";

interface IntakePayload {
  name?: string;
  email?: string;
  dataSize?: string;
  sourceTypes?: string;
  notes?: string;
}

export async function POST(request: NextRequest) {
  if (!isOwnerPortalEnabled()) {
    return NextResponse.json({ error: "Owner portal is disabled on this deployment." }, { status: 404 });
  }
  const payload = (await request.json()) as IntakePayload;
  const requestId = `brain-${Date.now().toString(36)}`;
  const subject = encodeURIComponent(`Second Brain request ${requestId}`);
  const body = encodeURIComponent(
    [
      `Request ID: ${requestId}`,
      `Name: ${payload.name ?? ""}`,
      `Email: ${payload.email ?? ""}`,
      `Estimated data size: ${payload.dataSize ?? ""}`,
      `Data sources: ${payload.sourceTypes ?? ""}`,
      "",
      "What should the brain learn?",
      payload.notes ?? "",
      "",
      "Please send secure transfer instructions and package pricing."
    ].join("\n")
  );

  return NextResponse.json({
    requestId,
    mailto: `mailto:krishna@themisty.com?subject=${subject}&body=${body}`
  });
}
