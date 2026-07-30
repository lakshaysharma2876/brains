import { afterEach, describe, expect, it } from "vitest";
import { POST as unlockClient } from "@/app/api/client-auth/route";
import { legacyPassphraseAccessEnabled, verifyLegacyClientPassphrase } from "@/lib/server/client-auth";

const originalEnvironment = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnvironment)) delete process.env[key];
  }
  Object.assign(process.env, originalEnvironment);
});

describe("legacy client access", () => {
  it("keeps an established passphrase usable when an older deployment has no MFA configuration", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    process.env.TONG_CLIENT_PASSWORD = "existing-client-phrase";

    expect(legacyPassphraseAccessEnabled()).toBe(true);
    expect(verifyLegacyClientPassphrase("existing-client-phrase")).toBe(true);
  });

  it("creates an access cookie after the established phrase is supplied", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    process.env.TONG_CLIENT_PASSWORD = "existing-client-phrase";

    const response = await unlockClient(new Request("http://localhost/api/client-auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ passphrase: "existing-client-phrase" })
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("brainhq_client_mfa=");
  });
});
