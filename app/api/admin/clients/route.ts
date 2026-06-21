import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/admin/auth";
import { getAdminDashboardState } from "@/lib/admin/client-registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = verifyAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason, authMode: auth.mode }, { status: 401 });
  }

  return NextResponse.json({
    authMode: auth.mode,
    ...(await getAdminDashboardState())
  });
}
