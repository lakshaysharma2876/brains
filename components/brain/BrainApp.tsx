"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, useTransition } from "react";
import { BrainCircuit, Database, Download, Network, Settings, Sparkles } from "lucide-react";
import { ChatPanel } from "./ChatPanel";
import { Inspector } from "./Inspector";
import { SkillManager } from "./SkillManager";
import { SourceRail } from "./SourceRail";
import { StatusBar } from "./StatusBar";
import type { BrainState, ChatMessage, NodeDetail, QueryResponse } from "./types";

const BrainGraph = dynamic(() => import("./BrainGraph").then((module) => module.BrainGraph), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-muted">Initializing graph renderer...</div>
});

const initialMessages: ChatMessage[] = [
  {
    id: "welcome",
    role: "assistant",
    content:
      "No Tong Guan corpus index is loaded yet. I will not answer memory questions until a real brain index is connected."
  }
];

export function BrainApp() {
  const [state, setState] = useState<BrainState | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [nodeDetail, setNodeDetail] = useState<NodeDetail | null>(null);
  const [activeNodeIds, setActiveNodeIds] = useState<string[]>([]);
  const [skillPanelOpen, setSkillPanelOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    void refreshState();
  }, []);

  const latestCost = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messages[index].cost) {
        return messages[index].cost;
      }
    }
    return undefined;
  }, [messages]);

  async function refreshState() {
    const response = await fetch("/api/brain/state", { cache: "no-store" });
    setState((await response.json()) as BrainState);
  }

  async function handleQuery(question: string) {
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: question
    };
    setMessages((current) => [...current, userMessage]);

    const response = await fetch("/api/brain/query", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question, model: "gpt-5.5" })
    });
    const json = (await response.json()) as QueryResponse;
    setActiveNodeIds(json.activatedNodeIds);
    setState((current) => (current ? { ...current, graph: json.graph } : current));
    setMessages((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        role: "assistant",
        content: json.answer,
        citations: json.citations,
        cost: json.cost
      }
    ]);

    if (json.activatedNodeIds[0]) {
      await handleSelectNode(json.activatedNodeIds[0]);
    }
  }

  async function handleSelectNode(nodeId: string) {
    setSelectedNodeId(nodeId);
    const response = await fetch(`/api/brain/node/${encodeURIComponent(nodeId)}`, { cache: "no-store" });
    if (response.ok) {
      setNodeDetail((await response.json()) as NodeDetail);
    }
  }

  async function handleImport(file: File) {
    const content = await file.text();
    const response = await fetch("/api/brain/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: file.name, content: content.slice(0, 1_000_000) })
    });
    const json = (await response.json()) as { state: BrainState };
    setState(json.state);
    setMessages((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        role: "assistant",
        content: `Imported ${file.name} into a temporary in-memory index. Run the offline Tong Guan ingestion job for the real email corpus.`
      }
    ]);
  }

  async function handleSkillsUpdate(markdown: string) {
    const response = await fetch("/api/brain/skills", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ markdown })
    });
    const json = (await response.json()) as Pick<BrainState, "skills">;
    setState((current) => (current ? { ...current, skills: json.skills } : current));
  }

  return (
    <main className="grid h-dvh w-dvw grid-rows-[52px_1fr_72px] overflow-hidden bg-void text-mist">
      <header className="flex items-center justify-between border-b border-line bg-black/70 px-3 backdrop-blur-xl">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-white/5">
            <BrainCircuit className="h-5 w-5 text-bio" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">Second Brain</div>
            <div className="hidden truncate text-[11px] text-muted sm:block">Misty Interactive Studios Inc / Tong Dats</div>
          </div>
        </div>
        <nav className="hidden items-center gap-1 text-xs text-muted md:flex">
          <TopNavItem active icon={<Network className="h-4 w-4" />} label="Graph" />
          <TopNavItem icon={<Database className="h-4 w-4" />} label="Datasets" />
          <TopNavItem icon={<Sparkles className="h-4 w-4" />} label="Cost" />
          <button
            className="ml-2 flex h-8 items-center gap-2 rounded-md border border-line bg-white/[0.04] px-3 text-mist hover:border-bio/40"
            onClick={() => setSkillPanelOpen(true)}
          >
            <Settings className="h-4 w-4" />
            Skills
          </button>
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <select className="h-8 w-[106px] rounded-md border border-line bg-panel px-2 text-xs text-mist outline-none">
            <option>gpt-5.5</option>
            <option>gpt-5.4</option>
            <option>gpt-5.4 mini</option>
          </select>
          <a
            href="/api/brain/export?format=rag"
            className="hidden h-8 items-center gap-2 rounded-md border border-line bg-white/[0.04] px-3 text-xs text-mist hover:border-cyan/40 sm:flex"
          >
            <Download className="h-4 w-4" />
            Export
          </a>
        </div>
      </header>

      <section className="brain-workspace min-h-0">
        <SourceRail state={state} onImport={(file) => startTransition(() => void handleImport(file))} pending={isPending} />
        <section className="relative min-h-0 overflow-hidden border-x border-line bg-black">
          <div className="absolute left-4 top-4 z-10 flex items-center gap-2">
            <div className="rounded-md border border-line bg-black/70 px-3 py-2 text-xs text-muted backdrop-blur-xl">
              {state
                ? `${state.stats.visualNodeCount.toLocaleString()} visual nodes / ${state.stats.chunkCount.toLocaleString()} embedded chunks`
                : "Loading graph"}
            </div>
            <button className="rounded-md border border-line bg-black/70 px-3 py-2 text-xs text-mist backdrop-blur-xl">3D</button>
          </div>
          {state && state.stats.chunkCount === 0 ? (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 text-center">
              <div className="max-w-md rounded-md border border-line bg-black/75 p-5 text-sm text-muted backdrop-blur-xl">
                <div className="mb-2 text-base font-semibold text-mist">Corpus not indexed</div>
                <div>{state.corpus.nextStep}</div>
              </div>
            </div>
          ) : null}
          <BrainGraph
            graph={state?.graph ?? null}
            activeNodeIds={activeNodeIds}
            selectedNodeId={selectedNodeId}
            onSelectNode={(nodeId) => void handleSelectNode(nodeId)}
          />
          <div className="pointer-events-none absolute bottom-5 left-1/2 z-10 hidden -translate-x-1/2 rounded-md border border-line bg-black/65 px-4 py-2 text-[11px] text-muted backdrop-blur-xl md:block">
            Relevance: <span className="text-cyan">cyan</span> / Activity: <span className="text-bio">green</span> / Cost:
            <span className="text-amber"> 30% markup</span>
          </div>
        </section>
        <aside className="brain-side min-h-0 border-l border-line bg-panel/95">
          <ChatPanel messages={messages} pending={isPending} onSubmit={(question) => startTransition(() => void handleQuery(question))} />
          <Inspector detail={nodeDetail} activeNodeIds={activeNodeIds} onOpenSkills={() => setSkillPanelOpen(true)} />
        </aside>
      </section>

      <StatusBar state={state} latestCost={latestCost} />
      {skillPanelOpen ? (
        <SkillManager
          skills={state?.skills ?? []}
          onClose={() => setSkillPanelOpen(false)}
          onSave={(markdown) => startTransition(() => void handleSkillsUpdate(markdown))}
        />
      ) : null}
    </main>
  );
}

function TopNavItem({ icon, label, active = false }: { icon: React.ReactNode; label: string; active?: boolean }) {
  return (
    <button
      className={[
        "flex h-9 items-center gap-2 border-b px-3",
        active ? "border-bio text-mist" : "border-transparent hover:border-white/20 hover:text-mist"
      ].join(" ")}
    >
      {icon}
      {label}
    </button>
  );
}
