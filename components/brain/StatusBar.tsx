"use client";

import { Activity, CircleDollarSign, Database, GitBranch, Zap } from "lucide-react";
import type { CostEstimate } from "@/lib/core/types";
import type { BrainState } from "./types";

export function StatusBar({
  state,
  latestCost,
  model,
  showCost = true,
  showModel = true
}: {
  state: BrainState | null;
  latestCost?: CostEstimate;
  model: string;
  showCost?: boolean;
  showModel?: boolean;
}) {
  const gridClass = showCost ? "md:grid-cols-5" : showModel ? "md:grid-cols-4" : "md:grid-cols-3";
  return (
    <footer className="min-w-0 overflow-hidden border-t border-line bg-black/85 text-xs text-muted">
      <div
        className={[
          "thin-scrollbar flex h-[66px] min-w-0 max-w-full overflow-x-auto md:grid md:overflow-visible",
          gridClass
        ].join(" ")}
      >
        <StatusCell
          icon={<Activity className="h-4 w-4 text-amber" />}
          label="Ingestion"
          value={state ? indexStatusLabel(state.corpus.indexStatus) : "Loading"}
          detail={state ? `${formatBytes(state.corpus.privateEmailBytesAvailable)} source archive tracked` : "Waiting for state"}
        />
        <StatusCell
          icon={<Database className="h-4 w-4 text-cyan" />}
          label="Embeddings"
          value={state ? `${state.stats.chunkCount.toLocaleString()} chunks` : "Loading"}
          detail={state?.corpus.embeddingModel ?? "No vector index loaded"}
        />
        <StatusCell
          icon={<GitBranch className="h-4 w-4 text-bio" />}
          label="Graph"
          value={state ? `${state.stats.clusterCount} clusters` : "Loading"}
          detail={state ? `${state.stats.edgeCount.toLocaleString()} edges` : "Building graph"}
        />
        {showModel ? <StatusCell icon={<Zap className="h-4 w-4 text-amber" />} label="Model" value={model} detail="Frontier default" /> : null}
        {showCost ? (
          <StatusCell
            icon={<CircleDollarSign className="h-4 w-4 text-amber" />}
            label="Estimated total"
            value={latestCost ? `$${latestCost.customerCostUsd.toFixed(5)}` : "$0.00000"}
            detail={
              latestCost ? `${latestCost.inputTokens.toLocaleString()} in / ${latestCost.outputTokens.toLocaleString()} out` : "Waiting for first query"
            }
          />
        ) : null}
      </div>
      <div className="w-full border-t border-line/80 px-4 py-1.5 text-center text-[11px] text-muted">
        Want to train your own Second Brain? Order yours now:{" "}
        <a className="text-mist underline decoration-bio/60 underline-offset-4 hover:text-bio" href="mailto:krishna@themisty.com">
          krishna@themisty.com
        </a>
      </div>
    </footer>
  );
}

function StatusCell({ icon, label, value, detail }: { icon: React.ReactNode; label: string; value: string; detail: string }) {
  return (
    <div className="flex min-w-[220px] items-center gap-3 border-r border-line px-4 py-3 md:min-w-0">
      {icon}
      <div className="min-w-0">
        <div className="text-[11px] text-muted">{label}</div>
        <div className="truncate text-sm font-medium text-mist">{value}</div>
        <div className="truncate text-[11px] text-muted">{detail}</div>
      </div>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  if (bytes >= 1024 ** 3) {
    return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  }
  if (bytes >= 1024 ** 2) {
    return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  }
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${Math.round(bytes)} B`;
}

function indexStatusLabel(status: BrainState["corpus"]["indexStatus"]): string {
  if (status === "ready") {
    return "Indexed";
  }
  if (status === "ephemeral_import") {
    return "Temporary import";
  }
  return "Unindexed";
}
