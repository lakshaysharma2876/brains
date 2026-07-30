"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Database,
  Download,
  Eye,
  EyeOff,
  Loader2,
  MessageSquareText,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Share2,
  Sparkles,
  Sun,
  Trash2,
  X
} from "lucide-react";
import { ChatPanel } from "./ChatPanel";
import { BrainHQMark } from "./BrainHQBrand";
import { ClientSettingsPanel } from "./ClientSettingsPanel";
import { Inspector } from "./Inspector";
import { SkillManager } from "./SkillManager";
import { SourceRail } from "./SourceRail";
import { StatusBar } from "./StatusBar";
import type { ChatModel } from "@/lib/core/cost";
import type { ActivatedGraph, SemanticGraph } from "@/lib/core/types";
import type { BrainState, ChatMessage, NodeDetail, QueryResponse } from "./types";
import {ApiKeyModal} from "./ApiKeyModal";
import { NeuralGraphModal } from "./NeuralGraphModal";
import { useKnowledgeGraphStore } from "@/lib/client/knowledge-graph-store";
import {
  createGraphNodeFallbackDetail,
  filterGraphWithSourceTrail,
  resolveGraphPresentation,
  shouldApplyBrainQueryResponse,
  shouldApplyKnowledgeGraphResponse
} from "./graph-visualization";

const BrainGraph = dynamic(() => import("./BrainGraph").then((module) => module.BrainGraph), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-muted">Initializing graph renderer...</div>
});

const KnowledgeGraphScene = dynamic(() => import("./KnowledgeGraphScene").then((module) => module.KnowledgeGraphScene), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-muted">Initializing knowledge graph renderer...</div>
});

const CHAT_MODELS: ChatModel[] = ["gpt-5.5", "gpt-5.4", "gpt-5.4-mini"];
const CLIENT_NAME = process.env.NEXT_PUBLIC_BRAINHQ_CLIENT_NAME || "Client";
const DEFAULT_ASSISTANT_NAME = process.env.NEXT_PUBLIC_BRAINHQ_ASSISTANT_NAME || "BrainHQ";
const CLIENT_PATH = process.env.NEXT_PUBLIC_BRAINHQ_CLIENT_PATH || "/";

type AppMode = "admin" | "client";
type ViewMode = "graph" | "datasets" | "cost";
type ThemeMode = "dark" | "light";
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
  | "knowledge-weave"
  | "knowledge-graph-workflow";

const SIMULATION_THEMES: Array<{ id: SimulationThemeId; label: string }> = [
  { id: "knowledge-graph-workflow", label: "Knowledge Graph" },
  { id: "knowledge-weave", label: "Knowledge Weave" },
  { id: "fluid-light", label: "Fluid Web" },
  { id: "crimson-synapse", label: "Crimson Synapse" },
  { id: "white-orbit", label: "White Orbit" },
  { id: "bioelectric-reef", label: "Bioelectric Reef" },
  { id: "circular-chord", label: "Circular Chord" },
  { id: "retro-orbital", label: "Retro Orbital" },
  { id: "nostromo-terminal", label: "Nostromo Terminal" },
  { id: "vector-iris", label: "Vector Iris" },
  { id: "cinema-chord", label: "Cinema Chord" },
  { id: "london-bloom", label: "London Bloom" },
  { id: "data-cathedral", label: "Data Cathedral" },
  { id: "soft-boundary", label: "Soft Boundary" }
];

const initialMessages: ChatMessage[] = [
  {
    id: "welcome",
    role: "assistant",
    content: `${DEFAULT_ASSISTANT_NAME} is loading ${CLIENT_NAME}'s private memory. Ask about projects, people, decisions, documents, or connected sources.`
  }
];

type ChatSessionSummary = {
  id: string;
  title: string;
  summary: string;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
};

const CLIENT_ID = process.env.NEXT_PUBLIC_BRAINHQ_CLIENT_ID || "client";
const IS_TONG_CLIENT =
  CLIENT_ID.toLowerCase() === "tong" ||
  CLIENT_NAME.toLowerCase().includes("tong") ||
  DEFAULT_ASSISTANT_NAME.toLowerCase() === "tony g";

function clientStorageKey(key: string) {
  return IS_TONG_CLIENT ? `tony-g-${key}` : `brainhq-${CLIENT_ID}-${key}`;
}

