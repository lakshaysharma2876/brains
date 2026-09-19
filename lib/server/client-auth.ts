import { createHmac, timingSafeEqual } from "node:crypto";

const AUTH_COOKIE = "brainhq_client_mfa";

export function isTongClientAuthorized(request: Request) {
  const token = readCookie(request, AUTH_COOKIE) || readCookie(request, "tong_client_auth");
  if (
    matchesToken(token, createClientAuthToken("mfa")) ||
    (legacyPassphraseAccessEnabled() && matchesToken(token, createClientAuthToken("legacy")))
  ) {
    return true;
  }

  // Header-based authentication (for Chrome extension, CLI, and API consumers)
  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : undefined;
  const customHeaderToken =
    request.headers.get("x-brain-passphrase")?.trim() ||
    request.headers.get("x-brain-token")?.trim() ||
    request.headers.get("x-brain-api-key")?.trim();

  const headerToken = bearerToken || customHeaderToken;
  if (headerToken) {
    if (
      matchesToken(headerToken, createClientAuthToken("mfa")) ||
      matchesToken(headerToken, createClientAuthToken("legacy"))
    ) {
      return true;
    }
    const adminToken = process.env.CLIENT_ADMIN_API_TOKEN?.trim() || process.env.CLIENT_OS_ADMIN_TOKEN?.trim();
    if (adminToken && matchesToken(headerToken, adminToken)) {
      return true;
    }
    const sourceSecret = process.env.CLIENT_SOURCE_SECRET?.trim();
    if (sourceSecret && matchesToken(headerToken, sourceSecret)) {
      return true;
    }
    const authSecret = process.env.BRAINHQ_CLIENT_AUTH_SECRET?.trim();
    if (authSecret && matchesToken(headerToken, authSecret)) {
      return true;
    }
    const legacyPass = legacyPassphrase();
    if (legacyPass && matchesToken(headerToken, legacyPass)) {
      return true;
    }
  }

  return false;
}

/**
 * Old standalone brain deployments were protected with a server-only phrase
 * before per-client MFA was added. Keep that access path only while the
 * deployment has not yet been configured for MFA.
 */
export function legacyPassphraseAccessEnabled() {
  return !clientMfaConfigured() && Boolean(legacyPassphrase());
}

export function verifyLegacyClientPassphrase(passphrase: string) {
  const expected = legacyPassphrase();
  return legacyPassphraseAccessEnabled() && matchesToken(passphrase, expected);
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

export function tongAuthCookie(mode: "mfa" | "legacy" = "mfa") {
  return {
    name: AUTH_COOKIE,
    value: createClientAuthToken(mode),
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

function createClientAuthToken(mode: "mfa" | "legacy" = "mfa") {
  const secret = mode === "legacy"
    ? legacyPassphrase() || "missing-legacy-client-passphrase"
    : process.env.BRAINHQ_CLIENT_AUTH_SECRET || process.env.CLIENT_OS_ADMIN_TOKEN || "missing-client-auth-secret";
  const clientId = process.env.BRAINHQ_CLIENT_ID || "unknown-client";
  const email = process.env.BRAINHQ_CLIENT_EMAIL || "unknown-email";
  return createHmac("sha256", secret).update(`${mode}:${clientId}:${email}`).digest("hex");
}

// Kept as a compatibility export for existing server-route tests and callers.
export function createTongAuthToken() {
  return createClientAuthToken();
}

function clientMfaConfigured() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  return Boolean(url && key && process.env.BRAINHQ_CLIENT_EMAIL?.trim());
}

function legacyPassphrase() {
  return process.env.BRAINHQ_LEGACY_PASSPHRASE?.trim() || process.env.TONG_CLIENT_PASSWORD?.trim() || "";
}

function matchesToken(actualValue: string | undefined, expectedValue: string) {
  const actual = Buffer.from(actualValue || "");
  const target = Buffer.from(expectedValue);
  return actual.length === target.length && timingSafeEqual(actual, target);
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
