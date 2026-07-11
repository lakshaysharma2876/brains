"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { memo, useMemo, useRef } from "react";
import * as THREE from "three";
import { useKnowledgeGraphStore, type KGEdge, type KGNode } from "@/lib/client/knowledge-graph-store";
import { layoutKnowledgeGraph } from "./graph-visualization";

interface KnowledgeGraphSceneProps {
  processing?: boolean;
  hasGraphData?: boolean;
  themeMode: "dark" | "light";
}

export function KnowledgeGraphScene({ processing, hasGraphData, themeMode }: KnowledgeGraphSceneProps) {
  const { nodes, edges, isLoading } = useKnowledgeGraphStore();
  const showShimmer = Boolean(processing || isLoading);
  const isEmpty = !showShimmer && nodes.length === 0;

  return (
    <div className="relative h-full w-full bg-black">
      {showShimmer ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm transition-opacity duration-300">
          <div className="relative h-16 w-16 overflow-hidden rounded-full border border-amber/35">
            <div className="absolute inset-0 animate-spin bg-gradient-to-tr from-transparent via-amber/55 to-transparent" />
            <div className="absolute inset-1 rounded-full bg-black" />
          </div>
          <div className="mt-4 animate-pulse text-xs font-semibold tracking-[0.18em] text-amber">
            MAPPING THE ANSWER
          </div>
        </div>
      ) : null}

      {isEmpty ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 text-center">
          <div className="max-w-sm rounded-xl border border-white/10 bg-black/72 px-5 py-4 text-sm text-muted shadow-glow backdrop-blur-xl">
            <div className="font-medium text-mist">
              {hasGraphData ? "No graph nodes were returned." : "Ask a question to map its people, documents, memories, and relationships."}
            </div>
          </div>
        </div>
      ) : (
        <div className="pointer-events-none absolute left-4 top-4 z-20 rounded-lg border border-white/10 bg-black/70 px-3 py-2 text-[11px] text-white/60 backdrop-blur-xl">
          <span className="font-semibold text-white">{nodes.length.toLocaleString()} answer nodes</span>
          <span> · {edges.length.toLocaleString()} relationships</span>
        </div>
      )}

      <Canvas
        aria-label="Interactive knowledge graph for the latest answer"
        className="h-full w-full"
        camera={{ position: [0, 9, 38], fov: 46, near: 0.1, far: 160 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      >
        <color attach="background" args={[themeMode === "light" ? "#f5f7f5" : "#050706"]} />
        <fog attach="fog" args={[themeMode === "light" ? "#e4e9e5" : "#0a120e", 30, 86]} />
        <ambientLight intensity={themeMode === "light" ? 1.2 : 0.72} />
        <hemisphereLight color="#d9fff0" groundColor="#08110d" intensity={themeMode === "light" ? 0.9 : 0.55} />
        <pointLight position={[8, 20, 16]} intensity={themeMode === "light" ? 5 : 9} color="#dfff5f" />
        <pointLight position={[-16, 3, -10]} intensity={themeMode === "light" ? 3 : 6} color="#5fffe0" />
        <GraphContent edges={edges} nodes={nodes} themeMode={themeMode} />
        <OrbitControls
          dampingFactor={0.08}
          enableDamping
          maxDistance={70}
          minDistance={18}
          rotateSpeed={0.32}
          target={[0, 2, 0]}
          zoomSpeed={0.65}
        />
      </Canvas>
    </div>
  );
}

const GraphContent = memo(function GraphContent({
  nodes,
  edges,
  themeMode
}: {
  nodes: KGNode[];
  edges: KGEdge[];
  themeMode: "dark" | "light";
}) {
  const group = useRef<THREE.Group>(null);
  const { selectedNodeId, setSelectedNodeId } = useKnowledgeGraphStore();
  const layoutNodes = useMemo(() => layoutKnowledgeGraph(nodes, edges), [edges, nodes]);
  const queryNodeId = useMemo(() => layoutNodes.find((node) => node.type === "query")?.id ?? null, [layoutNodes]);
  const contextEdges = useMemo(
    () => createKnowledgeEdgeGeometry(layoutNodes, edges, queryNodeId, false),
    [edges, layoutNodes, queryNodeId]
  );
  const queryEdges = useMemo(
    () => createKnowledgeEdgeGeometry(layoutNodes, edges, queryNodeId, true),
    [edges, layoutNodes, queryNodeId]
  );

  useFrame(({ clock }) => {
    if (group.current) {
      group.current.rotation.y = Math.sin(clock.elapsedTime * 0.045) * 0.025;
    }
  });

  return (
    <group ref={group}>
      <lineSegments geometry={contextEdges}>
        <lineBasicMaterial color={themeMode === "light" ? "#779088" : "#29483d"} transparent opacity={themeMode === "light" ? 0.26 : 0.3} />
      </lineSegments>
      <lineSegments geometry={queryEdges}>
        <lineBasicMaterial color={themeMode === "light" ? "#159778" : "#78ffd8"} transparent opacity={0.92} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>

      {layoutNodes.map((node, index) => (
        <KnowledgeNode
          key={node.id}
          index={index}
          node={node}
          onSelect={() => setSelectedNodeId(node.id)}
          selected={selectedNodeId === node.id}
          showLabel={node.type !== "entity" || selectedNodeId === node.id}
          themeMode={themeMode}
        />
      ))}
    </group>
  );
});

