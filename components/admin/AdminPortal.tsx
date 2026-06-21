"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  Copy,
  Database,
  FileArchive,
  KeyRound,
  Play,
  RefreshCw,
  ServerCog,
  ShieldCheck,
  Sparkles
} from "lucide-react";
import type { AdminDashboardState, ManagedClient } from "@/lib/admin/client-registry";

interface PipelineResult {
  jobId: string;
  status: "prepared" | "started";
  command: string;
  note?: string;
  logPath?: string;
  pid?: number;
}

export function AdminPortal() {
  const [adminKey, setAdminKey] = useState(() => (typeof window === "undefined" ? "" : window.localStorage.getItem("misty-admin-key") ?? ""));
  const [dashboard, setDashboard] = useState<AdminDashboardState | null>(null);
  const [authError, setAuthError] = useState("");
  const [loading, setLoading] = useState(true);
  const [pipelineResult, setPipelineResult] = useState<PipelineResult | null>(null);
  const [copied, setCopied] = useState("");
  const initialLoadRef = useRef(false);

  const loadDashboard = useCallback(async (key = adminKey) => {
    setLoading(true);
    setAuthError("");
    try {
      const response = await fetch("/api/admin/clients", {
        cache: "no-store",
        headers: key ? { "x-admin-key": key } : {}
      });
      if (response.status === 401) {
        const json = (await response.json()) as { error?: string };
        setDashboard(null);
        setAuthError(json.error ?? "Admin key required.");
        return;
      }
      if (!response.ok) {
        throw new Error(`Admin API failed: ${response.status}`);
      }
      setDashboard((await response.json()) as AdminDashboardState);
      if (key) {
        window.localStorage.setItem("misty-admin-key", key);
      }
    } finally {
      setLoading(false);
    }
  }, [adminKey]);

  useEffect(() => {
    if (initialLoadRef.current) {
      return;
    }
    initialLoadRef.current = true;
    const timer = window.setTimeout(() => {
      void loadDashboard(adminKey);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [adminKey, loadDashboard]);

  const tong = dashboard?.clients.find((client) => client.id === "tong") ?? dashboard?.clients[0];

  return (
    <main className="h-dvh overflow-y-auto bg-void text-mist">
      <header className="sticky top-0 z-20 border-b border-line bg-black/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-bio/35 bg-bio/10">
              <BrainCircuit className="h-5 w-5 text-bio" />
            </div>
            <div>
              <div className="text-sm font-semibold">Misty Second Brain Admin</div>
              <div className="text-xs text-muted">Client registry, ingestion pipeline, deployment handoff</div>
            </div>
          </div>
          <nav className="hidden items-center gap-2 text-xs text-muted md:flex">
            <a className="rounded-md border border-line px-3 py-2 hover:border-bio/40 hover:text-mist" href="/client/tong">
              Tong site
            </a>
            <a className="rounded-md border border-line px-3 py-2 hover:border-bio/40 hover:text-mist" href="/buy">
              Buy page
            </a>
            <a className="rounded-md border border-line px-3 py-2 hover:border-bio/40 hover:text-mist" href="/api/brain/export?format=rag">
              Export RAG
            </a>
          </nav>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl gap-5 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <section className="rounded-md border border-line bg-panel/80 p-5 shadow-glow">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs font-medium uppercase tracking-[0.12em] text-muted">Owner portal</div>
                <h1 className="mt-2 text-3xl font-semibold tracking-normal text-mist">Manage deployed second brains</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
                  Tong Guan is the live client on this app. Add future clients here after their data is received, paid, trained, and deployed.
                </p>
              </div>
              <button
                className="flex h-9 items-center gap-2 rounded-md border border-line bg-white/[0.04] px-3 text-xs hover:border-bio/40"
                onClick={() => void loadDashboard()}
                type="button"
              >
                <RefreshCw className="h-4 w-4" />
                Refresh
              </button>
            </div>
            {authError ? (
              <form
                className="mt-5 grid gap-3 rounded-md border border-amber/25 bg-amber/[0.08] p-4 sm:grid-cols-[1fr_auto]"
                onSubmit={(event) => {
                  event.preventDefault();
                  void loadDashboard(adminKey);
                }}
              >
                <label className="min-w-0">
                  <span className="mb-2 flex items-center gap-2 text-xs font-medium text-mist">
                    <KeyRound className="h-4 w-4 text-amber" />
                    Admin key
                  </span>
                  <input
                    className="h-10 w-full rounded-md border border-line bg-black/35 px-3 text-sm outline-none focus:border-bio/50"
                    onChange={(event) => setAdminKey(event.target.value)}
                    placeholder="Enter ADMIN_PORTAL_KEY"
                    type="password"
                    value={adminKey}
                  />
                  <span className="mt-2 block text-xs text-muted">{authError}</span>
                </label>
                <button className="self-end rounded-md bg-bio px-4 py-2 text-sm font-semibold text-black" type="submit">
                  Unlock
                </button>
              </form>
            ) : null}
          </section>

          <section className="grid gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Clients</h2>
              <span className="text-xs text-muted">{dashboard?.clients.length ?? 0} managed</span>
            </div>
            {loading ? <Skeleton label="Loading client registry..." /> : null}
            {dashboard?.clients.map((client) => (
              <ClientCard key={client.id} client={client} onCopy={(value) => void copy(value, setCopied)} copied={copied} />
            ))}
          </section>

          {tong ? (
            <PipelinePanel
              client={tong}
              adminKey={adminKey}
              onResult={setPipelineResult}
              pipelineResult={pipelineResult}
              onCopy={(value) => void copy(value, setCopied)}
              copied={copied}
            />
          ) : null}
        </div>

        <aside className="space-y-5">
          <section className="rounded-md border border-line bg-panel/80 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-bio" />
              Owner-only costs
            </div>
            {tong ? <CostSummary client={tong} /> : <Skeleton label="Loading costs..." />}
          </section>

          <section className="rounded-md border border-line bg-panel/80 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4 text-amber" />
              Packages
            </div>
            <div className="space-y-2">
              {dashboard?.packages.map((pkg) => (
                <div key={pkg.id} className="rounded-md border border-line bg-black/30 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-medium">{pkg.name}</div>
                    <div className="text-xs text-amber">{pkg.dataLimitGb ? `up to ${pkg.dataLimitGb} GB` : "custom"}</div>
                  </div>
                  <div className="mt-1 text-xs leading-5 text-muted">{pkg.description}</div>
                  <div className="mt-2 text-xs text-mist">
                    {pkg.setupUsd ? `${formatUsd(pkg.setupUsd)} setup / ${formatUsd(pkg.monthlyUsd ?? 0)} monthly` : "Priced after source review"}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </section>
    </main>
  );
}

function ClientCard({ client, onCopy, copied }: { client: ManagedClient; onCopy: (value: string) => void; copied: string }) {
  const clientUrl = typeof window === "undefined" ? client.clientPath : `${window.location.origin}${client.clientPath}`;
  return (
    <article className="rounded-md border border-line bg-panel/80 p-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xl font-semibold">{client.name}</h3>
            <span className="rounded border border-bio/30 bg-bio/10 px-2 py-1 text-[11px] text-bio">
              {client.status === "live" ? "Live" : "Needs index"}
            </span>
            <span className="rounded border border-line px-2 py-1 text-[11px] text-muted">{client.packageId}</span>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted">{client.trainingSummary}</p>
        </div>
        <div className="flex flex-wrap gap-2 lg:justify-end">
          <a className="flex h-9 items-center gap-2 rounded-md border border-line px-3 text-xs hover:border-bio/40" href={client.clientPath}>
            Open client
            <ArrowUpRight className="h-4 w-4" />
          </a>
          <button
            className="flex h-9 items-center gap-2 rounded-md border border-line px-3 text-xs hover:border-cyan/40"
            onClick={() => onCopy(clientUrl)}
            type="button"
          >
            <Copy className="h-4 w-4" />
            {copied === clientUrl ? "Copied" : "Copy link"}
          </button>
        </div>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={<FileArchive className="h-4 w-4 text-amber" />} label="Raw data" value={formatBytes(client.rawDataBytes)} />
        <Metric icon={<Database className="h-4 w-4 text-cyan" />} label="Messages" value={client.messageCount.toLocaleString()} />
        <Metric icon={<ServerCog className="h-4 w-4 text-bio" />} label="Chunks" value={client.chunkCount.toLocaleString()} />
        <Metric icon={<BrainCircuit className="h-4 w-4 text-bio" />} label="Visual nodes" value={client.visualNodeCount.toLocaleString()} />
      </div>
    </article>
  );
}

function CostSummary({ client }: { client: ManagedClient }) {
  return (
    <div className="space-y-3 text-xs">
      <div className="rounded-md border border-line bg-black/30 p-3">
        <div className="text-muted">Ingestion model</div>
        <div className="mt-1 font-medium text-mist">{client.embeddingModel ?? "Not connected"}</div>
      </div>
      <div className="rounded-md border border-line bg-black/30 p-3">
        <div className="text-muted">Initial API training cost</div>
        <div className="mt-1 font-medium text-mist">{formatUsd(client.setupApiCostUsd)}</div>
        <div className="mt-1 leading-5 text-muted">Tong used OpenAI Vector Store ingestion, so the direct embeddings endpoint was not billed for the full corpus.</div>
      </div>
      <div className="rounded-md border border-line bg-black/30 p-3">
        <div className="text-muted">Vector storage</div>
        <div className="mt-1 font-medium text-mist">
          {client.estimatedVectorStorageUsdPerDay === null ? "Connect OpenAI key to read usage" : `${formatUsd(client.estimatedVectorStorageUsdPerDay)} / day`}
        </div>
        <div className="mt-1 leading-5 text-muted">
          {client.vectorStoreUsageBytes === null
            ? "Storage cost depends on OpenAI vector-store usage bytes, not raw mailbox size."
            : `${formatBytes(client.vectorStoreUsageBytes)} vector-store usage, first 1 GB free.`}
        </div>
      </div>
      <div className="rounded-md border border-line bg-black/30 p-3">
        <div className="text-muted">File search calls</div>
        <div className="mt-1 font-medium text-mist">{formatUsd(client.estimatedFileSearchToolUsdPerQuery)} / query tool call</div>
      </div>
    </div>
  );
}

function PipelinePanel({
  client,
  adminKey,
  onResult,
  pipelineResult,
  onCopy,
  copied
}: {
  client: ManagedClient;
  adminKey: string;
  onResult: (result: PipelineResult) => void;
  pipelineResult: PipelineResult | null;
  onCopy: (value: string) => void;
  copied: string;
}) {
  const [clientName, setClientName] = useState(client.name);
  const [sourcePath, setSourcePath] = useState("/Volumes/External 1/Second Brain Clients/Tong Dats");
  const [ownerEmails, setOwnerEmails] = useState("tong@dowhatuluv.ca, tong@dwul.io, tongguan@dowhatuluv.ca, tongguan@dwul.io");
  const [pending, setPending] = useState(false);

  async function startPipeline() {
    setPending(true);
    try {
      const response = await fetch("/api/admin/pipeline/start", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(adminKey ? { "x-admin-key": adminKey } : {})
        },
        body: JSON.stringify({
          clientId: client.id,
          clientName,
          sourcePath,
          ownerEmails,
          outputPath: "data/private/brain-index.json",
          graphNodeLimit: 3000,
          vectorStore: true
        })
      });
      if (!response.ok) {
        throw new Error(`Pipeline API failed: ${response.status}`);
      }
      onResult((await response.json()) as PipelineResult);
    } finally {
      setPending(false);
    }
  }

  const command = pipelineResult?.command ?? "";

  return (
    <section className="rounded-md border border-line bg-panel/80 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Training pipeline</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Use this after a client pays and their Gmail, Outlook, documents, or media exports are saved on the owner machine or storage mount.
          </p>
        </div>
        <button
          className="flex h-9 items-center gap-2 rounded-md bg-bio px-3 text-xs font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
          disabled={pending}
          onClick={() => void startPipeline()}
          type="button"
        >
          <Play className="h-4 w-4" />
          {pending ? "Preparing..." : "Start pipeline"}
        </button>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Field label="Client name" onChange={setClientName} value={clientName} />
        <Field label="Owner email aliases" onChange={setOwnerEmails} value={ownerEmails} />
        <label className="md:col-span-2">
          <span className="mb-2 block text-xs text-muted">Source folder or export path</span>
          <input
            className="h-10 w-full rounded-md border border-line bg-black/35 px-3 text-sm outline-none focus:border-bio/50"
            onChange={(event) => setSourcePath(event.target.value)}
            value={sourcePath}
          />
        </label>
      </div>
      {pipelineResult ? (
        <div className="mt-4 rounded-md border border-bio/25 bg-bio/[0.08] p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium">
            <CheckCircle2 className="h-4 w-4 text-bio" />
            Pipeline {pipelineResult.status}
          </div>
          <div className="text-xs leading-5 text-muted">{pipelineResult.note ?? `Job ${pipelineResult.jobId} ${pipelineResult.status}.`}</div>
          {pipelineResult.logPath ? <div className="mt-1 text-xs text-muted">Log: {pipelineResult.logPath}</div> : null}
          <div className="mt-3 flex items-start gap-2">
            <code className="thin-scrollbar block max-h-32 flex-1 overflow-auto rounded border border-line bg-black/45 p-3 text-[11px] leading-5 text-mist">
              {command}
            </code>
            <button className="rounded-md border border-line p-2 text-muted hover:text-mist" onClick={() => onCopy(command)} type="button">
              {copied === command ? <CheckCircle2 className="h-4 w-4 text-bio" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label>
      <span className="mb-2 block text-xs text-muted">{label}</span>
      <input
        className="h-10 w-full rounded-md border border-line bg-black/35 px-3 text-sm outline-none focus:border-bio/50"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      />
    </label>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-md border border-line bg-black/30 p-3">
      <div className="flex items-center gap-2 text-[11px] text-muted">
        {icon}
        {label}
      </div>
      <div className="mt-2 truncate text-sm font-semibold text-mist">{value}</div>
    </div>
  );
}

function Skeleton({ label }: { label: string }) {
  return <div className="rounded-md border border-dashed border-line p-5 text-sm text-muted">{label}</div>;
}

async function copy(value: string, setCopied: (value: string) => void) {
  await navigator.clipboard.writeText(value);
  setCopied(value);
  window.setTimeout(() => setCopied(""), 1600);
}

function formatBytes(bytes: number | null) {
  if (bytes === null) {
    return "Unknown";
  }
  if (bytes >= 1_000_000_000) {
    return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  }
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(0)} MB`;
  }
  return `${bytes} B`;
}

function formatUsd(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: value < 1 ? 4 : 0 }).format(value);
}
