"use client";

import { ChangeEvent, useMemo, useRef, useState } from "react";
import { FileArchive, FileText, Inbox, Network, Plus, Search, Tags, Upload } from "lucide-react";
import dynamic from "next/dynamic";
import type { ActivatedGraph, SemanticGraph } from "@/lib/core/types";
import type { BrainState } from "./types";

const BrainGraph = dynamic(() => import("./BrainGraph").then((module) => module.BrainGraph), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-xs text-muted">Initializing mini graph...</div>
});

type SimulationThemeId =
  | "fluid-light"
  | "crimson-synapse"
  | "white-orbit"
  | "bioelectric-reef"
  | "circular-chord"
  | "retro-orbital"
  | "nostromo-terminal"
  | "vector-iris"
  | "cinema-chord"
  | "london-bloom"
  | "data-cathedral"
  | "soft-boundary"
  | "knowledge-weave";


export function SourceRail({
  state,
  onImport,
  pending,
  readOnly = false,
  graph,
  activeNodeIds,
  selectedNodeId,
  queryPending,
  themeMode,
  simulationTheme,
  clusterColors,
  onSelectNode
}: {
  state: BrainState | null;
  onImport: (file: File) => void;
  pending: boolean;
  readOnly?: boolean;
  graph?: SemanticGraph | ActivatedGraph | null;
  activeNodeIds?: string[];
  selectedNodeId?: string | null;
  queryPending?: boolean;
  themeMode?: "dark" | "light";
  simulationTheme?: SimulationThemeId | undefined ;
  clusterColors?: Record<string, string>;
  onSelectNode?: (nodeId: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const tagCounts = useMemo(() => countTags(state), [state]);
  const sources = useMemo(
    () => (state?.sources ?? []).filter((source) => matchesQuery(`${source.name} ${source.note} ${source.path}`, query)),
    [query, state?.sources]
  );
  const sourceGroupTitle = useMemo(() => sourceGroupLabel(state?.sources ?? []), [state?.sources]);
  const documents = useMemo(
    () => (state?.documents ?? []).filter((document) => matchesQuery(`${document.title} ${document.sourceName} ${document.tags.join(" ")}`, query)),
    [query, state?.documents]
  );

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      onImport(file);
      event.target.value = "";
    }
  }

  return (
    <aside className="brain-source min-h-0 border-r border-line bg-panel/95">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="text-[11px] font-medium uppercase text-muted">Sources</span>
          <div className="flex gap-2">
            {readOnly ? null : (
              <button className="text-muted hover:text-mist" onClick={() => inputRef.current?.click()} aria-label="Add source">
                <Plus className="h-4 w-4" />
              </button>
            )}
            <button className="text-muted hover:text-mist" aria-label="Search sources" onClick={() => setSearchOpen((current) => !current)}>
              <Search className="h-4 w-4" />
            </button>
          </div>
        </div>

        {searchOpen ? (
          <div className="border-b border-line p-3">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search sources, titles, tags..."
              className="h-9 w-full rounded-md border border-line bg-black/30 px-3 text-xs text-mist outline-none focus:border-cyan/50"
            />
          </div>
        ) : null}

        {readOnly ? null : (
          <button
            className="mx-4 mt-4 flex min-h-24 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-white/25 bg-white/[0.03] px-3 text-center text-xs text-muted hover:border-cyan/50 hover:text-mist"
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="h-5 w-5" />
            <span>{pending ? "Indexing import..." : "Drop or import .mbox, .zip, .pdf, .docx, .txt, images"}</span>
          </button>
        )}
        <input ref={inputRef} type="file" className="hidden" onChange={handleFile} />

        <div className="thin-scrollbar min-h-0 flex-1 overflow-auto px-3 py-4">
          <SourceGroup icon={<Inbox className="h-4 w-4" />} title={sourceGroupTitle} count={sources.length} active={sources.length > 0}>
            {sources.map((source) => (
              <SourceRow key={`${source.path}:${source.name}`} icon={<FileArchive className="h-4 w-4" />} label={source.name} meta={formatBytes(source.bytes)} />
            ))}
            {state && sources.length === 0 ? <EmptyRow label={query ? "No matching uploaded sources" : "No uploaded sources indexed yet"} /> : null}
          </SourceGroup>

          <SourceGroup icon={<FileText className="h-4 w-4" />} title="Indexed documents" count={documents.length}>
            {documents.slice(0, 10).map((document) => (
              <SourceRow key={document.id} icon={<FileText className="h-4 w-4" />} label={document.title} meta={document.sourceType} />
            ))}
            {state && documents.length === 0 ? <EmptyRow label={query ? "No matching indexed documents" : "No corpus index loaded"} /> : null}
          </SourceGroup>

          <div className="mt-5 border-t border-line pt-4">
            <div className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase text-muted">
              <Network className="h-3.5 w-3.5" />
              Knowledge Graph
            </div>
            {graph && activeNodeIds && themeMode && simulationTheme && clusterColors && onSelectNode ? (
              <div className="relative mb-4 h-48 w-full overflow-hidden rounded-md border border-line bg-black">
                <BrainGraph
                  graph={graph}
                  activeNodeIds={activeNodeIds}
                  selectedNodeId={selectedNodeId ?? null}
                  processing={queryPending}
                  themeMode={themeMode}
                  simulationTheme={simulationTheme}
                  clusterColors={clusterColors}
                  onSelectNode={onSelectNode}
                />
              </div>
            ) : (
              <div className="mb-4 rounded-md border border-dashed border-line px-3 py-4 text-xs text-muted">
                Graph not available yet.
              </div>
            )}

            <div className="mb-2 mt-4 flex items-center gap-2 text-[11px] font-medium uppercase text-muted">
              <Tags className="h-3.5 w-3.5" />
              Collections
            </div>
            {tagCounts.length > 0 ? (
              tagCounts.map(([label, count]) => (
                <div key={label} className="flex items-center justify-between rounded-md px-2 py-2 text-xs text-muted hover:bg-white/[0.04] hover:text-mist">
                  <span>{label}</span>
                  <span className="rounded border border-line px-2 py-0.5 text-[10px]">{count.toLocaleString()}</span>
                </div>
              ))
            ) : (
              <div className="rounded-md border border-dashed border-line px-3 py-4 text-xs text-muted">
                Collections appear after real memories are indexed.
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-line px-4 py-3 text-xs text-muted">
          <a className="font-semibold text-mist hover:text-amber" href="https://themisty.com" rel="noreferrer" target="_blank">
            Developed by The Misty
          </a>
          <div>Copyright 2026 Krishna Gupta. All rights reserved.</div>
          <a className="mt-1 inline-flex rounded border border-line px-2 py-1 text-[11px] text-muted hover:border-amber/50 hover:text-mist" href="mailto:krishna@themisty.com">
            Contact
          </a>
        </div>
      </div>
    </aside>
  );
}

function SourceGroup({
  title,
  count,
  icon,
  active,
  children
}: {
  title: string;
  count: number;
  icon: React.ReactNode;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-4">
      <div className="mb-1 flex items-center justify-between rounded-md px-2 py-2 text-xs text-mist">
        <div className="flex min-w-0 items-center gap-2">
          {icon}
          <span className="truncate">{title}</span>
          {active ? <span className="h-1.5 w-1.5 rounded-full bg-bio" /> : null}
        </div>
        <span className="rounded border border-line px-2 py-0.5 text-[10px] text-muted">{count.toLocaleString()}</span>
      </div>
      <div className="space-y-1 pl-3">{children}</div>
    </section>
  );
}

function SourceRow({ icon, label, meta }: { icon: React.ReactNode; label: string; meta: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md px-2 py-2 text-xs text-muted hover:bg-white/[0.04] hover:text-mist">
      <div className="flex min-w-0 items-center gap-2">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <span className="shrink-0 text-[10px]">{meta}</span>
    </div>
  );
}

function EmptyRow({ label }: { label: string }) {
  return <div className="rounded-md border border-dashed border-line px-3 py-4 text-xs text-muted">{label}</div>;
}

function countTags(state: BrainState | null): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const document of state?.documents ?? []) {
    for (const tag of document.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries()).sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
}

function matchesQuery(value: string, query: string): boolean {
  return !query.trim() || value.toLowerCase().includes(query.trim().toLowerCase());
}

function sourceGroupLabel(sources: Array<{ name: string; path: string; note: string }>): string {
  if (sources.length === 0) {
    return "Uploaded sources";
  }
  const text = sources.map((source) => `${source.name} ${source.path} ${source.note}`).join(" ").toLowerCase();
  if (text.includes("whatsapp")) {
    return "WhatsApp uploads";
  }
  if (text.includes("gmail") || text.includes("mbox") || text.includes("mail")) {
    return "Email uploads";
  }
  if (text.includes("drive") || text.includes("docs") || text.includes("folder")) {
    return "Drive uploads";
  }
  return "Uploaded sources";
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) {
    return "";
  }
  if (bytes >= 1_000_000_000) {
    return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  }
  return `${(bytes / 1_000_000).toFixed(0)} MB`;
}
