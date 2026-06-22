"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { memo, useMemo, useRef } from "react";
import * as THREE from "three";
import { stableHash } from "@/lib/core/embedding";
import type { ActivatedGraph, GraphNode, SemanticGraph } from "@/lib/core/types";

interface BrainGraphProps {
  graph: SemanticGraph | ActivatedGraph | null;
  activeNodeIds: string[];
  selectedNodeId: string | null;
  processing?: boolean;
  onSelectNode: (nodeId: string) => void;
}

export function BrainGraph(props: BrainGraphProps) {
  patchWebglPrecisionFormat();
  const graph = props.graph;
  if (!graph) {
    return <div className="flex h-full items-center justify-center text-sm text-muted">Loading semantic graph...</div>;
  }

  return (
    <Canvas
      className="h-full w-full"
      camera={{ position: [0, 22, 46], fov: 48, near: 0.1, far: 200 }}
      dpr={[1, 1.6]}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true }}
    >
      <color attach="background" args={["#070604"]} />
      <fog attach="fog" args={["#120d08", 38, 92]} />
      <ambientLight intensity={0.7} />
      <hemisphereLight color="#d7a845" groundColor="#24302d" intensity={0.7} />
      <pointLight position={[10, 20, 18]} intensity={10} color="#d7a845" />
      <pointLight position={[-18, 4, -14]} intensity={7} color="#2fb3a6" />
      <GraphScene {...props} graph={graph} />
      <OrbitControls enableDamping dampingFactor={0.08} rotateSpeed={0.35} zoomSpeed={0.7} minDistance={12} maxDistance={78} />
    </Canvas>
  );
}

const GraphScene = memo(function GraphScene({ graph, activeNodeIds, selectedNodeId, processing, onSelectNode }: BrainGraphProps & { graph: SemanticGraph | ActivatedGraph }) {
  const group = useRef<THREE.Group>(null);
  const activeSet = useMemo(() => new Set(activeNodeIds), [activeNodeIds]);
  const particleGeometry = useMemo(() => createParticleGeometry(graph, activeSet), [graph, activeSet]);
  const edgeGeometry = useMemo(() => createEdgeGeometry(graph, false), [graph]);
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
      activeMaterial.current.color.set(dieselSignalColor(clock.elapsedTime * 0.16));
    }
  });

  return (
    <group ref={group}>
      <points geometry={particleGeometry}>
        <pointsMaterial size={0.064} vertexColors transparent opacity={0.86} sizeAttenuation depthWrite={false} />
      </points>

      <lineSegments geometry={edgeGeometry}>
        <lineBasicMaterial color="#7a6852" transparent opacity={0.14} />
      </lineSegments>
      <lineSegments geometry={activeEdgeGeometry}>
        <lineBasicMaterial ref={activeMaterial} color="#d7a845" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>

      {activeWaveNodes.map((node, index) => (
        <SynapticWave key={`wave-${node.id}`} node={node} index={index} processing={Boolean(processing)} />
      ))}

      {graph.clusters.map((cluster) => (
        <Html
          key={cluster.id}
          position={cluster.centroid}
          center
          distanceFactor={18}
          className="pointer-events-none select-none rounded border border-white/10 bg-black/55 px-2 py-1 text-[10px] text-mist backdrop-blur-md"
        >
          <div>{cluster.label}</div>
          <div className="text-[9px] text-muted">{cluster.nodeIds.length.toLocaleString()} indexed nodes</div>
        </Html>
      ))}

      {graph.nodes.map((node) => (
        <NodeSphere
          key={node.id}
          node={node}
          selected={node.id === selectedNodeId}
          active={activeSet.has(node.id) || Boolean(node.activation)}
          processing={processing && activeSet.has(node.id)}
          onSelect={() => onSelectNode(node.id)}
        />
      ))}
      {"queryNode" in graph && graph.queryNode ? <NodeSphere node={graph.queryNode} selected={false} active processing={processing} onSelect={() => undefined} /> : null}
    </group>
  );
});

