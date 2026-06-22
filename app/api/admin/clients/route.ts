import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/admin/auth";
import { getAdminDashboardState } from "@/lib/admin/client-registry";
import { isOwnerPortalEnabled } from "@/lib/admin/owner-portal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!isOwnerPortalEnabled()) {
    return NextResponse.json({ error: "Owner portal is disabled on this deployment." }, { status: 404 });
  }
  const auth = verifyAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason, authMode: auth.mode }, { status: 401 });
  }

  return NextResponse.json({
    authMode: auth.mode,
    ...(await getAdminDashboardState())
  });
}
