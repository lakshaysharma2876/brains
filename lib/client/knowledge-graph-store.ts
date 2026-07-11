import { create } from "zustand";

export interface KGNode {
  id: string;
  label: string;
  type: "query" | "document" | "chunk" | "entity";
  content?: string;
  x?: number;
  y?: number;
  z?: number;
  color?: string;
}

export interface KGEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

interface KnowledgeGraphState {
  nodes: KGNode[];
  edges: KGEdge[];
  isLoading: boolean;
  selectedNodeId: string | null;
  setGraph: (nodes: KGNode[], edges: KGEdge[]) => void;
  setLoading: (isLoading: boolean) => void;
  setSelectedNodeId: (id: string | null) => void;
  clear: () => void;
}

export const useKnowledgeGraphStore = create<KnowledgeGraphState>((set) => ({
  nodes: [],
  edges: [],
  isLoading: false,
  selectedNodeId: null,
  setGraph: (nodes, edges) => set({ nodes, edges }),
  setLoading: (isLoading) => set({ isLoading }),
  setSelectedNodeId: (selectedNodeId) => set({ selectedNodeId }),
  clear: () => set({ nodes: [], edges: [], selectedNodeId: null, isLoading: false }),
}));
