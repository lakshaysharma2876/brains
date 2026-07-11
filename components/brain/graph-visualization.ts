import type { KGEdge, KGNode } from "@/lib/client/knowledge-graph-store";
import type { ActivatedGraph, GraphNode, SemanticGraph } from "@/lib/core/types";

export interface RetrievalFocus {
  primaryNodeIds: Set<string>;
  focusNodeIds: Set<string>;
  focusEdgeIds: Set<string>;
}

export function resolveGraphPresentation(
  simulationTheme: string,
  hasKnowledgeGraphData: boolean
): "knowledge-graph" | "memory-map" {
  return simulationTheme === "knowledge-graph-workflow" && hasKnowledgeGraphData
    ? "knowledge-graph"
    : "memory-map";
}

export function shouldApplyKnowledgeGraphResponse(
  requestedTheme: string,
  requestedThemeVersion: number,
  currentTheme: string,
  currentThemeVersion: number
) {
  return (
    requestedTheme === "knowledge-graph-workflow" &&
    currentTheme === requestedTheme &&
    currentThemeVersion === requestedThemeVersion
  );
}

export function shouldApplyBrainQueryResponse(requestVersion: number, currentVersion: number) {
  return requestVersion === currentVersion;
}

export function createGraphNodeFallbackDetail(
  graph: SemanticGraph | ActivatedGraph,
  nodeId: string
) {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const node = nodeById.get(nodeId);
  if (!node) {
    return null;
  }

  const neighbors = graph.edges.flatMap((edge) => {
    const neighborId =
      edge.source === nodeId ? edge.target : edge.target === nodeId ? edge.source : null;
    const neighbor = neighborId ? nodeById.get(neighborId) : undefined;
    return neighbor
      ? [
          {
            edge: { id: edge.id, weight: edge.weight, type: edge.type },
            node: neighbor
          }
        ]
      : [];
  });

  return { node, neighbors };
}

export function filterGraphWithSourceTrail(
  graph: SemanticGraph | ActivatedGraph | null,
  clusterId: string
): SemanticGraph | ActivatedGraph | null {
  if (!graph || clusterId === "all") {
    return graph;
  }

  const visibleNodeIds = new Set(
    graph.nodes.filter((node) => node.clusterId === clusterId).map((node) => node.id)
  );
  let changed = true;
  while (changed) {
    changed = false;
    for (const edge of graph.edges) {
      if (
        edge.type === "source" &&
        visibleNodeIds.has(edge.target) &&
        !visibleNodeIds.has(edge.source)
      ) {
        visibleNodeIds.add(edge.source);
        changed = true;
      }
    }
  }

  const nodes = graph.nodes.filter((node) => visibleNodeIds.has(node.id));
  const queryNode = "queryNode" in graph ? graph.queryNode : undefined;
  const edges = graph.edges.filter((edge) => {
    const sourceVisible = visibleNodeIds.has(edge.source) || edge.source === queryNode?.id;
    const targetVisible = visibleNodeIds.has(edge.target) || edge.target === queryNode?.id;
    return sourceVisible && targetVisible;
  });
  const clusters = graph.clusters.filter(
    (cluster) =>
      cluster.id === clusterId || cluster.nodeIds.some((nodeId) => visibleNodeIds.has(nodeId))
  );

  return "queryNode" in graph
    ? {
        ...graph,
        nodes,
        edges,
        clusters,
        activeNodeIds: graph.activeNodeIds.filter((nodeId) => visibleNodeIds.has(nodeId))
      }
    : { ...graph, nodes, edges, clusters };
}

export function buildRetrievalFocus(
  graph: SemanticGraph | ActivatedGraph,
  activeNodeIds: string[]
): RetrievalFocus {
  const primaryNodeIds = new Set(activeNodeIds);
  const focusNodeIds = new Set(primaryNodeIds);

  let changed = true;
  while (changed) {
    changed = false;
    for (const edge of graph.edges) {
      if (edge.type !== "source" || !focusNodeIds.has(edge.target) || focusNodeIds.has(edge.source)) {
        continue;
      }
      focusNodeIds.add(edge.source);
      changed = true;
    }
  }

  if ("queryNode" in graph && graph.queryNode && primaryNodeIds.size > 0) {
    focusNodeIds.add(graph.queryNode.id);
  }

  const focusEdgeIds = new Set<string>();
  for (const edge of graph.edges) {
    const sourceFocused = focusNodeIds.has(edge.source);
    const targetFocused = focusNodeIds.has(edge.target);
    const bothPrimary = primaryNodeIds.has(edge.source) && primaryNodeIds.has(edge.target);
    if (
      (edge.type === "source" && sourceFocused && targetFocused) ||
      (edge.type === "query" && (primaryNodeIds.has(edge.source) || primaryNodeIds.has(edge.target))) ||
      (edge.type === "similarity" && bothPrimary)
    ) {
      focusEdgeIds.add(edge.id);
      focusNodeIds.add(edge.source);
      focusNodeIds.add(edge.target);
    }
  }

  return { primaryNodeIds, focusNodeIds, focusEdgeIds };
}

