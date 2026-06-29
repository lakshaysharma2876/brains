import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { getClientBillingStatus } from "@/lib/server/client-platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  try {
    return NextResponse.json({ billing: await getClientBillingStatus() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load billing." }, { status: 500 });
  }
}
