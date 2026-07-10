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
  | "knowledge-weave"
  | "knowledge-graph-workflow";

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

  return (
    <Canvas
      className="h-full w-full"
      camera={{ position: [0, 24, 62], fov: 50, near: 0.1, far: 220 }}
      dpr={[1, 1.6]}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true }}
    >
      <color attach="background" args={[theme.background]} />
      <fog attach="fog" args={[theme.fog, 38, 92]} />
      <ambientLight intensity={props.themeMode === "light" ? 1.25 : 0.7} />
      <hemisphereLight color={theme.hemi} groundColor={theme.ground} intensity={props.themeMode === "light" ? 1.1 : 0.7} />
      <pointLight position={[10, 20, 18]} intensity={props.themeMode === "light" ? 7 : 10} color={theme.warmLight} />
      <pointLight position={[-18, 4, -14]} intensity={props.themeMode === "light" ? 5 : 7} color={theme.coolLight} />
      <GraphScene {...props} graph={graph} />
      <OrbitControls enableDamping dampingFactor={0.08} rotateSpeed={0.35} zoomSpeed={0.7} minDistance={12} maxDistance={96} />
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
  const activeSet = useMemo(() => new Set(activeNodeIds), [activeNodeIds]);
  const particleGeometry = useMemo(() => createParticleGeometry(graph, activeSet, clusterColors, themeMode, simulationTheme), [graph, activeSet, clusterColors, simulationTheme, themeMode]);
  const edgeGeometry = useMemo(() => createEdgeGeometry(graph, false), [graph]);
  const weaveGeometry = useMemo(() => createWeaveGeometry(graph, activeSet, clusterColors, themeMode, simulationTheme), [graph, activeSet, clusterColors, simulationTheme, themeMode]);
  const activeEdgeGeometry = useMemo(() => createEdgeGeometry(graph, true, activeSet), [graph, activeSet]);
  const activeWaveNodes = useMemo(() => {
    const nodes = graph.nodes
      .filter((node) => activeSet.has(node.id) || (node.activation ?? 0) > 0.67)
      .sort((a, b) => (b.activation ?? 0) - (a.activation ?? 0))
      .slice(0, processing ? 32 : 18);
    if ("queryNode" in graph && graph.queryNode) {
      return [graph.queryNode, ...nodes];
    }
    return nodes;
  }, [graph, activeSet, processing]);
  const activeMaterial = useRef<THREE.LineBasicMaterial>(null);

  useFrame(({ clock }) => {
    if (group.current) {
      group.current.rotation.y = Math.sin(clock.elapsedTime * 0.08) * 0.08;
      group.current.rotation.x = Math.cos(clock.elapsedTime * 0.05) * 0.025;
    }
    if (activeMaterial.current) {
      activeMaterial.current.opacity = (processing ? 0.58 : 0.42) + Math.sin(clock.elapsedTime * (processing ? 7 : 4)) * 0.18;
      activeMaterial.current.color.set(signalPulseColor(clock.elapsedTime, themeMode, simulationTheme));
    }
  });

  return (
    <group ref={group}>
      <points geometry={particleGeometry}>
        <pointsMaterial size={themeMode === "light" ? 0.038 : 0.052} vertexColors transparent opacity={themeMode === "light" ? 0.58 : 0.78} sizeAttenuation depthWrite={false} />
      </points>

      {simulationTheme === "knowledge-weave" ? (
        <lineSegments geometry={weaveGeometry}>
          <lineBasicMaterial vertexColors transparent opacity={themeMode === "light" ? 0.68 : 0.78} blending={THREE.AdditiveBlending} depthWrite={false} />
        </lineSegments>
      ) : (
        <lineSegments geometry={edgeGeometry}>
          <lineBasicMaterial color={theme.edge} transparent opacity={themeMode === "light" ? 0.28 : 0.18} />
        </lineSegments>
      )}
      <lineSegments geometry={activeEdgeGeometry}>
        <lineBasicMaterial ref={activeMaterial} color={theme.warmLight} transparent opacity={0.62} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>

      {graph.clusters.map((cluster) => (
        <ClusterMembrane key={`membrane-${cluster.id}`} cluster={cluster} color={clusterColors[cluster.id] ?? cluster.color} themeMode={themeMode} />
      ))}

      {activeWaveNodes.map((node, index) => (
        <SynapticWave key={`wave-${node.id}`} node={node} color={clusterColors[node.clusterId] ?? node.color} index={index} processing={Boolean(processing)} themeMode={themeMode} />
      ))}

      {graph.clusters.map((cluster) => (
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
      ))}

      {graph.nodes.map((node) => (
        <NodeSphere
          key={node.id}
          node={node}
          color={clusterColors[node.clusterId] ?? node.color}
          selected={node.id === selectedNodeId}
          active={activeSet.has(node.id) || Boolean(node.activation)}
          processing={processing && activeSet.has(node.id)}
          themeMode={themeMode}
          onSelect={() => onSelectNode(node.id)}
        />
      ))}
      {"queryNode" in graph && graph.queryNode ? <NodeSphere node={graph.queryNode} color={theme.query} selected={false} active processing={processing} themeMode={themeMode} onSelect={() => undefined} /> : null}
      <ZoomRevealLabels graph={graph} activeSet={activeSet} selectedNodeId={selectedNodeId} clusterColors={clusterColors} themeMode={themeMode} />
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
  onSelect
}: {
  node: GraphNode;
  color: string;
  selected: boolean;
  active: boolean;
  processing?: boolean;
  themeMode: "dark" | "light";
  onSelect: () => void;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.MeshStandardMaterial>(null);
  const radius = bubbleRadius(node, active || selected);
  const basePosition = useMemo(() => new THREE.Vector3(node.x, node.y, node.z), [node.x, node.y, node.z]);
  const displayColor = selected ? brightenColor(color, themeMode === "light" ? 0.34 : 0.24) : color;

  useFrame(({ clock }) => {
    if (mesh.current) {
      const pulse = active ? 1 + Math.sin(clock.elapsedTime * (processing ? 8 : 5) + node.importance) * (processing ? 0.2 : 0.12) : 1;
      const drift = active || selected ? 0.13 : 0.04;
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
        emissiveIntensity={processing ? (themeMode === "light" ? 0.72 : 2.1) : active || selected ? (themeMode === "light" ? 0.42 : 1.35) : themeMode === "light" ? 0.08 : 0.28}
        roughness={themeMode === "light" ? 0.18 : 0.24}
        metalness={themeMode === "light" ? 0.16 : 0.42}
        transparent
        opacity={active || selected ? (themeMode === "light" ? 0.76 : 0.88) : themeMode === "light" ? 0.58 : 0.74}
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
  themeMode
}: {
  node: GraphNode;
  color: string;
  index: number;
  processing: boolean;
  themeMode: "dark" | "light";
}) {
  const group = useRef<THREE.Group>(null);
  const rings = useRef<THREE.Mesh[]>([]);
  const materials = useRef<THREE.MeshBasicMaterial[]>([]);
  const radius = bubbleRadius(node, true);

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


function bubbleRadius(node: GraphNode, emphasized: boolean) {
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
      background: "#061026",
      fog: "#0a1730",
      hemi: "#f8dec2",
      ground: "#08322b",
      warmLight: "#ff7e69",
      coolLight: "#70ffd3",
      edge: "#f1d8b8",
      query: "#fff7e6"
    },
    "knowledge-graph-workflow": baseDarkGraphTheme()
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
    },
    "knowledge-graph-workflow": baseLightGraphTheme()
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
