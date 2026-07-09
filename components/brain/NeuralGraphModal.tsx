"use client";

import { useEffect, useMemo, useState, useRef } from "react";
import { X, Network, BrainCircuit } from "lucide-react";
import type { ActivatedGraph, GraphNode, SemanticGraph, GraphEdge } from "@/lib/core/types";
import { clsx } from "clsx";

interface NeuralGraphModalProps {
  open: boolean;
  onClose: () => void;
  graph: SemanticGraph | ActivatedGraph | null;
  activeNodeIds: string[];
  themeMode: "dark" | "light";
  clusterColors: Record<string, string>;
  onSelectNode?: (nodeId: string) => void;
  selectedNodeId?: string | null;
}

interface LayoutNode {
  node: GraphNode;
  layer: number;
  x: number;
  y: number;
}

export function NeuralGraphModal({
  open,
  onClose,
  graph,
  activeNodeIds,
  themeMode,
  clusterColors,
  onSelectNode,
  selectedNodeId
}: NeuralGraphModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 1000, height: 600 });

  useEffect(() => {
    if (open && containerRef.current) {
      const observer = new ResizeObserver((entries) => {
        if (entries[0]) {
          setDimensions({
            width: entries[0].contentRect.width,
            height: entries[0].contentRect.height
          });
        }
      });
      observer.observe(containerRef.current);
      return () => observer.disconnect();
    }
  }, [open]);

  // Compute Layout
  const layout = useMemo(() => {
    if (!graph || dimensions.width === 0) return { nodes: [], edges: [] };

    const nodesMap = new Map<string, GraphNode>();
    graph.nodes.forEach(n => nodesMap.set(n.id, n));

    const activatedGraph = graph as ActivatedGraph;
    let queryNodeId: string | null = null;
    if (activatedGraph.queryNode) {
      queryNodeId = activatedGraph.queryNode.id;
      nodesMap.set(queryNodeId, activatedGraph.queryNode);
    } else {
      // Find a query node if exists
      const q = graph.nodes.find(n => n.type === "query");
      if (q) queryNodeId = q.id;
    }

    // Build adjacency list
    const adj = new Map<string, string[]>();
    graph.edges.forEach(e => {
      if (!adj.has(e.source)) adj.set(e.source, []);
      if (!adj.has(e.target)) adj.set(e.target, []);
      adj.get(e.source)!.push(e.target);
      adj.get(e.target)!.push(e.source); // undirected for traversal
    });

    const nodeLayers = new Map<string, number>();
    
    if (queryNodeId) {
      // BFS to assign layers
      const queue: { id: string; layer: number }[] = [{ id: queryNodeId, layer: 0 }];
      const visited = new Set<string>([queryNodeId]);

      while (queue.length > 0) {
        const { id, layer } = queue.shift()!;
        nodeLayers.set(id, layer);
        
        const neighbors = adj.get(id) || [];
        for (const nId of neighbors) {
          if (!visited.has(nId)) {
            visited.add(nId);
            queue.push({ id: nId, layer: layer + 1 });
          }
        }
      }
    }

    // Nodes not connected or if no query node -> put them in generic layers based on type or cluster
    Array.from(nodesMap.keys()).forEach(id => {
      if (!nodeLayers.has(id)) {
        const n = nodesMap.get(id)!;
        let layer = 1;
        if (n.type === "source") layer = 1;
        else if (n.type === "document") layer = 2;
        else if (n.type === "chunk") layer = 3;
        else layer = 4;
        
        if (!queryNodeId) {
            // If no query, just spread them out
            nodeLayers.set(id, layer);
        } else {
            // Push disconnected nodes far right
            nodeLayers.set(id, 5); 
        }
      }
    });

    // Group nodes by layer and cluster
    const layersCount = Math.max(...Array.from(nodeLayers.values())) + 1;
    const layoutNodes: LayoutNode[] = [];
    
    const PADDING_X = 100;
    const PADDING_Y = 100;
    const width = dimensions.width - PADDING_X * 2;
    const height = dimensions.height - PADDING_Y * 2;

    for (let l = 0; l < layersCount; l++) {
      const nodesInLayer = Array.from(nodesMap.values()).filter(n => nodeLayers.get(n.id) === l);
      
      // Sort nodes by clusterId to group similar ones together
      nodesInLayer.sort((a, b) => (a.clusterId || "").localeCompare(b.clusterId || ""));

      const x = PADDING_X + (layersCount > 1 ? (l / (layersCount - 1)) * width : width / 2);

      nodesInLayer.forEach((n, i) => {
        const y = PADDING_Y + (nodesInLayer.length > 1 ? (i / (nodesInLayer.length - 1)) * height : height / 2);
        layoutNodes.push({ node: n, layer: l, x, y });
      });
    }

    // Create a new array of edges with queryNode connections if it's an ActivatedGraph
    const allEdges = [...graph.edges];
    if (activatedGraph.queryNode) {
       // if we want to manually connect queryNode to active chunks? 
       // typically they are already in graph.edges if they are related to query.
    }

    return { nodes: layoutNodes, edges: allEdges };
  }, [graph, dimensions]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm">
      <style>{`
        @keyframes neuralFlow {
          from { stroke-dashoffset: 20; }
          to { stroke-dashoffset: 0; }
        }
        .animate-neural-flow {
          stroke-dasharray: 4, 6;
          animation: neuralFlow 0.5s linear infinite;
        }
      `}</style>
      <div 
        className={clsx(
          "relative flex h-full w-full flex-col overflow-hidden rounded-xl border shadow-2xl",
          themeMode === "dark" ? "border-white/10 bg-[#0a0a0a]" : "border-black/10 bg-[#fbfbfb]"
        )}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2 font-medium text-mist">
            <BrainCircuit className="h-5 w-5 text-amber" />
            Neural Logic Graph
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-muted hover:bg-white/10 hover:text-mist"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        
        <div className="relative flex-1" ref={containerRef}>
          {/* SVG Edges */}
          <svg className="absolute inset-0 pointer-events-none h-full w-full">
            {layout.edges.map(edge => {
              const sourceNode = layout.nodes.find(n => n.node.id === edge.source);
              const targetNode = layout.nodes.find(n => n.node.id === edge.target);
              
              if (!sourceNode || !targetNode) return null;

              // Bezier curve
              const x1 = sourceNode.x;
              const y1 = sourceNode.y;
              const x2 = targetNode.x;
              const y2 = targetNode.y;
              const path = `M ${x1},${y1} C ${x1 + (x2 - x1) / 2},${y1} ${x1 + (x2 - x1) / 2},${y2} ${x2},${y2}`;
              
              const isActive = activeNodeIds.includes(edge.source) && activeNodeIds.includes(edge.target);
              
              return (
                <path
                  key={edge.id}
                  d={path}
                  fill="none"
                  stroke={isActive ? (themeMode === "dark" ? "#ffca28" : "#e69c00") : (themeMode === "dark" ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)")}
                  strokeWidth={isActive ? 2 : 1}
                  className={isActive ? "animate-neural-flow" : ""}
                />
              );
            })}
          </svg>

          {/* HTML Nodes */}
          {layout.nodes.map(ln => {
            const isActive = activeNodeIds.includes(ln.node.id);
            const isSelected = selectedNodeId === ln.node.id;
            const clusterColor = clusterColors[ln.node.clusterId] || "#888888";
            
            return (
              <div
                key={ln.node.id}
                onClick={() => onSelectNode?.(ln.node.id)}
                className={clsx(
                  "absolute flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full transition-all duration-300 hover:scale-125 hover:z-10",
                  isActive ? "ring-4 shadow-lg shadow-amber/30" : "",
                  isSelected ? "ring-2 ring-white" : ""
                )}
                style={{
                  left: ln.x,
                  top: ln.y,
                  width: Math.max(12, ln.node.size * 3) + "px",
                  height: Math.max(12, ln.node.size * 3) + "px",
                  backgroundColor: clusterColor,
                  opacity: isActive ? 1 : 0.6,
                  boxShadow: isActive ? `0 0 15px ${clusterColor}` : 'none',
                  border: `1px solid ${themeMode === 'dark' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)'}`
                }}
                title={ln.node.label}
              >
                {/* Optional: Add small inner dot or icon for query node */}
                {ln.node.type === "query" && (
                    <div className="h-1/2 w-1/2 rounded-full bg-white/80" />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
