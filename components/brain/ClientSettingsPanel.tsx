"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  FileText,
  HardDrive,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  Save,
  Settings,
  Users,
  X
} from "lucide-react";

type ConnectorStatus = {
  id: string;
  label: string;
  description: string;
  category: "email" | "drive" | "chat" | "project" | "files";
  configured: boolean;
  oauth: boolean;
  connected: boolean;
  accountLabel?: string;
  syncStatus?: "idle" | "queued" | "syncing" | "error";
  lastSyncAt?: string | null;
};

type SettingsResponse = {
  settings: {
    assistantName: string;
    dailySyncEnabled: boolean;
  };
};

type ConnectorsResponse = {
  connectors: ConnectorStatus[];
};

type SourceSyncResponse = {
  ingestedMemories?: number;
  uploadedFiles?: string[];
  errors?: Array<{ provider: string; message: string }>;
};

export function ClientSettingsPanel({
  assistantName,
  onAssistantNameChange,
  onClose
}: {
  assistantName: string;
  onAssistantNameChange: (name: string) => void;
  onClose: () => void;
}) {
  const [draftName, setDraftName] = useState(assistantName);
  const [dailySyncEnabled, setDailySyncEnabled] = useState(true);
  const [connectors, setConnectors] = useState<ConnectorStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const connectedCount = useMemo(() => connectors.filter((connector) => connector.connected).length, [connectors]);

  useEffect(() => {
    let alive = true;
    async function load() {
      setLoading(true);
      try {
        const [settingsResponse, connectorsResponse] = await Promise.all([
          fetch("/api/client/settings", { cache: "no-store" }),
          fetch("/api/client/connectors", { cache: "no-store" })
        ]);
        if (!settingsResponse.ok || !connectorsResponse.ok) {
          throw new Error("Could not load client settings.");
        }
        const settingsJson = (await settingsResponse.json()) as SettingsResponse;
        const connectorsJson = (await connectorsResponse.json()) as ConnectorsResponse;
        if (!alive) {
          return;
        }
        setDraftName(settingsJson.settings.assistantName);
        setDailySyncEnabled(settingsJson.settings.dailySyncEnabled);
        setConnectors(connectorsJson.connectors);
      } catch (error) {
        if (alive) {
          setMessage(error instanceof Error ? error.message : "Could not load settings.");
        }
      } finally {
        if (alive) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      alive = false;
    };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/client/settings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ assistantName: draftName, dailySyncEnabled })
      });
      if (!response.ok) {
        throw new Error("Settings could not be saved.");
      }
      const json = (await response.json()) as SettingsResponse;
      setDraftName(json.settings.assistantName);
      setDailySyncEnabled(json.settings.dailySyncEnabled);
      onAssistantNameChange(json.settings.assistantName);
      setMessage("Settings saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Settings could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function syncSource(connectorId?: string) {
    setSyncingId(connectorId ?? "all");
    setMessage("");
    try {
      const response = await fetch(connectorId ? `/api/client/connectors/${connectorId}/sync` : "/api/client/source-sync", {
        method: "POST"
      });
      const syncJson = (await response.json().catch(() => null)) as SourceSyncResponse | { error?: string } | null;
      if (!response.ok) {
        throw new Error("error" in (syncJson ?? {}) ? (syncJson as { error?: string }).error ?? "Source sync failed." : "Source sync failed.");
      }
      const syncResult = syncJson && "ingestedMemories" in syncJson ? syncJson : null;
      const connectorsResponse = await fetch("/api/client/connectors", { cache: "no-store" });
      if (connectorsResponse.ok) {
        const json = (await connectorsResponse.json()) as ConnectorsResponse;
        setConnectors(json.connectors);
      }
      if (syncResult?.errors?.length) {
        setMessage(syncResult.errors.map((error) => `${error.provider}: ${error.message}`).join(" "));
      } else {
        const count = syncResult?.ingestedMemories ?? 0;
        setMessage(connectorId ? `Source sync complete. ${count} new memories sent for indexing.` : `Sync complete. ${count} new memories sent for indexing.`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Source sync failed.");
    } finally {
      setSyncingId(null);
    }
  }

  return (
    <div className="client-settings-backdrop" role="presentation">
      <section aria-label="Client settings" className="client-settings-panel">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-mist">
              <Settings className="h-4 w-4 text-amber" />
              Second Brain settings
            </div>
            <div className="mt-1 text-xs text-muted">Name the assistant and connect live sources for daily memory updates.</div>
          </div>
          <button
            aria-label="Close settings"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-muted hover:border-amber/50 hover:text-mist"
            onClick={onClose}
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="thin-scrollbar min-h-0 flex-1 overflow-auto p-5">
          <form className="rounded-md border border-line bg-black/25 p-4" onSubmit={save}>
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-[0.08em] text-muted">Assistant name</span>
              <input
                className="mt-2 h-11 w-full rounded-md border border-line bg-black/35 px-3 text-sm text-mist outline-none focus:border-amber/60"
                maxLength={48}
                onChange={(event) => setDraftName(event.target.value)}
                placeholder="Tony G"
                value={draftName}
              />
            </label>
            <label className="mt-4 flex items-center justify-between gap-4 rounded-md border border-line bg-white/[0.035] p-3 text-sm">
              <span>
                <span className="block font-medium text-mist">Daily source refresh</span>
                <span className="mt-1 block text-xs text-muted">Connected sources are synced and sent into memory every morning.</span>
              </span>
              <input
                checked={dailySyncEnabled}
                className="h-5 w-5 accent-[rgb(var(--color-amber))]"
                onChange={(event) => setDailySyncEnabled(event.target.checked)}
                type="checkbox"
              />
            </label>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button className="flex h-9 items-center gap-2 rounded-md bg-amber px-3 text-xs font-semibold text-black" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save
              </button>
              <button
                className="flex h-9 items-center gap-2 rounded-md border border-line px-3 text-xs text-muted hover:text-mist disabled:opacity-50"
                disabled={connectedCount === 0 || syncingId !== null}
                onClick={() => void syncSource()}
                type="button"
              >
                {syncingId === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                Sync connected sources
              </button>
              <span className="text-xs text-muted">{connectedCount} connected</span>
            </div>
            {message ? <div className="mt-3 rounded border border-line bg-white/[0.035] px-3 py-2 text-xs text-muted">{message}</div> : null}
          </form>

          <section className="mt-5">
            <div className="mb-3 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-mist">Live sources</div>
                <div className="text-xs text-muted">Connect the tools Tong and the team use every day.</div>
              </div>
              {loading ? <Loader2 className="h-4 w-4 animate-spin text-muted" /> : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {connectors.map((connector) => (
                <SourceConnectorCard
                  key={connector.id}
                  connector={connector}
                  syncing={syncingId === connector.id}
                  onSync={() => void syncSource(connector.id)}
                />
              ))}
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}

function SourceConnectorCard({
  connector,
  syncing,
  onSync
}: {
  connector: ConnectorStatus;
  syncing: boolean;
  onSync: () => void;
}) {
  const icon = connectorIcon(connector.category, connector.id);
  return (
    <article className="rounded-md border border-line bg-black/22 p-3">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-white/[0.04] text-amber">{icon}</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="truncate text-sm font-semibold text-mist">{connector.label}</div>
            {connector.connected ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-bio" />
            ) : connector.configured ? (
              <span className="h-2 w-2 rounded-full bg-amber" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber" />
            )}
          </div>
          <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted">{connector.description}</p>
          {connector.accountLabel ? <div className="mt-2 truncate text-xs text-mist">{connector.accountLabel}</div> : null}
          {connector.lastSyncAt ? <div className="mt-1 text-[11px] text-muted">Last sync {new Date(connector.lastSyncAt).toLocaleString()}</div> : null}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="rounded border border-line px-2 py-1 text-[10px] uppercase tracking-[0.08em] text-muted">
          {connector.connected ? connector.syncStatus ?? "connected" : connector.configured ? "ready" : "setup needed"}
        </span>
        {connector.connected ? (
          <button
            className="flex h-8 items-center gap-2 rounded-md border border-line px-2.5 text-xs text-muted hover:text-mist disabled:opacity-50"
            disabled={syncing}
            onClick={onSync}
            type="button"
          >
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Sync
          </button>
        ) : connector.configured ? (
          <a
            className="flex h-8 items-center gap-2 rounded-md border border-amber/35 bg-amber/10 px-2.5 text-xs text-amber hover:bg-amber/15"
            href={`/api/client/connectors/${connector.id}/start`}
          >
            Connect
          </a>
        ) : (
          <a
            className="flex h-8 items-center gap-2 rounded-md border border-line px-2.5 text-xs text-muted hover:text-mist"
            href="mailto:krishna@themisty.com?subject=Enable%20Tony%20G%20source%20connector"
          >
            Request
          </a>
        )}
      </div>
    </article>
  );
}

function connectorIcon(category: ConnectorStatus["category"], id: string) {
  if (id === "monday") {
    return <Users className="h-4 w-4" />;
  }
  if (category === "email") {
    return <Mail className="h-4 w-4" />;
  }
  if (category === "drive") {
    return id === "google-drive" ? <HardDrive className="h-4 w-4" /> : <Cloud className="h-4 w-4" />;
  }
  if (category === "chat") {
    return id === "teams" ? <Users className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />;
  }
  return <FileText className="h-4 w-4" />;
}
