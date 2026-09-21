"use client";

import { FormEvent, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Cloud,
  Clock,
  CreditCard,
  FileText,
  FolderOpen,
  HardDrive,
  KeyRound,
  ListChecks,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  Save,
  Search,
  Settings,
  Sparkles,
  Trash2,
  UploadCloud,
  Users,
  X,
  Zap,
  LockKeyhole
} from "lucide-react";

const CLIENT_NAME = process.env.NEXT_PUBLIC_BRAINHQ_CLIENT_NAME || "Client";
const DEFAULT_ASSISTANT_NAME = process.env.NEXT_PUBLIC_BRAINHQ_ASSISTANT_NAME || "BrainHQ";
const DIRECT_UPLOAD_THRESHOLD_BYTES = 3.5 * 1024 * 1024;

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
    syncCadence?: "hourly" | "daily" | "weekly" | "manual";
    selfLearningEnabled: boolean;
    forcedLearningEnabled: boolean;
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

type GmailImportScope = {
  mode: "recent" | "range" | "all";
  startDate?: string;
  endDate?: string;
  keepSynced: boolean;
};

type GmailImportEstimate = {
  messageCount: number;
  estimatedBytes: number;
  scope: GmailImportScope;
  note: string;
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

type ClientStoragePlan = {
  planId: string;
  name: string;
  quotaBytes: number;
  monthlyPriceCents: number;
  currency: "usd";
  current: boolean;
};

type ClientBillingStatus = {
  clientId: string;
  clientName: string;
  assistantName: string;
  planId: string;
  planName: string;
  monthlyPriceCents: number;
  currency: "usd";
  storageQuotaBytes: number;
  usedBytes: number;
  availableBytes: number;
  usagePercent: number;
  setupPaid: boolean;
  renewalLabel: string;
  upgradePlans: ClientStoragePlan[];
};

type ClientTrainingJob = {
  jobId: string;
  status: string;
  clientName: string;
  packageName: string;
  totalBytes: number;
  fileCount: number;
  createdAt: string;
  estimatedCompletionAt: string;
  remainingSeconds: number;
};

type BillingResponse = {
  billing: ClientBillingStatus;
};

type UploadsResponse = {
  jobs: ClientTrainingJob[];
};

type SignedUploadFile = {
  name: string;
  size: number;
  type: string;
  path: string;
  signedUrl: string;
};

type SignedUploadSession = {
  jobId: string;
  uploadDirectory: string;
  files: SignedUploadFile[];
};

type SignedUploadResponse = {
  session?: SignedUploadSession;
  error?: string;
};

type CompleteUploadResponse = {
  job?: ClientTrainingJob;
  storage?: ClientBillingStatus;
  error?: string;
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
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [draftName, setDraftName] = useState(assistantName);
  const [dailySyncEnabled, setDailySyncEnabled] = useState(true);
  const [syncCadence, setSyncCadence] = useState<"hourly" | "daily" | "weekly" | "manual">("daily");
  const [selfLearningEnabled, setSelfLearningEnabled] = useState(false);
  const [forcedLearningEnabled, setForcedLearningEnabled] = useState(true);
  const [forcedMemory, setForcedMemory] = useState("");
  const [savingMemory, setSavingMemory] = useState(false);
  const [connectors, setConnectors] = useState<ConnectorStatus[]>([]);
  const [billing, setBilling] = useState<ClientBillingStatus | null>(null);
  const [trainingJobs, setTrainingJobs] = useState<ClientTrainingJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [upgradePendingPlan, setUpgradePendingPlan] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [uploadMessage, setUploadMessage] = useState("");
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadNotes, setUploadNotes] = useState("");
  const [sourceNotices, setSourceNotices] = useState<Record<string, { tone: "success" | "error" | "info"; text: string }>>({});
  const [resourceFilter, setResourceFilter] = useState("");
  const [resourcePicker, setResourcePicker] = useState<{
    connector: ConnectorStatus;
    account?: ConnectorAccountStatus;
    resources: ConnectorResource[];
    mode: "all" | "selected";
    selectedIds: string[];
    loading: boolean;
    saving: boolean;
    error?: string;
    gmailScope?: GmailImportScope;
    gmailEstimate?: GmailImportEstimate;
    estimatingGmail?: boolean;
  } | null>(null);

  const connectedCount = useMemo(() => connectors.reduce((sum, connector) => sum + (connector.accounts?.length ?? 0), 0), [connectors]);
  const uploadBytes = useMemo(() => uploadFiles.reduce((sum, file) => sum + file.size, 0), [uploadFiles]);
  const assistantLabel = draftName.trim() || DEFAULT_ASSISTANT_NAME;
  const isPaidUser = useMemo(() => Boolean(billing && billing.planId !== "free" && billing.setupPaid), [billing]);
  const selectedCadence = useMemo(() => syncCadence || (isPaidUser ? "daily" : "manual"), [syncCadence, isPaidUser]);
  const selectableResources = useMemo(() => resourcePicker?.resources.filter((resource) => resource.type !== "all") ?? [], [resourcePicker]);
  const visibleResources = useMemo(() => {
    const query = resourceFilter.trim().toLowerCase();
    if (!query) {
      return selectableResources;
    }
    return selectableResources.filter((resource) =>
      [resource.label, resource.description, resource.type].filter(Boolean).some((value) => String(value).toLowerCase().includes(query))
    );
  }, [resourceFilter, selectableResources]);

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
        setSyncCadence(settingsJson.settings.syncCadence ?? (settingsJson.settings.dailySyncEnabled ? "daily" : "manual"));
        setSelfLearningEnabled(settingsJson.settings.selfLearningEnabled);
        setForcedLearningEnabled(settingsJson.settings.forcedLearningEnabled);
        setConnectors(connectorsJson.connectors);
        void refreshBillingAndJobs();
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

  async function refreshBillingAndJobs() {
    try {
      const [billingResponse, uploadsResponse] = await Promise.all([
        fetch("/api/client/billing", { cache: "no-store" }),
        fetch("/api/client/uploads?process=1", { cache: "no-store" })
      ]);
      if (billingResponse.ok) {
        const json = (await billingResponse.json()) as BillingResponse;
        setBilling(json.billing);
      }
      if (uploadsResponse.ok) {
        const json = (await uploadsResponse.json()) as UploadsResponse;
        setTrainingJobs(json.jobs);
      }
    } catch {
      // The settings panel still works when the storage service is temporarily unavailable.
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/client/settings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          assistantName: draftName,
          dailySyncEnabled: selectedCadence !== "manual",
          syncCadence: selectedCadence,
          selfLearningEnabled,
          forcedLearningEnabled
        })
      });
      if (!response.ok) {
        throw new Error("Settings could not be saved.");
      }
      const json = (await response.json()) as SettingsResponse;
      setDraftName(json.settings.assistantName);
      setDailySyncEnabled(json.settings.dailySyncEnabled);
      setSyncCadence(json.settings.syncCadence ?? (json.settings.dailySyncEnabled ? "daily" : "manual"));
      setSelfLearningEnabled(json.settings.selfLearningEnabled);
      setForcedLearningEnabled(json.settings.forcedLearningEnabled);
      onAssistantNameChange(json.settings.assistantName);
      setMessage("Settings saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Settings could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function saveForcedMemory() {
    if (!forcedMemory.trim()) {
      setMessage("Write what you want your brain to remember first.");
      return;
    }
    setSavingMemory(true);
    setMessage("");
    try {
      const response = await fetch("/api/client/memories", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content: forcedMemory })
      });
      const json = (await response.json().catch(() => null)) as { error?: string; learning?: { content?: string } } | null;
      if (!response.ok || json?.error) {
        throw new Error(json?.error ?? "Could not save that memory.");
      }
      setForcedMemory("");
      setMessage("Saved to long-term memory. Your brain will use it in future conversations.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save that memory.");
    } finally {
      setSavingMemory(false);
    }
  }

  async function syncSource(connectorId?: string, accountId?: string) {
    const activeSyncKey = syncKey(connectorId, accountId);
    const activeNoticeKey = connectorId ? noticeKey(connectorId, accountId) : null;
    setSyncingId(activeSyncKey);
    setMessage("");
    if (activeNoticeKey) {
      setSourceNotices((current) => ({ ...current, [activeNoticeKey]: { tone: "info", text: `Sync started. ${assistantLabel} is reading this source now.` } }));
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
    setResourceFilter("");
    setResourcePicker({
      connector,
      account: selectedAccount,
      resources: [],
      mode: selectedAccount.selectionMode ?? "all",
      selectedIds: [],
      loading: true,
      saving: false,
      ...(connector.id === "gmail" ? { gmailScope: { mode: "recent" as const, keepSynced: true } } : {})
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
            resourceSnapshot: resourcePicker.mode === "selected" ? selectedResources : [],
          ...(resourcePicker.connector.id === "gmail" ? { gmailScope: resourcePicker.gmailScope } : {})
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

  async function estimateGmailSelection() {
    if (!resourcePicker?.account || resourcePicker.connector.id !== "gmail" || !resourcePicker.gmailScope) return;
    setResourcePicker({ ...resourcePicker, estimatingGmail: true });
    try {
      const response = await fetch("/api/client/connectors/gmail/estimate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ connectionId: resourcePicker.account.id, scope: resourcePicker.gmailScope })
      });
      const json = (await response.json().catch(() => null)) as { estimate?: GmailImportEstimate; error?: string } | null;
      if (!response.ok || !json?.estimate) throw new Error(json?.error ?? "Could not estimate Gmail storage.");
      setResourcePicker((current) => current ? { ...current, gmailEstimate: json.estimate, estimatingGmail: false } : current);
    } catch (error) {
      const text = error instanceof Error ? error.message : "Could not estimate Gmail storage.";
      setResourcePicker((current) => current ? { ...current, estimatingGmail: false, error: text } : current);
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

  function selectVisibleResources() {
    setResourcePicker((current) => {
      if (!current) {
        return current;
      }
      const selected = new Set(current.selectedIds.filter((candidate) => candidate !== "all"));
      for (const resource of visibleResources) {
        selected.add(resource.id);
      }
      return { ...current, mode: "selected", selectedIds: Array.from(selected) };
    });
  }

  function clearSelectedResources() {
    setResourcePicker((current) => (current ? { ...current, mode: "selected", selectedIds: [] } : current));
  }

  function mergeUploadFiles(files: File[]) {
    setUploadMessage("");
    setUploadFiles((current) => {
      const existing = new Set(current.map((file) => `${file.name}:${file.size}:${file.lastModified}`));
      return [...current, ...files.filter((file) => file.size > 0 && !existing.has(`${file.name}:${file.size}:${file.lastModified}`))];
    });
  }

  async function submitUpload() {
    if (uploadFiles.length === 0) {
      setUploadMessage("Choose at least one file to send for training.");
      return;
    }
    setUploading(true);
    setUploadMessage("");
    try {
      try {
        setUploadMessage("Preparing secure storage upload...");
        const signResponse = await fetch("/api/client/uploads/sign", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            files: uploadFiles.map((file) => ({
              name: file.name,
              size: file.size,
              type: file.type || "application/octet-stream",
              lastModified: file.lastModified
            }))
          })
        });
        const signedJson = (await signResponse.json().catch(() => null)) as SignedUploadResponse | null;
        if (!signResponse.ok || !signedJson?.session) {
          throw new Error(signedJson?.error ?? "Could not prepare secure storage upload.");
        }

        const signedFiles = signedJson.session.files;
        if (signedFiles.length !== uploadFiles.length) {
          throw new Error("Storage prepared a different number of files than selected.");
        }

        for (let index = 0; index < uploadFiles.length; index += 1) {
          const file = uploadFiles[index];
          const signedFile = signedFiles[index];
          setUploadMessage(`Uploading ${index + 1} of ${uploadFiles.length}: ${file.name}`);
          await uploadFileToSignedStorage(file, signedFile);
        }

        setUploadMessage("Queueing uploaded files for memory training...");
        const completeResponse = await fetch("/api/client/uploads/complete", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            jobId: signedJson.session.jobId,
            notes: uploadNotes.trim(),
            files: signedFiles.map((file) => ({
              name: file.name,
              size: file.size,
              type: file.type,
              path: file.path
            }))
          })
        });
        const json = (await completeResponse.json().catch(() => null)) as CompleteUploadResponse | null;
        if (!completeResponse.ok || !json?.job) {
          throw new Error(json?.error ?? "Could not queue this training upload.");
        }
        const queuedJob = json.job;
        setUploadFiles([]);
        setUploadNotes("");
        setBilling(json.storage ?? null);
        setTrainingJobs((current) => [queuedJob, ...current.filter((job) => job.jobId !== queuedJob.jobId)]);
        setUploadMessage(`Training queued. Estimated completion: ${new Date(queuedJob.estimatedCompletionAt).toLocaleString()}.`);
      } catch (directError) {
        // If direct upload fails due to CORS or network errors, attempt server-side proxy upload
        setUploadMessage("Direct upload was blocked (CORS / network). Falling back to server upload...");
        const formData = new FormData();
        uploadFiles.forEach((file) => formData.append("files", file));
        if (uploadNotes.trim()) {
          formData.append("notes", uploadNotes.trim());
        }
        const serverUploadResponse = await fetch("/api/client/uploads", {
          method: "POST",
          body: formData
        });
        const serverJson = (await serverUploadResponse.json().catch(() => null)) as CompleteUploadResponse | null;
        if (!serverUploadResponse.ok || !serverJson?.job) {
          throw new Error(serverJson?.error ?? (directError instanceof Error ? directError.message : "Could not complete training upload."));
        }
        const queuedJob = serverJson.job;
        setUploadFiles([]);
        setUploadNotes("");
        setBilling(serverJson.storage ?? null);
        setTrainingJobs((current) => [queuedJob, ...current.filter((job) => job.jobId !== queuedJob.jobId)]);
        setUploadMessage(`Training queued. Estimated completion: ${new Date(queuedJob.estimatedCompletionAt).toLocaleString()}.`);
      }
    } catch (error) {
      setUploadMessage(error instanceof Error ? error.message : "Could not queue this training upload.");
    } finally {
      setUploading(false);
    }
  }

  // async function uploadFileToSignedStorage(file: File, signedFile: SignedUploadFile) {
  //   const uploadBody = new FormData();
  //   uploadBody.append("cacheControl", "3600");
  //   uploadBody.append("", file, file.name);
  //   const response = await fetch(signedFile.signedUrl, {
  //     method: "PUT",
  //     body: uploadBody
  //   });
  //   if (!response.ok) {
  //     const message = await response.text().catch(() => "");
  //     throw new Error(`Storage upload failed for ${file.name}: ${response.status} ${message.slice(0, 180)}`);
  //   }
  // }


  async function uploadFileToSignedStorage(
  file: File,
  signedFile: SignedUploadFile
) {
  const response = await fetch(signedFile.signedUrl, {
    method: "PUT",
    headers: {
      "Content-Type":
        signedFile.type || file.type || "application/octet-stream"
    },
    body: file
  });

  if (!response.ok) {
    const message = await response.text().catch(() => "");

    throw new Error(
      `Storage upload failed for ${file.name}: ` +
        `${response.status} ${message.slice(0, 180)}`
    );
  }
}
  async function requestStoragePlan(planId: string) {
    setUpgradePendingPlan(planId);
    setUploadMessage("");
    try {
      const response = await fetch("/api/client/billing/upgrade", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId })
      });
      const json = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok || json?.error) {
        throw new Error(json?.error ?? "Could not request the storage plan.");
      }
      setUploadMessage("Upgrade request sent. BrainHQ will send your checkout link before changing storage.");
    } catch (error) {
      setUploadMessage(error instanceof Error ? error.message : "Could not request the storage plan.");
    } finally {
      setUpgradePendingPlan(null);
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
                placeholder={DEFAULT_ASSISTANT_NAME}
                value={draftName}
              />
            </label>
            <div className="mt-4 rounded-md border border-line bg-white/[0.035] p-3 text-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="block font-medium text-mist">Source refresh cadence</span>
                  <span className="mt-1 block text-xs text-muted">
                    Automated background refresh schedules (hourly, daily, weekly) are available exclusively to paid users. Free brains use manual refresh ($1.2/GB/day).
                  </span>
                </div>
              </div>

              <div className="mt-3">
                <select
                  className="h-10 w-full rounded-md border border-line bg-black px-3 text-xs text-mist outline-none focus:border-amber/60 disabled:opacity-50"
                  onChange={(event) => {
                    const value = event.target.value as "hourly" | "daily" | "weekly" | "manual";
                    if (!isPaidUser && value !== "manual") {
                      return;
                    }
                    setSyncCadence(value);
                  }}
                  value={selectedCadence}
                >
                  <option disabled={!isPaidUser} value="hourly">
                    Hourly — $0.14/GB/day {!isPaidUser ? "(Paid users only)" : ""}
                  </option>
                  <option disabled={!isPaidUser} value="daily">
                    Daily — $0.15/GB/day {!isPaidUser ? "(Paid users only)" : ""}
                  </option>
                  <option disabled={!isPaidUser} value="weekly">
                    Weekly — $1/GB/day {!isPaidUser ? "(Paid users only)" : ""}
                  </option>
                  <option value="manual">Manual only — $1.2/GB/day</option>
                </select>
              </div>

              {!isPaidUser ? (
                <div className="cronPaidBanner mt-3 flex items-center gap-2 rounded-md border border-amber/30 bg-amber/[0.08] p-2.5 text-xs text-amber leading-5">
                  <LockKeyhole className="h-4 w-4 shrink-0" />
                  <span>
                    Automated refresh schedules (cron) are available exclusively for paid users. Free brains use manual refresh ($1.2/GB/day). Upgrade storage to unlock automated cron cadences.
                  </span>
                </div>
              ) : null}

              <div className="cadencePricingGrid mt-3 grid gap-2 sm:grid-cols-4">
                <div
                  className={[
                    "cadenceCard cursor-pointer rounded-md border p-2.5 text-xs transition-colors",
                    selectedCadence === "hourly" ? "cadenceCardSelected border-amber/60 bg-amber/15 text-mist" : "border-line bg-black/20 text-muted",
                    !isPaidUser ? "cadenceCardDisabled cursor-not-allowed opacity-50" : "hover:border-amber/40 hover:text-mist"
                  ].join(" ")}
                  onClick={() => {
                    if (isPaidUser) setSyncCadence("hourly");
                  }}
                  role="button"
                  tabIndex={isPaidUser ? 0 : -1}
                >
                  <div className="cadenceHeader flex items-center justify-between font-semibold">
                    <strong>Hourly</strong>
                    {selectedCadence === "hourly" ? (
                      <span className="cadenceActiveBadge rounded bg-amber/20 px-1.5 py-0.5 text-[10px] text-amber">Active</span>
                    ) : !isPaidUser ? (
                      <span className="cadencePaidBadge rounded bg-amber/10 px-1.5 py-0.5 text-[10px] text-amber/80">Paid only</span>
                    ) : null}
                  </div>
                  <p className="cadenceRate mt-1 font-bold text-amber">$0.14/GB/day</p>
                  <small className="mt-0.5 block text-[11px] text-muted leading-tight">Every hour background sync</small>
                </div>

                <div
                  className={[
                    "cadenceCard cursor-pointer rounded-md border p-2.5 text-xs transition-colors",
                    selectedCadence === "daily" ? "cadenceCardSelected border-amber/60 bg-amber/15 text-mist" : "border-line bg-black/20 text-muted",
                    !isPaidUser ? "cadenceCardDisabled cursor-not-allowed opacity-50" : "hover:border-amber/40 hover:text-mist"
                  ].join(" ")}
                  onClick={() => {
                    if (isPaidUser) setSyncCadence("daily");
                  }}
                  role="button"
                  tabIndex={isPaidUser ? 0 : -1}
                >
                  <div className="cadenceHeader flex items-center justify-between font-semibold">
                    <strong>Daily</strong>
                    {selectedCadence === "daily" ? (
                      <span className="cadenceActiveBadge rounded bg-amber/20 px-1.5 py-0.5 text-[10px] text-amber">Active</span>
                    ) : !isPaidUser ? (
                      <span className="cadencePaidBadge rounded bg-amber/10 px-1.5 py-0.5 text-[10px] text-amber/80">Paid only</span>
                    ) : null}
                  </div>
                  <p className="cadenceRate mt-1 font-bold text-amber">$0.15/GB/day</p>
                  <small className="mt-0.5 block text-[11px] text-muted leading-tight">Standard daily memory sync</small>
                </div>

                <div
                  className={[
                    "cadenceCard cursor-pointer rounded-md border p-2.5 text-xs transition-colors",
                    selectedCadence === "weekly" ? "cadenceCardSelected border-amber/60 bg-amber/15 text-mist" : "border-line bg-black/20 text-muted",
                    !isPaidUser ? "cadenceCardDisabled cursor-not-allowed opacity-50" : "hover:border-amber/40 hover:text-mist"
                  ].join(" ")}
                  onClick={() => {
                    if (isPaidUser) setSyncCadence("weekly");
                  }}
                  role="button"
                  tabIndex={isPaidUser ? 0 : -1}
                >
                  <div className="cadenceHeader flex items-center justify-between font-semibold">
                    <strong>Weekly</strong>
                    {selectedCadence === "weekly" ? (
                      <span className="cadenceActiveBadge rounded bg-amber/20 px-1.5 py-0.5 text-[10px] text-amber">Active</span>
                    ) : !isPaidUser ? (
                      <span className="cadencePaidBadge rounded bg-amber/10 px-1.5 py-0.5 text-[10px] text-amber/80">Paid only</span>
                    ) : null}
                  </div>
                  <p className="cadenceRate mt-1 font-bold text-amber">$1/GB/day</p>
                  <small className="mt-0.5 block text-[11px] text-muted leading-tight">Weekly batch updates</small>
                </div>

                <div
                  className={[
                    "cadenceCard cursor-pointer rounded-md border p-2.5 text-xs transition-colors",
                    selectedCadence === "manual" ? "cadenceCardSelected border-amber/60 bg-amber/15 text-mist" : "border-line bg-black/20 text-muted",
                    "hover:border-amber/40 hover:text-mist"
                  ].join(" ")}
                  onClick={() => setSyncCadence("manual")}
                  role="button"
                  tabIndex={0}
                >
                  <div className="cadenceHeader flex items-center justify-between font-semibold">
                    <strong>Manual only</strong>
                    {selectedCadence === "manual" ? (
                      <span className="cadenceActiveBadge rounded bg-amber/20 px-1.5 py-0.5 text-[10px] text-amber">Active</span>
                    ) : null}
                  </div>
                  <p className="cadenceRate mt-1 font-bold text-amber">$1.2/GB/day</p>
                  <small className="mt-0.5 block text-[11px] text-muted leading-tight">On-demand sync when requested</small>
                </div>
              </div>
            </div>
            <div className="mt-4 rounded-md border border-line bg-white/[0.035] p-3">
              <div className="flex items-start gap-3">
                <BrainCircuit className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-mist">Learning add-ons</div>
                  <div className="mt-1 text-xs leading-5 text-muted">Choose whether {assistantLabel} can retain helpful context. Never use this for passwords, API keys, payment details, or other secrets.</div>
                </div>
              </div>
              <label className="mt-3 flex items-center justify-between gap-4 border-t border-line pt-3 text-sm">
                <span>
                  <span className="block font-medium text-mist">Self Learning</span>
                  <span className="mt-1 block text-xs text-muted">Learns clear preferences and work context from conversation.</span>
                </span>
                <input
                  checked={selfLearningEnabled}
                  className="h-5 w-5 accent-[rgb(var(--color-amber))]"
                  onChange={(event) => setSelfLearningEnabled(event.target.checked)}
                  type="checkbox"
                />
              </label>
              <label className="mt-3 flex items-center justify-between gap-4 border-t border-line pt-3 text-sm">
                <span>
                  <span className="block font-medium text-mist">Forced Learning</span>
                  <span className="mt-1 block text-xs text-muted">Saves an explicit “remember this” instruction directly to long-term memory.</span>
                </span>
                <input
                  checked={forcedLearningEnabled}
                  className="h-5 w-5 accent-[rgb(var(--color-amber))]"
                  onChange={(event) => setForcedLearningEnabled(event.target.checked)}
                  type="checkbox"
                />
              </label>
              <div className="mt-3 border-t border-line pt-3">
                <label className="block text-xs font-medium uppercase tracking-[0.08em] text-muted" htmlFor="forced-memory">Teach {assistantLabel} directly</label>
                <textarea
                  className="mt-2 min-h-24 w-full resize-y rounded-md border border-line bg-black/35 px-3 py-2 text-sm text-mist outline-none placeholder:text-muted focus:border-amber/60 disabled:opacity-50"
                  disabled={!forcedLearningEnabled || savingMemory}
                  id="forced-memory"
                  maxLength={500}
                  onChange={(event) => setForcedMemory(event.target.value)}
                  placeholder="Remember that I prefer concise weekly project summaries."
                  value={forcedMemory}
                />
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="text-xs text-muted">You can also say “Remember that…” in chat.</span>
                  <button
                    className="flex h-9 shrink-0 items-center gap-2 rounded-md border border-amber/45 px-3 text-xs font-semibold text-amber hover:bg-amber/10 disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={!forcedLearningEnabled || savingMemory || !forcedMemory.trim()}
                    onClick={() => void saveForcedMemory()}
                    type="button"
                  >
                    {savingMemory ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Remember this
                  </button>
                </div>
              </div>
            </div>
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

          <ApiKeySection onRequestPlan={(planId) => void requestStoragePlan(planId)} />

          <StorageTrainingPanel
            billing={billing}
            jobs={trainingJobs}
            selectedBytes={uploadBytes}
            uploadFiles={uploadFiles}
            uploadMessage={uploadMessage}
            uploadNotes={uploadNotes}
            uploading={uploading}
            upgradePendingPlan={upgradePendingPlan}
            uploadInputRef={uploadInputRef}
            assistantName={assistantLabel}
            onClearFiles={() => setUploadFiles([])}
            onFiles={mergeUploadFiles}
            onNotesChange={setUploadNotes}
            onRefresh={() => void refreshBillingAndJobs()}
            onRequestPlan={(planId) => void requestStoragePlan(planId)}
            onSubmit={() => void submitUpload()}
          />

          <section className="mt-5">
            <div className="mb-3 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-mist">Live sources</div>
                <div className="text-xs text-muted">Connect the tools {CLIENT_NAME} and the team use every day.</div>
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
                  onUploadFiles={() => uploadInputRef.current?.click()}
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

                  {resourcePicker.connector.id === "gmail" && resourcePicker.gmailScope ? (
                    <div className="mt-4 rounded-md border border-amber/25 bg-black/20 p-3">
                      <div className="text-xs font-semibold text-mist">Gmail import window</div>
                      <div className="mt-1 text-xs leading-5 text-muted">Choose the first import, review the storage estimate, then keep new email syncing automatically.</div>
                      <div className="mt-3 grid gap-2 sm:grid-cols-3">
                        {([
                          ["recent", "Last 90 days"],
                          ["range", "Date range"],
                          ["all", "Whole mailbox"]
                        ] as const).map(([mode, label]) => (
                          <button
                            className={["rounded-md border px-3 py-2 text-left text-xs", resourcePicker.gmailScope?.mode === mode ? "border-amber/55 bg-amber/15 text-mist" : "border-line text-muted hover:text-mist"].join(" ")}
                            key={mode}
                            onClick={() => setResourcePicker({ ...resourcePicker, gmailScope: { ...resourcePicker.gmailScope!, mode }, gmailEstimate: undefined })}
                            type="button"
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      {resourcePicker.gmailScope.mode === "range" ? (
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <label className="text-xs text-muted">From<input className="mt-1 h-10 w-full rounded-md border border-line bg-black/25 px-3 text-sm text-mist" onChange={(event) => setResourcePicker({ ...resourcePicker, gmailScope: { ...resourcePicker.gmailScope!, startDate: event.target.value }, gmailEstimate: undefined })} type="date" value={resourcePicker.gmailScope.startDate ?? ""} /></label>
                          <label className="text-xs text-muted">Until<input className="mt-1 h-10 w-full rounded-md border border-line bg-black/25 px-3 text-sm text-mist" onChange={(event) => setResourcePicker({ ...resourcePicker, gmailScope: { ...resourcePicker.gmailScope!, endDate: event.target.value }, gmailEstimate: undefined })} type="date" value={resourcePicker.gmailScope.endDate ?? ""} /></label>
                        </div>
                      ) : null}
                      <label className="mt-3 flex items-center gap-2 text-xs text-muted"><input checked={resourcePicker.gmailScope.keepSynced} className="h-4 w-4 accent-[rgb(var(--color-amber))]" onChange={(event) => setResourcePicker({ ...resourcePicker, gmailScope: { ...resourcePicker.gmailScope!, keepSynced: event.target.checked } })} type="checkbox" /> Keep training on new email every day</label>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <button className="h-9 rounded-md border border-amber/45 px-3 text-xs font-semibold text-amber disabled:opacity-50" disabled={resourcePicker.estimatingGmail} onClick={() => void estimateGmailSelection()} type="button">{resourcePicker.estimatingGmail ? "Analyzing…" : "Analyze storage"}</button>
                        {resourcePicker.gmailEstimate ? <span className="text-xs text-mist">~{resourcePicker.gmailEstimate.messageCount.toLocaleString()} messages · {formatBytes(resourcePicker.gmailEstimate.estimatedBytes)} estimated</span> : null}
                      </div>
                      {resourcePicker.gmailEstimate ? <p className="mt-2 text-[11px] leading-4 text-muted">{resourcePicker.gmailEstimate.note}</p> : null}
                    </div>
                  ) : null}

                  <div className="mt-4 rounded-md border border-line bg-black/15 p-3">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <label className="relative block min-w-0 flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                        <input
                          className="h-10 w-full rounded-md border border-line bg-black/25 pl-9 pr-3 text-sm text-mist outline-none placeholder:text-muted focus:border-amber/55"
                          onChange={(event) => setResourceFilter(event.target.value)}
                          placeholder="Search folders, files, labels, channels..."
                          value={resourceFilter}
                        />
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          className="h-9 rounded-md border border-line px-3 text-xs text-muted hover:text-mist disabled:opacity-50"
                          disabled={visibleResources.length === 0}
                          onClick={selectVisibleResources}
                          type="button"
                        >
                          Select visible
                        </button>
                        <button
                          className="h-9 rounded-md border border-line px-3 text-xs text-muted hover:text-mist disabled:opacity-50"
                          disabled={resourcePicker.selectedIds.length === 0}
                          onClick={clearSelectedResources}
                          type="button"
                        >
                          Clear
                        </button>
                        <span className="text-xs text-muted">
                          {visibleResources.length.toLocaleString()} shown / {selectableResources.length.toLocaleString()} total
                        </span>
                      </div>
                    </div>

                    <div className="thin-scrollbar mt-3 max-h-[42vh] min-h-52 overflow-auto pr-1">
                      <div className="grid gap-2 xl:grid-cols-2">
                        {visibleResources.map((resource) => {
                          const checked = resourcePicker.selectedIds.includes(resource.id);
                          return (
                            <label
                              key={resource.id}
                              className={[
                                "flex min-w-0 cursor-pointer items-start gap-3 rounded-md border p-3 text-xs",
                                checked
                                  ? "border-cyan/45 bg-cyan/[0.07] text-mist"
                                  : "border-line bg-black/18 text-muted hover:border-white/20 hover:text-mist"
                              ].join(" ")}
                            >
                              <input
                                checked={checked}
                                className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--color-amber))]"
                                disabled={resourcePicker.mode !== "selected"}
                                onChange={() => toggleResource(resource.id)}
                                type="checkbox"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="flex min-w-0 items-center gap-2 font-medium">
                                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber" />
                                  <span className="truncate">{resource.label}</span>
                                  <span className="ml-auto shrink-0 rounded border border-line px-1.5 py-0.5 text-[10px] uppercase text-muted">{resource.type}</span>
                                  {typeof resource.count === "number" ? <span className="shrink-0 text-muted">{resource.count.toLocaleString()}</span> : null}
                                </span>
                                {resource.description ? <span className="mt-1 block truncate text-muted">{resource.description}</span> : null}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      {selectableResources.length === 0 ? (
                        <div className="rounded-md border border-line bg-black/20 p-3 text-xs text-muted">No selectable resources were returned by this provider.</div>
                      ) : null}
                      {selectableResources.length > 0 && visibleResources.length === 0 ? (
                        <div className="rounded-md border border-line bg-black/20 p-3 text-xs text-muted">No sources match this search.</div>
                      ) : null}
                    </div>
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
  onUploadFiles,
  onSync
}: {
  connector: ConnectorStatus;
  notices: Record<string, { tone: "success" | "error" | "info"; text: string }>;
  syncingId: string | null;
  onChooseSources: (account: ConnectorAccountStatus) => void;
  onUploadFiles: () => void;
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
          {connector.id === "files" ? (
            <button
              className="flex h-8 items-center gap-2 rounded-md border border-amber/35 bg-amber/10 px-2.5 text-xs text-amber hover:bg-amber/15"
              onClick={onUploadFiles}
              type="button"
            >
              Upload files
            </button>
          ) : connector.configured ? (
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

function StorageTrainingPanel({
  assistantName,
  billing,
  jobs,
  selectedBytes,
  uploadFiles,
  uploadMessage,
  uploadNotes,
  uploading,
  upgradePendingPlan,
  uploadInputRef,
  onClearFiles,
  onFiles,
  onNotesChange,
  onRefresh,
  onRequestPlan,
  onSubmit
}: {
  assistantName: string;
  billing: ClientBillingStatus | null;
  jobs: ClientTrainingJob[];
  selectedBytes: number;
  uploadFiles: File[];
  uploadMessage: string;
  uploadNotes: string;
  uploading: boolean;
  upgradePendingPlan: string | null;
  uploadInputRef: RefObject<HTMLInputElement | null>;
  onClearFiles: () => void;
  onFiles: (files: File[]) => void;
  onNotesChange: (value: string) => void;
  onRefresh: () => void;
  onRequestPlan: (planId: string) => void;
  onSubmit: () => void;
}) {
  const remainingAfterUpload = billing ? billing.availableBytes - selectedBytes : 0;
  return (
    <section className="mt-5 rounded-md border border-amber/25 bg-amber/[0.045] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-mist">
            <HardDrive className="h-4 w-4 text-amber" />
            Storage & training
          </div>
          <div className="mt-1 text-xs text-muted">Upload new data and send it into {assistantName}&apos;s training queue.</div>
        </div>
        <button className="flex h-8 items-center gap-2 rounded-md border border-line px-2.5 text-xs text-muted hover:text-mist" onClick={onRefresh} type="button">
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-md border border-line bg-black/20 p-3">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.08em] text-muted">
            <CreditCard className="h-3.5 w-3.5" />
            Current plan
          </div>
          <div className="mt-2 text-sm font-semibold text-mist">{billing?.planName ?? "Loading plan"}</div>
          <div className="mt-1 text-xs text-muted">{billing ? `${formatCurrency(billing.monthlyPriceCents, billing.currency)} / month` : "Checking BrainHQ"}</div>
        </div>
        <div className="rounded-md border border-line bg-black/20 p-3">
          <div className="text-[11px] uppercase tracking-[0.08em] text-muted">Storage used</div>
          <div className="mt-2 text-sm font-semibold text-mist">
            {billing ? `${formatBytes(billing.usedBytes)} / ${formatBytes(billing.storageQuotaBytes)}` : "Loading"}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
            <div className="h-full rounded-full bg-amber" style={{ width: `${billing?.usagePercent ?? 0}%` }} />
          </div>
        </div>
        <div className="rounded-md border border-line bg-black/20 p-3">
          <div className="text-[11px] uppercase tracking-[0.08em] text-muted">Available</div>
          <div className="mt-2 text-sm font-semibold text-mist">{billing ? formatBytes(Math.max(0, billing.availableBytes)) : "Loading"}</div>
          <div className={["mt-1 text-xs", remainingAfterUpload < 0 ? "text-red-200" : "text-muted"].join(" ")}>
            {selectedBytes ? `${formatBytes(Math.max(0, remainingAfterUpload))} after selected upload` : "Ready for new files"}
          </div>
        </div>
      </div>

      {billing?.upgradePlans.length ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {billing.upgradePlans.map((plan) => (
            <div key={plan.planId} className="flex items-center justify-between gap-3 rounded-md border border-line bg-black/18 p-3">
              <div>
                <div className="text-xs font-semibold text-mist">{plan.name}</div>
                <div className="mt-1 text-[11px] text-muted">
                  {formatBytes(plan.quotaBytes)} · {formatCurrency(plan.monthlyPriceCents, plan.currency)} / month
                </div>
              </div>
              <button
                className="h-8 rounded-md border border-line px-2.5 text-xs text-muted hover:text-mist disabled:opacity-60"
                disabled={plan.current || upgradePendingPlan !== null}
                onClick={() => onRequestPlan(plan.planId)}
                type="button"
              >
                {plan.current ? "Current" : upgradePendingPlan === plan.planId ? "Sending..." : "Upgrade"}
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <div
        className="mt-4 cursor-pointer rounded-md border border-dashed border-amber/35 bg-black/20 p-4 text-center text-xs text-muted hover:border-amber/65 hover:text-mist"
        onClick={() => uploadInputRef.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          onFiles(Array.from(event.dataTransfer.files));
        }}
        role="button"
        tabIndex={0}
      >
        <UploadCloud className="mx-auto mb-2 h-6 w-6 text-amber" />
        <div className="font-semibold text-mist">Drop files or click to upload</div>
        <div className="mt-1">Gmail exports, Outlook archives, PDFs, docs, images, CSVs, and notes.</div>
        <input
          ref={uploadInputRef}
          accept=".mbox,.zip,.pst,.ost,.eml,.pdf,.doc,.docx,.txt,.json,.csv,.png,.jpg,.jpeg,.webp"
          className="hidden"
          multiple
          onChange={(event) => onFiles(Array.from(event.target.files ?? []))}
          type="file"
        />
      </div>

      {uploadFiles.length ? (
        <div className="mt-3 rounded-md border border-line bg-black/20 p-3">
          <div className="flex items-center justify-between gap-3 text-xs">
            <div>
              <span className="font-semibold text-mist">{uploadFiles.length.toLocaleString()} files selected</span>
              <span className="ml-2 text-muted">{formatBytes(selectedBytes)}</span>
            </div>
            <button className="text-muted hover:text-mist" onClick={onClearFiles} type="button">
              Clear
            </button>
          </div>
          <div className="thin-scrollbar mt-2 max-h-28 space-y-1 overflow-auto pr-1">
            {uploadFiles.slice(0, 8).map((file) => (
              <div key={`${file.name}:${file.size}:${file.lastModified}`} className="flex items-center gap-2 rounded border border-line bg-white/[0.025] px-2 py-1.5 text-xs">
                <FileText className="h-3.5 w-3.5 text-amber" />
                <span className="min-w-0 flex-1 truncate text-mist">{file.name}</span>
                <span className="text-muted">{formatBytes(file.size)}</span>
              </div>
            ))}
            {uploadFiles.length > 8 ? <div className="px-2 py-1 text-xs text-muted">+{uploadFiles.length - 8} more files</div> : null}
          </div>
        </div>
      ) : null}

      <label className="mt-3 block">
        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Training notes</span>
        <textarea
          className="mt-2 min-h-20 w-full rounded-md border border-line bg-black/25 px-3 py-2 text-sm text-mist outline-none focus:border-amber/60"
          onChange={(event) => onNotesChange(event.target.value)}
          placeholder={`What changed, what matters, who should ${assistantName} remember, and any files to exclude...`}
          value={uploadNotes}
        />
      </label>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          className="flex h-9 items-center gap-2 rounded-md bg-amber px-3 text-xs font-semibold text-black disabled:cursor-not-allowed disabled:opacity-55"
          disabled={uploading || uploadFiles.length === 0 || (billing ? selectedBytes > billing.availableBytes : false)}
          onClick={onSubmit}
          type="button"
        >
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
          {uploading ? "Uploading..." : "Send for training"}
        </button>
        {billing && selectedBytes > billing.availableBytes ? <span className="text-xs text-red-200">Selected files exceed available storage.</span> : null}
      </div>

      {uploadMessage ? <div className="mt-3 rounded-md border border-line bg-white/[0.035] px-3 py-2 text-xs text-muted">{uploadMessage}</div> : null}

      <div className="mt-4 space-y-2">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          <Clock className="h-3.5 w-3.5" />
          Recent training
        </div>
        {jobs.length ? (
          jobs.slice(0, 5).map((job) => (
            <div key={job.jobId} className="rounded-md border border-line bg-black/18 p-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold text-mist">{job.fileCount.toLocaleString()} files · {formatBytes(job.totalBytes)}</span>
                <span className="rounded border border-line px-2 py-1 text-[10px] uppercase tracking-[0.08em] text-muted">{job.status}</span>
              </div>
              <div className="mt-1 text-muted">
                Queued {new Date(job.createdAt).toLocaleString()} · {job.remainingSeconds > 0 ? `${formatDuration(job.remainingSeconds)} remaining` : "Ready for pipeline pickup"}
              </div>
            </div>
          ))
        ) : (
          <div className="rounded-md border border-line bg-black/18 p-3 text-xs text-muted">No client uploads queued yet.</div>
        )}
      </div>
    </section>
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

function formatBytes(bytes: number) {
  if (bytes >= 1024 ** 4) {
    return `${(bytes / 1024 ** 4).toFixed(2)} TB`;
  }
  if (bytes >= 1024 ** 3) {
    return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  }
  if (bytes >= 1024 ** 2) {
    return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

function formatCurrency(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    maximumFractionDigits: 0
  }).format(cents / 100);
}

function formatDuration(seconds: number) {
  if (seconds >= 3600) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.ceil((seconds % 3600) / 60);
    return `${hours}h ${minutes}m`;
  }
  return `${Math.ceil(seconds / 60)}m`;
}

async function uploadToSignedSupabaseUrl(signed: SignedUploadFile, file: File): Promise<void> {
  const formData = new FormData();
  formData.append("cacheControl", "3600");
  formData.append("", file);
  const response = await fetch(signed.signedUrl, {
    method: "PUT",
    headers: {
      "x-upsert": "false"
    },
    body: formData
  });
  if (!response.ok) {
    const message = await response.text().catch(() => "");
    throw new Error(`Direct upload failed for ${file.name}: ${response.status} ${message.slice(0, 180)}`);
  }
}

function ApiKeySection({ onRequestPlan }: { onRequestPlan?: (planId: string) => void }) {
  const [apiKey, setApiKey] = useState("");
  const [access, setAccess] = useState<{
    hasKey: boolean;
    billingMode: "customer_key" | "free";
    freeRequestLimit: number;
    freeRequestsUsed: number;
    freeRequestsRemaining: number | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function loadAccess() {
    setLoading(true);
    try {
      const res = await fetch("/api/client/settings/api-key", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setAccess(json);
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAccess();
  }, []);

  async function saveKey(e: FormEvent) {
    e.preventDefault();
    const trimmed = apiKey.trim();
    if (!trimmed.startsWith("sk-") || trimmed.length < 20) {
      setMessage("Please enter a valid OpenAI API key starting with 'sk-'.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/client/settings/api-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: trimmed })
      });
      if (!res.ok) {
        throw new Error("Invalid API key.");
      }
      setApiKey("");
      setMessage("OpenAI API key saved successfully.");
      await loadAccess();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save API key.");
    } finally {
      setSaving(false);
    }
  }

  async function removeKey() {
    if (!confirm("Remove custom OpenAI API key?")) {
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      await fetch("/api/client/settings/api-key", { method: "DELETE" });
      setMessage("OpenAI API key removed. Switched to free chat allowance.");
      await loadAccess();
    } catch {
      setMessage("Could not remove API key.");
    } finally {
      setSaving(false);
    }
  }

  const freeRemaining = access?.freeRequestsRemaining ?? 10;
  const freeLimit = access?.freeRequestLimit ?? 10;
  const freePercent = Math.round((freeRemaining / freeLimit) * 100);

  return (
    <section className="mt-5 rounded-md border border-line bg-black/25 p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-mist">
          <KeyRound className="h-4 w-4 text-amber" />
          AI Assistant Access & API Key
        </div>
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-muted" /> : null}
      </div>

      <div className="mt-1 text-xs text-muted">
        Manage your OpenAI API key or check your remaining free chat requests configured in BrainHQ.
      </div>

      {access?.hasKey ? (
        <div className="mt-4 rounded-md border border-bio/30 bg-bio/10 p-3 text-xs leading-5 text-mist flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-bio font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Custom OpenAI API Key configured (Unlimited requests)
          </span>
          <button
            onClick={() => void removeKey()}
            disabled={saving}
            type="button"
            className="flex items-center gap-1.5 rounded border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove Key
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="rounded-md border border-amber/30 bg-amber/[0.08] p-3 text-xs">
            <div className="flex items-center justify-between gap-3 text-mist font-medium">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-amber" />
                Free Assistant Chat Requests
              </span>
              <span className="text-amber font-semibold">{freeRemaining} / {freeLimit} remaining</span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  freeRemaining > 5 ? "bg-bio" : freeRemaining > 2 ? "bg-amber" : "bg-red-500"
                }`}
                style={{ width: `${Math.min(100, Math.max(0, freePercent))}%` }}
              />
            </div>
            <div className="mt-2 text-[11px] text-muted">
              {freeRemaining > 0
                ? `${freeRemaining} free requests remaining. Add your OpenAI API key below for unlimited assistant queries.`
                : "Free chat requests exhausted. Enter your OpenAI API key or buy a plan to continue querying your brain."}
            </div>
          </div>
        </div>
      )}

      <form onSubmit={(e) => void saveKey(e)} className="mt-4 space-y-3">
        <label className="block">
          <span className="text-xs font-medium uppercase tracking-[0.08em] text-muted">
            {access?.hasKey ? "Update OpenAI API Key" : "Add OpenAI API Key"}
          </span>
          <div className="mt-1.5 flex gap-2">
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-proj-..."
              className="h-10 min-w-0 flex-1 rounded-md border border-line bg-black/35 px-3 text-xs text-mist outline-none focus:border-amber/60 placeholder:text-muted"
            />
            <button
              type="submit"
              disabled={saving || !apiKey.trim()}
              className="flex h-10 items-center gap-1.5 rounded-md bg-amber px-4 text-xs font-semibold text-black hover:bg-amber/90 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Key
            </button>
          </div>
        </label>
      </form>

      <div className="mt-4 flex items-center justify-between border-t border-line/60 pt-3 text-xs">
        <span className="text-muted">Need higher limits or a custom brain storage plan?</span>
        {onRequestPlan ? (
          <button
            type="button"
            onClick={() => onRequestPlan("growth_storage_1tb")}
            className="flex items-center gap-1.5 text-xs font-medium text-amber hover:underline"
          >
            <CreditCard className="h-3.5 w-3.5" />
            Buy / Upgrade Plan
          </button>
        ) : null}
      </div>

      {message ? <div className="mt-3 rounded border border-line bg-white/[0.035] px-3 py-2 text-xs text-muted">{message}</div> : null}
    </section>
  );
}
