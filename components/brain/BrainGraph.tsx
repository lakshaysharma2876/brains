"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { memo, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { stableHash } from "@/lib/core/embedding";
import type { ActivatedGraph, GraphNode, SemanticGraph } from "@/lib/core/types";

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

interface BrainGraphProps {
  graph: SemanticGraph | ActivatedGraph | null;
  activeNodeIds: string[];
  selectedNodeId: string | null;
  processing?: boolean;
  themeMode: "dark" | "light";
  simulationTheme: SimulationThemeId;
  clusterColors: Record<string, string>;
  onSelectNode: (nodeId: string) => void;
}

export function BrainGraph(props: BrainGraphProps) {
  patchWebglPrecisionFormat();
  const graph = props.graph;
  if (!graph) {
    return <div className="flex h-full items-center justify-center text-sm text-muted">Loading semantic graph...</div>;
  }
  const theme = graphTheme(props.themeMode, props.simulationTheme);
  const knowledgeWeave = props.simulationTheme === "knowledge-weave";

  return (
    <Canvas
      className="h-full w-full"
      camera={{ position: knowledgeWeave ? [0, 0, 58] : [0, 24, 62], fov: knowledgeWeave ? 45 : 50, near: 0.1, far: 220 }}
      dpr={[1, 1.6]}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true }}
    >
      <color attach="background" args={[theme.background]} />
      <fog attach="fog" args={[theme.fog, knowledgeWeave ? 30 : 38, knowledgeWeave ? 105 : 92]} />
      <ambientLight intensity={props.themeMode === "light" ? 1.25 : 0.7} />
      <hemisphereLight color={theme.hemi} groundColor={theme.ground} intensity={props.themeMode === "light" ? 1.1 : 0.7} />
      <pointLight position={[10, 20, 18]} intensity={props.themeMode === "light" ? 7 : 10} color={theme.warmLight} />
      <pointLight position={[-18, 4, -14]} intensity={props.themeMode === "light" ? 5 : 7} color={theme.coolLight} />
      <GraphScene {...props} graph={graph} />
      <OrbitControls enableDamping dampingFactor={0.08} enableRotate={!knowledgeWeave} rotateSpeed={0.35} zoomSpeed={0.7} minDistance={knowledgeWeave ? 32 : 12} maxDistance={knowledgeWeave ? 82 : 96} />
    </Canvas>
  );
}

const GraphScene = memo(function GraphScene({
  graph,
  activeNodeIds,
  selectedNodeId,
  processing,
  themeMode,
  simulationTheme,
  clusterColors,
  onSelectNode
}: BrainGraphProps & { graph: SemanticGraph | ActivatedGraph }) {
  const group = useRef<THREE.Group>(null);
  const theme = useMemo(() => graphTheme(themeMode, simulationTheme), [simulationTheme, themeMode]);
  const knowledgeWeave = simulationTheme === "knowledge-weave";
  const activeSet = useMemo(() => new Set(activeNodeIds), [activeNodeIds]);
  const weaveModel = useMemo(
    () => (knowledgeWeave ? createKnowledgeWeaveModel(graph, activeSet, clusterColors, themeMode) : null),
    [activeSet, clusterColors, graph, knowledgeWeave, themeMode]
  );
  const renderGraph = weaveModel?.graph ?? graph;
  const particleGeometry = useMemo(
    () =>
      weaveModel
        ? createWeaveMistGeometry(weaveModel, activeSet, themeMode)
        : createParticleGeometry(renderGraph, activeSet, clusterColors, themeMode, simulationTheme),
    [activeSet, clusterColors, renderGraph, simulationTheme, themeMode, weaveModel]
  );
  const edgeGeometry = useMemo(() => createEdgeGeometry(renderGraph, false), [renderGraph]);
  const weaveGeometry = useMemo(
    () => (weaveModel ? createKnowledgeFiberGeometry(weaveModel, activeSet, clusterColors, themeMode) : createWeaveGeometry(renderGraph, activeSet, clusterColors, themeMode, simulationTheme)),
    [activeSet, clusterColors, renderGraph, simulationTheme, themeMode, weaveModel]
  );
  const activeEdgeGeometry = useMemo(() => createEdgeGeometry(renderGraph, true, activeSet), [renderGraph, activeSet]);
  const activeWaveNodes = useMemo(() => {
    const nodes = renderGraph.nodes
      .filter((node) => activeSet.has(node.id) || (node.activation ?? 0) > 0.67)
      .sort((a, b) => (b.activation ?? 0) - (a.activation ?? 0))
      .slice(0, processing ? 32 : 18);
    if ("queryNode" in renderGraph && renderGraph.queryNode) {
      return [renderGraph.queryNode, ...nodes];
    }
    return nodes;
  }, [renderGraph, activeSet, processing]);
  const activeMaterial = useRef<THREE.LineBasicMaterial>(null);

  useFrame(({ clock }) => {
    if (group.current) {
      if (knowledgeWeave) {
        group.current.rotation.set(0, 0, 0);
        group.current.position.x = Math.sin(clock.elapsedTime * 0.04) * 0.18;
        group.current.position.y = Math.cos(clock.elapsedTime * 0.035) * 0.08;
      } else {
        group.current.rotation.y = Math.sin(clock.elapsedTime * 0.08) * 0.08;
        group.current.rotation.x = Math.cos(clock.elapsedTime * 0.05) * 0.025;
      }
    }
    if (activeMaterial.current) {
      activeMaterial.current.opacity = (processing ? 0.58 : 0.42) + Math.sin(clock.elapsedTime * (processing ? 7 : 4)) * 0.18;
      activeMaterial.current.color.set(signalPulseColor(clock.elapsedTime, themeMode, simulationTheme));
    }
  });

  return (
    <group ref={group}>
      {weaveModel ? <BlueprintGrid themeMode={themeMode} /> : null}
      {weaveModel ? <FocusTraceSourceRail themeMode={themeMode} /> : null}

      <points geometry={particleGeometry}>
        <pointsMaterial
          size={weaveModel ? (themeMode === "light" ? 0.045 : 0.064) : themeMode === "light" ? 0.038 : 0.052}
          vertexColors
          transparent
          opacity={weaveModel ? (themeMode === "light" ? 0.34 : 0.42) : themeMode === "light" ? 0.58 : 0.78}
          sizeAttenuation
          depthWrite={false}
          blending={weaveModel ? THREE.AdditiveBlending : THREE.NormalBlending}
        />
      </points>

      {weaveModel ? <MemorySpines geometry={weaveModel.spineGeometry} themeMode={themeMode} /> : null}

      {weaveModel ? (
        <lineSegments geometry={weaveGeometry}>
          <lineBasicMaterial vertexColors transparent opacity={themeMode === "light" ? 0.54 : 0.72} blending={THREE.AdditiveBlending} depthWrite={false} />
        </lineSegments>
      ) : (
        <lineSegments geometry={edgeGeometry}>
          <lineBasicMaterial color={theme.edge} transparent opacity={themeMode === "light" ? 0.28 : 0.18} />
        </lineSegments>
      )}

      {weaveModel ? <SignalPulses columns={weaveModel.columns} themeMode={themeMode} processing={Boolean(processing)} /> : null}
      {weaveModel ? <FocusTraceCore themeMode={themeMode} /> : null}

      <lineSegments geometry={activeEdgeGeometry}>
        <lineBasicMaterial ref={activeMaterial} color={theme.warmLight} transparent opacity={0.62} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>

      {!weaveModel && graph.clusters.map((cluster) => (
        <ClusterMembrane key={`membrane-${cluster.id}`} cluster={cluster} color={clusterColors[cluster.id] ?? cluster.color} themeMode={themeMode} />
      ))}

      {!weaveModel && activeWaveNodes.map((node, index) => (
        <SynapticWave key={`wave-${node.id}`} node={node} color={clusterColors[node.clusterId] ?? node.color} index={index} processing={Boolean(processing)} themeMode={themeMode} compact={knowledgeWeave} />
      ))}

      {weaveModel ? <WeaveHudPanels themeMode={themeMode} /> : null}

      {weaveModel ? (
        <ColumnHudLabels columns={weaveModel.columns} themeMode={themeMode} />
      ) : (
        graph.clusters.map((cluster) => (
          <Html
            key={cluster.id}
            position={cluster.centroid}
            center
            distanceFactor={18}
            zIndexRange={[20, 0]}
            className="pointer-events-none select-none rounded border border-line bg-black/55 px-2 py-1 text-[10px] text-mist backdrop-blur-md"
          >
            <div>{cluster.label}</div>
          </Html>
        ))
      )}

      {renderGraph.nodes.map((node) => (
        <NodeSphere
          key={node.id}
          node={node}
          color={clusterColors[node.clusterId] ?? node.color}
          selected={node.id === selectedNodeId}
          active={activeSet.has(node.id) || Boolean(node.activation)}
          processing={processing && activeSet.has(node.id)}
          themeMode={themeMode}
          compact={knowledgeWeave}
          onSelect={() => onSelectNode(node.id)}
        />
      ))}
      {"queryNode" in renderGraph && renderGraph.queryNode ? (
        <NodeSphere node={renderGraph.queryNode} color={theme.query} selected={false} active processing={processing} themeMode={themeMode} compact={knowledgeWeave} onSelect={() => undefined} />
      ) : null}
      {!knowledgeWeave || selectedNodeId ? <ZoomRevealLabels graph={renderGraph} activeSet={activeSet} selectedNodeId={selectedNodeId} clusterColors={clusterColors} themeMode={themeMode} /> : null}
    </group>
  );
});

