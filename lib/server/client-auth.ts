import { createHmac, timingSafeEqual } from "node:crypto";

const AUTH_COOKIE = "brainhq_client_mfa";

export function isTongClientAuthorized(request: Request) {
  const token = readCookie(request, AUTH_COOKIE);
  const expected = createClientAuthToken();
  const actual = Buffer.from(token || "");
  const target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target);
}

export async function verifyClientMfaAccessToken(accessToken: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const expectedEmail = process.env.BRAINHQ_CLIENT_EMAIL?.trim().toLowerCase();
  if (!url || !key || !expectedEmail || !accessToken) return false;

  const response = await fetch(`${url.replace(/\/$/, "")}/auth/v1/user`, {
    headers: { apikey: key, authorization: `Bearer ${accessToken}` },
    cache: "no-store"
  });
  if (!response.ok) return false;
  const user = await response.json().catch(() => null) as { email?: string | null } | null;
  if (user?.email?.trim().toLowerCase() !== expectedEmail) return false;
  // The token has just been validated by Supabase Auth above. Its signed AAL
  // claim therefore safely tells us the user completed their TOTP challenge.
  return readJwtClaim(accessToken, "aal") === "aal2";
}

export function tongAuthCookie() {
  return {
    name: AUTH_COOKIE,
    value: createClientAuthToken(),
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12
  };
}

export function clearTongAuthCookie() {
  return { name: AUTH_COOKIE, value: "", httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 };
}

function createClientAuthToken() {
  const secret = process.env.BRAINHQ_CLIENT_AUTH_SECRET || process.env.CLIENT_OS_ADMIN_TOKEN || "missing-client-auth-secret";
  const clientId = process.env.BRAINHQ_CLIENT_ID || "unknown-client";
  const email = process.env.BRAINHQ_CLIENT_EMAIL || "unknown-email";
  return createHmac("sha256", secret).update(`mfa:${clientId}:${email}`).digest("hex");
}

// Kept as a compatibility export for existing server-route tests and callers.
export function createTongAuthToken() {
  return createClientAuthToken();
}

function readJwtClaim(token: string, claim: string) {
  try {
    const payload = token.split(".")[1];
    if (!payload) return "";
    const json = Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const value = JSON.parse(json) as Record<string, unknown>;
    return typeof value[claim] === "string" ? value[claim] : "";
  } catch {
    return "";
  }
}

function readCookie(request: Request, name: string) {
  const cookie = request.headers.get("cookie") ?? "";
  return cookie.split(";").map((entry) => entry.trim()).find((entry) => entry.startsWith(`${name}=`))?.slice(name.length + 1);
}
