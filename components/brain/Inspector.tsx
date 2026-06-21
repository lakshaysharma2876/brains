"use client";

import { useState } from "react";
import { FileText, GitBranch, Info, Settings, Star } from "lucide-react";
import type { NodeDetail } from "./types";

export function Inspector({
  detail,
  activeNodeIds,
  onOpenSkills,
  showSkills = true
}: {
  detail: NodeDetail | null;
  activeNodeIds: string[];
  onOpenSkills: () => void;
  showSkills?: boolean;
}) {
  const node = detail?.node;
  const [tabState, setTabState] = useState<{ nodeId: string | null; tab: "overview" | "memory" | "relations" }>({
    nodeId: null,
    tab: "overview"
  });
  const tab = tabState.nodeId === (node?.id ?? null) ? tabState.tab : "overview";
  const setTab = (nextTab: "overview" | "memory" | "relations") => setTabState({ nodeId: node?.id ?? null, tab: nextTab });

  return (
    <section className="flex h-[42%] min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div>
          <div className="text-sm font-medium">Memory inspector</div>
          <div className="text-[11px] text-muted">{activeNodeIds.length} active nodes</div>
        </div>
        {showSkills ? (
          <button className="flex h-8 items-center gap-2 rounded-md border border-line px-3 text-xs text-muted hover:text-mist" onClick={onOpenSkills}>
            <Settings className="h-4 w-4" />
            Skills
          </button>
        ) : null}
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

            <div className="grid grid-cols-3 rounded-md border border-line bg-black/20 p-1 text-xs">
              <InspectorTab active={tab === "overview"} icon={<Info className="h-3.5 w-3.5" />} label="Overview" onClick={() => setTab("overview")} />
              <InspectorTab active={tab === "memory"} icon={<FileText className="h-3.5 w-3.5" />} label="Memory" onClick={() => setTab("memory")} />
              <InspectorTab active={tab === "relations"} icon={<GitBranch className="h-3.5 w-3.5" />} label="Links" onClick={() => setTab("relations")} />
            </div>

            {tab === "overview" ? (
              <div className="space-y-3">
                <div className="rounded-md border border-line bg-black/20 p-3 text-xs leading-5 text-muted">
                  <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Memory preview</div>
                  {detail?.chunk?.text ?? String(node.metadata.text ?? "No chunk text is available for this node.")}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <Metric label="Importance" value={Math.round(node.importance).toLocaleString()} />
                  <Metric label="Neighbors" value={(detail?.neighbors.length ?? 0).toString()} />
                  <Metric label="Created" value={String(node.metadata.createdAt ?? detail?.document?.createdAt ?? "Unknown")} />
                  <Metric label="Tags" value={(detail?.document?.tags ?? readTags(node.metadata.tags)).slice(0, 2).join(", ") || "None"} />
                </div>
                <button
                  className="flex h-9 items-center gap-2 rounded-md border border-line px-3 text-xs text-mist hover:border-cyan/50"
                  onClick={() => setTab("memory")}
                  type="button"
                >
                  <FileText className="h-4 w-4" />
                  Open source memory
                </button>
              </div>
            ) : null}

            {tab === "memory" ? (
              <div className="space-y-3">
                <div className="rounded-md border border-line bg-black/20 p-3 text-xs leading-5 text-muted">
                  <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Chunk used in graph</div>
                  <div className="whitespace-pre-wrap">{detail?.chunk?.text ?? String(node.metadata.text ?? "No chunk text is available.")}</div>
                </div>
                {detail?.document ? (
                  <div className="rounded-md border border-line bg-white/[0.03] p-3 text-xs leading-5 text-muted">
                    <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Source document excerpt</div>
                    <div className="mb-2 text-sm font-semibold text-mist">{detail.document.title}</div>
                    <div className="whitespace-pre-wrap">{detail.document.content}</div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {tab === "relations" ? (
              <div>
                <div className="mb-2 text-xs font-medium uppercase text-muted">Nearest neighbors</div>
                <div className="space-y-2">
                  {(detail?.neighbors ?? []).map(({ node: neighbor, edge }) => (
                    <div key={edge.id} className="rounded-md border border-line bg-white/[0.03] p-2 text-xs">
                      <div className="flex items-center justify-between gap-3 text-mist">
                        <span className="truncate">{neighbor.label}</span>
                        <span className="text-cyan">{Math.round(edge.weight * 100)}%</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-muted">
                        <span>{neighbor.clusterId}</span>
                        <span>{edge.type}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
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

function InspectorTab({
  active,
  icon,
  label,
  onClick
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className={[
        "flex h-8 items-center justify-center gap-1.5 rounded px-2",
        active ? "bg-white/[0.08] text-mist" : "text-muted hover:bg-white/[0.04] hover:text-mist"
      ].join(" ")}
      onClick={onClick}
      type="button"
    >
      {icon}
      {label}
    </button>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-line bg-white/[0.025] p-2">
      <div className="text-[10px] uppercase tracking-[0.08em] text-muted">{label}</div>
      <div className="mt-1 truncate text-xs text-mist">{value}</div>
    </div>
  );
}

function readTags(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}