function NodeSphere({
  node,
  selected,
  active,
  processing,
  onSelect
}: {
  node: GraphNode;
  selected: boolean;
  active: boolean;
  processing?: boolean;
  onSelect: () => void;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.MeshStandardMaterial>(null);
  const radius = bubbleRadius(node, active || selected);
  const baseHue = hueFromId(node.id);
  const color = active ? dieselActiveColor(baseHue) : selected ? "#2fb3a6" : dieselNodeColor(node);

  useFrame(({ clock }) => {
    if (mesh.current) {
      const pulse = active ? 1 + Math.sin(clock.elapsedTime * (processing ? 8 : 5) + node.importance) * (processing ? 0.28 : 0.18) : 1;
      mesh.current.scale.setScalar(pulse);
    }
    if (material.current && (active || selected)) {
      material.current.color.set(dieselActiveColor(baseHue + clock.elapsedTime * 0.08));
      material.current.emissive.set(dieselSignalColor(baseHue + clock.elapsedTime * (processing ? 0.18 : 0.1)));
      material.current.emissiveIntensity = processing ? 3.4 : 2.15;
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
        color={color}
        emissive={color}
        emissiveIntensity={processing ? 2.3 : active || selected ? 1.6 : 0.32}
        roughness={0.24}
        metalness={0.42}
      />
      {active || selected ? <BubbleBloom node={node} radius={radius} processing={Boolean(processing)} /> : null}
      {active || selected ? <DieselRing radius={radius} /> : null}
      {active || selected ? (
        <Html
          position={[0, Math.max(0.5, radius * 2.2), 0]}
          center
          distanceFactor={18}
          className="pointer-events-none max-w-[160px] select-none rounded border border-white/10 bg-black/65 px-2 py-1 text-center text-[9px] leading-tight text-mist backdrop-blur-md"
        >
          {node.label}
        </Html>
      ) : null}
    </mesh>
  );
}

function BubbleBloom({ node, radius, processing }: { node: GraphNode; radius: number; processing: boolean }) {
  const inner = useRef<THREE.MeshBasicMaterial>(null);
  const outer = useRef<THREE.MeshBasicMaterial>(null);
  const baseHue = hueFromId(node.id);

  useFrame(({ clock }) => {
    const phase = clock.elapsedTime * (processing ? 0.72 : 0.42) + node.importance * 0.013;
    if (inner.current) {
      inner.current.color.set(dieselSignalColor(baseHue + clock.elapsedTime * 0.18));
      inner.current.opacity = 0.3 + Math.sin(phase) * 0.12;
    }
    if (outer.current) {
      outer.current.color.set(dieselActiveColor(baseHue + clock.elapsedTime * 0.09 + 0.28));
      outer.current.opacity = 0.14 + Math.sin(phase * 0.7 + 1.4) * 0.07;
    }
  });

  return (
    <>
      <mesh scale={1.55}>
        <sphereGeometry args={[radius, 24, 24]} />
        <meshBasicMaterial ref={inner} transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh scale={2.55}>
        <sphereGeometry args={[radius, 24, 24]} />
        <meshBasicMaterial ref={outer} transparent opacity={0.12} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </>
  );
}

function DieselRing({ radius }: { radius: number }) {
  return (
    <>
      <mesh rotation={[Math.PI / 2, 0.15, 0.2]}>
        <torusGeometry args={[radius * 1.42, Math.max(0.008, radius * 0.025), 8, 72]} />
        <meshBasicMaterial color="#d7a845" transparent opacity={0.42} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh rotation={[0.4, Math.PI / 2, 0.1]}>
        <torusGeometry args={[radius * 1.18, Math.max(0.006, radius * 0.018), 8, 72]} />
        <meshBasicMaterial color="#2fb3a6" transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </>
  );
}

function SynapticWave({ node, index, processing }: { node: GraphNode; index: number; processing: boolean }) {
  const group = useRef<THREE.Group>(null);
  const rings = useRef<THREE.Mesh[]>([]);
  const materials = useRef<THREE.MeshBasicMaterial[]>([]);
  const radius = bubbleRadius(node, true);
  const baseHue = hueFromId(node.id);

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
        material.opacity = Math.max(0, (1 - progress) * (processing ? 0.42 : 0.28));
        material.color.set(dieselSignalColor(baseHue + progress * 0.75 + clock.elapsedTime * 0.08));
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

function bubbleRadius(node: GraphNode, emphasized: boolean) {
  const indexedWeight = Math.log2(Math.max(2, node.importance + 2)) / 9;
  const bakedSize = Math.max(0.12, node.size) * 0.16;
  const radius = 0.11 + indexedWeight + bakedSize;
  return Math.max(0.14, Math.min(emphasized ? 0.98 : 0.78, radius * (emphasized ? 1.08 : 0.9)));
}

function hueFromId(id: string) {
  return (stableHash(id) % 360) / 360;
}

const DIESEL_PALETTE = ["#d7a845", "#b56a32", "#2f8f84", "#8f9364", "#d6d0bd", "#6f7a80", "#e05b2a", "#506046"] as const;
const DIESEL_SIGNAL = ["#d7a845", "#e05b2a", "#2fb3a6", "#f0c060", "#b56a32"] as const;

function dieselNodeColor(node: GraphNode) {
  return DIESEL_PALETTE[stableHash(`${node.clusterId}:${node.id}`) % DIESEL_PALETTE.length];
}

function dieselClusterColor(clusterId: string) {
  return DIESEL_PALETTE[stableHash(clusterId) % DIESEL_PALETTE.length];
}

function dieselActiveColor(seed: number) {
  return DIESEL_SIGNAL[Math.abs(Math.floor(seed * 1000)) % DIESEL_SIGNAL.length];
}

function dieselSignalColor(seed: number) {
  return DIESEL_SIGNAL[Math.abs(Math.floor(seed * 1300 + 2)) % DIESEL_SIGNAL.length];
}

function createParticleGeometry(graph: SemanticGraph | ActivatedGraph, activeSet: Set<string>): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));

  for (const cluster of graph.clusters) {
    const baseNodes = cluster.nodeIds.map((id) => nodeById.get(id)).filter((node): node is GraphNode => Boolean(node));
    const count = Math.max(1250, Math.min(3200, baseNodes.length * 900 + 900));
    for (let index = 0; index < count; index += 1) {
      const anchor = baseNodes[index % Math.max(1, baseNodes.length)] ?? {
        x: cluster.centroid[0],
        y: cluster.centroid[1],
        z: cluster.centroid[2],
        color: cluster.color,
        activation: undefined
      };
      const hash = stableHash(`${cluster.id}:${index}`);
      const radius = 2.8 + ((hash >>> 4) % 1000) / 78;
      const angle = ((hash % 360) / 360) * Math.PI * 2;
      const vertical = (((hash >>> 14) % 1000) / 1000 - 0.5) * 7.2;
      const activation = anchor.activation ?? 0;
      const active = activation > 0.68 || activeSet.has(anchor.id);

      positions.push(anchor.x + Math.cos(angle) * radius, anchor.y + vertical, anchor.z + Math.sin(angle) * radius);
      color.set(active ? (activation > 0.82 || activeSet.has(anchor.id) ? "#d7a845" : "#2fb3a6") : dieselClusterColor(cluster.id));
      const intensity = active ? 0.95 : 0.34 + ((hash >>> 8) % 100) / 180;
      colors.push(color.r * intensity, color.g * intensity, color.b * intensity);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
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
    positions.push(source.x, source.y, source.z, target.x, target.y, target.z);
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
