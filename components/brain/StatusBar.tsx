"use client";

import { Activity, CircleDollarSign, Database, GitBranch, Zap } from "lucide-react";
import type { CostEstimate } from "@/lib/core/types";
import type { BrainState } from "./types";

export function StatusBar({ state, latestCost }: { state: BrainState | null; latestCost?: CostEstimate }) {
  return (
    <footer className="grid grid-cols-2 gap-0 border-t border-line bg-black/85 text-xs text-muted md:grid-cols-5">
      <StatusCell icon={<Activity className="h-4 w-4 text-bio" />} label="Ingestion" value="Idle" detail="Last sync: local runtime" />
      <StatusCell
        icon={<Database className="h-4 w-4 text-cyan" />}
        label="Embeddings"
        value={state ? `${state.stats.chunkCount.toLocaleString()} chunks` : "Loading"}
        detail="text-embedding-3-small priced"
      />
      <StatusCell
        icon={<GitBranch className="h-4 w-4 text-bio" />}
        label="Graph"
        value={state ? `${state.stats.clusterCount} clusters` : "Loading"}
        detail={state ? `${state.stats.edgeCount.toLocaleString()} edges` : "Building graph"}
      />
      <StatusCell
        icon={<Zap className="h-4 w-4 text-amber" />}
        label="Model"
        value="gpt-5.5"
        detail="Frontier default / local fallback"
      />
      <StatusCell
        icon={<CircleDollarSign className="h-4 w-4 text-amber" />}
        label="Estimated total"
        value={latestCost ? `$${latestCost.customerCostUsd.toFixed(5)}` : "$0.00000"}
        detail={latestCost ? `$${latestCost.modelCostUsd.toFixed(5)} model + 30%` : "30% markup applied"}
      />
    </footer>
  );
}

function StatusCell({ icon, label, value, detail }: { icon: React.ReactNode; label: string; value: string; detail: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 border-r border-line px-4 py-3">
      {icon}
      <div className="min-w-0">
        <div className="text-[11px] text-muted">{label}</div>
        <div className="truncate text-sm font-medium text-mist">{value}</div>
        <div className="truncate text-[11px] text-muted">{detail}</div>
      </div>
    </div>
  );
}
