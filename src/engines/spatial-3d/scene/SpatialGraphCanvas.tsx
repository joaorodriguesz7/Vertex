"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import type { GraphSnapshot } from "@/modules/graph/domain/types";
import type {
  CameraPose,
  GraphLayoutResult,
  QualityProfileConfig,
  TelemetrySnapshot,
} from "../types";
import { detectWebGL2Support } from "../quality/webgl-support";
import { useGraphStore } from "../interaction/graph-store";
import {
  SpatialLabelsOverlay,
  type OverlayLabelItem,
} from "../lod/SpatialLabelsOverlay";
import type { ProjectedLabelTarget } from "../camera/CameraRig";
import { KnowledgeUniverseScene } from "./KnowledgeUniverseScene";

export interface SpatialGraphCanvasProps {
  snapshot: GraphSnapshot;
  layout: GraphLayoutResult;
  visibleNodeIds: Set<string>;
  highlightedNodeIds: Set<string>;
  highlightedEdgeIds: Set<string>;
  pathNodeIds: Set<string>;
  pathEdgeIds: Set<string>;
  effectiveProfile: QualityProfileConfig;
  reducedMotion: boolean;
  getPoseRef: React.MutableRefObject<() => CameraPose>;
  onSelectNode: (nodeId: string) => void;
  onSelectCluster: (clusterId: string) => void;
  onTelemetryUpdate?: (telemetry: TelemetrySnapshot) => void;
  onContextLost: (reason: string) => void;
  onContextRestored?: () => void;
  renderKey?: number;
}

function formatClusterDisplayLabel(raw: string): string {
  const key = raw.trim().toLowerCase();
  if (key === "pasted_text" || key === "pasted text") return "Textos colados";
  if (key === "pdf") return "Documentos PDF";
  if (key === "md" || key === "markdown") return "Markdown";
  if (key === "txt") return "Arquivos TXT";
  return raw;
}