function NodeSphere({
  node,
  color,
  selected,
  active,
  processing,
  themeMode,
  compact,
  onSelect
}: {
  node: GraphNode;
  color: string;
  selected: boolean;
  active: boolean;
  processing?: boolean;
  themeMode: "dark" | "light";
  compact?: boolean;
  onSelect: () => void;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.MeshStandardMaterial>(null);
  const radius = bubbleRadius(node, active || selected, compact);
  const basePosition = useMemo(() => new THREE.Vector3(node.x, node.y, node.z), [node.x, node.y, node.z]);
  const weaveColumn = typeof node.metadata.weaveColumn === "number" ? node.metadata.weaveColumn : null;
  const traceDimmed = compact && weaveColumn !== null && weaveColumn >= 2;
  const traceActiveColumn = compact && weaveColumn === 1;
  const displayColor = compact && !selected ? (active || traceActiveColumn ? brightenColor(color, 0.48) : traceDimmed ? "#35475d" : node.type === "source" || node.type === "document" ? "#d8e8f6" : brightenColor(color, 0.36)) : selected ? brightenColor(color, themeMode === "light" ? 0.34 : 0.24) : color;

  useFrame(({ clock }) => {
    if (mesh.current) {
      const pulse = active ? 1 + Math.sin(clock.elapsedTime * (processing ? 8 : 5) + node.importance) * (processing ? 0.2 : 0.12) : 1;
      const drift = compact ? (active || selected ? 0.055 : 0.012) : active || selected ? 0.13 : 0.04;
      mesh.current.position.set(
        basePosition.x + Math.sin(clock.elapsedTime * 0.62 + node.importance * 0.003) * drift,
        basePosition.y + Math.cos(clock.elapsedTime * 0.52 + stableHash(node.id) * 0.001) * drift,
        basePosition.z + Math.sin(clock.elapsedTime * 0.44 + stableHash(`${node.id}:z`) * 0.001) * drift
      );
      mesh.current.scale.setScalar(pulse);
    }
    if (material.current && (active || selected)) {
      const strength = 0.16 + (Math.sin(clock.elapsedTime * (processing ? 4.8 : 2.8)) + 1) * 0.12;
      material.current.color.set(brightenColor(color, strength));
      material.current.emissive.set(color);
      material.current.emissiveIntensity = processing ? (themeMode === "light" ? 1.15 : 2.7) : themeMode === "light" ? 0.72 : 1.75;
    }
  });

  return (
    <mesh
      ref={mesh}
      position={[node.x, node.y, node.z]}
      onClick={(event) => (event.stopPropagation(), onSelect())}
      onPointerOver={() => {
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "";
      }}
    >
      <sphereGeometry args={[radius, 22, 22]} />
      <meshStandardMaterial
        ref={material}
        color={displayColor}
        emissive={displayColor}
        emissiveIntensity={processing ? (themeMode === "light" ? 0.72 : 2.1) : active || selected || traceActiveColumn ? (themeMode === "light" ? 0.42 : 1.35) : traceDimmed ? 0.08 : themeMode === "light" ? 0.08 : 0.24}
        roughness={themeMode === "light" ? 0.18 : 0.24}
        metalness={themeMode === "light" ? 0.16 : 0.42}
        transparent
        opacity={active || selected || traceActiveColumn ? (themeMode === "light" ? 0.76 : 0.88) : traceDimmed ? 0.34 : themeMode === "light" ? 0.48 : 0.58}
        depthWrite={false}
      />
      {active || selected ? <BubbleBloom color={color} radius={radius} processing={Boolean(processing)} themeMode={themeMode} /> : null}
      {active || selected ? <PulseRings color={color} radius={radius} themeMode={themeMode} /> : null}
    </mesh>
  );
}

function BubbleBloom({ color, radius, processing, themeMode }: { color: string; radius: number; processing: boolean; themeMode: "dark" | "light" }) {
  const inner = useRef<THREE.MeshBasicMaterial>(null);
  const outer = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(({ clock }) => {
    const phase = clock.elapsedTime * (processing ? 0.72 : 0.42);
    if (inner.current) {
      inner.current.color.set(color);
      inner.current.opacity = (themeMode === "light" ? 0.2 : 0.3) + Math.sin(phase) * 0.1;
    }
    if (outer.current) {
      outer.current.color.set(color);
      outer.current.opacity = (themeMode === "light" ? 0.1 : 0.14) + Math.sin(phase * 0.7 + 1.4) * 0.06;
    }
  });

  return (
    <>
      <mesh scale={1.7}>
        <sphereGeometry args={[radius, 24, 24]} />
        <meshBasicMaterial ref={inner} transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh scale={3.05}>
        <sphereGeometry args={[radius, 24, 24]} />
        <meshBasicMaterial ref={outer} transparent opacity={0.12} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </>
  );
}

function PulseRings({ color, radius, themeMode }: { color: string; radius: number; themeMode: "dark" | "light" }) {
  return (
    <>
      <mesh rotation={[Math.PI / 2, 0.15, 0.2]}>
        <torusGeometry args={[radius * 1.42, Math.max(0.008, radius * 0.025), 8, 72]} />
        <meshBasicMaterial color={color} transparent opacity={themeMode === "light" ? 0.34 : 0.42} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh rotation={[0.4, Math.PI / 2, 0.1]}>
        <torusGeometry args={[radius * 1.18, Math.max(0.006, radius * 0.018), 8, 72]} />
        <meshBasicMaterial color={brightenColor(color, 0.34)} transparent opacity={themeMode === "light" ? 0.22 : 0.28} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </>
  );
}

function SynapticWave({
  node,
  color,
  index,
  processing,
  themeMode,
  compact
}: {
  node: GraphNode;
  color: string;
  index: number;
  processing: boolean;
  themeMode: "dark" | "light";
  compact?: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const rings = useRef<THREE.Mesh[]>([]);
  const materials = useRef<THREE.MeshBasicMaterial[]>([]);
  const radius = bubbleRadius(node, true, compact);

  useFrame(({ clock }) => {
    const speed = processing ? 0.95 : 0.48;
    if (group.current) {
      group.current.rotation.x = clock.elapsedTime * 0.18 + index * 0.21;
      group.current.rotation.y = clock.elapsedTime * 0.24 + index * 0.15;
    }
    rings.current.forEach((ring, ringIndex) => {
      const progress = (clock.elapsedTime * speed + index * 0.17 + ringIndex * 0.28) % 1;
      ring.scale.setScalar(0.65 + progress * (processing ? 3.3 : 2.2));
      const material = materials.current[ringIndex];
      if (material) {
        material.opacity = Math.max(0, (1 - progress) * (processing ? (themeMode === "light" ? 0.34 : 0.42) : themeMode === "light" ? 0.22 : 0.28));
        material.color.set(ringIndex % 2 === 0 ? color : brightenColor(color, 0.32));
      }
    });
  });

  return (
    <group ref={group} position={[node.x, node.y, node.z]}>
      {[0, 1, 2].map((ringIndex) => (
        <mesh
          key={ringIndex}
          ref={(mesh) => {
            if (mesh) {
              rings.current[ringIndex] = mesh;
            }
          }}
          rotation={[Math.PI / 2 + ringIndex * 0.55, ringIndex * 0.42, ringIndex * 0.2]}
        >
          <torusGeometry args={[Math.max(0.34, radius * (1.25 + ringIndex * 0.35)), Math.max(0.01, radius * 0.035), 10, 84]} />
          <meshBasicMaterial
            ref={(material) => {
              if (material) {
                materials.current[ringIndex] = material;
              }
            }}
            transparent
            opacity={0.28}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

function ClusterMembrane({
  cluster,
  color,
  themeMode
}: {
  cluster: SemanticGraph["clusters"][number];
  color: string;
  themeMode: "dark" | "light";
}) {
  const group = useRef<THREE.Group>(null);
  const radius = Math.max(2.6, Math.min(9.5, Math.sqrt(cluster.nodeIds.length) * 0.18));

  useFrame(({ clock }) => {
    if (!group.current) {
      return;
    }
    const pulse = 1 + Math.sin(clock.elapsedTime * 0.38 + cluster.intensity * 3.2) * 0.035;
    group.current.scale.set(pulse, 1 + Math.cos(clock.elapsedTime * 0.31) * 0.025, pulse);
    group.current.rotation.y = Math.sin(clock.elapsedTime * 0.08 + cluster.intensity) * 0.18;
  });

  return (
    <group ref={group} position={cluster.centroid}>
      <mesh scale={[radius * 1.45, radius * 0.32, radius * 1.45]}>
        <sphereGeometry args={[1, 36, 18]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={themeMode === "light" ? 0.075 : 0.04}
          blending={themeMode === "light" ? THREE.NormalBlending : THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius * 1.22, Math.max(0.012, radius * 0.012), 10, 120]} />
        <meshBasicMaterial color={color} transparent opacity={themeMode === "light" ? 0.24 : 0.16} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

function ZoomRevealLabels({
  graph,
  activeSet,
  selectedNodeId,
  clusterColors,
  themeMode
}: {
  graph: SemanticGraph | ActivatedGraph;
  activeSet: Set<string>;
  selectedNodeId: string | null;
  clusterColors: Record<string, string>;
  themeMode: "dark" | "light";
}) {
  const [revealedIds, setRevealedIds] = useState<string[]>([]);
  const lastCheck = useRef(0);
  const lastKey = useRef("");
  const camera = useThree((state) => state.camera);
  const scratch = useRef(new THREE.Vector3());

  useFrame(({ clock }) => {
    if (clock.elapsedTime - lastCheck.current < 0.18) {
      return;
    }
    lastCheck.current = clock.elapsedTime;

    const zoom = camera.position.length();
    const maxLabels = zoom < 20 ? 28 : zoom < 30 ? 18 : zoom < 39 ? 10 : 0;
    const candidates = graph.nodes
      .filter((node) => {
        if (node.id === selectedNodeId || activeSet.has(node.id)) {
          return true;
        }
        if (maxLabels === 0) {
          return false;
        }
        scratch.current.set(node.x, node.y, node.z);
        return camera.position.distanceTo(scratch.current) < (zoom < 24 ? 30 : 24);
      })
      .sort((left, right) => {
        const leftBoost = (left.id === selectedNodeId ? 10_000 : 0) + (activeSet.has(left.id) ? 5_000 : 0);
        const rightBoost = (right.id === selectedNodeId ? 10_000 : 0) + (activeSet.has(right.id) ? 5_000 : 0);
        return rightBoost + right.importance - (leftBoost + left.importance);
      })
      .slice(0, Math.max(maxLabels, activeSet.size ? 12 : 0))
      .map((node) => node.id);

    const key = candidates.join("|");
    if (key !== lastKey.current) {
      lastKey.current = key;
      setRevealedIds(candidates);
    }
  });

  const nodeById = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph.nodes]);
  return (
    <>
      {revealedIds.map((nodeId) => {
        const node = nodeById.get(nodeId);
        return node ? <NodeLabel key={`label-${node.id}`} node={node} color={clusterColors[node.clusterId] ?? node.color} themeMode={themeMode} selected={node.id === selectedNodeId} /> : null;
      })}
    </>
  );
}

function NodeLabel({
  node,
  color,
  selected,
  themeMode
}: {
  node: GraphNode;
  color: string;
  selected: boolean;
  themeMode: "dark" | "light";
}) {
  const text = String(node.metadata.text ?? node.label).replace(/\s+/g, " ").trim();
  const preview = text && text !== node.label ? text.slice(0, selected ? 110 : 62) : "";
  return (
    <Html
      position={[node.x, node.y + Math.max(0.45, bubbleRadius(node, true) * 2.3), node.z]}
      center
      distanceFactor={18}
      zIndexRange={[20, 0]}
      className="pointer-events-none max-w-[170px] select-none rounded border border-line bg-black/65 px-2 py-1 text-[9px] leading-tight text-mist shadow-glow backdrop-blur-md"
      style={{ borderColor: color, background: themeMode === "light" ? "rgba(255,253,247,0.82)" : undefined }}
    >
      <div className="truncate font-semibold" style={{ color }}>
        {node.label}
      </div>
      {preview ? <div className="mt-0.5 line-clamp-2 text-muted">{preview}</div> : null}
    </Html>
  );
}

interface WeaveSlot {
  key: string;
  nodeId?: string;
  columnIndex: number;
  row: number;
  x: number;
  y: number;
  z: number;
  color: string;
  active: boolean;
}

interface WeaveColumn {
  id: string;
  label: string;
  color: string;
  index: number;
  x: number;
  z: number;
  yTop: number;
  yBottom: number;
  nodeIds: string[];
  memoryCount: number;
  activation: number;
  slots: WeaveSlot[];
}

interface KnowledgeWeaveModel {
  graph: SemanticGraph | ActivatedGraph;
  columns: WeaveColumn[];
  nodeSlots: Map<string, WeaveSlot>;
  spineGeometry: THREE.BufferGeometry;
}

const FOCUS_TRACE_SOURCE_RAIL_X = -18.4;
const FOCUS_TRACE_FOCUS_X = -5.55;
const FOCUS_TRACE_FOCUS_Y = -0.28;
const FOCUS_TRACE_FOCUS_Z = -1.35;
const FOCUS_TRACE_Y_TOP = 10.5;
const FOCUS_TRACE_Y_BOTTOM = -10.6;

function createKnowledgeWeaveModel(
  graph: SemanticGraph | ActivatedGraph,
  activeSet: Set<string>,
  clusterColors: Record<string, string>,
  themeMode: "dark" | "light"
): KnowledgeWeaveModel {
  if (graph.nodes.length === 0) {
    return {
      graph,
      columns: [],
      nodeSlots: new Map(),
      spineGeometry: new THREE.BufferGeometry()
    };
  }

  const columnCount = chooseWeaveColumnCount();
  const nodeColumnIndex = assignWeaveColumns(graph, columnCount);
  const clusterLabels = new Map(graph.clusters.map((cluster) => [cluster.id, cluster.label]));
  const buckets = Array.from({ length: columnCount }, () => [] as GraphNode[]);
  for (const node of graph.nodes) {
    buckets[nodeColumnIndex.get(node.id) ?? stableHash(node.id) % columnCount]?.push(node);
  }
  rebalanceWeaveBuckets(buckets, nodeColumnIndex);

  const layerXs = neuralLayerXs(columnCount);
  const yTop = FOCUS_TRACE_Y_TOP;
  const yBottom = FOCUS_TRACE_Y_BOTTOM;
  const nodeSlots = new Map<string, WeaveSlot>();

  const columns: WeaveColumn[] = buckets.map((bucket, index) => {
    const sortedNodes = [...bucket].sort(compareWeaveNodes);
    const x = layerXs[index] ?? 0;
    const z = index === 0 ? -0.95 : index === 2 ? 0.24 : index % 2 === 0 ? 0.08 : -0.18;
    const color = deriveColumnColor(sortedNodes, clusterColors, index);
    const label = deriveColumnLabel(sortedNodes, clusterLabels, index);
    const memoryCount = sortedNodes.filter((node) => node.type !== "source").length;
    const activeCount = sortedNodes.filter((node) => activeSet.has(node.id) || (node.activation ?? 0) > 0.35).length;
    const rowCount = neuralLayerNeuronCount(index);

    sortedNodes.forEach((node, rowIndex) => {
      const lane = rowCount <= 1 ? 0 : rowIndex % rowCount;
      const cycle = Math.floor(rowIndex / Math.max(1, rowCount));
      const row = rowCount <= 1 ? 0.5 : lane / (rowCount - 1);
      const hash = stableHash(`${node.id}:weave-slot`);
      const jitterX = (((hash >>> 4) % 1000) / 1000 - 0.5) * (index <= 1 ? 0.22 : 0.5);
      const jitterY = (((hash >>> 10) % 1000) / 1000 - 0.5) * 0.18;
      const jitterZ = (((hash >>> 14) % 1000) / 1000 - 0.5) * 0.34 + cycle * 0.018;
      const slot: WeaveSlot = {
        key: `real-${node.id}`,
        nodeId: node.id,
        columnIndex: index,
        row,
        x: x + jitterX,
        y: lerp(yTop, yBottom, row) + jitterY,
        z: z + jitterZ,
        color: clusterColors[node.clusterId] ?? node.color,
        active: activeSet.has(node.id) || (node.activation ?? 0) > 0.35
      };
      nodeSlots.set(node.id, slot);
    });

    return {
      id: `kw-${index}`,
      label,
      color,
      index,
      x,
      z,
      yTop,
      yBottom,
      nodeIds: sortedNodes.map((node) => node.id),
      memoryCount,
      activation: Math.min(1, activeCount / Math.max(1, rowCount)),
      slots: []
    };
  });

  for (const column of columns) {
    column.slots = createColumnSpineSlots(column, graph.nodes, nodeSlots, activeSet, themeMode);
  }

  const renderNodes = graph.nodes.map((node) => {
    const slot = nodeSlots.get(node.id);
    if (!slot) {
      return node;
    }
    return {
      ...node,
      x: slot.x,
      y: slot.y,
      z: slot.z,
      color: slot.color,
      metadata: {
        ...node.metadata,
        weaveColumn: slot.columnIndex,
        weaveRow: slot.row
      }
    };
  });
  const renderNodeById = new Map(renderNodes.map((node) => [node.id, node]));
  const renderClusters = graph.clusters.map((cluster) => {
    const members = cluster.nodeIds.map((id) => renderNodeById.get(id)).filter((node): node is GraphNode => Boolean(node));
    const centroid = members.reduce<[number, number, number]>((sum, node) => [sum[0] + node.x, sum[1] + node.y, sum[2] + node.z], [0, 0, 0]);
    const divisor = Math.max(1, members.length);
    return {
      ...cluster,
      color: clusterColors[cluster.id] ?? cluster.color,
      centroid: [centroid[0] / divisor, centroid[1] / divisor, centroid[2] / divisor] as [number, number, number]
    };
  });
  const renderGraphBase: SemanticGraph = {
    ...graph,
    nodes: renderNodes,
    clusters: renderClusters
  };
  const renderGraph =
    "queryNode" in graph && graph.queryNode
      ? ({
          ...renderGraphBase,
          queryNode: positionWeaveQueryNode(graph.queryNode, renderNodes, activeSet, columns),
          activeNodeIds: graph.activeNodeIds
        } satisfies ActivatedGraph)
      : renderGraphBase;

  return {
    graph: renderGraph,
    columns,
    nodeSlots,
    spineGeometry: createSpineGeometry(columns)
  };
}

function chooseWeaveColumnCount() {
  return 5;
}

function neuralLayerXs(columnCount: number) {
  const base = [-12.6, -1.25, 6.8, 13.1, 18.4];
  if (columnCount === base.length) {
    return base;
  }
  return Array.from({ length: columnCount }, (_value, index) => lerp(-36, 32.4, index / Math.max(1, columnCount - 1)));
}

function neuralLayerNeuronCount(index: number) {
  const counts = [34, 44, 30, 28, 28];
  return counts[index] ?? 8;
}

function assignWeaveColumns(graph: SemanticGraph | ActivatedGraph, columnCount: number) {
  const nodeColumnIndex = new Map<string, number>();
  if (columnCount <= 1) {
    for (const node of graph.nodes) {
      nodeColumnIndex.set(node.id, 0);
    }
    return nodeColumnIndex;
  }

  const sourceNodes = graph.nodes.filter((node) => node.type === "source").sort((left, right) => left.label.localeCompare(right.label));
  const documentNodes = graph.nodes.filter((node) => node.type === "document").sort((left, right) => `${left.sourceName ?? ""}:${left.label}`.localeCompare(`${right.sourceName ?? ""}:${right.label}`));
  const chunkNodesByDocument = new Map<string, GraphNode[]>();
  for (const node of graph.nodes) {
    if (node.type === "chunk" && node.documentId) {
      const existing = chunkNodesByDocument.get(node.documentId) ?? [];
      existing.push(node);
      chunkNodesByDocument.set(node.documentId, existing);
    }
  }
  for (const chunkNodes of chunkNodesByDocument.values()) {
    chunkNodes.sort((left, right) => left.id.localeCompare(right.id));
  }

  const documentColumnById = new Map<string, number>();
  sourceNodes.forEach((node) => {
    nodeColumnIndex.set(node.id, 0);
  });
  documentNodes.forEach((node, index) => {
    const columnIndex = columnForGraphNode(node, index);
    if (node.documentId) {
      documentColumnById.set(node.documentId, columnIndex);
    }
    nodeColumnIndex.set(node.id, columnIndex);
  });

  for (const node of graph.nodes) {
    if (nodeColumnIndex.has(node.id)) {
      continue;
    }
    if (node.type === "chunk" && node.documentId) {
      const documentColumn = documentColumnById.get(node.documentId);
      const siblings = chunkNodesByDocument.get(node.documentId) ?? [];
      const sequence = Math.max(0, siblings.findIndex((sibling) => sibling.id === node.id));
      const spread = sequence % 5 === 0 ? 0 : sequence % 5 === 1 ? 1 : sequence % 5 === 2 ? -1 : sequence % 5 === 3 ? 2 : -2;
      const fallback = stableHash(node.id) % columnCount;
      const centralPull = stableHash(node.id) % 7 === 0 ? 2 : documentColumn ?? fallback;
      nodeColumnIndex.set(node.id, clampColumn(centralPull + spread, 1, columnCount - 1));
      continue;
    }
    if (node.type === "source") {
      nodeColumnIndex.set(node.id, 0);
      continue;
    }
    nodeColumnIndex.set(node.id, clampColumn(columnForGraphNode(node, stableHash(node.id)), 1, columnCount - 1));
  }

  return nodeColumnIndex;
}

function columnForGraphNode(node: GraphNode, sequence: number) {
  const label = `${node.clusterId} ${node.label} ${String(node.metadata.tags ?? "")}`.toLowerCase();
  if (node.type === "source") {
    return 0;
  }
  if (/\b(project|roadmap|scope|kickoff|milestone)\b/.test(label)) {
    return 2;
  }
  if (/\b(finance|invoice|payment|budget|revenue|cost)\b/.test(label)) {
    return 3;
  }
  if (/\b(people|hiring|team|owner|client|customer|partner)\b/.test(label)) {
    return 4;
  }
  if (/\b(core|identity|memory|brand|legal|operations|travel)\b/.test(label)) {
    return sequence % 5 === 0 ? 4 : 1;
  }
  return sequence % 4 === 0 ? 2 : 1;
}

function rebalanceWeaveBuckets(buckets: GraphNode[][], nodeColumnIndex: Map<string, number>) {
  for (let index = 0; index < buckets.length; index += 1) {
    if (buckets[index].length > 0) {
      continue;
    }
    const donorIndex = buckets.reduce((bestIndex, bucket, bucketIndex) => (bucket.length > buckets[bestIndex].length ? bucketIndex : bestIndex), 0);
    const donor = buckets[donorIndex];
    const movedNode = donor.length > 1 ? donor.pop() : undefined;
    if (movedNode) {
      buckets[index].push(movedNode);
      nodeColumnIndex.set(movedNode.id, index);
    }
  }
}

function compareWeaveNodes(left: GraphNode, right: GraphNode) {
  const typePriority: Record<GraphNode["type"], number> = {
    source: 0,
    document: 1,
    chunk: 2,
    entity: 3,
    cluster: 4,
    query: 5
  };
  return typePriority[left.type] - typePriority[right.type] || (right.importance ?? 0) - (left.importance ?? 0) || left.label.localeCompare(right.label) || left.id.localeCompare(right.id);
}

function deriveColumnColor(nodes: GraphNode[], clusterColors: Record<string, string>, index: number) {
  const node = nodes.find((candidate) => candidate.type !== "source") ?? nodes[0];
  const palette = ["#35546a", "#f4fbff", "#56718a", "#40526d", "#384766"];
  return node ? clusterColors[node.clusterId] ?? node.color : palette[index % palette.length];
}

function deriveColumnLabel(nodes: GraphNode[], clusterLabels: Map<string, string>, index: number) {
  const fixed = knowledgeColumnMeta(index);
  if (fixed) {
    return fixed.label;
  }
  const counts = new Map<string, number>();
  for (const node of nodes) {
    const label = clusterLabels.get(node.clusterId) ?? sourceLabelFromNode(node) ?? "Memory";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const label = Array.from(counts.entries()).sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))[0]?.[0];
  return label && label !== "Data Sources" ? label : `Memory Column ${index + 1}`;
}

function sourceLabelFromNode(node: GraphNode) {
  return node.sourceName?.split(/[\\/]/).filter(Boolean).pop();
}

function createColumnSpineSlots(
  column: WeaveColumn,
  nodes: GraphNode[],
  realSlots: Map<string, WeaveSlot>,
  activeSet: Set<string>,
  themeMode: "dark" | "light"
) {
  const slots: WeaveSlot[] = [];
  const realNodes = nodes.filter((node) => column.nodeIds.includes(node.id));
  const dotCount = neuralLayerNeuronCount(column.index);
  const activeRows = new Set(
    realNodes
      .filter((node) => activeSet.has(node.id) || (node.activation ?? 0) > 0.35)
      .map((node) => Math.round((realSlots.get(node.id)?.row ?? 0) * (dotCount - 1)))
  );

  for (let index = 0; index < dotCount; index += 1) {
    const progress = dotCount <= 1 ? 0.5 : index / Math.max(1, dotCount - 1);
    const hash = stableHash(`${column.id}:spine:${index}`);
    const isActive = activeRows.has(index) || activeRows.has(index - 1) || activeRows.has(index + 1);
    const bright = themeMode === "light" ? "#fff4dc" : "#dfeaff";
    const traceActive = column.index === 1;
    const color = isActive ? brightenColor(column.color, 0.48) : traceActive ? (index % 4 === 0 ? "#8fd9ec" : bright) : index % 5 === 0 ? "#8aa0b5" : "#35465b";
    slots.push({
      key: `${column.id}-${index}`,
      columnIndex: column.index,
      row: progress,
      x: column.x + (((hash >>> 2) % 1000) / 1000 - 0.5) * (column.index <= 1 ? 0.08 : 0.16),
      y: lerp(column.yTop, column.yBottom, progress),
      z: column.z + (((hash >>> 12) % 1000) / 1000 - 0.5) * 0.12,
      color,
      active: isActive
    });
  }

  for (const node of realNodes) {
    const realSlot = realSlots.get(node.id);
    if (realSlot) {
      slots.push(realSlot);
    }
  }

  return slots.sort((left, right) => left.row - right.row);
}

function positionWeaveQueryNode(queryNode: GraphNode, nodes: GraphNode[], activeSet: Set<string>, columns: WeaveColumn[]): GraphNode {
  const activeNodes = nodes.filter((node) => activeSet.has(node.id));
  const anchors = activeNodes.length > 0 ? activeNodes : nodes.slice(0, 6);
  const centroid = anchors.reduce<[number, number, number]>((sum, node) => [sum[0] + node.x, sum[1] + node.y, sum[2] + node.z], [0, 0, 0]);
  const divisor = Math.max(1, anchors.length);
  const top = columns.length > 0 ? Math.max(...columns.map((column) => column.yTop)) : 10;
  return {
    ...queryNode,
    x: centroid[0] / divisor,
    y: Math.min(top + 2.8, centroid[1] / divisor + 4.2),
    z: centroid[2] / divisor - 2.8
  };
}

function createSpineGeometry(columns: WeaveColumn[]) {
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  for (const column of columns) {
    for (const slot of column.slots) {
      positions.push(slot.x, slot.y, slot.z);
      color.set(slot.color);
      const focusBoost = column.index === 1 ? 1.44 : column.index === 0 ? 0.7 : 0.34;
      const intensity = focusBoost * (slot.nodeId ? 1.12 : slot.active ? 1 : 0.8);
      colors.push(color.r * intensity, color.g * intensity, color.b * intensity);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function createWeaveMistGeometry(weaveModel: KnowledgeWeaveModel, activeSet: Set<string>, themeMode: "dark" | "light") {
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();

  const activeBoost = weaveModel.columns.some((column) => column.nodeIds.some((nodeId) => activeSet.has(nodeId))) ? 1.18 : 1;
  const count = themeMode === "light" ? 520 : 720;
  for (let index = 0; index < count; index += 1) {
    const hash = stableHash(`neural-starfield:${index}`);
    const x = -43 + ((hash >>> 2) % 1000) / 1000 * 86;
    const y = -16 + ((hash >>> 12) % 1000) / 1000 * 32;
    const z = -8.5 - ((hash >>> 22) % 1000) / 420;
    positions.push(x, y, z);
    color.set(index % 19 === 0 ? "#7ee8ff" : index % 23 === 0 ? "#fff4cf" : "#c9f7ff");
    const intensity = activeBoost * (themeMode === "light" ? 0.18 : 0.32) * (0.4 + ((hash >>> 8) % 100) / 120);
    colors.push(color.r * intensity, color.g * intensity, color.b * intensity);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function createKnowledgeFiberGeometry(
  weaveModel: KnowledgeWeaveModel,
  activeSet: Set<string>,
  clusterColors: Record<string, string>,
  themeMode: "dark" | "light"
) {
  const positions: number[] = [];
  const colors: number[] = [];
  const theme = graphTheme(themeMode, "knowledge-weave");
  const cyan = new THREE.Color(theme.coolLight);
  const coral = new THREE.Color(theme.warmLight);
  const white = new THREE.Color(theme.query);
  const temp = new THREE.Color();
  const nodeById = new Map(weaveModel.graph.nodes.map((node) => [node.id, node]));
  if ("queryNode" in weaveModel.graph && weaveModel.graph.queryNode) {
    nodeById.set(weaveModel.graph.queryNode.id, weaveModel.graph.queryNode);
  }

  addFocusTraceFibers(positions, colors, weaveModel.columns, themeMode);

  for (let columnIndex = 0; columnIndex < weaveModel.columns.length - 1; columnIndex += 1) {
    const left = weaveModel.columns[columnIndex];
    const right = weaveModel.columns[columnIndex + 1];
    const strandCount =
      columnIndex === 0
        ? Math.max(18, Math.min(42, Math.round((left.slots.length + right.slots.length) * 0.18)))
        : Math.max(20, Math.min(76, Math.round((left.slots.length + right.slots.length) * 0.34)));
    for (let strandIndex = 0; strandIndex < strandCount; strandIndex += 1) {
      const hash = stableHash(`${left.id}->${right.id}:visual:${strandIndex}`);
      const startRow = ((strandIndex + ((hash >>> 8) % 17) * 0.11) % strandCount) / Math.max(1, strandCount - 1);
      const endRow = 1 - ((strandIndex + ((hash >>> 16) % 13) * 0.08) % strandCount) / Math.max(1, strandCount - 1);
      const colorMix = ((hash >>> 4) % 1000) / 1000;
      const lineColor = colorMix < 0.58 ? temp.copy(cyan).lerp(white, 0.38).clone() : colorMix < 0.82 ? temp.copy(coral).lerp(white, 0.2).clone() : temp.copy(white).lerp(cyan, 0.24).clone();
      const intensity = (columnIndex <= 1 ? 0.14 : 0.05) + colorMix * (columnIndex <= 1 ? 0.08 : 0.025);
      addFiberSegments(positions, colors, left, right, startRow, endRow, hash, lineColor, intensity, columnIndex <= 1 ? 13 : 10);
    }
  }

  for (const edge of weaveModel.graph.edges) {
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (!source || !target) {
      continue;
    }
    const sourceSlot = weaveModel.nodeSlots.get(edge.source);
    const targetSlot = weaveModel.nodeSlots.get(edge.target);
    const sourceColumn = weaveModel.columns[sourceSlot?.columnIndex ?? 0];
    const targetColumn = weaveModel.columns[targetSlot?.columnIndex ?? sourceSlot?.columnIndex ?? 0];
    if (!sourceColumn || !targetColumn) {
      continue;
    }

    const hash = stableHash(`${edge.id}:data-fiber`);
    const active = edge.type === "query" || activeSet.has(edge.source) || activeSet.has(edge.target);
    const sourceColor = new THREE.Color(clusterColors[source.clusterId] ?? source.color);
    const targetColor = new THREE.Color(clusterColors[target.clusterId] ?? target.color);
    const edgeColor =
      edge.type === "query"
        ? temp.copy(white).lerp(cyan, 0.35).clone()
        : edge.type === "source"
          ? temp.copy(sourceColor).lerp(hash % 2 === 0 ? cyan : coral, 0.42).lerp(white, 0.18).clone()
          : temp.copy(sourceColor).lerp(targetColor, 0.5).lerp(hash % 2 === 0 ? cyan : coral, 0.34).clone();
    const sourceIndex = sourceSlot?.columnIndex ?? 0;
    const targetIndex = targetSlot?.columnIndex ?? sourceIndex;
    const nearFocus = sourceIndex <= 1 || targetIndex <= 1;
    const strandRepeats = active ? 4 : edge.type === "similarity" ? 1 : nearFocus ? 2 : 1;
    for (let repeat = 0; repeat < strandRepeats; repeat += 1) {
      const rowShift = (((hash >>> (repeat + 3)) % 1000) / 1000 - 0.5) * 0.08;
      const startRow = clamp01((sourceSlot?.row ?? 0.5) + rowShift);
      const endRow = clamp01((targetSlot?.row ?? 0.5) - rowShift);
      const intensity = (active ? 0.36 : edge.type === "source" ? 0.14 : nearFocus ? 0.11 : 0.045) * Math.max(0.48, Math.min(1.2, edge.weight || 0.62));
      addFiberSegments(positions, colors, sourceColumn, targetColumn, startRow, endRow, hash + repeat * 37, edgeColor, intensity, active ? 16 : 10);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function addFocusTraceFibers(positions: number[], colors: number[], columns: WeaveColumn[], themeMode: "dark" | "light") {
  const sourceRail = focusTraceRailColumn();
  const focusPoint = focusTraceFocusColumn();
  const sourceColumn = columns[0];
  const activeColumn = columns[1] ?? columns[0];
  if (!sourceColumn || !activeColumn) {
    return;
  }

  const color = new THREE.Color(themeMode === "light" ? "#ffffff" : "#eaf6ff");
  const cyan = new THREE.Color("#81f4ff");
  const coral = new THREE.Color("#ff837b");
  const count = 58;
  for (let index = 0; index < count; index += 1) {
    const row = index / Math.max(1, count - 1);
    const hash = stableHash(`focus-trace:${index}`);
    const tone = hash % 17 === 0 ? coral : hash % 5 === 0 ? cyan : color;
    const intensity = 0.28 + Math.sin(row * Math.PI) * 0.46;
    addFiberSegments(positions, colors, sourceRail, focusPoint, row, 0.5, hash, tone, intensity, 18);
    addFiberSegments(positions, colors, sourceColumn, focusPoint, row, 0.5, hash + 19, tone, intensity * 0.86, 16);
    addFiberSegments(positions, colors, focusPoint, activeColumn, 0.5, 1 - row, hash + 53, tone, intensity * 0.9, 18);
  }
}

function focusTraceRailColumn(): WeaveColumn {
  return {
    id: "focus-source-rail",
    label: "Source Rail",
    color: "#5cf4ff",
    index: -1,
    x: FOCUS_TRACE_SOURCE_RAIL_X,
    z: -0.45,
    yTop: 7.9,
    yBottom: -8.8,
    nodeIds: [],
    memoryCount: 0,
    activation: 0,
    slots: []
  };
}

function focusTraceFocusColumn(): WeaveColumn {
  return {
    id: "focus-core",
    label: "Focus Node",
    color: "#eaf6ff",
    index: 99,
    x: FOCUS_TRACE_FOCUS_X,
    z: FOCUS_TRACE_FOCUS_Z,
    yTop: FOCUS_TRACE_FOCUS_Y,
    yBottom: FOCUS_TRACE_FOCUS_Y,
    nodeIds: [],
    memoryCount: 0,
    activation: 1,
    slots: []
  };
}

function addFiberSegments(
  positions: number[],
  colors: number[],
  sourceColumn: WeaveColumn,
  targetColumn: WeaveColumn,
  sourceRow: number,
  targetRow: number,
  hash: number,
  lineColor: THREE.Color,
  intensity: number,
  segments: number
) {
  const sameColumn = sourceColumn.index === targetColumn.index;
  const adjustedTarget = sameColumn
    ? {
        ...targetColumn,
        x: targetColumn.x + (((hash >>> 11) % 2 === 0 ? 1 : -1) * (1.4 + ((hash >>> 16) % 1000) / 820))
      }
    : targetColumn;

  for (let index = 0; index < segments; index += 1) {
    const start = weaveFiberPoint(sourceColumn, adjustedTarget, sourceRow, targetRow, index / segments, hash);
    const end = weaveFiberPoint(sourceColumn, adjustedTarget, sourceRow, targetRow, (index + 1) / segments, hash);
    positions.push(start[0], start[1], start[2], end[0], end[1], end[2]);
    const startGlow = intensity * (0.42 + Math.sin((index / segments) * Math.PI) * 0.82);
    const endGlow = intensity * (0.42 + Math.sin(((index + 1) / segments) * Math.PI) * 0.82);
    colors.push(lineColor.r * startGlow, lineColor.g * startGlow, lineColor.b * startGlow, lineColor.r * endGlow, lineColor.g * endGlow, lineColor.b * endGlow);
  }
}

function weaveFiberPoint(
  sourceColumn: Pick<WeaveColumn, "x" | "z" | "yTop" | "yBottom" | "index">,
  targetColumn: Pick<WeaveColumn, "x" | "z" | "yTop" | "yBottom" | "index">,
  sourceRow: number,
  targetRow: number,
  t: number,
  hash: number
): [number, number, number] {
  const source = new THREE.Vector3(sourceColumn.x, columnYAt(sourceColumn, sourceRow), sourceColumn.z);
  const target = new THREE.Vector3(targetColumn.x, columnYAt(targetColumn, targetRow), targetColumn.z);
  const center = new THREE.Vector3(
    (source.x + target.x) / 2 + (((hash >>> 6) % 1000) / 1000 - 0.5) * 0.38,
    (source.y + target.y) * 0.07 + (((hash >>> 18) % 1000) / 1000 - 0.5) * 1.2,
    (source.z + target.z) / 2 - 2.1 - ((hash >>> 22) % 1000) / 950
  );
  const lift = Math.sin(t * Math.PI) * (0.8 + ((hash >>> 12) % 1000) / 1400);
  const leftSide = source.clone().lerp(center, 0.82);
  const rightSide = center.clone().lerp(target, 0.18);
  const point = cubicBezier(source, leftSide, rightSide, target, t);
  point.y += Math.sin(t * Math.PI * 2 + (hash % 31)) * 0.18 + lift * 0.22;
  point.z += Math.sin(t * Math.PI) * -0.85;
  return [point.x, point.y, point.z];
}

function columnYAt(column: Pick<WeaveColumn, "yTop" | "yBottom">, row: number) {
  return lerp(column.yTop, column.yBottom, clamp01(row));
}

function cubicBezier(start: THREE.Vector3, controlA: THREE.Vector3, controlB: THREE.Vector3, end: THREE.Vector3, t: number) {
  const oneMinusT = 1 - t;
  return new THREE.Vector3(
    oneMinusT ** 3 * start.x + 3 * oneMinusT ** 2 * t * controlA.x + 3 * oneMinusT * t ** 2 * controlB.x + t ** 3 * end.x,
    oneMinusT ** 3 * start.y + 3 * oneMinusT ** 2 * t * controlA.y + 3 * oneMinusT * t ** 2 * controlB.y + t ** 3 * end.y,
    oneMinusT ** 3 * start.z + 3 * oneMinusT ** 2 * t * controlA.z + 3 * oneMinusT * t ** 2 * controlB.z + t ** 3 * end.z
  );
}

function FocusTraceSourceRail({ themeMode }: { themeMode: "dark" | "light" }) {
  const railGeometry = useMemo(() => createFocusTraceRailGeometry(), []);
  const zigzagGeometry = useMemo(() => createFocusTraceRailZigzagGeometry(), []);
  const color = themeMode === "light" ? "#138699" : "#58f4ff";

  return (
    <group position={[0, 0, -0.6]}>
      <lineSegments geometry={railGeometry}>
        <lineBasicMaterial color={color} transparent opacity={themeMode === "light" ? 0.42 : 0.62} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>
      <lineSegments geometry={zigzagGeometry}>
        <lineBasicMaterial color={color} transparent opacity={themeMode === "light" ? 0.58 : 0.82} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>
      {[1, 6, 11, 16, 21, 26].map((label, index) => (
        <Html
          key={label}
          position={[FOCUS_TRACE_SOURCE_RAIL_X - 2.1, lerp(7.85, -8.65, index / 5), 0.1]}
          center
          distanceFactor={34}
          zIndexRange={[18, 0]}
          className="pointer-events-none select-none font-mono text-[8px] text-cyan-100/70"
        >
          {String(label).padStart(2, "0")}
        </Html>
      ))}
    </group>
  );
}

function createFocusTraceRailGeometry() {
  const positions: number[] = [];
  const xLeft = FOCUS_TRACE_SOURCE_RAIL_X - 1.1;
  const xRight = FOCUS_TRACE_SOURCE_RAIL_X + 0.55;
  const yTop = 8.05;
  const yBottom = -8.95;
  positions.push(xLeft, yTop, 0, xRight, yTop, 0, xRight, yTop, 0, xRight, yBottom, 0, xRight, yBottom, 0, xLeft, yBottom, 0, xLeft, yBottom, 0, xLeft, yTop, 0);
  const tickCount = 30;
  for (let index = 0; index < tickCount; index += 1) {
    const y = lerp(yTop - 0.45, yBottom + 0.45, index / Math.max(1, tickCount - 1));
    positions.push(xLeft + 0.22, y, 0, xRight - 0.35, y, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function createFocusTraceRailZigzagGeometry() {
  const positions: number[] = [];
  const yTop = 7.7;
  const yBottom = -8.55;
  const count = 40;
  for (let index = 0; index < count - 1; index += 1) {
    const yA = lerp(yTop, yBottom, index / (count - 1));
    const yB = lerp(yTop, yBottom, (index + 1) / (count - 1));
    const xA = FOCUS_TRACE_SOURCE_RAIL_X + (index % 2 === 0 ? 0.22 : 0.58);
    const xB = FOCUS_TRACE_SOURCE_RAIL_X + ((index + 1) % 2 === 0 ? 0.22 : 0.58);
    positions.push(xA, yA, 0, xB, yB, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function FocusTraceCore({ themeMode }: { themeMode: "dark" | "light" }) {
  const group = useRef<THREE.Group>(null);
  const halo = useRef<THREE.MeshBasicMaterial>(null);
  const ring = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(({ clock }) => {
    if (group.current) {
      const pulse = 1 + Math.sin(clock.elapsedTime * 1.2) * 0.045;
      group.current.scale.setScalar(pulse);
    }
    if (halo.current) {
      halo.current.opacity = (themeMode === "light" ? 0.2 : 0.36) + Math.sin(clock.elapsedTime * 1.4) * 0.08;
    }
    if (ring.current) {
      ring.current.opacity = (themeMode === "light" ? 0.38 : 0.58) + Math.sin(clock.elapsedTime * 2.1) * 0.08;
    }
  });

  return (
    <group ref={group} position={[FOCUS_TRACE_FOCUS_X, FOCUS_TRACE_FOCUS_Y, FOCUS_TRACE_FOCUS_Z + 0.25]}>
      <mesh>
        <sphereGeometry args={[0.24, 28, 28]} />
        <meshBasicMaterial color="#f8ffff" transparent opacity={0.96} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh scale={4.3}>
        <sphereGeometry args={[0.34, 32, 32]} />
        <meshBasicMaterial ref={halo} color="#dcecff" transparent opacity={0.32} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} scale={2.2}>
        <torusGeometry args={[0.42, 0.018, 8, 72]} />
        <meshBasicMaterial ref={ring} color="#7ef4ff" transparent opacity={0.52} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <Html
        position={[4.25, 0.58, 0.6]}
        center
        distanceFactor={38}
        zIndexRange={[32, 0]}
        className="pointer-events-none w-[160px] select-none rounded border border-cyan-300/70 bg-[#06152e]/60 px-3 py-2 text-left font-mono leading-tight text-cyan-50 shadow-glow backdrop-blur-md"
      >
        <div className="text-[8px] uppercase tracking-[0.18em] text-cyan-200">M_3 // Hover Node</div>
        <div className="mt-1 text-[7px] text-white/75">Connections: direct only</div>
        <div className="mt-1 text-[7px] text-[#ff807a]">Focus weave isolated</div>
      </Html>
      <Html position={[0.78, -1.05, 0.8]} center distanceFactor={38} zIndexRange={[32, 0]} className="pointer-events-none select-none">
        <div
          className="h-0 w-0 drop-shadow-[0_0_8px_rgba(255,255,255,0.75)]"
          style={{
            borderLeft: "8px solid transparent",
            borderRight: "8px solid transparent",
            borderTop: "24px solid rgba(244, 250, 255, 0.96)",
            transform: "rotate(-28deg)"
          }}
        />
      </Html>
    </group>
  );
}

function MemorySpines({ geometry, themeMode }: { geometry: THREE.BufferGeometry; themeMode: "dark" | "light" }) {
  const points = useRef<THREE.Points>(null);
  const material = useRef<THREE.PointsMaterial>(null);

  useFrame(({ clock }) => {
    if (points.current) {
      const breath = 1 + Math.sin(clock.elapsedTime * 0.7) * 0.012;
      points.current.scale.set(1, breath, 1);
    }
    if (material.current) {
      material.current.opacity = (themeMode === "light" ? 0.78 : 0.93) + Math.sin(clock.elapsedTime * 1.25) * 0.045;
    }
  });

  return (
    <points ref={points} geometry={geometry}>
      <pointsMaterial ref={material} size={themeMode === "light" ? 0.095 : 0.115} vertexColors transparent opacity={0.92} sizeAttenuation blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  );
}

function BlueprintGrid({ themeMode }: { themeMode: "dark" | "light" }) {
  const geometry = useMemo(() => createBlueprintGridGeometry(), []);
  return (
    <lineSegments geometry={geometry} position={[0, 0, -7.4]}>
      <lineBasicMaterial color={themeMode === "light" ? "#7dbac4" : "#214269"} transparent opacity={themeMode === "light" ? 0.16 : 0.34} depthWrite={false} />
    </lineSegments>
  );
}

function createBlueprintGridGeometry() {
  const positions: number[] = [];
  for (let x = -46; x <= 46; x += 4.6) {
    positions.push(x, -16, 0, x, 16, 0);
  }
  for (let y = -16; y <= 16; y += 4) {
    positions.push(-46, y, 0, 46, y, 0);
  }
  for (let diagonal = -54; diagonal <= 54; diagonal += 9.2) {
    positions.push(diagonal - 11, -16, 0, diagonal + 11, 16, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

interface SignalPulseSeed {
  leftIndex: number;
  rightIndex: number;
  sourceRow: number;
  targetRow: number;
  phase: number;
  hash: number;
  color: string;
}

function SignalPulses({ columns, themeMode, processing }: { columns: WeaveColumn[]; themeMode: "dark" | "light"; processing: boolean }) {
  const pulses = useMemo(() => createSignalPulseSeeds(columns, themeMode), [columns, themeMode]);
  const positions = useMemo(() => new Float32Array(Math.max(1, pulses.length) * 3), [pulses.length]);
  const colors = useMemo(() => {
    const colorArray = new Float32Array(Math.max(1, pulses.length) * 3);
    const color = new THREE.Color();
    pulses.forEach((pulse, index) => {
      color.set(pulse.color);
      colorArray[index * 3] = color.r;
      colorArray[index * 3 + 1] = color.g;
      colorArray[index * 3 + 2] = color.b;
    });
    return colorArray;
  }, [pulses]);
  const geometry = useMemo(() => {
    const nextGeometry = new THREE.BufferGeometry();
    nextGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    nextGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return nextGeometry;
  }, [colors, positions]);
  const material = useRef<THREE.PointsMaterial>(null);

  useFrame(({ clock }) => {
    const speed = processing ? 0.38 : 0.22;
    pulses.forEach((pulse, index) => {
      const sourceColumn = columns[pulse.leftIndex];
      const targetColumn = columns[pulse.rightIndex];
      if (!sourceColumn || !targetColumn) {
        return;
      }
      const t = (clock.elapsedTime * speed + pulse.phase) % 1;
      const point = weaveFiberPoint(sourceColumn, targetColumn, pulse.sourceRow, pulse.targetRow, t, pulse.hash);
      positions[index * 3] = point[0];
      positions[index * 3 + 1] = point[1];
      positions[index * 3 + 2] = point[2];
    });
    geometry.getAttribute("position").needsUpdate = true;
    if (material.current) {
      material.current.opacity = (themeMode === "light" ? 0.62 : 0.88) + Math.sin(clock.elapsedTime * 2.4) * 0.08;
      material.current.size = processing ? 0.28 : 0.21;
    }
  });

  if (pulses.length === 0) {
    return null;
  }

  return (
    <points geometry={geometry}>
      <pointsMaterial ref={material} size={0.22} vertexColors transparent opacity={0.86} sizeAttenuation blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  );
}

function createSignalPulseSeeds(columns: WeaveColumn[], themeMode: "dark" | "light") {
  const theme = graphTheme(themeMode, "knowledge-weave");
  const palette = [theme.coolLight, theme.warmLight, theme.query, "#8fffe1", "#ffad91"];
  const seeds: SignalPulseSeed[] = [];
  for (let columnIndex = 0; columnIndex < columns.length - 1; columnIndex += 1) {
    const count = columnIndex <= 1 ? Math.max(8, Math.min(18, Math.round((columns[columnIndex].memoryCount + columns[columnIndex + 1].memoryCount) / 10) + 8)) : Math.max(3, Math.min(8, Math.round((columns[columnIndex].memoryCount + columns[columnIndex + 1].memoryCount) / 28) + 3));
    for (let index = 0; index < count; index += 1) {
      const hash = stableHash(`pulse:${columns[columnIndex].id}:${index}`);
      const sourceRow = ((hash >>> 5) % 1000) / 1000;
      const targetRow = 1 - (((hash >>> 15) % 1000) / 1000);
      seeds.push({
        leftIndex: columnIndex,
        rightIndex: columnIndex + 1,
        sourceRow,
        targetRow,
        phase: ((hash >>> 22) % 1000) / 1000,
        hash,
        color: palette[(index + columnIndex) % palette.length]
      });
    }
  }
  return seeds;
}

function ColumnHudLabels({ columns, themeMode }: { columns: WeaveColumn[]; themeMode: "dark" | "light" }) {
  return (
    <>
      {columns.map((column) => {
        const meta = knowledgeColumnMeta(column.index);
        return (
          <Html
            key={column.id}
            position={[column.x, column.yTop + (column.index === 1 ? 2.7 : column.index === 0 ? 0.85 : 1.85), column.z]}
            center
            distanceFactor={42}
            zIndexRange={[28, 0]}
            className="pointer-events-none min-w-[118px] select-none rounded border px-3 py-2 text-left font-mono leading-tight shadow-glow backdrop-blur-md max-sm:min-w-[80px] max-sm:translate-y-6 max-sm:scale-[0.68] max-sm:px-2 max-sm:py-1"
            style={{
              borderColor: column.index === 1 ? "#51dfff" : "rgba(58, 169, 213, 0.48)",
              background: themeMode === "light" ? "rgba(245, 255, 252, 0.72)" : "rgba(4, 15, 36, 0.36)",
              boxShadow: column.index === 1 ? "0 0 24px rgba(81,223,255,0.16)" : undefined,
              color: themeMode === "light" ? "#163244" : column.index === 1 ? "#eaffff" : "rgba(162, 204, 226, 0.52)"
            }}
          >
            <div className="text-[13px] tracking-[0.12em]" style={{ color: column.index === 1 ? "#63f1ff" : "rgba(99, 172, 207, 0.58)" }}>
              {meta?.code ?? `M-${column.index + 1}`}
            </div>
            <div className="mt-1 text-[8px] uppercase tracking-[0.16em]">{meta?.label ?? column.label}</div>
            <div className="mt-2 text-[7px] text-[#ff807a]/80">Autonomous Mule ({Math.max(1, column.memoryCount)}m)</div>
          </Html>
        );
      })}
    </>
  );
}

function knowledgeColumnMeta(index: number) {
  return [
    { code: "M_1", label: "Source Rail" },
    { code: "M_3", label: "Active Memory" },
    { code: "M_4", label: "Projects" },
    { code: "M_5", label: "Finance" },
    { code: "M_6", label: "People" }
  ][index];
}

function WeaveHudPanels({ themeMode }: { themeMode: "dark" | "light" }) {
  const hudColor = themeMode === "light" ? "#164156" : "#dffaff";

  return (
    <>
      <Html
        position={[-10.95, 14.95, -0.2]}
        center
        distanceFactor={38}
        zIndexRange={[23, 0]}
        className="pointer-events-none w-[176px] select-none rounded border px-3 py-2 text-left font-mono leading-tight shadow-glow backdrop-blur-md max-sm:hidden"
        style={{ borderColor: "#55ddff", background: "rgba(5, 18, 42, 0.42)", color: hudColor }}
      >
        <div className="text-[16px] uppercase tracking-[0.14em] text-cyan-200 max-sm:text-[11px]">Knowledge Weave</div>
        <div className="mt-1 text-[7px] uppercase tracking-[0.24em] text-white/50">Focus Trace Mode</div>
      </Html>
    </>
  );
}

function clampColumn(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

function lerp(start: number, end: number, amount: number) {
  return start + (end - start) * amount;
}

function bubbleRadius(node: GraphNode, emphasized: boolean, compact = false) {
  if (compact) {
    const base = node.type === "source" ? 0.17 : node.type === "document" ? 0.13 : node.type === "query" ? 0.26 : 0.095;
    return emphasized ? base * 1.55 : base;
  }
  const indexedWeight = Math.log2(Math.max(2, node.importance + 2)) / 16;
  const bakedSize = Math.max(0.08, node.size) * 0.085;
  const radius = 0.075 + indexedWeight + bakedSize;
  return Math.max(0.08, Math.min(emphasized ? 0.54 : 0.4, radius * (emphasized ? 1.05 : 0.86)));
}

function graphTheme(themeMode: "dark" | "light", simulationTheme: SimulationThemeId) {
  const darkThemes: Record<SimulationThemeId, ReturnType<typeof baseDarkGraphTheme>> = {
    "fluid-light": baseDarkGraphTheme(),
    "crimson-synapse": {
      background: "#090707",
      fog: "#17080a",
      hemi: "#ff4d55",
      ground: "#201010",
      warmLight: "#ff4d55",
      coolLight: "#f2ded2",
      edge: "#7b3036",
      query: "#fff0e9"
    },
    "white-orbit": {
      background: "#000000",
      fog: "#070707",
      hemi: "#ffffff",
      ground: "#1a1a1a",
      warmLight: "#ffffff",
      coolLight: "#ff1f2f",
      edge: "#8d8d8d",
      query: "#ff1f2f"
    },
    "bioelectric-reef": {
      background: "#020409",
      fog: "#031117",
      hemi: "#42f4ff",
      ground: "#081b17",
      warmLight: "#ff5fc8",
      coolLight: "#42f4ff",
      edge: "#295f65",
      query: "#8dff68"
    },
    "circular-chord": {
      background: "#151113",
      fog: "#241922",
      hemi: "#9d62ff",
      ground: "#37221a",
      warmLight: "#ff9d1b",
      coolLight: "#26d7ff",
      edge: "#5f4a73",
      query: "#f6da4b"
    },
    "retro-orbital": {
      background: "#000000",
      fog: "#070b0b",
      hemi: "#48f4d6",
      ground: "#1d1d30",
      warmLight: "#ff8c9a",
      coolLight: "#48f4d6",
      edge: "#73676e",
      query: "#f0e6a6"
    },
    "nostromo-terminal": {
      background: "#04100b",
      fog: "#071711",
      hemi: "#37ff9a",
      ground: "#1b0d10",
      warmLight: "#ff4b5f",
      coolLight: "#37ff9a",
      edge: "#246c4d",
      query: "#ff4b5f"
    },
    "vector-iris": {
      background: "#000504",
      fog: "#021512",
      hemi: "#52ffd1",
      ground: "#102520",
      warmLight: "#e8f7ed",
      coolLight: "#52ffd1",
      edge: "#397c71",
      query: "#ffffff"
    },
    "cinema-chord": {
      background: "#181310",
      fog: "#241410",
      hemi: "#ff6b31",
      ground: "#0d242c",
      warmLight: "#ff6b31",
      coolLight: "#19d2ff",
      edge: "#765644",
      query: "#f4c542"
    },
    "london-bloom": {
      background: "#131616",
      fog: "#172026",
      hemi: "#8ad7e8",
      ground: "#2a2528",
      warmLight: "#f7d9c8",
      coolLight: "#8ad7e8",
      edge: "#5d7980",
      query: "#fff7e6"
    },
    "data-cathedral": {
      background: "#000000",
      fog: "#03070d",
      hemi: "#00a9ff",
      ground: "#17110a",
      warmLight: "#f5c84b",
      coolLight: "#00a9ff",
      edge: "#294264",
      query: "#ffffff"
    },
    "soft-boundary": baseDarkGraphTheme(),
    "knowledge-weave": {
      background: "#03091c",
      fog: "#071634",
      hemi: "#6abfff",
      ground: "#0a1e36",
      warmLight: "#ff807a",
      coolLight: "#58f4ff",
      edge: "#dbeaff",
      query: "#f7fbff"
    }
  };

  const lightThemes: Record<SimulationThemeId, ReturnType<typeof baseLightGraphTheme>> = {
    "fluid-light": baseLightGraphTheme(),
    "crimson-synapse": {
      background: "#fff4ef",
      fog: "#f7d8d1",
      hemi: "#ff4d55",
      ground: "#edcfc5",
      warmLight: "#ff4d55",
      coolLight: "#7f1d26",
      edge: "#d7a7a0",
      query: "#9e121e"
    },
    "white-orbit": {
      background: "#fbfbf8",
      fog: "#e8e8e0",
      hemi: "#ffffff",
      ground: "#cccccc",
      warmLight: "#f9f9f9",
      coolLight: "#ff2335",
      edge: "#c9c9c9",
      query: "#ff2335"
    },
    "bioelectric-reef": {
      background: "#f3fff9",
      fog: "#d5f5ef",
      hemi: "#42f4ff",
      ground: "#c2e4dc",
      warmLight: "#ff5fc8",
      coolLight: "#31bfe5",
      edge: "#a4d5d8",
      query: "#0e8c6b"
    },
    "circular-chord": {
      background: "#fbf4ef",
      fog: "#ecdcd7",
      hemi: "#9d62ff",
      ground: "#e4d5c4",
      warmLight: "#ff9d1b",
      coolLight: "#26a8c8",
      edge: "#cfbfc8",
      query: "#8a43e6"
    },
    "retro-orbital": {
      background: "#f0f4ef",
      fog: "#dce8e0",
      hemi: "#48f4d6",
      ground: "#cfd1dd",
      warmLight: "#ff8c9a",
      coolLight: "#23b8a1",
      edge: "#b4bec2",
      query: "#3e6c6d"
    },
    "nostromo-terminal": {
      background: "#eef7ef",
      fog: "#ccdfd2",
      hemi: "#37ff9a",
      ground: "#dfc6c7",
      warmLight: "#ff4b5f",
      coolLight: "#1ba969",
      edge: "#9ebdac",
      query: "#cf2438"
    },
    "vector-iris": {
      background: "#f5fffb",
      fog: "#d6f2ea",
      hemi: "#52ffd1",
      ground: "#cae5dc",
      warmLight: "#e8f7ed",
      coolLight: "#29b99a",
      edge: "#a7d7cb",
      query: "#127a6c"
    },
    "cinema-chord": {
      background: "#fff7ee",
      fog: "#eadbd1",
      hemi: "#ff6b31",
      ground: "#d0e3e6",
      warmLight: "#ff6b31",
      coolLight: "#19a7cb",
      edge: "#ccb6ad",
      query: "#c54517"
    },
    "london-bloom": {
      background: "#f7f4ed",
      fog: "#e2dfd8",
      hemi: "#8ad7e8",
      ground: "#dacdc5",
      warmLight: "#f7d9c8",
      coolLight: "#5aaec2",
      edge: "#b8cacc",
      query: "#5e91a0"
    },
    "data-cathedral": {
      background: "#f4f7ff",
      fog: "#d7dce9",
      hemi: "#00a9ff",
      ground: "#e3d7b8",
      warmLight: "#f5c84b",
      coolLight: "#0079d6",
      edge: "#9eadca",
      query: "#005ee8"
    },
    "soft-boundary": baseLightGraphTheme(),
    "knowledge-weave": {
      background: "#f8f2e9",
      fog: "#dfd1c1",
      hemi: "#fff1dc",
      ground: "#b6d6c9",
      warmLight: "#d45f51",
      coolLight: "#168f80",
      edge: "#cdb799",
      query: "#8a332a"
    }
  };

  return themeMode === "light" ? lightThemes[simulationTheme] : darkThemes[simulationTheme];
}

function baseLightGraphTheme() {
  return {
    background: "#f6f2e8",
    fog: "#e9dfcb",
    hemi: "#fff2c9",
    ground: "#b8c3b7",
    warmLight: "#d9a64a",
    coolLight: "#2f8f86",
    edge: "#c6b79a",
    query: "#247b72"
  };
}

function baseDarkGraphTheme() {
  return {
    background: "#070604",
    fog: "#120d08",
    hemi: "#d7a845",
    ground: "#24302d",
    warmLight: "#d7a845",
    coolLight: "#2fb3a6",
    edge: "#7a6852",
    query: "#72ff6a"
  };
}

function brightenColor(color: string, amount: number) {
  return new THREE.Color(color).lerp(new THREE.Color("#fff8dc"), amount).getStyle();
}

function signalPulseColor(time: number, themeMode: "dark" | "light", simulationTheme: SimulationThemeId) {
  const theme = graphTheme(themeMode, simulationTheme);
  const warm = new THREE.Color(theme.warmLight);
  const cool = new THREE.Color(theme.coolLight);
  return warm.lerp(cool, (Math.sin(time * 3.2) + 1) / 2).getStyle();
}

function createParticleGeometry(
  graph: SemanticGraph | ActivatedGraph,
  activeSet: Set<string>,
  clusterColors: Record<string, string>,
  themeMode: "dark" | "light",
  simulationTheme: SimulationThemeId
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  const theme = graphTheme(themeMode, simulationTheme);
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));

  for (const cluster of graph.clusters) {
    const baseNodes = cluster.nodeIds.map((id) => nodeById.get(id)).filter((node): node is GraphNode => Boolean(node));
    const count = Math.max(1250, Math.min(3200, baseNodes.length * 900 + 900));
    for (let index = 0; index < count; index += 1) {
      const anchor = baseNodes[index % Math.max(1, baseNodes.length)] ?? {
        id: `cluster-${cluster.id}`,
        x: cluster.centroid[0],
        y: cluster.centroid[1],
        z: cluster.centroid[2],
        color: cluster.color,
        activation: undefined
      };
      const hash = stableHash(`${cluster.id}:${index}`);
      const radius = 2.35 + ((hash >>> 4) % 1000) / 86;
      const angle = ((hash % 360) / 360) * Math.PI * 2;
      const vertical = (((hash >>> 14) % 1000) / 1000 - 0.5) * 7.2;
      const activation = anchor.activation ?? 0;
      const active = activation > 0.68 || activeSet.has(anchor.id);

      positions.push(anchor.x + Math.cos(angle) * radius, anchor.y + vertical, anchor.z + Math.sin(angle) * radius);
      const clusterColor = clusterColors[cluster.id] ?? cluster.color;
      color.set(active ? new THREE.Color(clusterColor).lerp(new THREE.Color(theme.query), themeMode === "light" ? 0.28 : 0.42).getStyle() : clusterColor);
      const intensity = active ? (themeMode === "light" ? 0.78 : 0.95) : themeMode === "light" ? 0.44 + ((hash >>> 8) % 100) / 230 : 0.34 + ((hash >>> 8) % 100) / 180;
      colors.push(color.r * intensity, color.g * intensity, color.b * intensity);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function createWeaveGeometry(
  graph: SemanticGraph | ActivatedGraph,
  activeSet: Set<string>,
  clusterColors: Record<string, string>,
  themeMode: "dark" | "light",
  simulationTheme: SimulationThemeId
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  if ("queryNode" in graph && graph.queryNode) {
    nodeById.set(graph.queryNode.id, graph.queryNode);
  }

  const theme = graphTheme(themeMode, simulationTheme);
  const warm = new THREE.Color(theme.warmLight);
  const cool = new THREE.Color(theme.coolLight);
  const silk = new THREE.Color(theme.edge);
  const temp = new THREE.Color();

  for (const edge of graph.edges) {
    if (edge.type === "query") {
      continue;
    }
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (!source || !target) {
      continue;
    }

    const hash = stableHash(edge.id);
    const active = activeSet.has(edge.source) || activeSet.has(edge.target);
    const sourceColor = new THREE.Color(clusterColors[source.clusterId] ?? source.color);
    const targetColor = new THREE.Color(clusterColors[target.clusterId] ?? target.color);
    const blend = ((hash >>> 5) % 1000) / 1000;
    const lineColor =
      edge.type === "source"
        ? temp.copy(source.type === "source" ? warm : silk).lerp(source.type === "source" ? targetColor : sourceColor, themeMode === "light" ? 0.42 : 0.58).clone()
        : temp.copy(warm).lerp(cool, blend).lerp(sourceColor.lerp(targetColor, 0.5), active ? 0.48 : 0.3).clone();

    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const dz = target.z - source.z;
    const flatLength = Math.hypot(dx, dz) || 1;
    const distance = Math.hypot(dx, dy, dz);
    const perpX = -dz / flatLength;
    const perpZ = dx / flatLength;
    const side = ((hash >>> 12) % 1000) / 1000 - 0.5;
    const segments = edge.type === "source" ? 7 : 10;
    const arc = edge.type === "source" ? 1.9 + distance * 0.04 : 3.2 + Math.min(7.2, distance * 0.14);
    const lift = edge.type === "source" ? 2.4 : 3.8 + Math.min(6.2, distance * 0.09);
    const intensity = Math.min(1.18, Math.max(0.3, (edge.weight || 0.24) * (active ? 1.45 : edge.type === "source" ? 0.96 : 0.78)));

    for (let index = 0; index < segments; index += 1) {
      const start = curvePoint(source, target, index / segments, perpX, perpZ, side, arc, lift, hash);
      const end = curvePoint(source, target, (index + 1) / segments, perpX, perpZ, side, arc, lift, hash);
      positions.push(start[0], start[1], start[2], end[0], end[1], end[2]);
      const fadeStart = intensity * (0.46 + Math.sin((index / segments) * Math.PI) * 0.5);
      const fadeEnd = intensity * (0.46 + Math.sin(((index + 1) / segments) * Math.PI) * 0.5);
      colors.push(lineColor.r * fadeStart, lineColor.g * fadeStart, lineColor.b * fadeStart, lineColor.r * fadeEnd, lineColor.g * fadeEnd, lineColor.b * fadeEnd);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function curvePoint(
  source: GraphNode,
  target: GraphNode,
  t: number,
  perpX: number,
  perpZ: number,
  side: number,
  arc: number,
  lift: number,
  hash: number
): [number, number, number] {
  const wave = Math.sin(t * Math.PI);
  const sway = Math.sin(t * Math.PI * 2 + (hash % 19)) * 0.45;
  return [
    source.x + (target.x - source.x) * t + perpX * (side * arc * wave + sway),
    source.y + (target.y - source.y) * t + lift * wave + (((hash >>> 18) % 1000) / 1000 - 0.5) * 0.8 * wave,
    source.z + (target.z - source.z) * t + perpZ * (side * arc * wave + sway)
  ];
}

function createEdgeGeometry(graph: SemanticGraph | ActivatedGraph, activeOnly: boolean, activeSet = new Set<string>()): THREE.BufferGeometry {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  if ("queryNode" in graph && graph.queryNode) {
    nodeById.set(graph.queryNode.id, graph.queryNode);
  }
  const positions: number[] = [];

  for (const edge of graph.edges) {
    const isActive = edge.type === "query" || (activeSet.has(edge.source) && activeSet.has(edge.target));
    if (activeOnly !== isActive) {
      continue;
    }
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (!source || !target) {
      continue;
    }
    const hash = stableHash(`${edge.source}:${edge.target}:${edge.type}`);
    const spread = ((hash >>> 10) % 1000) / 1000 - 0.5;
    const dx = target.x - source.x;
    const dz = target.z - source.z;
    const flatLength = Math.hypot(dx, dz) || 1;
    const perpX = -dz / flatLength;
    const perpZ = dx / flatLength;
    const bend = (edge.type === "query" ? 3.4 : 1.45) * spread;
    const lift = (((hash >>> 20) % 1000) / 1000 - 0.5) * (edge.type === "query" ? 2.6 : 1.35);
    const midX = (source.x + target.x) / 2 + perpX * bend;
    const midY = (source.y + target.y) / 2 + lift;
    const midZ = (source.z + target.z) / 2 + perpZ * bend;
    positions.push(source.x, source.y, source.z, midX, midY, midZ, midX, midY, midZ, target.x, target.y, target.z);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function patchWebglPrecisionFormat() {
  if (typeof window === "undefined") {
    return;
  }

  const fallback = { rangeMin: 127, rangeMax: 127, precision: 23 };
  for (const contextName of ["WebGLRenderingContext", "WebGL2RenderingContext"] as const) {
    const context = window[contextName];
    if (!context?.prototype || "__secondBrainPrecisionPatch" in context.prototype) {
      continue;
    }

    const original = context.prototype.getShaderPrecisionFormat;
    Object.defineProperty(context.prototype, "__secondBrainPrecisionPatch", { value: true });
    context.prototype.getShaderPrecisionFormat = function patchedGetShaderPrecisionFormat(shaderType: number, precisionType: number) {
      return original.call(this, shaderType, precisionType) ?? fallback;
    };
  }
}
