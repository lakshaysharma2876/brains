"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { stableHash } from "@/lib/core/embedding";
import type { ActivatedGraph, GraphNode, SemanticGraph } from "@/lib/core/types";
import { buildRetrievalFocus, selectRenderableNodes } from "./graph-visualization";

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
  const [focusResults, setFocusResults] = useState(true);
  const activeQueryKey = props.activeNodeIds.join("|");

  useEffect(() => {
    if (props.processing || props.activeNodeIds.length > 0) {
      setFocusResults(true);
    }
  }, [activeQueryKey, props.activeNodeIds.length, props.processing]);

  const graph = props.graph;
  if (!graph) {
    return <div className="flex h-full items-center justify-center text-sm text-muted">Loading semantic graph...</div>;
  }
  const theme = graphTheme(props.themeMode, props.simulationTheme);
  const knowledgeWeave = props.simulationTheme === "knowledge-weave";
  const hasQueryResults = props.activeNodeIds.length > 0;
  const showQueryStatus = Boolean(props.processing || hasQueryResults);

  return (
    <div className="relative h-full w-full">
      {showQueryStatus ? (
        <div className="absolute left-4 top-4 z-30 flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-lg border border-white/10 bg-black/75 p-1.5 text-[11px] text-white shadow-glow backdrop-blur-xl">
          <div className="px-2" aria-live="polite" role="status">
            <span className="font-semibold text-bio">
              {props.processing ? "Searching visual memory…" : `${props.activeNodeIds.length} retrieved memories`}
            </span>
            {!props.processing ? <span className="hidden text-white/60 sm:inline"> · source trail highlighted</span> : null}
          </div>
          {!props.processing && hasQueryResults ? (
            <>
              <button
                aria-pressed={focusResults}
                className={[
                  "rounded-md px-2.5 py-1.5 font-medium transition-colors",
                  focusResults ? "bg-bio text-black" : "text-white/65 hover:bg-white/10 hover:text-white"
                ].join(" ")}
                onClick={() => setFocusResults(true)}
                type="button"
              >
                Focus results
              </button>
              <button
                aria-pressed={!focusResults}
                className={[
                  "rounded-md px-2.5 py-1.5 font-medium transition-colors",
                  focusResults ? "text-white/65 hover:bg-white/10 hover:text-white" : "bg-white/15 text-white"
                ].join(" ")}
                onClick={() => setFocusResults(false)}
                type="button"
              >
                Whole brain
              </button>
            </>
          ) : null}
        </div>
      ) : null}
      <Canvas
        aria-label={
          props.processing
            ? "Memory graph searching for relevant sources"
            : hasQueryResults
              ? `Memory graph with ${props.activeNodeIds.length} retrieved memories highlighted`
              : "Interactive memory graph"
        }
        className="h-full w-full"
        camera={{ position: knowledgeWeave ? [0.6, 6.6, 64] : [0, 24, 62], fov: knowledgeWeave ? 42 : 50, near: 0.1, far: 220 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      >
        <color attach="background" args={[theme.background]} />
        <fog attach="fog" args={[theme.fog, knowledgeWeave ? 34 : 38, knowledgeWeave ? 126 : 92]} />
        <ambientLight intensity={knowledgeWeave ? (props.themeMode === "light" ? 1.05 : 0.58) : props.themeMode === "light" ? 1.25 : 0.7} />
        <hemisphereLight color={theme.hemi} groundColor={theme.ground} intensity={knowledgeWeave ? (props.themeMode === "light" ? 0.92 : 0.58) : props.themeMode === "light" ? 1.1 : 0.7} />
        <pointLight position={[10, 20, 18]} intensity={knowledgeWeave ? (props.themeMode === "light" ? 7 : 13) : props.themeMode === "light" ? 7 : 10} color={theme.warmLight} />
        <pointLight position={[-18, 4, -14]} intensity={knowledgeWeave ? (props.themeMode === "light" ? 6 : 10) : props.themeMode === "light" ? 5 : 7} color={theme.coolLight} />
        {knowledgeWeave ? <pointLight position={[0, 10, 26]} intensity={props.themeMode === "light" ? 5 : 9} color={theme.query} /> : null}
        <GraphScene {...props} focusResults={focusResults} graph={graph} />
        <OrbitControls
          enableDamping
          dampingFactor={0.08}
          enableRotate
          autoRotate={false}
          rotateSpeed={knowledgeWeave ? 0.32 : 0.35}
          zoomSpeed={0.7}
          target={knowledgeWeave ? [1.8, 1.0, 0.6] : [0, 0, 0]}
          minDistance={knowledgeWeave ? 28 : 12}
          maxDistance={knowledgeWeave ? 82 : 96}
        />
      </Canvas>
    </div>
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
  focusResults,
  onSelectNode
}: BrainGraphProps & { focusResults: boolean; graph: SemanticGraph | ActivatedGraph }) {
  const group = useRef<THREE.Group>(null);
  const theme = useMemo(() => graphTheme(themeMode, simulationTheme), [simulationTheme, themeMode]);
  const knowledgeWeave = simulationTheme === "knowledge-weave";
  const activeSet = useMemo(() => new Set(activeNodeIds), [activeNodeIds]);
  const weaveModel = useMemo(
    () => (knowledgeWeave ? createKnowledgeWeaveModel(graph, activeSet, clusterColors, themeMode) : null),
    [activeSet, clusterColors, graph, knowledgeWeave, themeMode]
  );
  const renderGraph = weaveModel?.graph ?? graph;
  const retrievalFocus = useMemo(
    () => buildRetrievalFocus(renderGraph, activeNodeIds),
    [activeNodeIds, renderGraph]
  );
  const hasQueryFocus = focusResults && activeSet.size > 0;
  const focusSet = hasQueryFocus ? retrievalFocus.focusNodeIds : activeSet;
  const renderedNodes = useMemo(
    () => selectRenderableNodes(renderGraph, focusSet, selectedNodeId, knowledgeWeave ? 520 : 420),
    [focusSet, knowledgeWeave, renderGraph, selectedNodeId]
  );
  const renderedNodeIds = useMemo(
    () => new Set(renderedNodes.map((node) => node.id)),
    [renderedNodes]
  );
  const visibleClusters = useMemo(
    () =>
      hasQueryFocus
        ? renderGraph.clusters.filter((cluster) => cluster.nodeIds.some((nodeId) => focusSet.has(nodeId)))
        : renderGraph.clusters,
    [focusSet, hasQueryFocus, renderGraph.clusters]
  );
  const particleGeometry = useMemo(
    () =>
      weaveModel
        ? createWeaveMistGeometry(weaveModel, activeSet, themeMode)
        : createParticleGeometry(renderGraph, activeSet, focusSet, hasQueryFocus, clusterColors, themeMode, simulationTheme),
    [activeSet, clusterColors, focusSet, hasQueryFocus, renderGraph, simulationTheme, themeMode, weaveModel]
  );
  const edgeGeometry = useMemo(
    () => createEdgeGeometry(renderGraph, false, activeSet, hasQueryFocus ? retrievalFocus.focusEdgeIds : undefined, renderedNodeIds),
    [activeSet, hasQueryFocus, renderGraph, renderedNodeIds, retrievalFocus.focusEdgeIds]
  );
  const weaveGeometry = useMemo(
    () =>
      weaveModel
        ? createKnowledgeFiberGeometry(weaveModel, activeSet, clusterColors, themeMode, retrievalFocus.focusEdgeIds, hasQueryFocus)
        : createWeaveGeometry(renderGraph, activeSet, clusterColors, themeMode, simulationTheme),
    [activeSet, clusterColors, hasQueryFocus, renderGraph, retrievalFocus.focusEdgeIds, simulationTheme, themeMode, weaveModel]
  );
  const activeEdgeGeometry = useMemo(
    () => createEdgeGeometry(renderGraph, true, activeSet, hasQueryFocus ? retrievalFocus.focusEdgeIds : undefined, renderedNodeIds),
    [activeSet, hasQueryFocus, renderGraph, renderedNodeIds, retrievalFocus.focusEdgeIds]
  );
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
        group.current.rotation.x = -0.045 + Math.sin(clock.elapsedTime * 0.06) * 0.012;
        group.current.rotation.y = -0.16 + Math.sin(clock.elapsedTime * 0.05) * 0.026;
        group.current.rotation.z = 0.012 + Math.cos(clock.elapsedTime * 0.045) * 0.008;
        group.current.position.x = Math.sin(clock.elapsedTime * 0.04) * 0.1;
        group.current.position.y = Math.cos(clock.elapsedTime * 0.035) * 0.1;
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

      <points geometry={particleGeometry}>
        <pointsMaterial
          size={weaveModel ? (themeMode === "light" ? 0.035 : 0.052) : themeMode === "light" ? 0.038 : 0.052}
          vertexColors
          transparent
          opacity={
            hasQueryFocus
              ? weaveModel
                ? 0.08
                : themeMode === "light"
                  ? 0.24
                  : 0.3
              : weaveModel
                ? themeMode === "light"
                  ? 0.24
                  : 0.34
                : themeMode === "light"
                  ? 0.58
                  : 0.78
          }
          sizeAttenuation
          depthWrite={false}
          blending={weaveModel ? THREE.AdditiveBlending : THREE.NormalBlending}
        />
      </points>

      {weaveModel ? <MemorySpines dimmed={hasQueryFocus} geometry={weaveModel.spineGeometry} themeMode={themeMode} /> : null}

      {weaveModel ? (
        <lineSegments geometry={weaveGeometry}>
          <lineBasicMaterial
            vertexColors
            transparent
            opacity={hasQueryFocus ? 0.42 : themeMode === "light" ? 0.46 : 0.68}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </lineSegments>
      ) : (
        <lineSegments geometry={edgeGeometry}>
          <lineBasicMaterial color={theme.edge} transparent opacity={hasQueryFocus ? (themeMode === "light" ? 0.045 : 0.035) : themeMode === "light" ? 0.2 : 0.11} />
        </lineSegments>
      )}

      {weaveModel && !hasQueryFocus ? <SignalPulses weaveModel={weaveModel} activeSet={activeSet} themeMode={themeMode} processing={Boolean(processing)} /> : null}

      <lineSegments geometry={activeEdgeGeometry}>
        <lineBasicMaterial ref={activeMaterial} color={theme.warmLight} transparent opacity={weaveModel ? 0.36 : 0.62} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>

      {!weaveModel && !hasQueryFocus && graph.clusters.map((cluster) => (
        <ClusterMembrane key={`membrane-${cluster.id}`} cluster={cluster} color={clusterColors[cluster.id] ?? cluster.color} themeMode={themeMode} />
      ))}

      {!weaveModel && activeWaveNodes.map((node, index) => (
        <SynapticWave key={`wave-${node.id}`} node={node} color={clusterColors[node.clusterId] ?? node.color} index={index} processing={Boolean(processing)} themeMode={themeMode} compact={knowledgeWeave} />
      ))}

      {weaveModel ? (
        <WeaveHudPanels
          activeCount={activeSet.size}
          edgeCount={renderGraph.edges.length}
          nodeCount={renderGraph.nodes.length}
          sourceCount={renderGraph.nodes.filter((node) => node.type === "source").length}
          themeMode={themeMode}
        />
      ) : null}

      {weaveModel ? (
        <ColumnHudLabels columns={weaveModel.columns} themeMode={themeMode} />
      ) : (
        visibleClusters.map((cluster) => (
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

      {renderedNodes.map((node) => (
        <NodeSphere
          key={node.id}
          node={node}
          color={clusterColors[node.clusterId] ?? node.color}
          selected={node.id === selectedNodeId}
          active={activeSet.has(node.id) || (node.activation ?? 0) >= 0.68}
          dimmed={hasQueryFocus && !focusSet.has(node.id)}
          focused={focusSet.has(node.id)}
          processing={processing && activeSet.has(node.id)}
          themeMode={themeMode}
          compact={knowledgeWeave}
          onSelect={() => onSelectNode(node.id)}
        />
      ))}
      {"queryNode" in renderGraph && renderGraph.queryNode ? (
        <NodeSphere node={renderGraph.queryNode} color={theme.query} selected={false} active dimmed={false} focused processing={processing} themeMode={themeMode} compact={knowledgeWeave} onSelect={() => undefined} />
      ) : null}
      {!knowledgeWeave || selectedNodeId || hasQueryFocus ? <ZoomRevealLabels graph={renderGraph} activeSet={focusSet} selectedNodeId={selectedNodeId} clusterColors={clusterColors} themeMode={themeMode} /> : null}
    </group>
  );
});

function NodeSphere({
  node,
  color,
  selected,
  active,
  dimmed,
  focused,
  processing,
  themeMode,
  compact,
  onSelect
}: {
  node: GraphNode;
  color: string;
  selected: boolean;
  active: boolean;
  dimmed: boolean;
  focused: boolean;
  processing?: boolean;
  themeMode: "dark" | "light";
  compact?: boolean;
  onSelect: () => void;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.MeshStandardMaterial>(null);
  const radius = bubbleRadius(node, active || selected || focused, compact);
  const basePosition = useMemo(() => new THREE.Vector3(node.x, node.y, node.z), [node.x, node.y, node.z]);
  const sourceOrDocument = node.type === "source" || node.type === "document";
  const dimensionalGlow = compact && (sourceOrDocument || active || focused || selected || (node.activation ?? 0) > 0.35);
  const displayColor = dimmed
    ? mutedGraphColor(color, themeMode)
    : compact && !selected
      ? dimensionalGlow
        ? brightenColor(color, sourceOrDocument ? 0.52 : 0.36)
        : brightenColor(color, 0.18)
      : selected
        ? brightenColor(color, themeMode === "light" ? 0.34 : 0.24)
        : color;
  const hitRadius = compact ? Math.max(radius * (node.type === "chunk" ? 3.4 : 2.7), node.type === "chunk" ? 0.34 : 0.42) : radius;

  useFrame(({ clock }) => {
    if (mesh.current) {
      const pulse = active ? 1 + Math.sin(clock.elapsedTime * (processing ? 8 : 5) + node.importance) * (processing ? 0.2 : 0.12) : 1;
      const drift = dimmed ? 0 : compact ? (active || selected ? 0.055 : focused ? 0.025 : 0.012) : active || selected ? 0.13 : focused ? 0.055 : 0.025;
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
      {compact ? (
        <mesh
          onClick={(event) => (event.stopPropagation(), onSelect())}
          onPointerOver={() => {
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "";
          }}
        >
          <sphereGeometry args={[hitRadius, 12, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ) : null}
      <sphereGeometry args={[radius, active || selected ? 16 : 10, active || selected ? 16 : 10]} />
      <meshStandardMaterial
        ref={material}
        color={displayColor}
        emissive={displayColor}
        emissiveIntensity={
          dimmed
            ? 0.01
            : processing
              ? themeMode === "light"
                ? 0.72
                : 2.1
              : active || selected
                ? themeMode === "light"
                  ? 0.62
                  : 1.65
                : focused || dimensionalGlow
                  ? themeMode === "light"
                    ? 0.28
                    : 0.72
                  : themeMode === "light"
                    ? 0.06
                    : 0.16
        }
        roughness={themeMode === "light" ? 0.18 : 0.24}
        metalness={themeMode === "light" ? 0.16 : 0.42}
        transparent
        opacity={
          dimmed
            ? themeMode === "light"
              ? 0.075
              : 0.09
            : active || selected
              ? 0.98
              : focused
                ? themeMode === "light"
                  ? 0.72
                  : 0.84
                : sourceOrDocument
                  ? themeMode === "light"
                    ? 0.66
                    : 0.78
                  : themeMode === "light"
                    ? 0.34
                    : 0.46
        }
        depthWrite={false}
      />
      {active || selected ? <BubbleBloom color={color} radius={radius} processing={Boolean(processing)} themeMode={themeMode} /> : null}
      {active || selected ? <PulseRings color={color} radius={radius} themeMode={themeMode} /> : null}
    </mesh>
  );
}

function mutedGraphColor(color: string, themeMode: "dark" | "light") {
  return new THREE.Color(color)
    .lerp(new THREE.Color(themeMode === "light" ? "#d7dcdf" : "#111820"), themeMode === "light" ? 0.82 : 0.88)
    .getStyle();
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

const MEMORY_TOWER_HEIGHT = 24;
const MEMORY_TOWER_HALF_HEIGHT = MEMORY_TOWER_HEIGHT / 2;
const MEMORY_TOWER_COUNT = 8;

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

  const nodeSlots = new Map<string, WeaveSlot>();
  const renderPositionById = new Map<string, THREE.Vector3>();
  const documentPositionByDocumentId = new Map<string, THREE.Vector3>();
  const sourceNodes = graph.nodes.filter((node) => node.type === "source").sort(compareWeaveNodes);
  const documentNodes = graph.nodes.filter((node) => node.type === "document").sort(compareWeaveNodes);
  const chunkNodes = graph.nodes.filter((node) => node.type === "chunk").sort(compareWeaveNodes);
  const documentCountsByColumn = countNodesByColumn(documentNodes, nodeColumnIndex);
  const chunkCountsByDocument = countChunksByDocument(chunkNodes);
  const documentSequenceByColumn = new Map<number, number>();
  const chunkSequenceByDocument = new Map<string, number>();
  const looseSequenceByColumn = new Map<number, number>();

  sourceNodes.forEach((node, index) => {
    renderPositionById.set(node.id, radianceSourcePosition(node, index, sourceNodes.length));
  });

  documentNodes.forEach((node) => {
    const columnIndex = nodeColumnIndex.get(node.id) ?? 1;
    const sequence = nextSequence(documentSequenceByColumn, columnIndex);
    const position = radianceDocumentPosition(node, columnIndex, sequence, documentCountsByColumn.get(columnIndex) ?? 1);
    renderPositionById.set(node.id, position);
    if (node.documentId) {
      documentPositionByDocumentId.set(node.documentId, position);
    }
  });

  for (const node of graph.nodes) {
    if (renderPositionById.has(node.id) || node.type === "chunk") {
      continue;
    }
    const columnIndex = nodeColumnIndex.get(node.id) ?? 1;
    const sequence = nextSequence(looseSequenceByColumn, columnIndex);
    renderPositionById.set(node.id, radianceLoosePosition(node, columnIndex, sequence));
  }

  chunkNodes.forEach((node) => {
    const documentId = node.documentId ?? node.id;
    const sequence = nextSequence(chunkSequenceByDocument, documentId);
    const documentPosition = documentPositionByDocumentId.get(documentId);
    renderPositionById.set(node.id, radianceChunkPosition(node, documentPosition, sequence, chunkCountsByDocument.get(documentId) ?? 1));
  });

  const renderNodes: GraphNode[] = graph.nodes.map((node): GraphNode => {
    const position = renderPositionById.get(node.id) ?? new THREE.Vector3(node.x, node.y, node.z);
    const columnIndex = nodeColumnIndex.get(node.id) ?? 1;
    const towerCenter = radianceSectorCenter(columnIndex);
    const row = clamp01((towerCenter.y + MEMORY_TOWER_HALF_HEIGHT - position.y) / MEMORY_TOWER_HEIGHT);
    const color = clusterColors[node.clusterId] ?? node.color;
    const slot: WeaveSlot = {
      key: `real-${node.id}`,
      nodeId: node.id,
      columnIndex,
      row,
      x: position.x,
      y: position.y,
      z: position.z,
      color,
      active: activeSet.has(node.id) || (node.activation ?? 0) > 0.35
    };
    nodeSlots.set(node.id, slot);
    return {
      ...node,
      x: position.x,
      y: position.y,
      z: position.z,
      color,
      metadata: {
        ...node.metadata,
        weaveColumn: columnIndex,
        weaveRow: row,
        weaveRole: node.type === "source" ? "source-anchor" : node.type === "document" ? "document-hub" : node.type === "chunk" ? "memory-satellite" : "semantic-node"
      }
    };
  });

  const columns: WeaveColumn[] = buckets.map((bucket, index) => {
    const sortedNodes = [...bucket].sort(compareWeaveNodes);
    const center = radianceSectorCenter(index);
    const label = deriveColumnLabel(sortedNodes, clusterLabels, index);
    const color = deriveColumnColor(sortedNodes, clusterColors, index);
    const memoryCount = sortedNodes.filter((node) => node.type !== "source").length;
    const activeCount = sortedNodes.filter((node) => activeSet.has(node.id) || (node.activation ?? 0) > 0.35).length;
    return {
      id: `kw-sector-${index}`,
      label,
      color,
      index,
      x: center.x,
      z: center.z,
      yTop: center.y + MEMORY_TOWER_HALF_HEIGHT,
      yBottom: center.y - MEMORY_TOWER_HALF_HEIGHT,
      nodeIds: sortedNodes.map((node) => node.id),
      memoryCount,
      activation: Math.min(1, activeCount / Math.max(1, sortedNodes.length)),
      slots: []
    };
  });

  for (const column of columns) {
    column.slots = createColumnSpineSlots(column, graph.nodes, nodeSlots, activeSet, themeMode);
  }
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
  return MEMORY_TOWER_COUNT;
}

function neuralLayerXs(columnCount: number) {
  const base = [-24.2, -16.7, -8.3, -0.5, 7.3, 15.4, 22.3, 28.5];
  if (columnCount === base.length) {
    return base;
  }
  return Array.from({ length: columnCount }, (_value, index) => lerp(-36, 32.4, index / Math.max(1, columnCount - 1)));
}

function neuralLayerNeuronCount(index: number) {
  const counts = [172, 138, 184, 156, 164, 146, 188, 112];
  return counts[index] ?? 120;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function countNodesByColumn(nodes: GraphNode[], nodeColumnIndex: Map<string, number>) {
  const counts = new Map<number, number>();
  for (const node of nodes) {
    const columnIndex = nodeColumnIndex.get(node.id) ?? 1;
    counts.set(columnIndex, (counts.get(columnIndex) ?? 0) + 1);
  }
  return counts;
}

function countChunksByDocument(nodes: GraphNode[]) {
  const counts = new Map<string, number>();
  for (const node of nodes) {
    const documentId = node.documentId ?? node.id;
    counts.set(documentId, (counts.get(documentId) ?? 0) + 1);
  }
  return counts;
}

function nextSequence<Key extends number | string>(map: Map<Key, number>, key: Key) {
  const sequence = map.get(key) ?? 0;
  map.set(key, sequence + 1);
  return sequence;
}

function radianceSectorCenter(index: number): THREE.Vector3 {
  const x = neuralLayerXs(MEMORY_TOWER_COUNT)[index] ?? lerp(-26, 28, index / Math.max(1, MEMORY_TOWER_COUNT - 1));
  const zDepths = [1.4, -3.1, 4.6, -1.8, 2.9, -4.2, 1.7, 5.4];
  const yOffsets = [0.7, -0.8, 1.0, -1.15, 0.5, -0.55, 0.78, -1.4];
  return new THREE.Vector3(x, yOffsets[index] ?? 0, zDepths[index] ?? 0);
}

function radianceSourcePosition(node: GraphNode, index: number, count: number) {
  return towerNodePosition(node, 0, index, count, "source");
}

function radianceDocumentPosition(node: GraphNode, columnIndex: number, sequence: number, count: number) {
  return towerNodePosition(node, columnIndex, sequence, count, "document");
}

function radianceChunkPosition(node: GraphNode, documentPosition: THREE.Vector3 | undefined, sequence: number, count: number) {
  const hash = stableHash(`${node.id}:memory-satellite`);
  const columnIndex = documentPosition ? nearestTowerIndex(documentPosition.x) : node.documentId ? 1 + (stableHash(node.documentId) % Math.max(1, MEMORY_TOWER_COUNT - 1)) : 1;
  const towerPosition = towerNodePosition(node, columnIndex, sequence, count, "chunk");
  if (!documentPosition) {
    return towerPosition;
  }
  const progress = count <= 1 ? 0.5 : (sequence + 0.5) / count;
  const theta = sequence * GOLDEN_ANGLE + hashFraction(hash, 5) * Math.PI * 2;
  return new THREE.Vector3(
    lerp(documentPosition.x, towerPosition.x, 0.86) + Math.cos(theta) * 0.16,
    lerp(documentPosition.y, towerPosition.y, 0.72) + hashUnit(hash, 19) * 0.24 + (progress - 0.5) * 0.24,
    lerp(documentPosition.z, towerPosition.z, 0.9) + Math.sin(theta) * 0.22
  );
}

function radianceLoosePosition(node: GraphNode, columnIndex: number, sequence: number) {
  return towerNodePosition(node, columnIndex, sequence, 16, "semantic");
}

function towerNodePosition(node: GraphNode, columnIndex: number, sequence: number, count: number, role: "source" | "document" | "chunk" | "semantic") {
  const hash = stableHash(`${node.id}:semantic-volume`);
  const center = radianceSectorCenter(columnIndex);
  const progress = count <= 1 ? hashFraction(hash, 10) : (sequence + 0.5) / Math.max(1, count);
  const theta = sequence * GOLDEN_ANGLE + hashFraction(hash, 6) * Math.PI * 2 + columnIndex * 0.37;
  const radiusByRole = role === "source" ? 1.18 : role === "document" ? 0.88 : role === "chunk" ? 0.58 : 0.72;
  const radius = radiusByRole * (0.38 + hashFraction(hash, 14) * 0.74);
  const y = center.y + lerp(MEMORY_TOWER_HALF_HEIGHT, -MEMORY_TOWER_HALF_HEIGHT, clamp01(progress)) + hashUnit(hash, 21) * (role === "chunk" ? 0.34 : 0.52);
  return new THREE.Vector3(
    center.x + Math.cos(theta) * radius * 0.58 + hashUnit(hash, 25) * 0.08,
    y,
    center.z + Math.sin(theta) * radius * 1.12 + hashUnit(hash, 29) * 0.12
  );
}

function nearestTowerIndex(x: number) {
  const xs = neuralLayerXs(MEMORY_TOWER_COUNT);
  return xs.reduce((bestIndex, towerX, index) => (Math.abs(towerX - x) < Math.abs(xs[bestIndex] - x) ? index : bestIndex), 0);
}

function hashFraction(hash: number, shift: number) {
  return ((hash >>> shift) % 1000) / 1000;
}

function hashUnit(hash: number, shift: number) {
  return hashFraction(hash, shift) - 0.5;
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
  if (/\b(semantic|meaning|summary|notes|brief|research|analysis)\b/.test(label)) {
    return 1;
  }
  if (/\b(project|roadmap|scope|kickoff|milestone)\b/.test(label)) {
    return 2;
  }
  if (/\b(finance|invoice|payment|budget|revenue|cost)\b/.test(label)) {
    return sequence % 2 === 0 ? 3 : 4;
  }
  if (/\b(people|hiring|team|owner|client|customer|partner)\b/.test(label)) {
    return 5;
  }
  if (/\b(core|identity|memory|brand|legal|operations|travel)\b/.test(label)) {
    return sequence % 3 === 0 ? 6 : 7;
  }
  const fallbackColumns = [1, 2, 3, 4, 5, 6, 7];
  return fallbackColumns[Math.abs(sequence) % fallbackColumns.length] ?? 1;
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
  const realColumnSlots = realNodes.map((node) => realSlots.get(node.id)).filter((slot): slot is WeaveSlot => Boolean(slot));
  const center = new THREE.Vector3(column.x, (column.yTop + column.yBottom) / 2, column.z);
  const shellCount = Math.max(neuralLayerNeuronCount(column.index), Math.min(420, Math.round(realNodes.length * 2.1) + 108));
  const activeNodes = new Set(realNodes.filter((node) => activeSet.has(node.id) || (node.activation ?? 0) > 0.35).map((node) => node.id));
  const activationBoost = Math.min(1, activeNodes.size / Math.max(1, realNodes.length));
  const towerHeight = column.yTop - column.yBottom;

  for (let index = 0; index < shellCount; index += 1) {
    const progress = shellCount <= 1 ? 0.5 : (index + 0.5) / shellCount;
    const hash = stableHash(`${column.id}:tower-particle:${index}`);
    const theta = index * GOLDEN_ANGLE + column.index * 0.62 + hashFraction(hash, 8) * 0.7;
    const coreBias = index % 9 === 0 ? 0.16 : index % 5 === 0 ? 0.42 : 0.74;
    const radius = (0.16 + hashFraction(hash, 14) * 1.05) * coreBias;
    const hot = activationBoost > 0 && index % 8 <= 1;
    const bright = themeMode === "light" ? "#fff7e6" : "#f3fcff";
    const color = hot
      ? brightenColor(column.color, 0.64)
      : index % 17 === 0
        ? "#ff9a8b"
        : index % 11 === 0
          ? bright
          : index % 4 === 0
            ? "#63efff"
            : "#8cecff";
    slots.push({
      key: `${column.id}-${index}`,
      columnIndex: column.index,
      row: progress,
      x: center.x + Math.cos(theta) * radius * 0.72 + hashUnit(hash, 18) * 0.07,
      y: column.yTop - towerHeight * progress + hashUnit(hash, 20) * 0.18,
      z: center.z + Math.sin(theta) * radius * 1.28 + hashUnit(hash, 24) * 0.1,
      color,
      active: hot
    });
  }

  slots.push(...realColumnSlots);

  return slots.sort((left, right) => left.row - right.row || left.z - right.z);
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
      const towerBoost = 1.08 + (column.index % 3) * 0.12;
      const intensity = towerBoost * (slot.nodeId ? 2.18 : slot.active ? 1.96 : 1.52);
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
  const count = themeMode === "light" ? 760 : 1500;
  for (let index = 0; index < count; index += 1) {
    const hash = stableHash(`neural-starfield:${index}`);
    const column = weaveModel.columns[index % Math.max(1, weaveModel.columns.length)];
    const nearTower = Boolean(column) && index % 4 === 0;
    const angle = hashFraction(hash, 6) * Math.PI * 2;
    const radius = 2.6 + hashFraction(hash, 16) * 8.4;
    const x = nearTower ? column.x + Math.cos(angle) * radius * 0.52 : -34 + hashFraction(hash, 2) * 68;
    const y = nearTower && column ? lerp(column.yTop + 3, column.yBottom - 3, hashFraction(hash, 12)) : -17 + hashFraction(hash, 12) * 34;
    const z = nearTower && column ? column.z + Math.sin(angle) * radius * 1.3 : -18 + hashFraction(hash, 22) * 34;
    positions.push(x, y, z);
    color.set(index % 37 === 0 ? "#ff7f70" : index % 19 === 0 ? "#7ee8ff" : index % 23 === 0 ? "#fff4cf" : "#c9f7ff");
    const intensity = activeBoost * (themeMode === "light" ? 0.13 : 0.24) * (nearTower ? 0.48 : 0.74) * (0.42 + ((hash >>> 8) % 100) / 140);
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
  themeMode: "dark" | "light",
  focusEdgeIds: Set<string>,
  focusResults: boolean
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

  for (const edge of weaveModel.graph.edges) {
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (!source || !target) {
      continue;
    }

    const hash = stableHash(`${edge.id}:data-fiber`);
    const active = focusResults
      ? focusEdgeIds.has(edge.id)
      : edge.type === "query" || activeSet.has(edge.source) || activeSet.has(edge.target);
    const sourceColor = new THREE.Color(clusterColors[source.clusterId] ?? source.color);
    const targetColor = new THREE.Color(clusterColors[target.clusterId] ?? target.color);
    const edgeColor =
      edge.type === "query"
          ? temp.copy(white).lerp(cyan, 0.35).clone()
        : edge.type === "source"
          ? temp.copy(sourceColor).lerp(hash % 2 === 0 ? cyan : coral, 0.42).lerp(white, 0.18).clone()
          : temp.copy(sourceColor).lerp(targetColor, 0.5).lerp(hash % 2 === 0 ? cyan : coral, 0.34).clone();
    const sourceEdgeVisible = focusResults ? active : edge.type !== "source" || active || Math.abs(hash) % 6 === 0;
    const strandRepeats = !sourceEdgeVisible ? 0 : active ? (focusResults ? 5 : 8) : edge.type === "source" ? 1 : edge.type === "citation" ? 3 : 2;
    for (let repeat = 0; repeat < strandRepeats; repeat += 1) {
      const typeBase = edge.type === "query" ? 0.68 : edge.type === "source" ? 0.036 : edge.type === "citation" ? 0.16 : 0.072;
      const intensity = (active ? typeBase * 1.9 : typeBase) * Math.max(0.42, Math.min(1.18, edge.weight || 0.62));
      addVolumetricFiberSegments(positions, colors, source, target, hash + repeat * 37, edgeColor, intensity, active ? 24 : edge.type === "source" ? 14 : 13, edge.type);
    }
  }

  if (!focusResults) {
    addTowerFiberBundles(positions, colors, weaveModel.columns, themeMode);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function addTowerFiberBundles(positions: number[], colors: number[], columns: WeaveColumn[], themeMode: "dark" | "light") {
  const theme = graphTheme(themeMode, "knowledge-weave");
  const cyan = new THREE.Color(theme.coolLight);
  const coral = new THREE.Color(theme.warmLight);
  const white = new THREE.Color(theme.query);
  const blueWhite = new THREE.Color("#b9f6ff");
  const visibleColumns = columns.filter((column) => column.slots.length > 0);

  for (let sourceIndex = 0; sourceIndex < visibleColumns.length; sourceIndex += 1) {
    for (let targetIndex = sourceIndex + 1; targetIndex < visibleColumns.length; targetIndex += 1) {
      const sourceColumn = visibleColumns[sourceIndex];
      const targetColumn = visibleColumns[targetIndex];
      const gap = Math.abs(targetColumn.index - sourceColumn.index);
      const sourceInvolved = sourceColumn.index === 0 || targetColumn.index === 0;
      const baseStrandCount = gap === 1 ? 82 : gap === 2 ? 52 : gap === 3 ? 32 : gap === 4 ? 18 : 10;
      const strandCount = sourceInvolved ? Math.max(10, Math.round(baseStrandCount * 0.44)) : baseStrandCount;
      const segments = gap <= 2 ? 22 : 18;

      for (let strand = 0; strand < strandCount; strand += 1) {
        const hash = stableHash(`tower-weave:${sourceColumn.id}:${targetColumn.id}:${strand}`);
        const sourceSlot = pickTowerSlot(sourceColumn.slots, strand * 7 + Math.abs(hash));
        const targetRow = clamp01((sourceSlot?.row ?? 0.5) + hashUnit(hash, 7) * 0.22);
        const targetSlot = pickTowerSlotNearRow(targetColumn.slots, targetRow, strand * 11 + Math.abs(hash >>> 3));
        if (!sourceSlot || !targetSlot) {
          continue;
        }

        const paletteChoice = Math.abs(hash) % 10;
        const lineColor = paletteChoice <= 4 ? cyan : paletteChoice <= 6 ? coral : paletteChoice === 7 ? white : blueWhite;
        const activationBoost = sourceSlot.active || targetSlot.active ? 1.34 : 1;
        const depthFade = Math.max(0.48, 1 - gap * 0.075);
        const intensity = (gap === 1 ? 0.16 : gap === 2 ? 0.112 : 0.08) * activationBoost * depthFade * (sourceInvolved ? 0.56 : 1) * (0.78 + hashFraction(hash, 15) * 0.54);
        addTowerFiberSegments(positions, colors, sourceSlot, targetSlot, hash, lineColor, intensity, segments);
      }
    }
  }
}

function pickTowerSlot(slots: WeaveSlot[], seed: number) {
  if (slots.length === 0) {
    return undefined;
  }
  return slots[Math.abs(seed) % slots.length];
}

function pickTowerSlotNearRow(slots: WeaveSlot[], row: number, seed: number) {
  if (slots.length === 0) {
    return undefined;
  }
  let best = slots[Math.abs(seed) % slots.length];
  let bestScore = Math.abs(best.row - row);
  for (let offset = 1; offset <= 14; offset += 1) {
    const candidate = slots[Math.abs(seed + offset * 17) % slots.length];
    const score = Math.abs(candidate.row - row) + offset * 0.002;
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

function addTowerFiberSegments(positions: number[], colors: number[], source: WeaveSlot, target: WeaveSlot, hash: number, lineColor: THREE.Color, intensity: number, segments: number) {
  for (let index = 0; index < segments; index += 1) {
    const start = towerFiberPoint(source, target, index / segments, hash);
    const end = towerFiberPoint(source, target, (index + 1) / segments, hash);
    positions.push(start.x, start.y, start.z, end.x, end.y, end.z);
    const startGlow = intensity * (0.32 + Math.sin((index / segments) * Math.PI) * 1.06);
    const endGlow = intensity * (0.32 + Math.sin(((index + 1) / segments) * Math.PI) * 1.06);
    colors.push(lineColor.r * startGlow, lineColor.g * startGlow, lineColor.b * startGlow, lineColor.r * endGlow, lineColor.g * endGlow, lineColor.b * endGlow);
  }
}

function towerFiberPoint(source: WeaveSlot, target: WeaveSlot, t: number, hash: number) {
  const start = new THREE.Vector3(source.x, source.y, source.z);
  const end = new THREE.Vector3(target.x, target.y, target.z);
  const delta = end.clone().sub(start);
  const distance = Math.max(0.01, delta.length());
  const depthArc = hashUnit(hash, 9) * Math.min(10.5, distance * 0.24) + (source.columnIndex % 2 === 0 ? 1 : -1) * Math.min(3.2, distance * 0.052);
  const verticalArc = hashUnit(hash, 17) * Math.min(1.65, distance * 0.045);
  const controlA = start
    .clone()
    .add(delta.clone().multiplyScalar(0.28))
    .add(new THREE.Vector3(0, verticalArc + hashUnit(hash, 4) * 1.4, depthArc));
  const controlB = start
    .clone()
    .add(delta.clone().multiplyScalar(0.72))
    .add(new THREE.Vector3(0, -verticalArc * 0.62 + hashUnit(hash, 12) * 1.2, -depthArc * 0.74));
  const point = cubicBezier(start, controlA, controlB, end, t);
  const wave = Math.sin(t * Math.PI);
  point.z += Math.sin(t * Math.PI * 2 + (hash % 29)) * Math.min(1.8, distance * 0.03) * wave;
  point.y += Math.sin(t * Math.PI * 3 + (hash % 17)) * Math.min(0.46, distance * 0.009) * wave;
  return point;
}

function addVolumetricFiberSegments(
  positions: number[],
  colors: number[],
  source: GraphNode,
  target: GraphNode,
  hash: number,
  lineColor: THREE.Color,
  intensity: number,
  segments: number,
  edgeType: "similarity" | "source" | "query" | "citation"
) {
  for (let index = 0; index < segments; index += 1) {
    const start = volumetricEdgePoint(source, target, index / segments, hash, edgeType);
    const end = volumetricEdgePoint(source, target, (index + 1) / segments, hash, edgeType);
    positions.push(start.x, start.y, start.z, end.x, end.y, end.z);
    const startGlow = intensity * (0.36 + Math.sin((index / segments) * Math.PI) * 0.82);
    const endGlow = intensity * (0.36 + Math.sin(((index + 1) / segments) * Math.PI) * 0.82);
    colors.push(lineColor.r * startGlow, lineColor.g * startGlow, lineColor.b * startGlow, lineColor.r * endGlow, lineColor.g * endGlow, lineColor.b * endGlow);
  }
}

function volumetricEdgePoint(
  source: Pick<GraphNode, "x" | "y" | "z">,
  target: Pick<GraphNode, "x" | "y" | "z">,
  t: number,
  hash: number,
  edgeType: "similarity" | "source" | "query" | "citation"
) {
  const start = new THREE.Vector3(source.x, source.y, source.z);
  const end = new THREE.Vector3(target.x, target.y, target.z);
  const delta = end.clone().sub(start);
  const distance = Math.max(0.01, delta.length());
  const axis = delta.clone().normalize();
  const up = Math.abs(axis.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(axis, up).normalize();
  const normal = new THREE.Vector3().crossVectors(side, axis).normalize();
  const typeLift = edgeType === "query" ? 0.38 : edgeType === "source" ? 0.28 : edgeType === "citation" ? 0.22 : 0.16;
  const curl = hashUnit(hash, 7) * Math.min(8.4, distance * 0.34);
  const lift = (0.95 + hashFraction(hash, 16) * 0.9) * Math.min(8.8, distance * typeLift);
  const controlA = start
    .clone()
    .add(delta.clone().multiplyScalar(0.28))
    .add(side.clone().multiplyScalar(curl))
    .add(normal.clone().multiplyScalar(lift));
  const controlB = start
    .clone()
    .add(delta.clone().multiplyScalar(0.72))
    .add(side.clone().multiplyScalar(-curl * 0.75))
    .add(normal.clone().multiplyScalar(lift * (edgeType === "similarity" ? 0.58 : 0.82)));
  const point = cubicBezier(start, controlA, controlB, end, t);
  point.add(side.multiplyScalar(Math.sin(t * Math.PI * 2 + (hash % 31)) * Math.min(1.4, distance * 0.035)));
  point.add(normal.multiplyScalar(Math.sin(t * Math.PI) * Math.min(1.8, distance * 0.04)));
  return point;
}

function cubicBezier(start: THREE.Vector3, controlA: THREE.Vector3, controlB: THREE.Vector3, end: THREE.Vector3, t: number) {
  const oneMinusT = 1 - t;
  return new THREE.Vector3(
    oneMinusT ** 3 * start.x + 3 * oneMinusT ** 2 * t * controlA.x + 3 * oneMinusT * t ** 2 * controlB.x + t ** 3 * end.x,
    oneMinusT ** 3 * start.y + 3 * oneMinusT ** 2 * t * controlA.y + 3 * oneMinusT * t ** 2 * controlB.y + t ** 3 * end.y,
    oneMinusT ** 3 * start.z + 3 * oneMinusT ** 2 * t * controlA.z + 3 * oneMinusT * t ** 2 * controlB.z + t ** 3 * end.z
  );
}

function MemorySpines({ dimmed, geometry, themeMode }: { dimmed: boolean; geometry: THREE.BufferGeometry; themeMode: "dark" | "light" }) {
  const points = useRef<THREE.Points>(null);
  const material = useRef<THREE.PointsMaterial>(null);

  useFrame(({ clock }) => {
    if (points.current) {
      const breath = 1 + Math.sin(clock.elapsedTime * 0.7) * 0.012;
      points.current.scale.set(1, breath, 1);
    }
    if (material.current) {
      material.current.opacity = (dimmed ? (themeMode === "light" ? 0.12 : 0.16) : themeMode === "light" ? 0.72 : 0.84) + Math.sin(clock.elapsedTime * 1.25) * (dimmed ? 0.015 : 0.035);
    }
  });

  return (
    <points ref={points} geometry={geometry}>
      <pointsMaterial ref={material} size={themeMode === "light" ? 0.095 : 0.125} vertexColors transparent opacity={0.96} sizeAttenuation blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  );
}

function BlueprintGrid({ themeMode }: { themeMode: "dark" | "light" }) {
  const geometry = useMemo(() => createBlueprintGridGeometry(), []);
  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color={themeMode === "light" ? "#7dbac4" : "#214269"} transparent opacity={themeMode === "light" ? 0.16 : 0.34} depthWrite={false} />
    </lineSegments>
  );
}

function createBlueprintGridGeometry() {
  const positions: number[] = [];
  const zPlanes = [-13.5, -7.2, -1.2, 5.4, 11.2];
  for (const z of zPlanes) {
    const opacityScale = 1 - Math.abs(z) / 24;
    const width = 42 * opacityScale + 18;
    const height = 15.5 * opacityScale + 6;
    for (let x = -width; x <= width; x += 4.8) {
      positions.push(x, -height, z, x, height, z);
    }
    for (let y = -height; y <= height; y += 4.2) {
      positions.push(-width, y, z, width, y, z);
    }
  }
  for (let x = -34; x <= 34; x += 8.5) {
    for (let y = -12; y <= 12; y += 6) {
      positions.push(x, y, zPlanes[0], x, y, zPlanes[zPlanes.length - 1]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

interface SignalPulseSeed {
  sourceId: string;
  targetId: string;
  phase: number;
  hash: number;
  color: string;
  edgeType: "similarity" | "source" | "query" | "citation";
}

function SignalPulses({
  weaveModel,
  activeSet,
  themeMode,
  processing
}: {
  weaveModel: KnowledgeWeaveModel;
  activeSet: Set<string>;
  themeMode: "dark" | "light";
  processing: boolean;
}) {
  const pulses = useMemo(() => createSignalPulseSeeds(weaveModel, activeSet, themeMode), [activeSet, themeMode, weaveModel]);
  const nodeById = useMemo(() => {
    const map = new Map(weaveModel.graph.nodes.map((node) => [node.id, node]));
    if ("queryNode" in weaveModel.graph && weaveModel.graph.queryNode) {
      map.set(weaveModel.graph.queryNode.id, weaveModel.graph.queryNode);
    }
    return map;
  }, [weaveModel]);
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
    const speed = processing ? 0.5 : 0.24;
    pulses.forEach((pulse, index) => {
      const source = nodeById.get(pulse.sourceId);
      const target = nodeById.get(pulse.targetId);
      if (!source || !target) {
        return;
      }
      const t = (clock.elapsedTime * speed + pulse.phase) % 1;
      const point = volumetricEdgePoint(source, target, t, pulse.hash, pulse.edgeType);
      positions[index * 3] = point.x;
      positions[index * 3 + 1] = point.y;
      positions[index * 3 + 2] = point.z;
    });
    geometry.getAttribute("position").needsUpdate = true;
    if (material.current) {
      material.current.opacity = (themeMode === "light" ? 0.62 : 0.88) + Math.sin(clock.elapsedTime * 2.4) * 0.08;
      material.current.size = processing ? 0.32 : 0.23;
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

function createSignalPulseSeeds(weaveModel: KnowledgeWeaveModel, activeSet: Set<string>, themeMode: "dark" | "light") {
  const theme = graphTheme(themeMode, "knowledge-weave");
  const palette = [theme.coolLight, theme.warmLight, theme.query, "#8fffe1", "#ffad91"];
  const seeds: SignalPulseSeed[] = [];
  const nodeById = new Map(weaveModel.graph.nodes.map((node) => [node.id, node]));
  if ("queryNode" in weaveModel.graph && weaveModel.graph.queryNode) {
    nodeById.set(weaveModel.graph.queryNode.id, weaveModel.graph.queryNode);
  }
  const sortedEdges = [...weaveModel.graph.edges].sort((left, right) => {
    const leftActive = left.type === "query" || activeSet.has(left.source) || activeSet.has(left.target) ? 1 : 0;
    const rightActive = right.type === "query" || activeSet.has(right.source) || activeSet.has(right.target) ? 1 : 0;
    const leftType = left.type === "query" ? 4 : left.type === "source" ? 3 : left.type === "citation" ? 2 : 1;
    const rightType = right.type === "query" ? 4 : right.type === "source" ? 3 : right.type === "citation" ? 2 : 1;
    return rightActive - leftActive || rightType - leftType || right.weight - left.weight || left.id.localeCompare(right.id);
  });

  for (const edge of sortedEdges) {
    if (!nodeById.has(edge.source) || !nodeById.has(edge.target)) {
      continue;
    }
    const hash = stableHash(`pulse:${edge.id}`);
    const active = edge.type === "query" || activeSet.has(edge.source) || activeSet.has(edge.target);
    if (!active && edge.type === "similarity" && hash % 5 !== 0) {
      continue;
    }
    const repeatCount = active ? 2 : edge.type === "source" ? 1 : 1;
    for (let index = 0; index < repeatCount; index += 1) {
      seeds.push({
        sourceId: edge.source,
        targetId: edge.target,
        phase: (hashFraction(hash, 22) + index * 0.37) % 1,
        hash: hash + index * 101,
        color: palette[(index + Math.abs(hash)) % palette.length],
        edgeType: edge.type
      });
    }
    if (seeds.length >= 220) {
      break;
    }
  }
  return seeds;
}

function ColumnHudLabels({ columns, themeMode }: { columns: WeaveColumn[]; themeMode: "dark" | "light" }) {
  return (
    <>
      {columns.map((column) => {
        return (
          <Html
            key={column.id}
            position={[column.x + (column.index % 2 === 0 ? -0.6 : 0.72), column.yTop + 1.35, column.z + (column.index % 2 === 0 ? 0.2 : -0.15)]}
            center
            distanceFactor={42}
            zIndexRange={[28, 0]}
            className="pointer-events-none min-w-[128px] select-none rounded border px-2.5 py-1.5 text-left font-mono leading-tight shadow-glow backdrop-blur-md max-sm:hidden"
            style={{
              borderColor: "rgba(93, 218, 255, 0.62)",
              background: themeMode === "light" ? "rgba(245, 255, 252, 0.52)" : "rgba(4, 15, 36, 0.2)",
              boxShadow: "0 0 24px rgba(81,223,255,0.12)",
              color: themeMode === "light" ? "#163244" : "#eaffff"
            }}
          >
            <div className="text-[9px] font-semibold uppercase" style={{ color: "#dffaff" }}>
              {`Memory lane ${String(column.index + 1).padStart(2, "0")}`}
            </div>
            <div className="mt-1 text-[7px] uppercase text-cyan-100/85">{column.label}</div>
            <div className="mt-1 text-[7px] text-cyan-50/80">{column.memoryCount.toLocaleString()} projected memories</div>
          </Html>
        );
      })}
    </>
  );
}

function WeaveHudPanels({
  activeCount,
  edgeCount,
  nodeCount,
  sourceCount,
  themeMode
}: {
  activeCount: number;
  edgeCount: number;
  nodeCount: number;
  sourceCount: number;
  themeMode: "dark" | "light";
}) {
  const hudColor = themeMode === "light" ? "#164156" : "#dffaff";

  return (
    <>
      <Html
        position={[-30.4, 14.85, 0.4]}
        center
        distanceFactor={38}
        zIndexRange={[23, 0]}
        className="pointer-events-none w-[202px] select-none rounded border px-3 py-2 text-left font-mono leading-tight shadow-glow backdrop-blur-md max-sm:hidden"
        style={{ borderColor: "#55ddff", background: "rgba(5, 18, 42, 0.42)", color: hudColor }}
      >
        <div className="text-[14px] uppercase text-cyan-200 max-sm:text-[11px]">Memory weave</div>
        <div className="mt-1 text-[7px] uppercase text-white/50">Live visual projection</div>
      </Html>
      <Html
        position={[-30.15, 6.45, 1.3]}
        center
        distanceFactor={40}
        zIndexRange={[22, 0]}
        className="pointer-events-none w-[178px] select-none rounded border border-cyan-300/45 px-3 py-2 text-left font-mono leading-tight text-cyan-50/80 shadow-glow backdrop-blur-md max-sm:hidden"
        style={{ background: "rgba(5, 18, 42, 0.25)" }}
      >
        <div className="text-[8px] uppercase text-cyan-200">Visual map</div>
        <div className="mt-2 grid grid-cols-[1fr_auto] gap-y-1 text-[6.5px]">
          <span>Projected memories</span>
          <span>{nodeCount.toLocaleString()}</span>
          <span>Query matches</span>
          <span className={activeCount > 0 ? "text-bio" : undefined}>{activeCount.toLocaleString()}</span>
          <span>Relationships</span>
          <span>{edgeCount.toLocaleString()}</span>
          <span>Source groups</span>
          <span>{sourceCount.toLocaleString()}</span>
        </div>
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
    const base = node.type === "source" ? 0.09 : node.type === "document" ? 0.07 : node.type === "query" ? 0.14 : 0.046;
    return emphasized ? base * 1.34 : base;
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
  focusSet: Set<string>,
  focusResults: boolean,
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
    const count = Math.max(360, Math.min(900, baseNodes.length * 180 + 240));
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
      const focused = focusSet.has(anchor.id);

      positions.push(anchor.x + Math.cos(angle) * radius, anchor.y + vertical, anchor.z + Math.sin(angle) * radius);
      const clusterColor = clusterColors[cluster.id] ?? cluster.color;
      color.set(clusterColor);
      if (active) {
        color.lerp(new THREE.Color(theme.query), themeMode === "light" ? 0.38 : 0.55);
      } else if (focusResults && focused) {
        color.lerp(new THREE.Color(theme.coolLight), themeMode === "light" ? 0.28 : 0.42);
      } else if (focusResults) {
        color.lerp(new THREE.Color(theme.background), themeMode === "light" ? 0.74 : 0.86);
      }
      const intensity = focusResults
        ? active
          ? themeMode === "light"
            ? 0.88
            : 1.08
          : focused
            ? themeMode === "light"
              ? 0.48
              : 0.62
            : themeMode === "light"
              ? 0.13
              : 0.09
        : active
          ? themeMode === "light"
            ? 0.78
            : 0.95
          : themeMode === "light"
            ? 0.36 + ((hash >>> 8) % 100) / 280
            : 0.27 + ((hash >>> 8) % 100) / 230;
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

function createEdgeGeometry(
  graph: SemanticGraph | ActivatedGraph,
  activeOnly: boolean,
  activeSet = new Set<string>(),
  focusEdgeIds?: Set<string>,
  visibleNodeIds?: Set<string>
): THREE.BufferGeometry {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  if ("queryNode" in graph && graph.queryNode) {
    nodeById.set(graph.queryNode.id, graph.queryNode);
  }
  const positions: number[] = [];

  for (const edge of graph.edges) {
    const isActive = focusEdgeIds
      ? focusEdgeIds.has(edge.id)
      : edge.type === "query" || (activeSet.has(edge.source) && activeSet.has(edge.target));
    if (activeOnly !== isActive) {
      continue;
    }
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (!source || !target) {
      continue;
    }
    if (
      visibleNodeIds &&
      ((source.type !== "query" && !visibleNodeIds.has(source.id)) ||
        (target.type !== "query" && !visibleNodeIds.has(target.id)))
    ) {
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
