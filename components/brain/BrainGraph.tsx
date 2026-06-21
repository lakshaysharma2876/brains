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
      <color attach="background" args={["#050607"]} />
      <fog attach="fog" args={["#050607", 42, 92]} />
      <ambientLight intensity={0.85} />
      <pointLight position={[10, 20, 18]} intensity={12} color="#66f5ff" />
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
  const activeMaterial = useRef<THREE.LineBasicMaterial>(null);

  useFrame(({ clock }) => {
    if (group.current) {
      group.current.rotation.y = Math.sin(clock.elapsedTime * 0.08) * 0.08;
      group.current.rotation.x = Math.cos(clock.elapsedTime * 0.05) * 0.025;
    }
    if (activeMaterial.current) {
      activeMaterial.current.opacity = (processing ? 0.48 : 0.38) + Math.sin(clock.elapsedTime * (processing ? 7 : 4)) * 0.16;
    }
  });

  return (
    <group ref={group}>
      <points geometry={particleGeometry}>
        <pointsMaterial size={0.064} vertexColors transparent opacity={0.86} sizeAttenuation depthWrite={false} />
      </points>

      <lineSegments geometry={edgeGeometry}>
        <lineBasicMaterial color="#8a9692" transparent opacity={0.11} />
      </lineSegments>
      <lineSegments geometry={activeEdgeGeometry}>
        <lineBasicMaterial ref={activeMaterial} color="#33f5ff" transparent opacity={0.46} />
      </lineSegments>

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
      {"queryNode" in graph && graph.queryNode ? <NodeSphere node={graph.queryNode} selected={false} active onSelect={() => undefined} /> : null}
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
  const color = active ? "#72ff6a" : selected ? "#33f5ff" : node.color;

  useFrame(({ clock }) => {
    if (mesh.current) {
      const pulse = active ? 1 + Math.sin(clock.elapsedTime * (processing ? 8 : 5) + node.importance) * (processing ? 0.28 : 0.18) : 1;
      mesh.current.scale.setScalar(pulse);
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
      <sphereGeometry args={[Math.max(0.12, node.size * (active ? 0.34 : 0.22)), 16, 16]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={processing ? 2.3 : active || selected ? 1.6 : 0.28}
        roughness={0.35}
        metalness={0.08}
      />
      {active || selected ? (
        <Html
          position={[0, Math.max(0.5, node.size * 0.48), 0]}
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
      color.set(active ? (activation > 0.82 || activeSet.has(anchor.id) ? "#72ff6a" : "#33f5ff") : "#d7dee0");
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
