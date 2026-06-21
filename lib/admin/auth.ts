import type { NextRequest } from "next/server";

export interface AdminAuthResult {
  ok: boolean;
  reason?: string;
  mode: "configured" | "development-open" | "missing-production-key";
}

export function verifyAdminRequest(request: NextRequest): AdminAuthResult {
  const expectedKey = process.env.ADMIN_PORTAL_KEY;
  if (!expectedKey) {
    if (process.env.NODE_ENV !== "production" && process.env.VERCEL !== "1") {
      return { ok: true, mode: "development-open" };
    }
    return {
      ok: false,
      mode: "missing-production-key",
      reason: "ADMIN_PORTAL_KEY must be set before the admin portal can expose client data in production."
    };
  }

  const providedKey = request.headers.get("x-admin-key") ?? request.nextUrl.searchParams.get("adminKey") ?? "";
  if (providedKey === expectedKey) {
    return { ok: true, mode: "configured" };
  }

  return { ok: false, mode: "configured", reason: "Invalid admin key." };
}
