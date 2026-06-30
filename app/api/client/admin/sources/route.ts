import { NextResponse } from "next/server";
import { getClientSourceOverview } from "@/lib/server/client-os";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Client admin token required." }, { status: 401 });
  }

  try {
    return NextResponse.json(await getClientSourceOverview());
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load client source status." }, { status: 500 });
  }
}

function isAuthorized(request: Request) {
  const token = process.env.CLIENT_ADMIN_API_TOKEN ?? process.env.BRAINHQ_CLIENT_SYNC_TOKEN;
  if (!token) {
    return false;
  }
  return request.headers.get("authorization") === `Bearer ${token}`;
}
