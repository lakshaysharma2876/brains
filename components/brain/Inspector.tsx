"use client";

import { ExternalLink, Settings, Star } from "lucide-react";
import type { NodeDetail } from "./types";

export function Inspector({ detail, activeNodeIds, onOpenSkills }: { detail: NodeDetail | null; activeNodeIds: string[]; onOpenSkills: () => void }) {
  const node = detail?.node;

  return (
    <section className="flex h-[42%] min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div>
          <div className="text-sm font-medium">Memory inspector</div>
          <div className="text-[11px] text-muted">{activeNodeIds.length} active nodes</div>
        </div>
        <button className="flex h-8 items-center gap-2 rounded-md border border-line px-3 text-xs text-muted hover:text-mist" onClick={onOpenSkills}>
          <Settings className="h-4 w-4" />
          Skills
        </button>
      </div>
      <div className="thin-scrollbar min-h-0 flex-1 overflow-auto px-4 py-4">
        {node ? (
          <div className="space-y-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-mist">
                {node.label}
                <Star className="h-4 w-4 text-amber" />
              </div>
              <div className="mt-2 grid grid-cols-[80px_1fr] gap-2 text-xs text-muted">
                <span>Type</span>
                <span className="text-mist">{node.sourceType ?? node.type}</span>
                <span>Source</span>
                <span className="text-mist">{node.sourceName ?? "graph query"}</span>
                <span>Cluster</span>
                <span className="text-mist">{node.clusterId}</span>
                <span>Relevance</span>
                <span className="text-bio">{node.activation ? `${Math.round(node.activation * 100)}%` : "context"}</span>
              </div>
            </div>

            {detail?.chunk ? (
              <div className="rounded-md border border-line bg-black/20 p-3 text-xs leading-5 text-muted">
                {detail.chunk.text}
              </div>
            ) : null}

            <div>
              <div className="mb-2 text-xs font-medium uppercase text-muted">Nearest neighbors</div>
              <div className="space-y-2">
                {(detail?.neighbors ?? []).map(({ node: neighbor, edge }) => (
                  <div key={edge.id} className="rounded-md border border-line bg-white/[0.03] p-2 text-xs">
                    <div className="flex items-center justify-between gap-3 text-mist">
                      <span className="truncate">{neighbor.label}</span>
                      <span className="text-cyan">{Math.round(edge.weight * 100)}%</span>
                    </div>
                    <div className="mt-1 text-muted">{neighbor.clusterId}</div>
                  </div>
                ))}
              </div>
            </div>

            <button className="flex h-9 items-center gap-2 rounded-md border border-line px-3 text-xs text-mist hover:border-cyan/50">
              <ExternalLink className="h-4 w-4" />
              Open source memory
            </button>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center rounded-md border border-dashed border-line text-center text-xs text-muted">
            Select a glowing node or run a query to inspect source memory, relationships, and retrieval scores.
          </div>
        )}
      </div>
    </section>
  );
}
