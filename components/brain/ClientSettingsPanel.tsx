"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  FileText,
  FolderOpen,
  HardDrive,
  ListChecks,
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
  connectedCount: number;
  accountLabel?: string;
  syncStatus?: "idle" | "queued" | "syncing" | "error";
  lastSyncAt?: string | null;
  selectionMode?: "all" | "selected";
  selectedResourceCount?: number;
  accounts: ConnectorAccountStatus[];
};

type ConnectorAccountStatus = {
  id: string;
  provider: string;
  accountLabel: string;
  status: "connected" | "pending" | "error";
  syncStatus: "idle" | "queued" | "syncing" | "error";
  connectedAt: string;
  lastSyncAt?: string | null;
  selectionMode: "all" | "selected";
  selectedResourceCount: number;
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

type ConnectorResource = {
  id: string;
  label: string;
  type: "all" | "folder" | "label" | "channel" | "team" | "board" | "file";
  description?: string;
  parentId?: string;
  count?: number;
};

type ResourcesResponse = {
  resources: ConnectorResource[];
  selection: {
    mode: "all" | "selected";
    resourceIds: string[];
  };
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
  const [sourceNotices, setSourceNotices] = useState<Record<string, { tone: "success" | "error" | "info"; text: string }>>({});
  const [resourcePicker, setResourcePicker] = useState<{
    connector: ConnectorStatus;
    account?: ConnectorAccountStatus;
    resources: ConnectorResource[];
    mode: "all" | "selected";
    selectedIds: string[];
    loading: boolean;
    saving: boolean;
    error?: string;
  } | null>(null);

  const connectedCount = useMemo(() => connectors.reduce((sum, connector) => sum + (connector.accounts?.length ?? 0), 0), [connectors]);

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

  async function syncSource(connectorId?: string, accountId?: string) {
    const activeSyncKey = syncKey(connectorId, accountId);
    const activeNoticeKey = connectorId ? noticeKey(connectorId, accountId) : null;
    setSyncingId(activeSyncKey);
    setMessage("");
    if (activeNoticeKey) {
      setSourceNotices((current) => ({ ...current, [activeNoticeKey]: { tone: "info", text: "Sync started. Tony G is reading this source now." } }));
    }
    try {
      const syncUrl =
        connectorId && accountId
          ? `/api/client/connectors/${connectorId}/sync?connectionId=${encodeURIComponent(accountId)}`
          : connectorId
            ? `/api/client/connectors/${connectorId}/sync`
            : "/api/client/source-sync";
      const response = await fetch(syncUrl, {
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
        const errorText = syncResult.errors.map((error) => `${error.provider}: ${error.message}`).join(" ");
        setMessage(errorText);
        const targetNoticeKey = activeNoticeKey ?? syncResult.errors[0]?.provider;
        if (targetNoticeKey) {
          setSourceNotices((current) => ({ ...current, [targetNoticeKey]: { tone: "error", text: errorText } }));
        }
      } else {
        const count = syncResult?.ingestedMemories ?? 0;
        const successText = connectorId ? `Sync complete. ${count} new memories sent for indexing.` : `Sync complete. ${count} new memories sent for indexing.`;
        setMessage(successText);
        if (activeNoticeKey) {
          setSourceNotices((current) => ({ ...current, [activeNoticeKey]: { tone: "success", text: successText } }));
        }
      }
    } catch (error) {
      const errorText = error instanceof Error ? error.message : "Source sync failed.";
      setMessage(errorText);
      if (activeNoticeKey) {
        setSourceNotices((current) => ({ ...current, [activeNoticeKey]: { tone: "error", text: errorText } }));
      }
    } finally {
      setSyncingId(null);
    }
  }

  async function openResourcePicker(connector: ConnectorStatus, account?: ConnectorAccountStatus) {
    const selectedAccount = account ?? connector.accounts?.[0];
    if (!selectedAccount) {
      return;
    }
    setMessage("");
    setResourcePicker({
      connector,
      account: selectedAccount,
      resources: [],
      mode: selectedAccount.selectionMode ?? "all",
      selectedIds: [],
      loading: true,
      saving: false
    });
    try {
      const response = await fetch(`/api/client/connectors/${connector.id}/resources?connectionId=${encodeURIComponent(selectedAccount.id)}`, { cache: "no-store" });
      const json = (await response.json().catch(() => null)) as Partial<ResourcesResponse> & { error?: string } | null;
      const resources = json?.resources;
      const selection = json?.selection;
      if (!response.ok || !json || json.error || !Array.isArray(resources) || !selection) {
        throw new Error((json as { error?: string } | null)?.error ?? "Could not load source resources.");
      }
      setResourcePicker({
        connector,
        account: selectedAccount,
        resources,
        mode: selection.mode,
        selectedIds: selection.resourceIds,
        loading: false,
        saving: false
      });
      setSourceNotices((current) => ({
        ...current,
        [noticeKey(connector.id, selectedAccount.id)]: {
          tone: "success",
          text: `${resources.filter((resource) => resource.type !== "all").length.toLocaleString()} selectable sources loaded.`
        }
      }));
    } catch (error) {
      const errorText = error instanceof Error ? error.message : "Could not load source resources.";
      setResourcePicker((current) => (current ? { ...current, loading: false, error: errorText } : current));
      setSourceNotices((current) => ({ ...current, [noticeKey(connector.id, selectedAccount.id)]: { tone: "error", text: errorText } }));
      setMessage(errorText);
    }
  }

  async function saveResourceSelection() {
    if (!resourcePicker) {
      return;
    }
    setResourcePicker({ ...resourcePicker, saving: true });
    setMessage("");
    try {
      const selectedResources = resourcePicker.resources.filter((resource) => resourcePicker.selectedIds.includes(resource.id));
      const response = await fetch(
        `/api/client/connectors/${resourcePicker.connector.id}/selection${
          resourcePicker.account ? `?connectionId=${encodeURIComponent(resourcePicker.account.id)}` : ""
        }`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            mode: resourcePicker.mode,
            resourceIds: resourcePicker.mode === "selected" ? resourcePicker.selectedIds : [],
            resourceSnapshot: resourcePicker.mode === "selected" ? selectedResources : []
          })
        }
      );
      const json = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        throw new Error(json?.error ?? "Could not save source selection.");
      }
      const connectorsResponse = await fetch("/api/client/connectors", { cache: "no-store" });
      if (connectorsResponse.ok) {
        const connectorsJson = (await connectorsResponse.json()) as ConnectorsResponse;
        setConnectors(connectorsJson.connectors);
      }
      setResourcePicker(null);
      setMessage("Source selection saved.");
      setSourceNotices((current) => ({
        ...current,
        [noticeKey(resourcePicker.connector.id, resourcePicker.account?.id)]: { tone: "success", text: "Source selection saved. Sync this source when ready." }
      }));
    } catch (error) {
      const errorText = error instanceof Error ? error.message : "Could not save source selection.";
      setResourcePicker((current) => (current ? { ...current, saving: false, error: errorText } : current));
      setSourceNotices((current) => ({ ...current, [noticeKey(resourcePicker.connector.id, resourcePicker.account?.id)]: { tone: "error", text: errorText } }));
      setMessage(errorText);
    }
  }

  function toggleResource(resourceId: string) {
    setResourcePicker((current) => {
      if (!current) {
        return current;
      }
      const selected = current.selectedIds.includes(resourceId)
        ? current.selectedIds.filter((candidate) => candidate !== resourceId)
        : [...current.selectedIds, resourceId];
      return { ...current, mode: "selected", selectedIds: selected.filter((candidate) => candidate !== "all") };
    });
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
                  notices={sourceNotices}
                  syncingId={syncingId}
                  onChooseSources={(account) => void openResourcePicker(connector, account)}
                  onSync={(account) => void syncSource(connector.id, account?.id)}
                />
              ))}
            </div>
          </section>

          {resourcePicker ? (
            <section className="mt-5 rounded-md border border-amber/25 bg-amber/[0.045] p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-mist">
                    {resourcePicker.connector.label}
                    {resourcePicker.account ? `: ${resourcePicker.account.accountLabel}` : ""} sources
                  </div>
                  <div className="mt-1 text-xs text-muted">Choose what this account is allowed to import into memory.</div>
                </div>
                <button className="text-xs text-muted hover:text-mist" onClick={() => setResourcePicker(null)} type="button">
                  Close
                </button>
              </div>

              {resourcePicker.error ? (
                <div className="mt-4 rounded-md border border-red-500/35 bg-red-500/10 p-3 text-xs leading-5 text-red-100">
                  {resourcePicker.error}
                </div>
              ) : null}

              {resourcePicker.loading ? (
                <div className="mt-4 flex items-center gap-2 rounded-md border border-line bg-black/25 p-3 text-xs text-muted">
                  <Loader2 className="h-4 w-4 animate-spin text-amber" />
                  Loading available sources...
                </div>
              ) : (
                <>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    <button
                      className={[
                        "rounded-md border px-3 py-2 text-left text-xs",
                        resourcePicker.mode === "all" ? "border-amber/55 bg-amber/15 text-mist" : "border-line bg-black/20 text-muted hover:text-mist"
                      ].join(" ")}
                      onClick={() => setResourcePicker({ ...resourcePicker, mode: "all", selectedIds: [] })}
                      type="button"
                    >
                      <span className="block font-semibold">All current and future sources</span>
                      <span className="mt-1 block">Best for a complete daily assistant.</span>
                    </button>
                    <button
                      className={[
                        "rounded-md border px-3 py-2 text-left text-xs",
                        resourcePicker.mode === "selected" ? "border-amber/55 bg-amber/15 text-mist" : "border-line bg-black/20 text-muted hover:text-mist"
                      ].join(" ")}
                      onClick={() => setResourcePicker({ ...resourcePicker, mode: "selected" })}
                      type="button"
                    >
                      <span className="block font-semibold">Selected folders, labels, or channels</span>
                      <span className="mt-1 block">Use this for tighter control.</span>
                    </button>
                  </div>

                  <div className="thin-scrollbar mt-4 max-h-64 space-y-2 overflow-auto pr-1">
                    {resourcePicker.resources
                      .filter((resource) => resource.type !== "all")
                      .map((resource) => {
                        const checked = resourcePicker.selectedIds.includes(resource.id);
                        return (
                          <label
                            key={resource.id}
                            className={[
                              "flex cursor-pointer items-start gap-3 rounded-md border p-3 text-xs",
                              checked
                                ? "border-cyan/45 bg-cyan/[0.07] text-mist"
                                : "border-line bg-black/18 text-muted hover:border-white/20 hover:text-mist"
                            ].join(" ")}
                          >
                            <input
                              checked={checked}
                              className="mt-0.5 h-4 w-4 accent-[rgb(var(--color-amber))]"
                              disabled={resourcePicker.mode !== "selected"}
                              onChange={() => toggleResource(resource.id)}
                              type="checkbox"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-2 font-medium">
                                <FolderOpen className="h-3.5 w-3.5 text-amber" />
                                <span className="truncate">{resource.label}</span>
                                {typeof resource.count === "number" ? <span className="ml-auto text-muted">{resource.count.toLocaleString()}</span> : null}
                              </span>
                              {resource.description ? <span className="mt-1 block text-muted">{resource.description}</span> : null}
                            </span>
                          </label>
                        );
                      })}
                    {!resourcePicker.resources.some((resource) => resource.type !== "all") ? (
                      <div className="rounded-md border border-line bg-black/20 p-3 text-xs text-muted">No selectable resources were returned by this provider.</div>
                    ) : null}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      className="flex h-9 items-center gap-2 rounded-md bg-amber px-3 text-xs font-semibold text-black disabled:opacity-60"
                      disabled={resourcePicker.saving || (resourcePicker.mode === "selected" && resourcePicker.selectedIds.length === 0)}
                      onClick={() => void saveResourceSelection()}
                      type="button"
                    >
                      {resourcePicker.saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      Save source selection
                    </button>
                    <span className="text-xs text-muted">
                      {resourcePicker.mode === "selected" ? `${resourcePicker.selectedIds.length} selected` : "All sources will sync"}
                    </span>
                  </div>
                </>
              )}
            </section>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function SourceConnectorCard({
  connector,
  notices,
  syncingId,
  onChooseSources,
  onSync
}: {
  connector: ConnectorStatus;
  notices: Record<string, { tone: "success" | "error" | "info"; text: string }>;
  syncingId: string | null;
  onChooseSources: (account: ConnectorAccountStatus) => void;
  onSync: (account?: ConnectorAccountStatus) => void;
}) {
  const icon = connectorIcon(connector.category, connector.id);
  const accounts = connector.accounts ?? [];
  const providerNotice = notices[connector.id];
  const providerSyncing = syncingId === syncKey(connector.id);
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
          {accounts.length ? <div className="mt-2 truncate text-xs text-mist">{accounts.length === 1 ? accounts[0].accountLabel : `${accounts.length} accounts connected`}</div> : null}
          {connector.connected && accounts.length === 1 ? (
            <div className="mt-2 text-[11px] text-muted">
              {accounts[0].selectionMode === "selected" ? `${accounts[0].selectedResourceCount ?? 0} selected sources` : "All sources selected"}
            </div>
          ) : null}
          {connector.lastSyncAt ? <div className="mt-1 text-[11px] text-muted">Last sync {new Date(connector.lastSyncAt).toLocaleString()}</div> : null}
        </div>
      </div>
      {accounts.length ? (
        <div className="mt-3 space-y-2">
          {accounts.map((account) => {
            const accountNotice = notices[noticeKey(connector.id, account.id)];
            const accountSyncing = syncingId === syncKey(connector.id, account.id);
            return (
              <div key={account.id} className="rounded-md border border-line bg-white/[0.025] p-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-mist">{account.accountLabel}</div>
                    <div className="mt-1 text-[11px] text-muted">
                      {account.selectionMode === "selected" ? `${account.selectedResourceCount} selected sources` : "All sources selected"}
                      {account.lastSyncAt ? ` · Last sync ${new Date(account.lastSyncAt).toLocaleString()}` : ""}
                    </div>
                  </div>
                  <span className="rounded border border-line px-2 py-1 text-[10px] uppercase tracking-[0.08em] text-muted">{account.syncStatus}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {connector.id !== "files" ? (
                    <button
                      className="flex h-8 items-center gap-2 rounded-md border border-line px-2.5 text-xs text-muted hover:text-mist"
                      onClick={() => onChooseSources(account)}
                      type="button"
                    >
                      <ListChecks className="h-3.5 w-3.5" />
                      Sources
                    </button>
                  ) : null}
                  <button
                    className="flex h-8 items-center gap-2 rounded-md border border-line px-2.5 text-xs text-muted hover:text-mist disabled:opacity-50"
                    disabled={accountSyncing}
                    onClick={() => onSync(account)}
                    type="button"
                  >
                    {accountSyncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    Sync
                  </button>
                </div>
                {accountNotice ? <ConnectorNotice notice={accountNotice} /> : null}
              </div>
            );
          })}
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="rounded border border-line px-2 py-1 text-[10px] uppercase tracking-[0.08em] text-muted">
          {connector.connected ? connector.syncStatus ?? "connected" : connector.configured ? "ready" : "setup needed"}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {connector.connected && accounts.length > 1 ? (
            <button
              className="flex h-8 items-center gap-2 rounded-md border border-line px-2.5 text-xs text-muted hover:text-mist disabled:opacity-50"
              disabled={providerSyncing}
              onClick={() => onSync()}
              type="button"
            >
              {providerSyncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Sync all
            </button>
          ) : null}
          {connector.configured ? (
            <a
              className="flex h-8 items-center gap-2 rounded-md border border-amber/35 bg-amber/10 px-2.5 text-xs text-amber hover:bg-amber/15"
              href={`/api/client/connectors/${connector.id}/start`}
            >
              {connector.connected ? "Add account" : "Connect"}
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
      </div>
      {providerNotice ? <ConnectorNotice notice={providerNotice} /> : null}
    </article>
  );
}

function ConnectorNotice({ notice }: { notice: { tone: "success" | "error" | "info"; text: string } }) {
  return (
    <div
      className={[
        "mt-3 rounded-md border px-2.5 py-2 text-[11px] leading-5",
        notice.tone === "error"
          ? "border-red-500/35 bg-red-500/10 text-red-100"
          : notice.tone === "success"
            ? "border-bio/35 bg-bio/10 text-bio"
            : "border-amber/35 bg-amber/10 text-amber"
      ].join(" ")}
    >
      {notice.text}
    </div>
  );
}

function noticeKey(connectorId: string, accountId?: string) {
  return accountId ? `${connectorId}:${accountId}` : connectorId;
}

function syncKey(connectorId?: string, accountId?: string) {
  if (!connectorId) {
    return "all";
  }
  return accountId ? `${connectorId}:${accountId}` : connectorId;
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
