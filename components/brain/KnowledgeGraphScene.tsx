"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { memo, useMemo, useRef, useEffect } from "react";
import * as THREE from "three";
import { useKnowledgeGraphStore, KGNode, KGEdge } from "@/lib/client/knowledge-graph-store";

interface KnowledgeGraphSceneProps {
  processing?: boolean;
  hasGraphData?: boolean;
  themeMode: "dark" | "light";
}

export function KnowledgeGraphScene({ processing, hasGraphData, themeMode }: KnowledgeGraphSceneProps) {
  const { nodes, edges, isLoading } = useKnowledgeGraphStore();
  const showShimmer = processing || isLoading;
  const isEmpty = !showShimmer && nodes.length === 0;

  return (
    <div className="relative h-full w-full bg-black">
      {showShimmer && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm transition-opacity duration-300">
          <div className="relative h-20 w-20 overflow-hidden rounded-full border-2 border-amber/30">
            <div className="absolute inset-0 animate-spin bg-gradient-to-tr from-transparent via-amber/50 to-transparent" />
            <div className="absolute inset-1 rounded-full bg-black" />
          </div>
          <div className="mt-4 text-sm font-semibold tracking-wider text-amber animate-pulse">
            EXTRACTING KNOWLEDGE...
          </div>
        </div>
      )}
      {isEmpty ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 text-center">
          <div className="max-w-sm rounded-xl border border-white/10 bg-black/70 px-4 py-3 text-sm text-muted backdrop-blur">
            No extracted graph is available yet.
          </div>
        </div>
      ) : null}
      <div className="pointer-events-none absolute left-4 top-4 z-20 rounded-md border border-white/10 bg-black/60 px-3 py-2 text-[11px] leading-5 text-muted backdrop-blur">
        <div className="font-semibold text-mist">Knowledge graph status</div>
        <div>Loading: {showShimmer ? "yes" : "no"}</div>
        <div>API graph: {hasGraphData ? "yes" : "no"}</div>
        <div>Nodes: {nodes.length.toLocaleString()}</div>
        <div>Edges: {edges.length.toLocaleString()}</div>
      </div>
      <Canvas
        className="h-full w-full"
        camera={{ position: [0, 15, 45], fov: 50, near: 0.1, far: 200 }}
        dpr={[1, 1.6]}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      >
        <color attach="background" args={[themeMode === "light" ? "#fbfbf8" : "#070604"]} />
        <fog attach="fog" args={[themeMode === "light" ? "#e8e8e0" : "#120d08", 20, 80]} />
        <ambientLight intensity={themeMode === "light" ? 1.25 : 0.7} />
        <pointLight position={[10, 20, 18]} intensity={themeMode === "light" ? 7 : 10} color="#ff9d1b" />
        <GraphContent nodes={nodes} edges={edges} themeMode={themeMode} />
        <OrbitControls enableDamping dampingFactor={0.08} rotateSpeed={0.35} zoomSpeed={0.7} />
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
  
  useFrame(({ clock }) => {
    if (group.current) {
      group.current.rotation.y = Math.sin(clock.elapsedTime * 0.05) * 0.05;
    }
  });

  const nodeColor = (type: KGNode["type"]) => {
    switch (type) {
      case "query": return "#ffca28";
      case "document": return "#42f4ff";
      case "chunk": return "#ff5fc8";
      case "entity": return "#8dff68";
      default: return "#ffffff";
    }
  };

  return (
    <group ref={group}>
      {edges.map(edge => {
        const sourceNode = nodes.find(n => n.id === edge.source);
        const targetNode = nodes.find(n => n.id === edge.target);
        if (!sourceNode || !targetNode) return null;
        
        const start = new THREE.Vector3(sourceNode.x || 0, sourceNode.y || 0, sourceNode.z || 0);
        const end = new THREE.Vector3(targetNode.x || 0, targetNode.y || 0, targetNode.z || 0);
        
        return (
          <EdgeLine key={edge.id} start={start} end={end} themeMode={themeMode} />
        );
      })}

      {nodes.map(node => (
        <NodeSphere
          key={node.id}
          node={node}
          color={nodeColor(node.type)}
          themeMode={themeMode}
        />
      ))}
    </group>
  );
});

function EdgeLine({ start, end, themeMode }: { start: THREE.Vector3; end: THREE.Vector3; themeMode: "dark" | "light" }) {
  const points = [start, end];
  const geometry = useMemo(() => new THREE.BufferGeometry().setFromPoints(points), [points]);
  
  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial 
        color={themeMode === "light" ? "#c9c9c9" : "#5f4a73"} 
        transparent 
        opacity={0.4} 
      />
    </lineSegments>
  );
}

function NodeSphere({ node, color, themeMode }: { node: KGNode; color: string; themeMode: "dark" | "light" }) {
  const mesh = useRef<THREE.Mesh>(null);
  const { selectedNodeId, setSelectedNodeId } = useKnowledgeGraphStore();
  const isSelected = selectedNodeId === node.id;
  const radius = node.type === "query" ? 1.5 : node.type === "document" ? 1.2 : node.type === "chunk" ? 0.9 : 0.6;
  
  useFrame(({ clock }) => {
    if (mesh.current) {
      mesh.current.position.y += Math.sin(clock.elapsedTime * 2 + node.id.charCodeAt(0)) * 0.005;
      if (isSelected) {
        const scale = 1 + Math.sin(clock.elapsedTime * 4) * 0.1;
        mesh.current.scale.set(scale, scale, scale);
      } else {
        mesh.current.scale.set(1, 1, 1);
      }
    }
  });

  return (
    <group position={[node.x || 0, node.y || 0, node.z || 0]}>
      <mesh
        ref={mesh}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedNodeId(node.id);
        }}
        onPointerOver={() => { document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { document.body.style.cursor = ""; }}
      >
        <sphereGeometry args={[radius, 24, 24]} />
        <meshStandardMaterial
          color={isSelected ? "#ffffff" : color}
          emissive={isSelected ? "#ffffff" : color}
          emissiveIntensity={isSelected ? 0.8 : 0.4}
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>
      <Html
        position={[0, radius + 0.5, 0]}
        center
        distanceFactor={15}
        className={`pointer-events-none select-none rounded border bg-black/75 px-2 py-1 text-[10px] backdrop-blur-md transition-colors ${
          isSelected ? "border-white text-white" : "border-line text-mist"
        }`}
        style={{ borderColor: color }}
      >
        <div className="font-semibold whitespace-nowrap">{node.label}</div>
        {isSelected && node.content && (
          <div className="mt-1 max-w-[200px] whitespace-normal text-[9px] opacity-80 line-clamp-3">
            {node.content}
          </div>
        )}
      </Html>
    </group>
  );
}
