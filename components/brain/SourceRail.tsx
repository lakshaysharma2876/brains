"use client";

import { ChangeEvent, useRef } from "react";
import { CalendarDays, FileArchive, Folder, ImageIcon, Inbox, Plus, Search, Upload } from "lucide-react";
import type { BrainState } from "./types";

export function SourceRail({ state, onImport, pending }: { state: BrainState | null; onImport: (file: File) => void; pending: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);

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
            <button className="text-muted hover:text-mist" onClick={() => inputRef.current?.click()} aria-label="Add source">
              <Plus className="h-4 w-4" />
            </button>
            <button className="text-muted hover:text-mist" aria-label="Search sources">
              <Search className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button
          className="mx-4 mt-4 flex min-h-24 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-white/25 bg-white/[0.03] px-3 text-center text-xs text-muted hover:border-cyan/50 hover:text-mist"
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="h-5 w-5" />
          <span>{pending ? "Indexing import..." : "Drop or import .mbox, .zip, .pdf, .docx, .txt, images"}</span>
        </button>
        <input ref={inputRef} type="file" className="hidden" onChange={handleFile} />

        <div className="thin-scrollbar min-h-0 flex-1 overflow-auto px-3 py-4">
          <SourceGroup icon={<Inbox className="h-4 w-4" />} title="Tong Dats Gmail Export" count={state?.sources.length ?? 5} active>
            {(state?.sources ?? []).map((source) => (
              <SourceRow key={source.name} icon={<FileArchive className="h-4 w-4" />} label={source.name} meta={formatBytes(source.bytes)} />
            ))}
          </SourceGroup>

          <SourceGroup icon={<Folder className="h-4 w-4" />} title="Documents" count={3214}>
            <SourceRow icon={<CalendarDays className="h-4 w-4" />} label="Recent briefs" meta="128 files" />
            <SourceRow icon={<ImageIcon className="h-4 w-4" />} label="Images" meta="2,931 files" />
          </SourceGroup>

          <div className="mt-5 border-t border-line pt-4">
            <div className="mb-2 text-[11px] font-medium uppercase text-muted">Smart collections</div>
            {["Recent 30 days", "High priority", "Follow ups", "Contracts and legal", "People"].map((label, index) => (
              <div key={label} className="flex items-center justify-between rounded-md px-2 py-2 text-xs text-muted hover:bg-white/[0.04] hover:text-mist">
                <span>{label}</span>
                <span className="rounded border border-line px-2 py-0.5 text-[10px]">{[4219, 1083, 892, 1144, 2341][index].toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-line px-4 py-3 text-xs text-muted">
          <div className="font-semibold text-mist">Misty Interactive Studios</div>
          <div>themisty.com / Krishna Gupta</div>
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

function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000_000) {
    return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  }
  return `${(bytes / 1_000_000).toFixed(0)} MB`;
}