export function SpatialGraphCanvas({
  snapshot,
  layout,
  visibleNodeIds,
  highlightedNodeIds,
  highlightedEdgeIds,
  pathNodeIds,
  pathEdgeIds,
  effectiveProfile,
  reducedMotion,
  getPoseRef,
  onSelectNode,
  onSelectCluster,
  onTelemetryUpdate,
  onContextLost,
  onContextRestored,
  renderKey = 0,
}: SpatialGraphCanvasProps) {
  const [tabHidden, setTabHidden] = React.useState(false);
  const [webglProbe] = React.useState(() => detectWebGL2Support());
  const webglRenderer = webglProbe.renderer;
  const [canvasElement, setCanvasElement] = React.useState<HTMLCanvasElement | null>(null);
  const isUnmountingRef = React.useRef(false);

  React.useEffect(() => {
    isUnmountingRef.current = false;
    return () => {
      isUnmountingRef.current = true;
    };
  }, []);

  const selectedNodeId = useGraphStore((s) => s.selectedNodeId);
  const hoveredNodeId = useGraphStore((s) => s.hoveredNodeId);
  const zoomTier = useGraphStore((s) => s.zoomTier);
  const mode = useGraphStore((s) => s.mode);
  const cameraState = useGraphStore((s) => s.cameraState);

  const labelElementsRef = React.useRef<Map<string, HTMLButtonElement | HTMLDivElement>>(new Map());
  const labelTargetsRef = React.useRef<ProjectedLabelTarget[]>([]);

  // Reporta imediatamente caso WebGL2 não seja suportado
  React.useEffect(() => {
    if (!webglProbe.supported) {
      onContextLost(webglProbe.reason ?? "WebGL2 indisponível neste dispositivo.");
    }
  }, [webglProbe, onContextLost]);

  // Pausa renderização completamente quando a aba está oculta
  React.useEffect(() => {
    const handleVisibility = () => {
      setTabHidden(document.hidden);
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  // Lista priorizada e limitada de rótulos (DOM overlay fora do postprocessing)
  const { overlayLabels, projectedTargets } = React.useMemo<{
    overlayLabels: OverlayLabelItem[];
    projectedTargets: ProjectedLabelTarget[];
  }>(() => {
    const items: OverlayLabelItem[] = [];
    const targets: ProjectedLabelTarget[] = [];

    // No zoom mais distante (Universe) ou modo Cluster, prioriza títulos dos agrupamentos
    if ((zoomTier === "universe" || mode === "cluster") && snapshot.clusters.length > 1) {
      for (const cluster of snapshot.clusters) {
        const cLayout = layout.clusters[cluster.id];
        if (!cLayout) continue;
        const id = `cluster:${cluster.id}`;
        const displayLabel = formatClusterDisplayLabel(cluster.label);
        items.push({
          id,
          text: displayLabel,
          subtitle: cluster.count === 1 ? "1 nó" : `${cluster.count} nós`,
          kind: "cluster",
          isSelected: false,
          isPath: false,
          priority: 85,
        });
        targets.push({
          id,
          position: [
            cLayout.centroid[0],
            cLayout.centroid[1] + cLayout.radius * 0.45,
            cLayout.centroid[2],
          ],
          priority: 85,
          widthHint: Math.min(200, Math.max(96, displayLabel.length * 7.2)),
          heightHint: 36,
        });
      }
    }

    // Seleciona nós prioritários para labels (focado > hover > caminho > vizinhos > centralidade)
    const scoredNodes: Array<{
      node: GraphSnapshot["nodes"][number];
      priority: number;
    }> = [];

    for (const node of snapshot.nodes) {
      if (!visibleNodeIds.has(node.id)) continue;
      if (!layout.indexById.has(node.id)) continue;

      let priority = node.centrality * 50;
      if (node.id === selectedNodeId) priority = 100;
      else if (node.id === hoveredNodeId) priority = 96;
      else if (pathNodeIds.has(node.id)) priority = 92;
      else if (highlightedNodeIds.has(node.id)) priority = 78 + node.centrality * 10;
      else if (zoomTier === "universe") priority -= 30;

      scoredNodes.push({ node, priority });
    }

    scoredNodes.sort((a, b) => b.priority - a.priority || a.node.label.localeCompare(b.node.label));

    const maxNodeLabels =
      zoomTier === "universe" && snapshot.clusters.length > 1
        ? Math.min(8, effectiveProfile.maxLabels)
        : effectiveProfile.maxLabels;

    for (const entry of scoredNodes.slice(0, maxNodeLabels)) {
      const idx = layout.indexById.get(entry.node.id);
      if (idx === undefined) continue;
      const id = `node:${entry.node.id}`;
      items.push({
        id,
        text: entry.node.label,
        kind: entry.node.kind,
        isSelected: entry.node.id === selectedNodeId,
        isPath: pathNodeIds.has(entry.node.id),
        priority: entry.priority,
      });
      targets.push({
        id,
        position: [
          layout.positions[idx * 3]!,
          layout.positions[idx * 3 + 1]!,
          layout.positions[idx * 3 + 2]!,
        ],
        priority: entry.priority,
        widthHint: Math.min(210, Math.max(84, entry.node.label.length * 6.8)),
        heightHint: entry.node.id === selectedNodeId ? 38 : 26,
      });
    }

    // Ordena targets por prioridade decrescente para o algoritmo de culling 2D
    targets.sort((a, b) => b.priority - a.priority);
    return { overlayLabels: items, projectedTargets: targets };
  }, [
    snapshot.nodes,
    snapshot.clusters,
    layout,
    visibleNodeIds,
    selectedNodeId,
    hoveredNodeId,
    highlightedNodeIds,
    pathNodeIds,
    zoomTier,
    mode,
    effectiveProfile.maxLabels,
  ]);

  React.useLayoutEffect(() => {
    labelTargetsRef.current = projectedTargets;
  }, [projectedTargets]);

  // Listeners de perda e restauração de contexto WebGL (ignora context loss induzido pelo próprio unmount)
  React.useEffect(() => {
    const canvas = canvasElement;
    if (!canvas) return;

    const handleLost = (event: Event) => {
      if (isUnmountingRef.current) return;
      event.preventDefault();
      onContextLost(
        "O contexto WebGL2 foi interrompido pela GPU ou pelo navegador. Você pode tentar restaurar a cena 3D ou continuar explorando pela lista acessível.",
      );
    };
    const handleRestored = () => {
      if (isUnmountingRef.current) return;
      onContextRestored?.();
    };

    canvas.addEventListener("webglcontextlost", handleLost);
    canvas.addEventListener("webglcontextrestored", handleRestored);
    return () => {
      canvas.removeEventListener("webglcontextlost", handleLost);
      canvas.removeEventListener("webglcontextrestored", handleRestored);
    };
  }, [canvasElement, onContextLost, onContextRestored]);

  const handleSelectLabel = React.useCallback(
    (item: OverlayLabelItem) => {
      if (item.id.startsWith("cluster:")) {
        onSelectCluster(item.id.slice("cluster:".length));
      } else if (item.id.startsWith("node:")) {
        onSelectNode(item.id.slice("node:".length));
      }
    },
    [onSelectCluster, onSelectNode],
  );

  // frameloop: "never" quando tab oculta; "demand" (com invalidate inteligente em animação/foco/voo) quando visível
  const frameloop: "always" | "demand" | "never" = tabHidden
    ? "never"
    : cameraState === "flying" || cameraState === "returning"
      ? "always"
      : "demand";

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-graph-bg touch-none"
      data-testid="vertex-graph-canvas-container"
    >
      <Canvas
        key={renderKey}
        dpr={[1, effectiveProfile.dprCap]}
        frameloop={frameloop}
        camera={{ fov: 46, near: 0.4, far: 420, position: [0, 12, 34] }}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: "high-performance",
          stencil: false,
          depth: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
        onCreated={({ gl }) => {
          setCanvasElement(gl.domElement);
          gl.setClearColor("#0F172A", 1);
          // Expõe função de simulação segura para testes de context loss em E2E
          const canvasWithExt = gl.domElement as HTMLCanvasElement & {
            __vertexSimulateContextLoss?: () => boolean;
          };
          canvasWithExt.__vertexSimulateContextLoss = () => {
            const ext = gl.getContext().getExtension("WEBGL_lose_context");
            if (ext) {
              ext.loseContext();
              return true;
            }
            gl.domElement.dispatchEvent(new Event("webglcontextlost"));
            return true;
          };
        }}
        onPointerMissed={() => {
          // Clique no fundo limpo limpa hover sem sequestrar pose abruptamente
          useGraphStore.getState().setHoveredNodeId(null);
        }}
      >
        <KnowledgeUniverseScene
          snapshot={snapshot}
          layout={layout}
          visibleNodeIds={visibleNodeIds}
          highlightedNodeIds={highlightedNodeIds}
          highlightedEdgeIds={highlightedEdgeIds}
          pathNodeIds={pathNodeIds}
          pathEdgeIds={pathEdgeIds}
          effectiveProfile={effectiveProfile}
          reducedMotion={reducedMotion}
          webglRenderer={webglRenderer}
          getPoseRef={getPoseRef}
          labelTargetsRef={labelTargetsRef}
          labelElementsRef={labelElementsRef}
          onSelectNode={onSelectNode}
          onSelectCluster={onSelectCluster}
          onTelemetryUpdate={onTelemetryUpdate}
        />
      </Canvas>

      {/* Camada DOM de rótulos espaciais fora do pós-processamento WebGL */}
      <SpatialLabelsOverlay
        items={overlayLabels}
        zoomTier={zoomTier}
        elementsRef={labelElementsRef}
        onSelectLabel={handleSelectLabel}
      />
    </div>
  );
}
