import { getSourceConnector, isConnectorConfigured } from "@/lib/server/client-os";
import { beforeEach, describe, expect, it, vi } from "vitest";

describe("Client OS source connector configuration", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    delete process.env.MICROSOFT_OAUTH_CLIENT_ID;
    delete process.env.MICROSOFT_OAUTH_CLIENT_SECRET;
    delete process.env.NEXT_PUBLIC_MICROSOFT_OAUTH_CLIENT_ID;
    delete process.env.NEXT_PUBLIC_MICROSOFT_OAUTH_CLIENT_SECRET;
  });

  it("accepts NEXT_PUBLIC Microsoft OAuth credentials for Outlook", () => {
    process.env.NEXT_PUBLIC_MICROSOFT_OAUTH_CLIENT_ID = "test-client-id";
    process.env.NEXT_PUBLIC_MICROSOFT_OAUTH_CLIENT_SECRET = "test-client-secret";

    const connector = getSourceConnector("outlook");
    expect(connector).not.toBeNull();
    expect(isConnectorConfigured(connector!)).toBe(true);
  });
});