export function selectRenderableNodes(
  graph: SemanticGraph | ActivatedGraph,
  focusNodeIds: Set<string>,
  selectedNodeId: string | null,
  limit = 420
): GraphNode[] {
  const mandatoryNodeIds = new Set(focusNodeIds);
  if (selectedNodeId) {
    mandatoryNodeIds.add(selectedNodeId);
  }

  const typePriority: Record<GraphNode["type"], number> = {
    query: 0,
    source: 1,
    document: 2,
    entity: 3,
    cluster: 4,
    chunk: 5
  };

  return [...graph.nodes]
    .sort((left, right) => {
      const mandatoryDifference =
        Number(mandatoryNodeIds.has(right.id)) - Number(mandatoryNodeIds.has(left.id));
      if (mandatoryDifference !== 0) {
        return mandatoryDifference;
      }
      const activationDifference = (right.activation ?? 0) - (left.activation ?? 0);
      if (activationDifference !== 0) {
        return activationDifference;
      }
      const typeDifference = typePriority[left.type] - typePriority[right.type];
      if (typeDifference !== 0) {
        return typeDifference;
      }
      return (right.importance ?? 0) - (left.importance ?? 0) || left.id.localeCompare(right.id);
    })
    .slice(0, Math.max(1, limit));
}

export function layoutKnowledgeGraph(nodes: KGNode[], edges: KGEdge[]): KGNode[] {
  const degreeByNodeId = new Map<string, number>();
  for (const edge of edges) {
    degreeByNodeId.set(edge.source, (degreeByNodeId.get(edge.source) ?? 0) + 1);
    degreeByNodeId.set(edge.target, (degreeByNodeId.get(edge.target) ?? 0) + 1);
  }

  const layerByType: Record<KGNode["type"], number> = {
    query: 0,
    document: 1,
    chunk: 2,
    entity: 3
  };
  const yByLayer = [14, 7, 0, -8];
  const grouped = new Map<number, KGNode[]>();
  const layoutKeyByNodeId = new Map<string, string>();
  const keyOccurrences = new Map<string, number>();

  for (const node of nodes) {
    const baseKey = `${node.type}:${normalizeLayoutText(node.label)}:${normalizeLayoutText(node.content ?? "")}`;
    const occurrence = keyOccurrences.get(baseKey) ?? 0;
    keyOccurrences.set(baseKey, occurrence + 1);
    layoutKeyByNodeId.set(node.id, `${baseKey}:${occurrence}`);
    const layer = layerByType[node.type];
    const bucket = grouped.get(layer) ?? [];
    bucket.push(node);
    grouped.set(layer, bucket);
  }

  const positionByNodeId = new Map<string, { x: number; y: number; z: number }>();
  for (const [layer, layerNodes] of grouped) {
    const sorted = [...layerNodes].sort((left, right) => {
      const degreeDifference = (degreeByNodeId.get(right.id) ?? 0) - (degreeByNodeId.get(left.id) ?? 0);
      return degreeDifference || (layoutKeyByNodeId.get(left.id) ?? "").localeCompare(layoutKeyByNodeId.get(right.id) ?? "");
    });
    const spacing = layer === 3 ? 6.4 : 8.4;
    sorted.forEach((node, index) => {
      const centeredIndex = index - (sorted.length - 1) / 2;
      const hash = stableStringHash(layoutKeyByNodeId.get(node.id) ?? node.type);
      positionByNodeId.set(node.id, {
        x: centeredIndex * spacing,
        y: yByLayer[layer] ?? 0,
        z: ((hash % 2001) / 2000 - 0.5) * (layer === 3 ? 5 : 2.2)
      });
    });
  }

  return nodes.map((node) => ({ ...node, ...positionByNodeId.get(node.id) }));
}

function normalizeLayoutText(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function stableStringHash(input: string): number {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
