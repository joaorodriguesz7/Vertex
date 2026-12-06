"use client";

import * as React from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { GraphSnapshot } from "@/modules/graph/domain/types";
import type {
  CameraPose,
  GraphLayoutResult,
  QualityProfileConfig,
  TelemetrySnapshot,
  Vec3,
} from "../types";
import { AdaptiveQualityGovernor } from "../quality/adaptive-governor";
import { FrameTelemetryCollector } from "../telemetry/telemetry-collector";
import { useGraphStore } from "../interaction/graph-store";
import { AtmosphereRig } from "./AtmosphereRig";
import { NodeField } from "./NodeField";
import { EdgeField } from "./EdgeField";
import { ClusterShells } from "./ClusterShells";
import { CameraRig, type ProjectedLabelTarget } from "../camera/CameraRig";
import { PostProcessingRig } from "../effects/PostProcessingRig";

interface KnowledgeUniverseSceneProps {
  snapshot: GraphSnapshot;
  layout: GraphLayoutResult;
  visibleNodeIds: Set<string>;
  highlightedNodeIds: Set<string>;
  highlightedEdgeIds: Set<string>;
  pathNodeIds: Set<string>;
  pathEdgeIds: Set<string>;
  effectiveProfile: QualityProfileConfig;
  reducedMotion: boolean;
  webglRenderer: string | null;
  getPoseRef: React.MutableRefObject<() => CameraPose>;
  labelTargetsRef: React.MutableRefObject<ProjectedLabelTarget[]>;
  labelElementsRef: React.MutableRefObject<Map<string, HTMLButtonElement | HTMLDivElement>>;
  onSelectNode: (nodeId: string) => void;
  onSelectCluster: (clusterId: string) => void;
  onTelemetryUpdate?: (telemetry: TelemetrySnapshot) => void;
}