export function BrainApp({ mode = "admin" }: { mode?: AppMode }) {
  const [state, setState] = useState<BrainState | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [nodeDetail, setNodeDetail] = useState<NodeDetail | null>(null);
  const [activeNodeIds, setActiveNodeIds] = useState<string[]>([]);
  const [skillPanelOpen, setSkillPanelOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("graph");
  const [clusterFilter, setClusterFilter] = useState("all");
  const [queryPending, setQueryPending] = useState(false);
  const [importPending, setImportPending] = useState(false);
  const [selectedModel, setSelectedModel] = useState<ChatModel>("gpt-5.5");
  const [shareCopied, setShareCopied] = useState(false);
  const [sourceRailOpen, setSourceRailOpen] = useState(true);
  const [chatExpanded, setChatExpanded] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>(IS_TONG_CLIENT ? "light" : "dark");
  const [simulationTheme, setSimulationTheme] = useState<SimulationThemeId>(IS_TONG_CLIENT ? "fluid-light" : "knowledge-weave");
  const [assistantName, setAssistantName] = useState(DEFAULT_ASSISTANT_NAME);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [visualNodesVisible, setVisualNodesVisible] = useState(true);
  const [chatSessionId, setChatSessionId] = useState<string | null>(null);
  const [chatHistoryOpen, setChatHistoryOpen] = useState(false);
  const [chatHistoryLoading, setChatHistoryLoading] = useState(false);
  const [chatSessions, setChatSessions] = useState<ChatSessionSummary[]>([]);
  const [chatHistoryError, setChatHistoryError] = useState("");
  const [learningNotice, setLearningNotice] = useState("");
  const [lastQueryHadKnowledgeGraph, setLastQueryHadKnowledgeGraph] = useState(false);
  const clientMode = mode === "client";
  const [apiKeyOpen, setApiKeyOpen] = useState(false);
  const [neuralGraphOpen, setNeuralGraphOpen] = useState(false);
  const welcomeMessage = useMemo(() => (state ? createWelcomeMessage(state, clientMode, assistantName) : initialMessages[0]), [assistantName, clientMode, state]);
  const restoredClientStateRef = useRef(false);
  const restoredChatSessionRef = useRef(false);
  const simulationThemeRef = useRef<SimulationThemeId>(simulationTheme);
  const simulationThemeVersionRef = useRef(0);
  const brainRequestVersionRef = useRef(0);
  const updateSimulationTheme = useCallback((nextTheme: SimulationThemeId) => {
    if (simulationThemeRef.current !== nextTheme) {
      simulationThemeRef.current = nextTheme;
      simulationThemeVersionRef.current += 1;
    }
    setSimulationTheme(nextTheme);
  }, []);

  const loadChatSessions = useCallback(async () => {
    setChatHistoryLoading(true);
    setChatHistoryError("");
    try {
      const response = await fetch("/api/client/chats", { cache: "no-store" });
      const json = (await response.json().catch(() => null)) as { sessions?: ChatSessionSummary[]; error?: string } | null;
      if (!response.ok || !json?.sessions) {
        throw new Error(json?.error ?? "Could not load chat history.");
      }
      setChatSessions(json.sessions);
    } catch (error) {
      setChatHistoryError(error instanceof Error ? error.message : "Could not load chat history.");
    } finally {
      setChatHistoryLoading(false);
    }
  }, []);

  const loadChatSession = useCallback(
    async (sessionId: string, options: { closePanel?: boolean } = {}) => {
      const requestVersion = ++brainRequestVersionRef.current;
      setQueryPending(false);
      setChatHistoryLoading(true);
      setChatHistoryError("");
      try {
        const response = await fetch(`/api/client/chats/${encodeURIComponent(sessionId)}`, { cache: "no-store" });
        const json = (await response.json().catch(() => null)) as { messages?: Array<ChatMessage & { createdAt?: string }>; error?: string } | null;
        if (!response.ok || !json?.messages) {
          throw new Error(json?.error ?? "Could not load this chat.");
        }
        if (!shouldApplyBrainQueryResponse(requestVersion, brainRequestVersionRef.current)) {
          return;
        }
        setChatSessionId(sessionId);
        setMessages(json.messages.length ? json.messages.map((message) => ({ ...message, id: message.id || crypto.randomUUID() })) : [welcomeMessage]);
        setSelectedNodeId(null);
        setNodeDetail(null);
        setActiveNodeIds([]);
        setLastQueryHadKnowledgeGraph(false);
        useKnowledgeGraphStore.getState().clear();
        if (options.closePanel !== false) {
          setChatHistoryOpen(false);
        }
      } catch (error) {
        if (shouldApplyBrainQueryResponse(requestVersion, brainRequestVersionRef.current)) {
          setChatHistoryError(error instanceof Error ? error.message : "Could not load this chat.");
        }
      } finally {
        if (shouldApplyBrainQueryResponse(requestVersion, brainRequestVersionRef.current)) {
          setChatHistoryLoading(false);
        }
      }
    },
    [welcomeMessage]
  );

  useEffect(() => {
    void refreshState();
  }, []);

  useEffect(() => {
    if (restoredClientStateRef.current) {
      return;
    }
    restoredClientStateRef.current = true;
    const savedTheme = window.localStorage.getItem(clientStorageKey("theme"));
    if (savedTheme === "light" || savedTheme === "dark") {
      setThemeMode(savedTheme);
    }
    const savedSimulationTheme = window.localStorage.getItem(clientStorageKey("simulation-theme"));
    if (isSimulationThemeId(savedSimulationTheme)) {
      updateSimulationTheme(savedSimulationTheme);
    }
    const savedVisualNodes = window.localStorage.getItem(clientStorageKey("visual-nodes-visible"));
    if (savedVisualNodes === "false") {
      setVisualNodesVisible(false);
    }
    const savedChatSessionId = window.localStorage.getItem(clientStorageKey("chat-session-id"));
    if (savedChatSessionId) {
      setChatSessionId(savedChatSessionId);
      void loadChatSession(savedChatSessionId, { closePanel: false });
    }
    void loadChatSessions();
  }, [loadChatSession, loadChatSessions, updateSimulationTheme]);

  useEffect(() => {
    if (!clientMode) {
      return;
    }
    const savedAssistantName = window.localStorage.getItem(clientStorageKey("assistant-name"));
    if (savedAssistantName) {
      setAssistantName(savedAssistantName);
    }
    const params = new URLSearchParams(window.location.search);
    if (params.has("settings")) {
      setSettingsOpen(true);
    }
    void fetch("/api/client/settings", { cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<{ settings: { assistantName: string } }>) : null))
      .then((json) => {
        if (json?.settings.assistantName) {
          setAssistantName(json.settings.assistantName);
        }
      })
      .catch(() => undefined);
  }, [clientMode]);

  useEffect(() => {
    window.localStorage.setItem(clientStorageKey("theme"), themeMode);
  }, [themeMode]);

  useEffect(() => {
    window.localStorage.setItem(clientStorageKey("simulation-theme"), simulationTheme);
  }, [simulationTheme]);

  useEffect(() => {
    simulationThemeRef.current = simulationTheme;
    if (simulationTheme !== "knowledge-graph-workflow") {
      setLastQueryHadKnowledgeGraph(false);
      useKnowledgeGraphStore.getState().clear();
    }
  }, [simulationTheme]);

  useEffect(() => {
    if (clientMode) {
      window.localStorage.setItem(clientStorageKey("assistant-name"), assistantName);
    }
  }, [assistantName, clientMode]);

  useEffect(() => {
    if (restoredChatSessionRef.current || chatSessions.length === 0) {
      return;
    }
    const savedChatSessionId = window.localStorage.getItem(clientStorageKey("chat-session-id"));
    if (savedChatSessionId) {
      return;
    }
    restoredChatSessionRef.current = true;
    void loadChatSession(chatSessions[0].id, { closePanel: false });
  }, [chatSessions, loadChatSession]);

  useEffect(() => {
    window.localStorage.setItem(clientStorageKey("visual-nodes-visible"), String(visualNodesVisible));
  }, [visualNodesVisible]);

  useEffect(() => {
    if (chatSessionId) {
      window.localStorage.setItem(clientStorageKey("chat-session-id"), chatSessionId);
    }
  }, [chatSessionId]);

  useEffect(() => {
    if (!state || messages.length !== 1 || messages[0]?.id !== "welcome" || messages[0].content === welcomeMessage.content) {
      return;
    }
    setMessages([welcomeMessage]);
  }, [messages, state, welcomeMessage]);

  useEffect(() => {
    if (!state || clusterFilter === "all") {
      return;
    }
    if (!state.graph.clusters.some((cluster) => cluster.id === clusterFilter)) {
      setClusterFilter("all");
    }
  }, [clusterFilter, state]);

  useEffect(() => {
    if (clientMode && viewMode === "cost") {
      setViewMode("graph");
    }
  }, [clientMode, viewMode]);

  const latestCost = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messages[index].cost) {
        return messages[index].cost;
      }
    }
    return undefined;
  }, [messages]);

  const visibleGraph = useMemo(() => filterGraph(state?.graph ?? null, clusterFilter), [clusterFilter, state?.graph]);
  const visibleActiveNodeIds = useMemo(() => filterActiveNodeIds(activeNodeIds, visibleGraph), [activeNodeIds, visibleGraph]);
  const clusterColors = useMemo(() => createClusterColorMap(state?.graph.clusters ?? [], simulationTheme), [simulationTheme, state?.graph.clusters]);
  const graphPresentation = resolveGraphPresentation(simulationTheme, lastQueryHadKnowledgeGraph);

  async function refreshState(requestVersion?: number) {
    const response = await fetch("/api/brain/state", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Failed to load brain state: ${response.status}`);
    }
    const nextState = (await response.json()) as BrainState;
    if (
      requestVersion === undefined ||
      shouldApplyBrainQueryResponse(requestVersion, brainRequestVersionRef.current)
    ) {
      setState(nextState);
    }
  }

  async function handleQuery(question: string) {
    const requestVersion = ++brainRequestVersionRef.current;
    setChatHistoryLoading(false);
    const requestedSimulationTheme = simulationTheme;
    const requestedThemeVersion = simulationThemeVersionRef.current;
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: question
    };
    setMessages((current) => [...current, userMessage]);
    setClusterFilter("all");
    setSelectedNodeId(null);
    setNodeDetail(null);
    setActiveNodeIds([]);
    setQueryPending(true);
    if (requestedSimulationTheme === "knowledge-graph-workflow") {
      setLastQueryHadKnowledgeGraph(false);
      const store = useKnowledgeGraphStore.getState();
      store.clear();
      store.setLoading(true);
    }

    try {
      const response = await fetch("/api/brain/query", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question,
          model: selectedModel,
          sessionId: chatSessionId,
          simulationTheme: requestedSimulationTheme,
          history: messages.slice(-40).map((message) => ({
            role: message.role,
            content: message.content
          }))
        })
      });
      if (!response.ok) {
        throw new Error(`Query failed: ${response.status}`);
      }
      const json = (await response.json()) as QueryResponse;
      if (!shouldApplyBrainQueryResponse(requestVersion, brainRequestVersionRef.current)) {
        return;
      }
      if (json.sessionId) {
        setChatSessionId(json.sessionId);
      }
      setLearningNotice(
        json.chatPersistenceWarning ??
          (json.learning
          ? json.learning.mode === "forced"
            ? "Saved to long-term memory."
            : "A preference was saved to long-term memory."
          : "")
      );
      void loadChatSessions();
      
      if (
        shouldApplyKnowledgeGraphResponse(
          requestedSimulationTheme,
          requestedThemeVersion,
          simulationThemeRef.current,
          simulationThemeVersionRef.current
        )
      ) {
        const store = useKnowledgeGraphStore.getState();
        if (json.knowledgeGraph?.nodes.length) {
          setLastQueryHadKnowledgeGraph(true);
          store.setGraph(json.knowledgeGraph.nodes, json.knowledgeGraph.edges);
        } else {
          setLastQueryHadKnowledgeGraph(false);
          store.clear();
        }
        store.setLoading(false);
      }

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

      const firstNodeId = json.activatedNodeIds[0];
      if (firstNodeId) {
        await handleSelectNode(firstNodeId, json.graph, requestVersion);
      }
    } catch (error) {
      if (!shouldApplyBrainQueryResponse(requestVersion, brainRequestVersionRef.current)) {
        return;
      }
      if (
        shouldApplyKnowledgeGraphResponse(
          requestedSimulationTheme,
          requestedThemeVersion,
          simulationThemeRef.current,
          simulationThemeVersionRef.current
        )
      ) {
        setLastQueryHadKnowledgeGraph(false);
        useKnowledgeGraphStore.getState().clear();
      }
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `I could not complete that request. ${error instanceof Error ? error.message : "Unknown error"}`
        }
      ]);
    } finally {
      if (shouldApplyBrainQueryResponse(requestVersion, brainRequestVersionRef.current)) {
        setQueryPending(false);
      }
    }
  }

  async function handleSelectNode(
    nodeId: string,
    fallbackGraph: SemanticGraph | ActivatedGraph | null = state?.graph ?? null,
    requestVersion?: number
  ) {
    setSelectedNodeId(nodeId);
    const response = await fetch(`/api/brain/node/${encodeURIComponent(nodeId)}`, { cache: "no-store" });
    if (
      requestVersion !== undefined &&
      !shouldApplyBrainQueryResponse(requestVersion, brainRequestVersionRef.current)
    ) {
      return;
    }
    if (response.ok) {
      setNodeDetail((await response.json()) as NodeDetail);
    } else {
      setNodeDetail(fallbackGraph ? createGraphNodeFallbackDetail(fallbackGraph, nodeId) : null);
    }
  }

  async function handleNewChat() {
    const requestVersion = ++brainRequestVersionRef.current;
    setQueryPending(false);
    setChatHistoryLoading(false);
    setMessages([welcomeMessage]);
    setSelectedNodeId(null);
    setNodeDetail(null);
    setActiveNodeIds([]);
    setLastQueryHadKnowledgeGraph(false);
    useKnowledgeGraphStore.getState().clear();
    let nextSessionId = `chat-${crypto.randomUUID()}`;
    try {
      const response = await fetch("/api/client/chats", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId: nextSessionId })
      });
      const json = (await response.json().catch(() => null)) as { session?: { id: string }; error?: string } | null;
      if (response.ok && json?.session?.id) {
        nextSessionId = json.session.id;
      }
    } catch {
      // Fall back to a client-generated session id if the API is unavailable.
    }
    setChatSessionId(nextSessionId);
    window.localStorage.setItem(clientStorageKey("chat-session-id"), nextSessionId);
    await refreshState(requestVersion);
    void loadChatSessions();
  }

  async function openChatHistory() {
    setChatHistoryOpen(true);
    await loadChatSessions();
  }

  async function handleImport(file: File) {
    setImportPending(true);
    try {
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
          content: `Imported ${file.name} into a temporary in-memory index. Run the offline ingestion job for durable corpus updates.`
        }
      ]);
    } finally {
      setImportPending(false);
    }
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

  async function handleCopyClientLink() {
    const url = `${window.location.origin}${CLIENT_PATH}`;
    await navigator.clipboard.writeText(url);
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 1800);
  }

  const handleDeleteChatSession = useCallback(
    async (sessionId: string, event: React.MouseEvent) => {
      event.stopPropagation();
      try {
        const response = await fetch(`/api/client/chats/${encodeURIComponent(sessionId)}`, {
          method: "DELETE"
        });
        if (!response.ok) {
          throw new Error("Failed to delete chat session.");
        }
        setChatSessions((prev) => prev.filter((s) => s.id !== sessionId));
        if (chatSessionId === sessionId) {
          void handleNewChat();
        }
      } catch (err) {
        setChatHistoryError(err instanceof Error ? err.message : "Failed to delete chat session.");
      }
    },
    [chatSessionId, handleNewChat]
  );

  return (
    <main
      data-theme={themeMode}
      className={[
        "brain-shell grid h-dvh w-dvw overflow-hidden bg-void text-mist",
        clientMode ? "grid-rows-[52px_1fr]" : "grid-rows-[52px_1fr_104px]"
      ].join(" ")}
    >
      <header className="flex items-center justify-between border-b border-line bg-black/70 px-3 backdrop-blur-xl">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            aria-label={sourceRailOpen ? "Hide sources" : "Show sources"}
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-white/[0.04] text-muted hover:border-amber/50 hover:text-mist md:flex"
            onClick={() => setSourceRailOpen((current) => !current)}
            type="button"
          >
            {sourceRailOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
          </button>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#d7ff45] shadow-[0_0_18px_rgba(215,255,69,0.18)]">
            <BrainHQMark tone="ink" className="h-5 w-5 [&_i]:bg-black" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">BrainHQ</div>
            <div className="hidden truncate text-[11px] text-muted sm:block">
              {clientMode ? `${assistantName} / ${CLIENT_NAME}'s Second Brain` : "Misty Interactive Studios Inc"}
            </div>
          </div>
        </div>
        <nav className="hidden items-center gap-1 text-xs text-muted md:flex">
          <TopNavItem active={viewMode === "graph"} icon={<Network className="h-4 w-4" />} label="Graph" onClick={() => setViewMode("graph")} />
          {clientMode ? null : <TopNavItem active={viewMode === "datasets"} icon={<Database className="h-4 w-4" />} label="Datasets" onClick={() => setViewMode("datasets")} />}
          {clientMode ? null : (
            <TopNavItem active={viewMode === "cost"} icon={<Sparkles className="h-4 w-4" />} label="Cost" onClick={() => setViewMode("cost")} />
          )}
          {clientMode ? (
            <button
              className="ml-2 flex h-8 items-center gap-2 rounded-md border border-line bg-white/[0.04] px-3 text-mist hover:border-bio/40"
              onClick={() => setSettingsOpen(true)}
              type="button"
            >
              <Settings className="h-4 w-4" />
              Settings
            </button>
          ) : (
            <button
              className="ml-2 flex h-8 items-center gap-2 rounded-md border border-line bg-white/[0.04] px-3 text-mist hover:border-bio/40"
              onClick={() => setSkillPanelOpen(true)}
            >
              <Settings className="h-4 w-4" />
              Skills
            </button>
          )}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          {clientMode ? (
            <button
              aria-label="Open settings"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-white/[0.04] text-muted hover:border-amber/50 hover:text-mist md:hidden"
              onClick={() => setSettingsOpen(true)}
              type="button"
            >
              <Settings className="h-4 w-4" />
            </button>
          ) : null}
          <button
            aria-label={themeMode === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-white/[0.04] text-muted hover:border-amber/50 hover:text-mist"
            onClick={() => setThemeMode((current) => (current === "dark" ? "light" : "dark"))}
            type="button"
          >
            {themeMode === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          {clientMode ? (
            <button
              aria-label={visualNodesVisible ? "Hide visual nodes" : "Show visual nodes"}
              className="flex h-8 w-8 items-center justify-center gap-2 rounded-md border border-line bg-white/[0.04] text-xs text-mist hover:border-cyan/40 lg:w-auto lg:px-3"
              onClick={() => setVisualNodesVisible((current) => !current)}
              type="button"
            >
              {visualNodesVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              <span className="hidden lg:inline">{visualNodesVisible ? "Hide visual nodes" : "Show visual nodes"}</span>
            </button>
          ) : null}
          <select
            aria-label="Simulation theme"
            className="h-8 w-[124px] rounded-md border border-line bg-panel px-2 text-xs text-mist outline-none sm:w-[166px]"
            value={simulationTheme}
            onChange={(event) => updateSimulationTheme(event.target.value as SimulationThemeId)}
          >
            {SIMULATION_THEMES.map((theme) => (
              <option key={theme.id} value={theme.id}>
                {theme.label}
              </option>
            ))}
          </select>
          {clientMode ? null : (
            <button
              className="hidden h-8 items-center gap-2 rounded-md border border-line bg-white/[0.04] px-3 text-xs text-mist hover:border-bio/40 lg:flex"
              onClick={() => void handleCopyClientLink()}
              type="button"
            >
              {shareCopied ? <Check className="h-4 w-4 text-bio" /> : <Share2 className="h-4 w-4" />}
              {shareCopied ? "Copied" : "Client link"}
            </button>
          )}
          {clientMode ? null : (
            <select
              className="h-8 w-[116px] rounded-md border border-line bg-panel px-2 text-xs text-mist outline-none"
              value={selectedModel}
              onChange={(event) => setSelectedModel(event.target.value as ChatModel)}
            >
              {CHAT_MODELS.map((model) => (
                <option key={model} value={model}>
                  {model}
                </option>
              ))}
            </select>
          )}
          {clientMode ? null : (
            <a
              href="/api/brain/export?format=rag"
              className="hidden h-8 items-center gap-2 rounded-md border border-line bg-white/[0.04] px-3 text-xs text-mist hover:border-cyan/40 sm:flex"
            >
              <Download className="h-4 w-4" />
              Export
            </a>
          )}
        </div>
      </header>

      <section
        className={[
          "brain-workspace min-h-0",
          sourceRailOpen ? "" : "source-collapsed",
          chatExpanded ? "chat-expanded" : "",
          visualNodesVisible ? "" : "visual-hidden"
        ].join(" ")}
      >
        <SourceRail
          state={state}
          onImport={(file) => void handleImport(file)}
          pending={importPending}
          readOnly={clientMode}
          graph={visibleGraph}
          activeNodeIds={visibleActiveNodeIds}
          selectedNodeId={selectedNodeId}
          queryPending={queryPending}
          themeMode={themeMode}
          simulationTheme={simulationTheme}
          clusterColors={clusterColors}
          onSelectNode={(nodeId) => void handleSelectNode(nodeId)}
          onOpenNeuralGraph={() => setNeuralGraphOpen(true)}
        />
        {visualNodesVisible ? (
          <section className="brain-graph-stage relative min-h-0 overflow-hidden border-x border-line bg-black">
            <GraphChrome
              state={state}
              clusterFilter={clusterFilter}
              clusterColors={clusterColors}
              onClusterFilter={setClusterFilter}
              processing={queryPending}
            />
            {state && state.stats.chunkCount === 0 ? (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 text-center">
                <div className="max-w-md rounded-md border border-line bg-black/75 p-5 text-sm text-muted backdrop-blur-xl">
                  <div className="mb-2 text-base font-semibold text-mist">{state.corpus.realEmailCorpusIndexed ? "Visual map pending" : "Corpus not indexed"}</div>
                  <div>{state.corpus.nextStep}</div>
                </div>
              </div>
            ) : null}
            {graphPresentation === "knowledge-graph" ? (
              <KnowledgeGraphScene 
                processing={queryPending}
                hasGraphData={lastQueryHadKnowledgeGraph}
                themeMode={themeMode}
              />
            ) : (
              <BrainGraph
                graph={visibleGraph}
                activeNodeIds={visibleActiveNodeIds}
                selectedNodeId={selectedNodeId}
                processing={queryPending}
                themeMode={themeMode}
                simulationTheme={simulationTheme === "knowledge-graph-workflow" ? "fluid-light" : simulationTheme}
                clusterColors={clusterColors}
                onSelectNode={(nodeId) => void handleSelectNode(nodeId)}
              />
            )}
            {viewMode !== "graph" ? <InsightPanel mode={viewMode} state={state} latestCost={latestCost} /> : null}
          </section>
        ) : null}
        <aside className="brain-side flex min-h-0 flex-col border-l border-line bg-panel/95">
          <ChatPanel
            assistantName={clientMode ? assistantName : "Second Brain"}
            expanded={chatExpanded}
            messages={messages}
            onExpandedChange={setChatExpanded}
            pending={queryPending}
            historyCount={chatSessions.length}
            learningNotice={learningNotice}
            onOpenHistory={() => void openChatHistory()}
            onSubmit={(question) => void handleQuery(question)}
            onNewChat={() => void handleNewChat()}
          />

          <ApiKeyModal
            open={apiKeyOpen}
            onClose={() => setApiKeyOpen(false)}
          />
          <NeuralGraphModal
            open={neuralGraphOpen}
            onClose={() => setNeuralGraphOpen(false)}
            graph={visibleGraph}
            activeNodeIds={visibleActiveNodeIds}
            themeMode={themeMode}
            clusterColors={clusterColors}
            selectedNodeId={selectedNodeId}
            onSelectNode={(nodeId) => void handleSelectNode(nodeId)}
          />
          {chatExpanded ? null : <Inspector detail={nodeDetail} activeNodeIds={activeNodeIds} onOpenSkills={() => setSkillPanelOpen(true)} showSkills={!clientMode} />}
        </aside>
      </section>

      {clientMode ? null : <StatusBar state={state} latestCost={latestCost} model={selectedModel} showCost showModel />}
      {skillPanelOpen ? (
        <SkillManager
          skills={state?.skills ?? []}
          onClose={() => setSkillPanelOpen(false)}
          onSave={(markdown) => void handleSkillsUpdate(markdown)}
        />
      ) : null}
      {settingsOpen && clientMode ? (
        <ClientSettingsPanel
          assistantName={assistantName}
          onAssistantNameChange={setAssistantName}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
      {chatHistoryOpen ? (
        <ChatHistoryPanel
          activeSessionId={chatSessionId}
          error={chatHistoryError}
          loading={chatHistoryLoading}
          sessions={chatSessions}
          onClose={() => setChatHistoryOpen(false)}
          onLoad={(sessionId) => void loadChatSession(sessionId)}
          onNewChat={() => void handleNewChat()}
          onDelete={(sessionId, event) => void handleDeleteChatSession(sessionId, event)}
          onRefresh={() => void loadChatSessions()}
        />
      ) : null}
    </main>
  );
}

function ChatHistoryPanel({
  activeSessionId,
  error,
  loading,
  sessions,
  onClose,
  onLoad,
  onNewChat,
  onDelete,
  onRefresh
}: {
  activeSessionId: string | null;
  error: string;
  loading: boolean;
  sessions: ChatSessionSummary[];
  onClose: () => void;
  onLoad: (sessionId: string) => void;
  onNewChat: () => void;
  onDelete: (sessionId: string, event: React.MouseEvent) => void;
  onRefresh: () => void;
}) {
  return (
    <div className="client-settings-backdrop" role="presentation">
      <section aria-label="Chat history" className="client-history-panel">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-mist">
              <MessageSquareText className="h-4 w-4 text-amber" />
              Chat history
            </div>
            <div className="mt-1 text-xs text-muted">Return to previous conversations.</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              className="flex h-8 items-center gap-1.5 rounded-md border border-line bg-amber/10 px-3 text-xs font-medium text-amber hover:bg-amber/20"
              onClick={() => {
                onNewChat();
                onClose();
              }}
              type="button"
            >
              <Plus className="h-3.5 w-3.5" />
              New Chat
            </button>
            <button
              aria-label="Close chat history"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-muted hover:border-amber/50 hover:text-mist"
              onClick={onClose}
              type="button"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="thin-scrollbar min-h-0 flex-1 overflow-auto p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-xs text-muted">{sessions.length.toLocaleString()} saved chats</span>
            <button className="h-8 rounded-md border border-line px-2.5 text-xs text-muted hover:text-mist" disabled={loading} onClick={onRefresh} type="button">
              {loading ? "Loading..." : "Refresh"}
            </button>
          </div>
          {error ? <div className="mb-3 rounded-md border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-100">{error}</div> : null}
          {loading && sessions.length === 0 ? (
            <div className="flex items-center gap-2 rounded-md border border-line bg-black/25 p-3 text-xs text-muted">
              <Loader2 className="h-4 w-4 animate-spin text-amber" />
              Loading chats...
            </div>
          ) : null}
          <div className="space-y-2">
            {sessions.map((session) => {
              const isActive = session.id === activeSessionId;
              return (
                <div
                  key={session.id}
                  className={[
                    "group relative flex items-center justify-between rounded-md border p-3 text-left text-xs transition-colors cursor-pointer",
                    isActive ? "border-amber/55 bg-amber/12 text-mist" : "border-line bg-black/20 text-muted hover:border-white/20 hover:text-mist"
                  ].join(" ")}
                  onClick={() => onLoad(session.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      onLoad(session.id);
                    }
                  }}
                >
                  <div className="min-w-0 flex-1 pr-2">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-mist">{session.title || "New conversation"}</span>
                      {isActive ? (
                        <span className="rounded bg-amber/20 px-1.5 py-0.5 text-[10px] font-medium text-amber">Active</span>
                      ) : null}
                    </div>
                    {session.summary ? <span className="mt-1 line-clamp-2 block leading-5 text-muted">{session.summary}</span> : null}
                    <span className="mt-2 block text-[11px] text-muted">{new Date(session.lastMessageAt).toLocaleString()}</span>
                  </div>
                  <button
                    aria-label="Delete chat conversation"
                    className="opacity-0 group-hover:opacity-100 flex h-7 w-7 items-center justify-center rounded border border-transparent hover:border-red-500/40 hover:bg-red-500/10 text-muted hover:text-red-400 transition-all shrink-0"
                    onClick={(e) => onDelete(session.id, e)}
                    type="button"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
          {!loading && sessions.length === 0 ? <div className="rounded-md border border-line bg-black/20 p-4 text-sm text-muted">No saved chats yet.</div> : null}
        </div>
      </section>
    </div>
  );
}

function TopNavItem({
  icon,
  label,
  active,
  onClick
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={[
        "flex h-9 items-center gap-2 border-b px-3",
        active ? "border-bio text-mist" : "border-transparent hover:border-white/20 hover:text-mist"
      ].join(" ")}
      onClick={onClick}
      type="button"
    >
      {icon}
      {label}
    </button>
  );
}

function GraphChrome({
  state,
  clusterFilter,
  clusterColors,
  onClusterFilter,
  processing
}: {
  state: BrainState | null;
  clusterFilter: string;
  clusterColors: Record<string, string>;
  onClusterFilter: (clusterId: string) => void;
  processing: boolean;
}) {
  const clusters = state?.graph.clusters ?? [];
  return (
    <div className="absolute left-4 right-4 top-4 z-10 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="rounded-md border border-line bg-black/70 px-3 py-2 text-xs text-muted backdrop-blur-xl">
          {state ? `${state.stats.clusterCount} clusters / ${state.stats.chunkCount.toLocaleString()} memories` : "Loading"}
        </div>
        {processing ? <div className="rounded-md border border-line bg-black/70 px-3 py-2 text-xs text-bio backdrop-blur-xl">Searching</div> : null}
      </div>
      <div className="thin-scrollbar flex max-w-full gap-2 overflow-x-auto rounded-md border border-line bg-black/55 p-1 backdrop-blur-xl">
        <FilterChip active={clusterFilter === "all"} label="All clusters" count={state?.stats.clusterCount ?? 0} onClick={() => onClusterFilter("all")} />
        {clusters.map((cluster) => (
          <FilterChip
            key={cluster.id}
            active={clusterFilter === cluster.id}
            label={cluster.label}
            count={cluster.nodeIds.length}
            color={clusterColors[cluster.id] ?? cluster.color}
            onClick={() => onClusterFilter(cluster.id)}
          />
        ))}
      </div>
    </div>
  );
}

function FilterChip({
  active,
  label,
  count,
  color,
  onClick
}: {
  active: boolean;
  label: string;
  count: number;
  color?: string;
  onClick: () => void;
}) {
  return (
    <button
      className={[
        "flex h-8 shrink-0 items-center gap-2 rounded px-2.5 text-xs",
        active ? "bg-white/[0.1] text-mist" : "text-muted hover:bg-white/[0.05] hover:text-mist"
      ].join(" ")}
      onClick={onClick}
      type="button"
    >
      <span className="h-2 w-2 rounded-full" style={{ background: color ?? "#72ff6a" }} />
      <span>{label}</span>
      <span className="rounded border border-line px-1.5 py-0.5 text-[10px] text-muted">{count.toLocaleString()}</span>
    </button>
  );
}

function InsightPanel({ mode, state, latestCost }: { mode: Exclude<ViewMode, "graph">; state: BrainState | null; latestCost?: ChatMessage["cost"] }) {
  return (
    <div className="absolute left-4 top-[112px] z-20 max-h-[calc(100%-150px)] w-[min(520px,calc(100%-32px))] overflow-hidden rounded-md border border-line bg-panel/98 shadow-glow backdrop-blur-xl">
      <div className="border-b border-line px-4 py-3">
        <div className="text-sm font-semibold text-mist">{mode === "datasets" ? "Datasets" : "Cost"}</div>
        <div className="text-xs text-muted">
          {mode === "datasets" ? "Real source files, visual sample, and cluster labels." : "Estimated query usage and model pricing."}
        </div>
      </div>
      <div className="thin-scrollbar max-h-[520px] overflow-auto p-4">
        {mode === "datasets" ? <DatasetsView state={state} /> : <CostView state={state} latestCost={latestCost} />}
      </div>
    </div>
  );
}

function DatasetsView({ state }: { state: BrainState | null }) {
  if (!state) {
    return <div className="text-sm text-muted">Loading corpus metadata...</div>;
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 text-xs">
        <Metric label="Messages" value={state.corpus.messageCount.toLocaleString()} />
        <Metric label="Sent examples" value={state.corpus.sentMessageCount.toLocaleString()} />
        <Metric label="Embedded chunks" value={state.stats.chunkCount.toLocaleString()} />
        <Metric label="Visual nodes" value={state.stats.visualNodeCount.toLocaleString()} />
      </div>
      <section>
        <div className="mb-2 text-xs font-medium uppercase tracking-[0.08em] text-muted">Clusters</div>
        <div className="grid gap-2">
          {state.graph.clusters.map((cluster) => (
            <div key={cluster.id} className="flex items-center justify-between rounded-md border border-line bg-black/35 p-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: cluster.color }} />
                <span className="truncate text-mist">{cluster.label}</span>
              </div>
              <span className="text-muted">{cluster.nodeIds.length.toLocaleString()} nodes</span>
            </div>
          ))}
        </div>
      </section>
      <section>
        <div className="mb-2 text-xs font-medium uppercase tracking-[0.08em] text-muted">Source files</div>
        <div className="space-y-2">
          {state.sources.map((source) => (
            <div key={source.name} className="rounded-md border border-line bg-black/35 p-2 text-xs">
              <div className="flex items-center justify-between gap-3 text-mist">
                <span>{source.name}</span>
                <span className="text-muted">{formatBytes(source.bytes)}</span>
              </div>
              <div className="mt-1 line-clamp-2 text-muted">{source.path}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function CostView({ state, latestCost }: { state: BrainState | null; latestCost?: ChatMessage["cost"] }) {
  const pricing = readChatPricing(state);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 text-xs">
        <Metric label="Latest estimate" value={latestCost ? `$${latestCost.customerCostUsd.toFixed(5)}` : "$0.00000"} />
        <Metric label="Model" value={latestCost?.model ?? "Waiting"} />
        <Metric label="Input tokens" value={latestCost ? latestCost.inputTokens.toLocaleString() : "0"} />
        <Metric label="Output tokens" value={latestCost ? latestCost.outputTokens.toLocaleString() : "0"} />
      </div>
      <div className="rounded-md border border-amber/20 bg-amber/[0.09] p-3 text-xs leading-5 text-mist">
        Query estimates are calculated from the token usage returned by the selected AI model.
      </div>
      <section>
        <div className="mb-2 text-xs font-medium uppercase tracking-[0.08em] text-muted">Model pricing</div>
        <div className="space-y-2">
          {pricing.map(([model, price]) => (
            <div key={model} className="rounded-md border border-line bg-black/35 p-2 text-xs">
              <div className="font-medium text-mist">{model}</div>
              <div className="mt-1 grid grid-cols-2 gap-2 text-muted">
                <span>Input: ${price.inputPerMillion}/1M</span>
                <span>Output: ${price.outputPerMillion}/1M</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-line bg-black/35 p-3">
      <div className="text-[10px] uppercase tracking-[0.08em] text-muted">{label}</div>
      <div className="mt-1 truncate text-sm font-semibold text-mist">{value}</div>
    </div>
  );
}

function createWelcomeMessage(state: BrainState, clientMode: boolean, assistantName: string): ChatMessage {
  const hasIndexedMemories = state.stats.chunkCount > 0;
  return {
    id: "welcome",
    role: "assistant",
    content: hasIndexedMemories
      ? clientMode
        ? `Hi, I'm ${assistantName} inside BrainHQ, ${CLIENT_NAME}'s second brain. I can search ${state.stats.chunkCount.toLocaleString()} indexed memories, keep this chat in context, and show the source bubbles behind each answer.`
        : `${CLIENT_NAME}'s memory is online with ${state.stats.documentCount.toLocaleString()} source documents and ${state.stats.chunkCount.toLocaleString()} chunks. Ask about decisions, projects, people, operations, finance, travel, or legal context.`
      : `${assistantName} does not have the indexed memory loaded yet.`
  };
}

function filterGraph(graph: SemanticGraph | ActivatedGraph | null, clusterId: string): SemanticGraph | ActivatedGraph | null {
  return filterGraphWithSourceTrail(graph, clusterId);
}

function filterActiveNodeIds(activeNodeIds: string[], graph: SemanticGraph | ActivatedGraph | null): string[] {
  if (!graph) {
    return activeNodeIds;
  }
  const visibleIds = new Set(graph.nodes.map((node) => node.id));
  return activeNodeIds.filter((nodeId) => visibleIds.has(nodeId));
}

const SIMULATION_CLUSTER_COLORS: Record<SimulationThemeId, readonly string[]> = {
  "fluid-light": ["#1f8f86", "#ca7a2a", "#5370c6", "#d2a83e", "#7b9650", "#c54f33", "#7d6ca8", "#5f7782", "#a05d8a", "#3e8cbd"],
  "crimson-synapse": ["#ff4d55", "#f0d5cb", "#ff7a66", "#c52032", "#ffe3d9", "#a81d2d", "#e35b63", "#f7afa0", "#cf2f3c", "#fff4ee"],
  "white-orbit": ["#ffffff", "#ff2335", "#d8d8d8", "#0c0c0c", "#f4f4f4", "#b90c1a", "#8d8d8d", "#fefefe", "#e72c38", "#cfcfcf"],
  "bioelectric-reef": ["#42f4ff", "#ff5fc8", "#8dff68", "#ffd953", "#2a8cff", "#f4f7ff", "#00c49a", "#ff915e", "#b880ff", "#38ffc2"],
  "circular-chord": ["#9d62ff", "#ff9d1b", "#26d7ff", "#f23c9f", "#6de25b", "#f6da4b", "#3f67ff", "#ff6142", "#20d0a3", "#b154ff"],
  "retro-orbital": ["#48f4d6", "#ff8c9a", "#f0e6a6", "#30a5ff", "#7cff67", "#d667ff", "#f56a60", "#bff7e8", "#9ca7ff", "#ecb562"],
  "nostromo-terminal": ["#37ff9a", "#ff4b5f", "#9affd1", "#1fd179", "#ff886b", "#b4ffd4", "#00ba70", "#ff3148", "#6cffa8", "#e3fff1"],
  "vector-iris": ["#52ffd1", "#e8f7ed", "#8ef7ff", "#49c98f", "#b7ffee", "#6ef5a8", "#d6fff5", "#38d3ff", "#7affcc", "#ffffff"],
  "cinema-chord": ["#ff6b31", "#19d2ff", "#f4c542", "#f22f56", "#7a5cff", "#2fdf75", "#ff9a22", "#3fd6c5", "#f252a9", "#dce1e8"],
  "london-bloom": ["#8ad7e8", "#f7d9c8", "#b9efe2", "#c7d9ff", "#f9f1da", "#9cc9d6", "#d7f7e8", "#f4c7d8", "#95bdec", "#fff7e6"],
  "data-cathedral": ["#00a9ff", "#f5c84b", "#ff2a3c", "#1bcf72", "#ffffff", "#2b6cff", "#f47820", "#20e7ff", "#b8c2d6", "#e82878"],
  "soft-boundary": ["#ff584c", "#1f8fff", "#159447", "#f2c400", "#ff8bc4", "#35b9ff", "#2da95f", "#ff6b5f", "#62aaff", "#f1a900"],
  "knowledge-weave": ["#f1d8b8", "#70ffd3", "#ff7e69", "#fff7e6", "#42d6ff", "#ffb069", "#6ce58d", "#ff5f8f", "#b3e8ff", "#d7f2cf"],
  "knowledge-graph-workflow": ["#1f8f86", "#ca7a2a", "#5370c6", "#d2a83e", "#7b9650", "#c54f33", "#7d6ca8", "#5f7782", "#a05d8a", "#3e8cbd"]
} as const;

function createClusterColorMap(clusters: BrainState["graph"]["clusters"], simulationTheme: SimulationThemeId): Record<string, string> {
  const colors = SIMULATION_CLUSTER_COLORS[simulationTheme] ?? SIMULATION_CLUSTER_COLORS["fluid-light"];
  return Object.fromEntries(clusters.map((cluster, index) => [cluster.id, colors[index % colors.length]]));
}

function isSimulationThemeId(value: string | null): value is SimulationThemeId {
  return SIMULATION_THEMES.some((theme) => theme.id === value);
}

function readChatPricing(state: BrainState | null): Array<[string, { inputPerMillion: number; outputPerMillion: number }]> {
  const chat = state?.pricing && typeof state.pricing === "object" ? (state.pricing as { chat?: unknown }).chat : undefined;
  if (!chat || typeof chat !== "object") {
    return [];
  }
  return Object.entries(chat as Record<string, { inputPerMillion?: number; outputPerMillion?: number }>)
    .filter((entry): entry is [string, { inputPerMillion: number; outputPerMillion: number }] => {
      const price = entry[1];
      return typeof price.inputPerMillion === "number" && typeof price.outputPerMillion === "number";
    });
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