function KnowledgeNode({
  index,
  node,
  onSelect,
  selected,
  showLabel,
  themeMode
}: {
  index: number;
  node: KGNode;
  onSelect: () => void;
  selected: boolean;
  showLabel: boolean;
  themeMode: "dark" | "light";
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const radius = node.type === "query" ? 1.15 : node.type === "document" ? 0.82 : node.type === "chunk" ? 0.62 : 0.46;
  const color = knowledgeNodeColor(node.type, themeMode);

  useFrame(({ clock }) => {
    if (!mesh.current) {
      return;
    }
    mesh.current.position.y = Math.sin(clock.elapsedTime * 0.8 + index * 0.7) * (selected ? 0.13 : 0.055);
    const pulse = selected || node.type === "query" ? 1 + Math.sin(clock.elapsedTime * 2.6 + index) * 0.07 : 1;
    mesh.current.scale.setScalar(pulse);
  });

  return (
    <group position={[node.x ?? 0, node.y ?? 0, node.z ?? 0]}>
      <mesh
        ref={mesh}
        onClick={(event) => {
          event.stopPropagation();
          onSelect();
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
        }}
        onPointerOver={() => {
          document.body.style.cursor = "pointer";
        }}
      >
        <sphereGeometry args={[radius, selected || node.type === "query" ? 18 : 12, selected || node.type === "query" ? 18 : 12]} />
        <meshStandardMaterial
          color={selected ? "#ffffff" : color}
          emissive={selected ? "#ffffff" : color}
          emissiveIntensity={selected ? 1.35 : node.type === "query" ? 1.05 : 0.55}
          metalness={0.28}
          roughness={0.22}
        />
        {selected || node.type === "query" ? (
          <mesh scale={1.8}>
            <sphereGeometry args={[radius, 14, 14]} />
            <meshBasicMaterial color={color} transparent opacity={selected ? 0.18 : 0.11} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        ) : null}
      </mesh>

      {showLabel ? (
        <Html
          center
          className={[
            "pointer-events-none max-w-[190px] select-none rounded-md border px-2 py-1 text-[10px] leading-tight shadow-glow backdrop-blur-xl",
            selected ? "border-white/70 bg-black/85 text-white" : "border-white/10 bg-black/65 text-mist"
          ].join(" ")}
          distanceFactor={17}
          position={[0, radius + 0.55, 0]}
          zIndexRange={[20, 0]}
        >
          <div className="max-w-[170px] truncate font-semibold">{node.label}</div>
          {selected && node.content ? <div className="mt-1 line-clamp-3 text-[9px] text-white/60">{node.content}</div> : null}
        </Html>
      ) : null}
    </group>
  );
}

function createKnowledgeEdgeGeometry(
  nodes: KGNode[],
  edges: KGEdge[],
  queryNodeId: string | null,
  queryOnly: boolean
) {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const positions: number[] = [];

  for (const edge of edges) {
    const isQueryEdge = Boolean(queryNodeId && (edge.source === queryNodeId || edge.target === queryNodeId));
    if (queryOnly !== isQueryEdge) {
      continue;
    }
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (!source || !target) {
      continue;
    }
    const sourcePosition = new THREE.Vector3(source.x ?? 0, source.y ?? 0, source.z ?? 0);
    const targetPosition = new THREE.Vector3(target.x ?? 0, target.y ?? 0, target.z ?? 0);
    const midpoint = sourcePosition.clone().lerp(targetPosition, 0.5);
    midpoint.z += isQueryEdge ? 1.4 : 0.55;
    positions.push(
      sourcePosition.x,
      sourcePosition.y,
      sourcePosition.z,
      midpoint.x,
      midpoint.y,
      midpoint.z,
      midpoint.x,
      midpoint.y,
      midpoint.z,
      targetPosition.x,
      targetPosition.y,
      targetPosition.z
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function knowledgeNodeColor(type: KGNode["type"], themeMode: "dark" | "light") {
  const palette: Record<KGNode["type"], [string, string]> = {
    query: ["#719000", "#dfff5f"],
    document: ["#007d68", "#5fffe0"],
    chunk: ["#295d90", "#8ec8ff"],
    entity: ["#8a5d08", "#ffc764"]
  };
  return palette[type][themeMode === "light" ? 0 : 1];
}