export function KnowledgeUniverseScene({
  snapshot,
  layout,
  visibleNodeIds,
  highlightedNodeIds,
  highlightedEdgeIds,
  pathNodeIds,
  pathEdgeIds,
  effectiveProfile,
  reducedMotion,
  webglRenderer,
  getPoseRef,
  labelTargetsRef,
  labelElementsRef,
  onSelectNode,
  onSelectCluster,
  onTelemetryUpdate,
}: KnowledgeUniverseSceneProps) {
  const { gl, size, invalidate } = useThree();

  const selectedNodeId = useGraphStore((s) => s.selectedNodeId);
  const hoveredNodeId = useGraphStore((s) => s.hoveredNodeId);
  const setHoveredNodeId = useGraphStore((s) => s.setHoveredNodeId);
  const cameraState = useGraphStore((s) => s.cameraState);
  const zoomTier = useGraphStore((s) => s.zoomTier);
  const mode = useGraphStore((s) => s.mode);
  const showProposed = useGraphStore((s) => s.filters.showProposed);
  const activeClusterFilter = useGraphStore((s) => s.filters.clusterId);
  const qualityPreference = useGraphStore((s) => s.qualityPreference);
  const activeQualityProfile = useGraphStore((s) => s.activeQualityProfile);
  const setActiveQualityProfile = useGraphStore((s) => s.setActiveQualityProfile);

  const governorRef = React.useRef<AdaptiveQualityGovernor>(
    new AdaptiveQualityGovernor(activeQualityProfile),
  );
  const telemetryRef = React.useRef<FrameTelemetryCollector>(new FrameTelemetryCollector(240));
  const lastTelemetryEmitRef = React.useRef<number>(0);
  const warmupUntilRef = React.useRef<number>(0);
  const lastActiveFrameAtRef = React.useRef<number>(0);

  // Reinicia amostras ao trocar de perfil ou snapshot e garante janela inicial de estabilização (~1.4s)
  React.useEffect(() => {
    governorRef.current.reset(activeQualityProfile);
    telemetryRef.current.resetSamples();
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    warmupUntilRef.current = now + 1400;
    lastTelemetryEmitRef.current = 0;
    lastActiveFrameAtRef.current = now;
    invalidate();
  }, [activeQualityProfile, snapshot.revision, invalidate]);

  // Expõe telemetria somente-leitura para auditoria e benchmarks em hardware real
  React.useEffect(() => {
    window.__VERTEX_GRAPH_TELEMETRY__ = () => telemetryRef.current.getSnapshot();
    return () => {
      delete window.__VERTEX_GRAPH_TELEMETRY__;
    };
  }, []);

  // Posição 3D do nó focado (para iluminação dinâmica & cone volumétrico)
  const focusPosition = React.useMemo<Vec3 | null>(() => {
    if (!selectedNodeId) return null;
    const idx = layout.indexById.get(selectedNodeId);
    if (idx === undefined) return null;
    return [layout.positions[idx * 3]!, layout.positions[idx * 3 + 1]!, layout.positions[idx * 3 + 2]!];
  }, [selectedNodeId, layout]);

  // Solicita re-render sob demanda quando estado discreto muda e força flush de telemetria em transições de câmera/seleção
  React.useEffect(() => {
    lastTelemetryEmitRef.current = 0;
    invalidate();
  }, [
    invalidate,
    layout,
    selectedNodeId,
    hoveredNodeId,
    cameraState,
    zoomTier,
    mode,
    showProposed,
    effectiveProfile.id,
    reducedMotion,
    visibleNodeIds,
    highlightedNodeIds,
    pathNodeIds,
  ]);

  // Em estado ocioso (overview sem interação/voo/foco), evita loop contínuo de 60 FPS na GPU integrada.
  // Perfis High/Ultra mantêm deriva atmosférica suave em cadência baixa (~6 FPS) sem saturar GPU nem distorcer telemetria.
  const needsContinuousRender =
    cameraState === "flying" ||
    cameraState === "returning" ||
    (!reducedMotion && (Boolean(selectedNodeId) || Boolean(hoveredNodeId) || pathEdgeIds.size > 0));

  React.useEffect(() => {
    if (reducedMotion || needsContinuousRender) return;
    if (effectiveProfile.particleMultiplier <= 0) return;
    if (effectiveProfile.id !== "high" && effectiveProfile.id !== "ultra") return;

    const timer = window.setInterval(() => {
      if (!document.hidden) {
        invalidate();
      }
    }, 180);

    return () => window.clearInterval(timer);
  }, [reducedMotion, needsContinuousRender, effectiveProfile.id, effectiveProfile.particleMultiplier, invalidate]);

  // Telemetria real + Governador adaptativo (executa sem setState a cada frame)
  useFrame((_, delta) => {
    if (typeof document !== "undefined" && document.hidden) return;

    const now = performance.now();
    const inWarmup = now < warmupUntilRef.current;
    const isActiveMotion = needsContinuousRender || inWarmup || now - lastActiveFrameAtRef.current < 90;
    const deltaMs = delta * 1000;

    // Evita que pausas em modo ocioso distorçam frame time ou forcem downgrade indevido de qualidade
    if (isActiveMotion && deltaMs <= 120) {
      telemetryRef.current.recordFrame(deltaMs);

      if (qualityPreference === "auto") {
        const step = governorRef.current.recordFrame(deltaMs);
        if (step.changed) {
          setActiveQualityProfile(step.profile);
        }
      }
    }
    lastActiveFrameAtRef.current = now;

    if (lastTelemetryEmitRef.current === 0 || now - lastTelemetryEmitRef.current >= 450) {
      lastTelemetryEmitRef.current = now;
      const pose = getPoseRef.current();
      const info = gl.info;
      const snap = telemetryRef.current.updateMetrics({
        profile: effectiveProfile.id,
        preference: qualityPreference,
        reducedMotion,
        dpr: Number(gl.getPixelRatio().toFixed(2)),
        width: size.width,
        height: size.height,
        nodeCount: visibleNodeIds.size,
        edgeCount: snapshot.edges.length,
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        programs: info.programs?.length ?? 0,
        cameraState,
        zoomTier,
        cameraPosition: pose.position,
        cameraTarget: pose.target,
        selectedNodeId,
        layoutComputeMs: Number(layout.computeMs.toFixed(1)),
        usedWorker: layout.usedWorker,
        webglRenderer,
      });
      onTelemetryUpdate?.(snap);
    }

    // Cadência contínua apenas durante voo, foco/hover/caminho ativo ou janela breve de aquecimento
    if (needsContinuousRender || inWarmup) {
      invalidate();
    }
  });

  return (
    <>
      <AtmosphereRig
        profile={effectiveProfile}
        reducedMotion={reducedMotion}
        focusPosition={focusPosition}
        boundingRadius={layout.boundingRadius}
      />

      <ClusterShells
        clusters={layout.clusters}
        mode={mode}
        zoomTier={zoomTier}
        activeClusterId={activeClusterFilter}
        onSelectCluster={onSelectCluster}
      />

      <EdgeField
        edges={snapshot.edges}
        layout={layout}
        visibleNodeIds={visibleNodeIds}
        showProposed={showProposed}
        selectedNodeId={selectedNodeId}
        hoveredNodeId={hoveredNodeId}
        highlightedEdgeIds={highlightedEdgeIds}
        pathEdgeIds={pathEdgeIds}
        reducedMotion={reducedMotion}
      />

      <NodeField
        nodes={snapshot.nodes}
        layout={layout}
        visibleNodeIds={visibleNodeIds}
        selectedNodeId={selectedNodeId}
        hoveredNodeId={hoveredNodeId}
        highlightedNodeIds={highlightedNodeIds}
        pathNodeIds={pathNodeIds}
        reducedMotion={reducedMotion}
        onSelectNode={onSelectNode}
        onHoverNode={setHoveredNodeId}
      />

      <CameraRig
        layout={layout}
        mode={mode}
        reducedMotion={reducedMotion}
        getPoseRef={getPoseRef}
        labelTargetsRef={labelTargetsRef}
        labelElementsRef={labelElementsRef}
        onCameraMotion={invalidate}
      />

      <PostProcessingRig
        profile={effectiveProfile}
        cameraState={cameraState}
        reducedMotion={reducedMotion}
      />
    </>
  );
}
