import { NextResponse } from "next/server";
import { clearTongAuthCookie, isTongClientAuthorized, tongAuthCookie, verifyClientMfaAccessToken } from "@/lib/server/client-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return NextResponse.json({ authenticated: isTongClientAuthorized(request) });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { accessToken?: string };
  if (!await verifyClientMfaAccessToken(body.accessToken?.trim() || "")) {
    return NextResponse.json({ authenticated: false, error: "Complete your authenticator verification before unlocking this brain." }, { status: 401 });
  }
  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(tongAuthCookie());
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(clearTongAuthCookie());
  return response;
}
