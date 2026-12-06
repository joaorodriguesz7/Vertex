"use client";

import * as React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  BookOpen,
  Compass,
  Filter,
  Gauge,
  Info,
  Layers,
  Link2,
  ListTree,
  Maximize2,
  Minimize2,
  Orbit,
  Plus,
  RotateCcw,
  Route,
  Search,
  Sparkles,
  Undo2,
} from "lucide-react";
import {
  NODE_KIND_LABELS,
  type GraphExplorationMode,
  type GraphNodeKind,
  type GraphRelationKind,
  type GraphSnapshot,
} from "../domain/types";
import { findShortestPathBFS, getNodeNeighborhood } from "../domain/algorithms";
import { useGraphLayout } from "@/engines/spatial-3d/layout/useGraphLayout";
import { useGraphStore } from "@/engines/spatial-3d/interaction/graph-store";
import {
  QUALITY_PROFILES,
  resolveEffectiveProfileConfig,
} from "@/engines/spatial-3d/quality/profiles";
import {
  consumeGraphReturnPose,
  saveGraphReturnPose,
} from "@/engines/spatial-3d/camera/pose-storage";
import {
  NODE_KIND_COLORS,
  NODE_KIND_SHAPES_DESCRIPTION,
} from "@/engines/spatial-3d/materials/node-materials";
import type { CameraPose, QualityPreference, TelemetrySnapshot } from "@/engines/spatial-3d/types";
import { GraphInspector } from "./graph-inspector";
import { AccessibleGraphList } from "./accessible-graph-list";
import { CreateConceptDialog, CreateEdgeDialog } from "./graph-dialogs";

const SpatialGraphCanvas = dynamic(
  () =>
    import("@/engines/spatial-3d/scene/SpatialGraphCanvas").then(
      (mod) => mod.SpatialGraphCanvas,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-graph-bg text-sm text-[#A8B9D3]">
        <div className="flex items-center gap-2.5 rounded-[var(--radius-panel)] border border-[#26364D] bg-[#14233A]/85 px-4 py-3">
          <Orbit className="h-4 w-4 animate-spin text-[#8EB7FF]" aria-hidden="true" />
          <span>Inicializando motor espacial WebGL2...</span>
        </div>
      </div>
    ),
  },
);

const ALL_KINDS: readonly GraphNodeKind[] = ["source", "concept", "note", "document", "canvas"];
const MODE_LABELS: Record<GraphExplorationMode, string> = {
  universe: "Universo",
  cluster: "Clusters",
  focus: "Foco",
  path: "Caminho",
};

interface VertexGraphWorkspaceProps {
  workspaceId: string;
  initialSnapshot: GraphSnapshot;
  canEdit: boolean;
  /** Usado apenas pelo harness local de benchmark (nunca em produção) */
  benchmarkReadOnly?: boolean;
}

export function VertexGraphWorkspace({
  workspaceId,
  initialSnapshot,
  canEdit,
  benchmarkReadOnly = false,
}: VertexGraphWorkspaceProps) {
  const queryClient = useQueryClient();
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);
  const getPoseRef = React.useRef<() => CameraPose>(() => ({
    position: [0, 12, 34],
    target: [0, 0, 0],
  }));

  const [webglError, setWebglError] = React.useState<string | null>(null);
  const [canvasRenderKey, setCanvasRenderKey] = React.useState(0);
  const [fullscreen, setFullscreen] = React.useState(false);
  const [filterPanelOpen, setFilterPanelOpen] = React.useState(false);
  const [qualityPanelOpen, setQualityPanelOpen] = React.useState(false);
  const [legendOpen, setLegendOpen] = React.useState(false);
  const [conceptDialogOpen, setConceptDialogOpen] = React.useState(false);
  const [edgeDialogOpen, setEdgeDialogOpen] = React.useState(false);
  const [edgeDialogFromNodeId, setEdgeDialogFromNodeId] = React.useState<string | null>(null);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string>("");
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [liveTelemetry, setLiveTelemetry] = React.useState<TelemetrySnapshot | null>(null);
  const [mutatingEdgeId, setMutatingEdgeId] = React.useState<string | null>(null);

  const handleContextLost = React.useCallback((reason: string) => {
    setWebglError(reason);
  }, []);

  const handleContextRestored = React.useCallback(() => {
    setWebglError(null);
  }, []);

  // Store discreto do motor espacial
  const cameraState = useGraphStore((s) => s.cameraState);
  const selectedNodeId = useGraphStore((s) => s.selectedNodeId);
  const inspectorOpen = useGraphStore((s) => s.inspectorOpen);
  const savedPose = useGraphStore((s) => s.savedPose);
  const zoomTier = useGraphStore((s) => s.zoomTier);
  const mode = useGraphStore((s) => s.mode);
  const filters = useGraphStore((s) => s.filters);
  const pathFromNodeId = useGraphStore((s) => s.pathFromNodeId);
  const pathToNodeId = useGraphStore((s) => s.pathToNodeId);
  const pathIncludeProposed = useGraphStore((s) => s.pathIncludeProposed);
  const qualityPreference = useGraphStore((s) => s.qualityPreference);
  const activeQualityProfile = useGraphStore((s) => s.activeQualityProfile);
  const reducedMotion = useGraphStore((s) => s.reducedMotion);
  const accessibleListOpen = useGraphStore((s) => s.accessibleListOpen);
  const showTelemetryHud = useGraphStore((s) => s.showTelemetryHud);

  const selectAndFlyToNode = useGraphStore((s) => s.selectAndFlyToNode);
  const flyToCluster = useGraphStore((s) => s.flyToCluster);
  const requestReturnPose = useGraphStore((s) => s.requestReturnPose);
  const requestResetOverview = useGraphStore((s) => s.requestResetOverview);
  const restoreSavedNavigationPose = useGraphStore((s) => s.restoreSavedNavigationPose);
  const dispatchInteraction = useGraphStore((s) => s.dispatchInteraction);
  const setMode = useGraphStore((s) => s.setMode);
  const setPathEndpoints = useGraphStore((s) => s.setPathEndpoints);
  const setPathIncludeProposed = useGraphStore((s) => s.setPathIncludeProposed);
  const toggleKindFilter = useGraphStore((s) => s.toggleKindFilter);
  const setShowProposed = useGraphStore((s) => s.setShowProposed);
  const setClusterFilter = useGraphStore((s) => s.setClusterFilter);
  const setSearchQuery = useGraphStore((s) => s.setSearchQuery);
  const setQualityPreference = useGraphStore((s) => s.setQualityPreference);
  const setReducedMotion = useGraphStore((s) => s.setReducedMotion);
  const setAccessibleListOpen = useGraphStore((s) => s.setAccessibleListOpen);
  const setShowTelemetryHud = useGraphStore((s) => s.setShowTelemetryHud);
  const resetForWorkspace = useGraphStore((s) => s.resetForWorkspace);

  // Snapshot real do workspace via TanStack Query (alimentado por PostgreSQL)
  const snapshotQuery = useQuery<GraphSnapshot>({
    queryKey: ["workspace-graph", workspaceId],
    initialData: initialSnapshot,
    enabled: !benchmarkReadOnly,
    queryFn: async () => {
      const res = await fetch(`/api/workspaces/${workspaceId}/graph`, {
        cache: "no-store",
      });
      const json = (await res.json()) as { data?: GraphSnapshot; error?: { message: string } };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Não foi possível carregar o Graph do workspace.");
      }
      return json.data;
    },
  });

  const snapshot = benchmarkReadOnly ? initialSnapshot : snapshotQuery.data;

  // Reinicia estado discreto ao trocar de workspace
  React.useEffect(() => {
    resetForWorkspace();
  }, [workspaceId, resetForWorkspace]);

  // Monitora prefers-reduced-motion com precedência absoluta sobre presets
  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [setReducedMotion]);

  // Layout 3D determinístico em Web Worker
  const { layout, computing } = useGraphLayout(snapshot, mode);

  // Restaura pose salva ao retornar do Source Reader
  const poseRestoredRef = React.useRef(false);
  React.useEffect(() => {
    if (poseRestoredRef.current || !layout || layout.nodeIds.length === 0) return;
    const stored = consumeGraphReturnPose(workspaceId);
    if (stored) {
      poseRestoredRef.current = true;
      const validNode =
        stored.selectedNodeId && snapshot.nodes.some((n) => n.id === stored.selectedNodeId)
          ? stored.selectedNodeId
          : null;
      restoreSavedNavigationPose(stored.pose, validNode);
    }
  }, [layout, workspaceId, snapshot.nodes, restoreSavedNavigationPose]);

  // Fullscreen listener
  React.useEffect(() => {
    const onFsChange = () => {
      setFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Atalhos de teclado acessíveis (não interferem quando foco está em input/select/textarea)
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (event.key === "Escape") {
        if (filterPanelOpen) {
          setFilterPanelOpen(false);
          return;
        }
        if (qualityPanelOpen) {
          setQualityPanelOpen(false);
          return;
        }
        if (searchOpen) {
          setSearchOpen(false);
          return;
        }
        if (accessibleListOpen && !webglError) {
          setAccessibleListOpen(false);
          return;
        }
        dispatchInteraction({ type: "ESCAPE" });
        if (useGraphStore.getState().cameraState === "returning") {
          requestReturnPose();
        }
        return;
      }

      if (isTyping) return;

      if (event.key === "/") {
        event.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (event.key.toLowerCase() === "r") {
        requestResetOverview();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    filterPanelOpen,
    qualityPanelOpen,
    searchOpen,
    accessibleListOpen,
    webglError,
    dispatchInteraction,
    requestReturnPose,
    requestResetOverview,
    setAccessibleListOpen,
  ]);

  // Mutações reais no PostgreSQL
  const invalidateGraph = React.useCallback(async () => {
    if (benchmarkReadOnly) return;
    await queryClient.invalidateQueries({ queryKey: ["workspace-graph", workspaceId] });
  }, [queryClient, workspaceId, benchmarkReadOnly]);

  const discoverMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/workspaces/${workspaceId}/graph/discover`, {
        method: "POST",
      });
      const json = (await res.json()) as {
        data?: { createdConcepts: number; proposedEdges: number; analyzedChunks: number };
        error?: { message: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Falha ao analisar vínculos do workspace.");
      }
      return json.data;
    },
    onSuccess: async (data) => {
      setActionError(null);
      await invalidateGraph();
      setStatusMessage(
        data.proposedEdges > 0 || data.createdConcepts > 0
          ? `Análise concluída: ${data.createdConcepts} conceito(s) e ${data.proposedEdges} sugestão(ões) com evidência.`
          : `Análise concluída em ${data.analyzedChunks} trecho(s): nenhum novo vínculo sugerido.`,
      );
    },
    onError: (err: Error) => {
      setActionError(err.message);
    },
  });

  const createConceptMutation = useMutation({
    mutationFn: async (payload: {
      label: string;
      description: string | null;
      clusterKey: string | null;
      linkedNodeIds: string[];
    }) => {
      const res = await fetch(`/api/workspaces/${workspaceId}/graph/concepts`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        data?: { nodeId: string; conceptId: string };
        error?: { message: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Não foi possível criar o conceito.");
      }
      return json.data;
    },
    onSuccess: async (created) => {
      setConceptDialogOpen(false);
      await invalidateGraph();
      setStatusMessage("Conceito criado no Graph.");
      window.setTimeout(() => {
        selectAndFlyToNode(created.nodeId, getPoseRef.current());
      }, 220);
    },
  });

  const createEdgeMutation = useMutation({
    mutationFn: async (payload: {
      fromNodeId: string;
      toNodeId: string;
      relationKind: GraphRelationKind;
    }) => {
      const res = await fetch(`/api/workspaces/${workspaceId}/graph/edges`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) {
        throw new Error(json.error?.message ?? "Não foi possível criar a conexão.");
      }
    },
    onSuccess: async () => {
      setEdgeDialogOpen(false);
      await invalidateGraph();
      setStatusMessage("Conexão manual confirmada no Graph.");
    },
  });

  const updateEdgeMutation = useMutation({
    mutationFn: async (payload: { edgeId: string; status: "confirmed" | "rejected" }) => {
      setMutatingEdgeId(payload.edgeId);
      const res = await fetch(`/api/workspaces/${workspaceId}/graph/edges/${payload.edgeId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: payload.status }),
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) {
        throw new Error(json.error?.message ?? "Não foi possível atualizar a relação.");
      }
      return payload.status;
    },
    onSuccess: async (status) => {
      setActionError(null);
      await invalidateGraph();
      setStatusMessage(
        status === "confirmed" ? "Relação aprovada e confirmada." : "Sugestão rejeitada.",
      );
    },
    onError: (err: Error) => {
      setActionError(err.message);
    },
    onSettled: () => setMutatingEdgeId(null),
  });

  const deleteEdgeMutation = useMutation({
    mutationFn: async (edgeId: string) => {
      setMutatingEdgeId(edgeId);
      const res = await fetch(`/api/workspaces/${workspaceId}/graph/edges/${edgeId}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) {
        throw new Error(json.error?.message ?? "Não foi possível remover a relação.");
      }
    },
    onSuccess: async () => {
      setActionError(null);
      await invalidateGraph();
      setStatusMessage("Vínculo removido do Graph.");
    },
    onError: (err: Error) => {
      setActionError(err.message);
    },
    onSettled: () => setMutatingEdgeId(null),
  });

  // Filtros e conjuntos visíveis
  const visibleNodeIds = React.useMemo(() => {
    const ids = new Set<string>();
    for (const node of snapshot.nodes) {
      if (!filters.kinds[node.kind]) continue;
      if (filters.clusterId && node.clusterId !== filters.clusterId) continue;
      ids.add(node.id);
    }
    return ids;
  }, [snapshot.nodes, filters.kinds, filters.clusterId]);

  // Caminho BFS verificável no modo Path
  const pathResult = React.useMemo(() => {
    if (mode !== "path" || !pathFromNodeId || !pathToNodeId) return null;
    return findShortestPathBFS(snapshot, pathFromNodeId, pathToNodeId, {
      includeProposed: pathIncludeProposed,
    });
  }, [mode, snapshot, pathFromNodeId, pathToNodeId, pathIncludeProposed]);

  const pathNodeIds = React.useMemo(
    () => new Set(pathResult?.found ? pathResult.nodeIds : []),
    [pathResult],
  );
  const pathEdgeIds = React.useMemo(
    () => new Set(pathResult?.found ? pathResult.edgeIds : []),
    [pathResult],
  );

  // Vizinhança destacada (Focus mode ou nó selecionado)
  const { highlightedNodeIds, highlightedEdgeIds } = React.useMemo(() => {
    if (mode === "path" && pathResult?.found) {
      return {
        highlightedNodeIds: new Set(pathResult.nodeIds),
        highlightedEdgeIds: new Set(pathResult.edgeIds),
      };
    }
    if (selectedNodeId) {
      const hood = getNodeNeighborhood(snapshot, selectedNodeId, mode === "focus" ? 2 : 1);
      return {
        highlightedNodeIds: hood.neighborIds,
        highlightedEdgeIds: hood.edgeIds,
      };
    }
    return {
      highlightedNodeIds: new Set<string>(),
      highlightedEdgeIds: new Set<string>(),
    };
  }, [mode, pathResult, selectedNodeId, snapshot]);

  // Resultados de busca em tempo real
  const searchMatches = React.useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();
    if (!q) return snapshot.nodes.slice(0, 8);
    return snapshot.nodes
      .filter(
        (n) =>
          n.label.toLowerCase().includes(q) ||
          n.clusterLabel.toLowerCase().includes(q) ||
          NODE_KIND_LABELS[n.kind].toLowerCase().includes(q),
      )
      .slice(0, 10);
  }, [snapshot.nodes, filters.searchQuery]);

  const selectedNode = React.useMemo(
    () => (selectedNodeId ? snapshot.nodes.find((n) => n.id === selectedNodeId) ?? null : null),
    [snapshot.nodes, selectedNodeId],
  );

  const effectiveProfile = React.useMemo(
    () => resolveEffectiveProfileConfig(activeQualityProfile, reducedMotion),
    [activeQualityProfile, reducedMotion],
  );

  const handleSelectNode = React.useCallback(
    (nodeId: string) => {
      const node = snapshot.nodes.find((n) => n.id === nodeId);
      selectAndFlyToNode(nodeId, getPoseRef.current());
      if (node) {
        setStatusMessage(`Focando ${NODE_KIND_LABELS[node.kind]}: ${node.label}.`);
      }
      setSearchOpen(false);
    },
    [snapshot.nodes, selectAndFlyToNode],
  );

  const handleSelectCluster = React.useCallback(
    (clusterId: string) => {
      const cluster = snapshot.clusters.find((c) => c.id === clusterId);
      flyToCluster(clusterId);
      if (cluster) {
        setStatusMessage(`Explorando agrupamento: ${cluster.label} (${cluster.count} nós).`);
      }
    },
    [snapshot.clusters, flyToCluster],
  );

  const handleBeforeNavigateToSource = React.useCallback(() => {
    saveGraphReturnPose(workspaceId, getPoseRef.current(), useGraphStore.getState().selectedNodeId);
  }, [workspaceId]);

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // fullscreen bloqueado pelo navegador
    }
  };

  const handleModeChange = (nextMode: GraphExplorationMode) => {
    setMode(nextMode);
    if (nextMode === "path" && !pathFromNodeId && selectedNodeId) {
      setPathEndpoints(selectedNodeId, pathToNodeId);
    }
    if (nextMode === "focus" && !selectedNodeId && snapshot.nodes[0]) {
      handleSelectNode(snapshot.nodes[0].id);
    }
    setStatusMessage(`Modo de exploração alterado para ${MODE_LABELS[nextMode]}.`);
  };

  const showAccessibleFallback = Boolean(webglError) || accessibleListOpen;

  // Empty state honesto quando o workspace ainda não tem fontes nem conceitos
  if (snapshot.nodes.length === 0) {
    return (
      <div
        ref={containerRef}
        className="flex h-[calc(100dvh-3.5rem-4rem)] w-full flex-col items-center justify-center bg-graph-bg px-6 text-center text-[#F5F5F7] sm:h-[calc(100dvh-3.5rem)]"
      >
        <div className="max-w-lg space-y-5 rounded-[var(--radius-dialog)] border border-[#26364D] bg-[#14233A]/80 p-8 shadow-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#3D4E68] bg-[#0F172A] text-[#8EB7FF]">
            <Orbit className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#8EB7FF]">
              Vertex Graph · Spatial Intelligence 3D
            </p>
            <h1 className="text-xl font-semibold tracking-tight text-[#F5F5F7]">
              Seu universo de conhecimento começa com dados reais
            </h1>
            <p className="text-sm leading-relaxed text-[#A8B9D3]">
              Importe fontes em PDF, Markdown ou texto em <strong>Vertex Sources</strong> ou crie o
              primeiro conceito deste workspace. O Graph 3D nunca exibe nós fictícios.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Link
              href={`/w/${workspaceId}/sources`}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-control)] bg-[#8EB7FF] px-4 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#A8C8FF]"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Ir para Fontes
            </Link>
            {canEdit && !benchmarkReadOnly ? (
              <button
                type="button"
                onClick={() => setConceptDialogOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-control)] border border-[#3D4E68] bg-[#0F172A] px-4 py-2 text-sm font-medium text-[#DCE8FF] hover:border-[#8EB7FF]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Criar primeiro conceito
              </button>
            ) : null}
          </div>
        </div>

        <CreateConceptDialog
          open={conceptDialogOpen}
          onOpenChange={setConceptDialogOpen}
          nodes={snapshot.nodes}
          busy={createConceptMutation.isPending}
          error={createConceptMutation.isError ? createConceptMutation.error.message : null}
          onSubmit={(payload) => createConceptMutation.mutate(payload)}
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid="vertex-graph-workspace"
      data-camera-state={cameraState}
      data-zoom-tier={zoomTier}
      data-quality-profile={effectiveProfile.id}
      className={
        benchmarkReadOnly
          ? "relative flex h-dvh w-full flex-col overflow-hidden bg-graph-bg text-[#F5F5F7]"
          : "relative flex h-[calc(100dvh-3.5rem-4rem)] w-full flex-col overflow-hidden bg-graph-bg text-[#F5F5F7] sm:h-[calc(100dvh-3.5rem)]"
      }
    >
      {/* Região live acessível para leitores de tela */}
      <div role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </div>

      {actionError || snapshotQuery.isError ? (
        <div
          role="alert"
          className="pointer-events-auto absolute right-3 bottom-16 left-3 z-30 flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-danger/60 bg-[#2A1418]/95 px-3.5 py-2 text-xs text-[#FFDAD6] shadow-lg backdrop-blur-md sm:right-auto sm:bottom-16 sm:left-3 sm:max-w-md"
        >
          <span>
            {actionError ??
              (snapshotQuery.error instanceof Error
                ? snapshotQuery.error.message
                : "Falha ao atualizar os dados do Graph.")}
          </span>
          {actionError ? (
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="shrink-0 font-mono text-[10px] underline hover:text-white"
            >
              Fechar
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Cena 3D WebGL2 real OU Lista acessível (fallback honesto sem grafo 2D falso) */}
      <div className="relative flex-1 overflow-hidden">
        {showAccessibleFallback ? (
          <AccessibleGraphList
            workspaceId={workspaceId}
            snapshot={snapshot}
            selectedNodeId={selectedNodeId}
            canEdit={canEdit && !benchmarkReadOnly}
            mutatingEdgeId={mutatingEdgeId}
            webglUnavailableReason={webglError}
            onRetryWebGL={
              webglError
                ? () => {
                    setWebglError(null);
                    setAccessibleListOpen(false);
                    setCanvasRenderKey((k) => k + 1);
                  }
                : undefined
            }
            onCloseDrawer={!webglError ? () => setAccessibleListOpen(false) : undefined}
            onSelectNode={(nodeId) => {
              if (!webglError) {
                setAccessibleListOpen(false);
              }
              handleSelectNode(nodeId);
            }}
            onUpdateEdgeStatus={(edgeId, status) => updateEdgeMutation.mutate({ edgeId, status })}
            onBeforeNavigateToSource={handleBeforeNavigateToSource}
          />
        ) : layout ? (
          <SpatialGraphCanvas
            snapshot={snapshot}
            layout={layout}
            visibleNodeIds={visibleNodeIds}
            highlightedNodeIds={highlightedNodeIds}
            highlightedEdgeIds={highlightedEdgeIds}
            pathNodeIds={pathNodeIds}
            pathEdgeIds={pathEdgeIds}
            effectiveProfile={effectiveProfile}
            reducedMotion={reducedMotion}
            getPoseRef={getPoseRef}
            onSelectNode={handleSelectNode}
            onSelectCluster={handleSelectCluster}
            onTelemetryUpdate={setLiveTelemetry}
            onContextLost={handleContextLost}
            onContextRestored={handleContextRestored}
            renderKey={canvasRenderKey}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm text-[#A8B9D3]">
            Calculando coordenadas espaciais 3D em segundo plano...
          </div>
        )}

        {/* HUD Superior Editorial em linha única compacta (máxima viewport 3D) */}
        {!showAccessibleFallback ? (
          <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2">
            {/* Bloco Esquerdo: Modos + Busca compacta */}
            <div className="pointer-events-auto relative z-30 flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Modos de exploração espacial"
                className="inline-flex items-center rounded-[9px] border border-[#2E405C]/90 bg-[#0B1325]/86 p-0.5 shadow-[0_8px_24px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md"
              >
                {(
                  [
                    { id: "universe", label: "Universo", icon: Orbit },
                    { id: "cluster", label: "Clusters", icon: Layers },
                    { id: "focus", label: "Foco", icon: Compass },
                    { id: "path", label: "Caminho", icon: Route },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-label={item.label}
                      aria-selected={active}
                      onClick={() => handleModeChange(item.id)}
                      className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-[7px] px-2.5 text-xs font-medium transition-all duration-[var(--duration-quick)] ${
                        active
                          ? "bg-[#1A2D4A] text-[#F5F5F7] shadow-[0_1px_4px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)]"
                          : "text-[#A8B9D3] hover:text-[#F5F5F7]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Busca direta de nós (teclado + voo imediato) */}
              <div className="relative z-30">
                <label className="relative block">
                  <span className="sr-only">Buscar nó no universo 3D</span>
                  <Search
                    className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#94AAC8]"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={filters.searchQuery}
                    onFocus={() => setSearchOpen(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && searchMatches[0]) {
                        e.preventDefault();
                        handleSelectNode(searchMatches[0].id);
                      }
                    }}
                    placeholder="Buscar nó (/)"
                    className="h-[34px] w-40 rounded-[9px] border border-[#2E405C]/90 bg-[#0B1325]/86 pr-2.5 pl-8 text-xs text-[#F5F5F7] placeholder:text-[#8EA6C7] shadow-[0_8px_24px_rgba(2,6,23,0.4),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md transition-colors focus-visible:border-[#8EB7FF] focus-visible:outline-2 focus-visible:outline-[#8EB7FF] sm:w-48"
                  />
                </label>

                {searchOpen ? (
                  <div
                    role="listbox"
                    aria-label="Resultados de busca no Graph"
                    className="absolute top-10 right-0 z-40 max-h-72 w-[min(18rem,calc(100vw-1.5rem))] overflow-y-auto rounded-[var(--radius-panel)] border border-[#3D4E68] bg-[#0B1325]/96 p-1.5 shadow-[0_16px_42px_rgba(0,0,0,0.62)] backdrop-blur-md sm:right-auto sm:left-0"
                  >
                    {searchMatches.length === 0 ? (
                      <p className="px-2.5 py-3 text-xs text-[#A8B9D3]">Nenhum nó encontrado.</p>
                    ) : (
                      searchMatches.map((node) => (
                        <button
                          key={node.id}
                          type="button"
                          role="option"
                          aria-selected={node.id === selectedNodeId}
                          onClick={() => handleSelectNode(node.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-control)] px-2.5 py-2 text-left text-xs text-[#F5F5F7] transition-colors hover:bg-[#1A2D4A]"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: NODE_KIND_COLORS[node.kind] }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{node.label}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-[#A8B9D3]">
                            {NODE_KIND_LABELS[node.kind]}
                          </span>
                        </button>
                      ))
                    )}
                    <button
                      type="button"
                      onClick={() => setSearchOpen(false)}
                      className="mt-1 w-full rounded px-2 py-1 text-center font-mono text-[10px] text-[#8EA6C7] hover:bg-[#14233A]"
                    >
                      Fechar busca (Esc)
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Bloco Direito: Dock unificado de instrumentos espaciais */}
            <div className="pointer-events-auto relative z-20 flex flex-wrap items-center gap-1.5">
              {canEdit && !benchmarkReadOnly ? (
                <div className="inline-flex items-center rounded-[9px] border border-[#2E405C]/90 bg-[#0B1325]/86 p-0.5 shadow-[0_8px_24px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md">
                  <button
                    type="button"
                    disabled={discoverMutation.isPending}
                    onClick={() => discoverMutation.mutate()}
                    aria-label={
                      discoverMutation.isPending ? "Analisando vínculos" : "Descobrir vínculos"
                    }
                    title="Analisar trechos reais do workspace e sugerir conceitos/vínculos com evidência"
                    className="inline-flex h-[30px] items-center gap-1.5 rounded-[7px] px-2.5 text-xs font-medium text-[#DCE8FF] transition-colors hover:bg-[#1A2D4A] hover:text-white disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#C7C3F7]" aria-hidden="true" />
                    <span className="hidden xl:inline">
                      {discoverMutation.isPending ? "Analisando..." : "Descobrir"}
                    </span>
                  </button>

                  <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[#26364D]" />

                  <button
                    type="button"
                    onClick={() => setConceptDialogOpen(true)}
                    aria-label="Criar novo conceito"
                    title="Novo conceito"
                    className="inline-flex h-[30px] items-center gap-1 rounded-[7px] px-2 text-xs font-medium text-[#DCE8FF] transition-colors hover:bg-[#1A2D4A] hover:text-white"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden 2xl:inline">Conceito</span>
                  </button>

                  {snapshot.nodes.length >= 2 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEdgeDialogFromNodeId(selectedNodeId);
                        setEdgeDialogOpen(true);
                      }}
                      aria-label="Criar conexão manual"
                      title="Criar conexão manual"
                      className="inline-flex h-[30px] items-center gap-1 rounded-[7px] px-2 text-xs font-medium text-[#DCE8FF] transition-colors hover:bg-[#1A2D4A] hover:text-white"
                    >
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              ) : null}

              {/* Controles de visualização, câmera e acessibilidade */}
              <div className="inline-flex items-center rounded-[9px] border border-[#2E405C]/90 bg-[#0B1325]/86 p-0.5 shadow-[0_8px_24px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md">
                {/* Filtros */}
                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={filterPanelOpen}
                    aria-label="Filtros do Graph"
                    title="Filtros"
                    onClick={() => {
                      setFilterPanelOpen((o) => !o);
                      setQualityPanelOpen(false);
                    }}
                    className={`inline-flex h-[30px] items-center gap-1.5 rounded-[7px] px-2 text-xs font-medium transition-colors ${
                      filterPanelOpen
                        ? "bg-[#1A2D4A] text-white"
                        : "text-[#DCE8FF] hover:bg-[#1A2D4A] hover:text-white"
                    }`}
                  >
                    <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden xl:inline">Filtros</span>
                  </button>

                  {filterPanelOpen ? (
                    <div className="absolute top-10 right-0 z-30 w-64 space-y-3 rounded-[var(--radius-panel)] border border-[#3D4E68] bg-[#0B1325]/96 p-3.5 text-xs shadow-[0_16px_42px_rgba(0,0,0,0.62)] backdrop-blur-md">
                      <div className="space-y-1.5">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#A8B9D3]">
                          Tipos de nó
                        </span>
                        <div className="space-y-1">
                          {ALL_KINDS.map((kind) => (
                            <label
                              key={kind}
                              className="flex cursor-pointer items-center justify-between rounded px-1.5 py-1 hover:bg-[#14233A]"
                            >
                              <span className="flex items-center gap-2 text-[#F5F5F7]">
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: NODE_KIND_COLORS[kind] }}
                                  aria-hidden="true"
                                />
                                {NODE_KIND_LABELS[kind]}
                              </span>
                              <input
                                type="checkbox"
                                checked={filters.kinds[kind]}
                                onChange={() => toggleKindFilter(kind)}
                                className="accent-[#8EB7FF]"
                              />
                            </label>
                          ))}
                        </div>
                      </div>

                      <label className="flex cursor-pointer items-center justify-between border-t border-[#26364D] pt-2.5 text-[#F5F5F7]">
                        <span>Exibir relações sugeridas</span>
                        <input
                          type="checkbox"
                          checked={filters.showProposed}
                          onChange={(e) => setShowProposed(e.target.checked)}
                          className="accent-[#8EB7FF]"
                        />
                      </label>

                      <div className="space-y-1 border-t border-[#26364D] pt-2.5">
                        <label
                          htmlFor="graph-cluster-filter"
                          className="block font-mono text-[10px] uppercase tracking-wider text-[#A8B9D3]"
                        >
                          Cluster
                        </label>
                        <select
                          id="graph-cluster-filter"
                          value={filters.clusterId ?? ""}
                          onChange={(e) => setClusterFilter(e.target.value || null)}
                          className="h-8 w-full rounded border border-[#3D4E68] bg-[#14233A] px-2 text-xs text-[#F5F5F7]"
                        >
                          <option value="">Todos ({snapshot.clusters.length})</option>
                          {snapshot.clusters.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label} ({c.count})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Qualidade Gráfica & Telemetria */}
                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={qualityPanelOpen}
                    aria-label="Perfil gráfico 3D"
                    title="Qualidade gráfica WebGL2"
                    onClick={() => {
                      setQualityPanelOpen((o) => !o);
                      setFilterPanelOpen(false);
                    }}
                    className={`inline-flex h-[30px] items-center gap-1.5 rounded-[7px] px-2 text-xs font-medium transition-colors ${
                      qualityPanelOpen
                        ? "bg-[#1A2D4A] text-white"
                        : "text-[#DCE8FF] hover:bg-[#1A2D4A] hover:text-white"
                    }`}
                  >
                    <Gauge className="h-3.5 w-3.5 text-[#8EB7FF]" aria-hidden="true" />
                    <span className="hidden lg:inline">
                      {qualityPreference === "auto"
                        ? QUALITY_PROFILES[activeQualityProfile].label
                        : QUALITY_PROFILES[activeQualityProfile].label}
                    </span>
                  </button>

                  {qualityPanelOpen ? (
                    <div className="absolute top-10 right-0 z-30 w-64 space-y-2.5 rounded-[var(--radius-panel)] border border-[#3D4E68] bg-[#0B1325]/96 p-3.5 text-xs shadow-[0_16px_42px_rgba(0,0,0,0.62)] backdrop-blur-md">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#A8B9D3]">
                          Qualidade WebGL2
                        </span>
                        {reducedMotion ? (
                          <span className="rounded bg-[#26364D] px-1.5 py-0.5 font-mono text-[9.5px] text-[#F1C27A]">
                            Reduced Motion
                          </span>
                        ) : null}
                      </div>

                      <div className="space-y-1">
                        {(["auto", "ultra", "high", "balanced", "performance"] as QualityPreference[]).map(
                          (pref) => {
                            const active = qualityPreference === pref;
                            return (
                              <button
                                key={pref}
                                type="button"
                                onClick={() => setQualityPreference(pref)}
                                className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left transition-colors ${
                                  active
                                    ? "bg-[#1C304E] font-medium text-white"
                                    : "text-[#C8D0DB] hover:bg-[#14233A]"
                                }`}
                              >
                                <span>
                                  {pref === "auto"
                                    ? "Automático (recomendado)"
                                    : QUALITY_PROFILES[pref].label}
                                </span>
                                <span className="font-mono text-[10px] text-[#8EA6C7]">
                                  {pref === "auto"
                                    ? QUALITY_PROFILES[activeQualityProfile].label
                                    : `DPR ≤ ${QUALITY_PROFILES[pref].dprCap}`}
                                </span>
                              </button>
                            );
                          },
                        )}
                      </div>

                      {qualityPreference === "ultra" ? (
                        <p className="rounded border border-[#8A4B00]/60 bg-[#1F1A12] p-2 text-[11px] text-[#F1C27A]">
                          Perfil Ultra manual pode elevar consumo de GPU/bateria em notebooks. Você pode voltar para Automático a qualquer momento.
                        </p>
                      ) : null}

                      <label className="flex cursor-pointer items-center justify-between border-t border-[#26364D] pt-2 text-[#C8D0DB]">
                        <span className="flex items-center gap-1.5">
                          <Activity className="h-3.5 w-3.5 text-[#8EB7FF]" aria-hidden="true" />
                          Exibir telemetria ao vivo
                        </span>
                        <input
                          type="checkbox"
                          checked={showTelemetryHud}
                          onChange={(e) => setShowTelemetryHud(e.target.checked)}
                          className="accent-[#8EB7FF]"
                        />
                      </label>
                    </div>
                  ) : null}
                </div>

                <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[#26364D]" />

                {/* Voltar à pose anterior */}
                {savedPose || selectedNodeId ? (
                  <button
                    type="button"
                    onClick={requestReturnPose}
                    aria-label="Voltar à pose anterior"
                    title="Voltar à pose anterior (Esc)"
                    className="inline-flex h-[30px] items-center gap-1.5 rounded-[7px] bg-[#1C304E] px-2.5 text-xs font-medium text-[#E5EEFF] transition-colors hover:bg-[#264069]"
                  >
                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Voltar</span>
                  </button>
                ) : null}

                {/* Visão geral independente */}
                <button
                  type="button"
                  onClick={requestResetOverview}
                  aria-label="Visão geral do universo (R)"
                  title="Visão geral (R)"
                  className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[7px] text-[#DCE8FF] transition-colors hover:bg-[#1A2D4A] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                {/* Lista acessível */}
                <button
                  type="button"
                  onClick={() => setAccessibleListOpen(true)}
                  aria-label="Abrir lista acessível de nós e relações"
                  title="Lista acessível de nós e conexões"
                  className="inline-flex h-[30px] items-center gap-1.5 rounded-[7px] px-2 text-xs font-medium text-[#DCE8FF] transition-colors hover:bg-[#1A2D4A] hover:text-white"
                >
                  <ListTree className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden 2xl:inline">Lista</span>
                </button>

                {/* Tela cheia */}
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={fullscreen ? "Sair da tela cheia" : "Tela cheia"}
                  title={fullscreen ? "Sair da tela cheia" : "Tela cheia"}
                  className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[7px] text-[#DCE8FF] transition-colors hover:bg-[#1A2D4A] hover:text-white"
                >
                  {fullscreen ? (
                    <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Barra contextual do Modo Caminho (BFS verificado em arestas confirmadas) */}
        {!showAccessibleFallback && mode === "path" ? (
          <div className="pointer-events-auto absolute top-16 left-3 z-20 w-[min(460px,calc(100%-1.5rem))] space-y-2.5 rounded-[var(--radius-panel)] border border-[#3D4E68] bg-[#0F172A]/94 p-3.5 text-xs shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#8EB7FF]">
                Caminho verificável (BFS)
              </span>
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#C8D0DB]">
                <input
                  type="checkbox"
                  checked={pathIncludeProposed}
                  onChange={(e) => setPathIncludeProposed(e.target.checked)}
                  className="accent-[#8EB7FF]"
                />
                Incluir sugeridas
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                aria-label="Nó de origem do caminho"
                value={pathFromNodeId ?? ""}
                onChange={(e) => setPathEndpoints(e.target.value || null, pathToNodeId)}
                className="h-8 rounded border border-[#3D4E68] bg-[#14233A] px-2 text-xs text-[#F5F5F7]"
              >
                <option value="">Origem...</option>
                {snapshot.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Nó de destino do caminho"
                value={pathToNodeId ?? ""}
                onChange={(e) => setPathEndpoints(pathFromNodeId, e.target.value || null)}
                className="h-8 rounded border border-[#3D4E68] bg-[#14233A] px-2 text-xs text-[#F5F5F7]"
              >
                <option value="">Destino...</option>
                {snapshot.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>

            {pathResult ? (
              pathResult.found ? (
                <div className="space-y-1.5 rounded border border-[#26364D] bg-[#14233A]/80 p-2.5">
                  <p className="font-mono text-[10.5px] text-[#80D6AA]">
                    Caminho encontrado em {pathResult.hopCount} passo(s)
                    {pathResult.usedProposedEdges ? " (inclui relação sugerida)" : " (100% confirmado)"}
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    {pathResult.nodeIds.map((nid, idx) => {
                      const n = snapshot.nodes.find((item) => item.id === nid);
                      if (!n) return null;
                      return (
                        <React.Fragment key={nid}>
                          <button
                            type="button"
                            onClick={() => handleSelectNode(nid)}
                            className="rounded bg-[#0F172A] px-2 py-0.5 text-[11px] text-[#DCE8FF] hover:text-[#8EB7FF]"
                          >
                            {n.label}
                          </button>
                          {idx < pathResult.nodeIds.length - 1 ? (
                            <span className="text-[#8EA6C7]" aria-hidden="true">
                              →
                            </span>
                          ) : null}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="rounded border border-[#8A4B00]/65 bg-[#1F1A12] p-2.5 text-[11px] leading-relaxed text-[#F1C27A]">
                  {pathResult.reason}
                </p>
              )
            ) : (
              <p className="text-[11px] text-[#A8B9D3]">
                Selecione origem e destino para calcular o menor trajeto baseado em evidências.
              </p>
            )}
          </div>
        ) : null}

        {/* Inspector sob demanda (painel lateral desktop / bottom sheet mobile que nunca tampa 100% da cena) */}
        {!showAccessibleFallback && inspectorOpen && selectedNode ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 p-2 sm:p-3 lg:inset-y-16 lg:right-3 lg:left-auto lg:p-0">
            <GraphInspector
              workspaceId={workspaceId}
              snapshot={snapshot}
              node={selectedNode}
              canEdit={canEdit && !benchmarkReadOnly}
              mutatingEdgeId={mutatingEdgeId}
              onClose={() => dispatchInteraction({ type: "CLOSE_INSPECTOR" })}
              onFlyToNode={handleSelectNode}
              onFocusNeighborhood={(nid) => {
                setMode("focus");
                handleSelectNode(nid);
              }}
              onStartPathFrom={(nid) => {
                setMode("path");
                setPathEndpoints(nid, null);
              }}
              onOpenConnectDialog={(fromId) => {
                setEdgeDialogFromNodeId(fromId);
                setEdgeDialogOpen(true);
              }}
              onUpdateEdgeStatus={(edgeId, status) => updateEdgeMutation.mutate({ edgeId, status })}
              onDeleteEdge={(edgeId) => deleteEdgeMutation.mutate(edgeId)}
              onBeforeNavigateToSource={handleBeforeNavigateToSource}
            />
          </div>
        ) : null}

        {/* Rodapé esquerdo: Legenda compacta + Telemetria opcional */}
        {!showAccessibleFallback ? (
          <div className="pointer-events-auto absolute bottom-3 left-3 z-10 hidden flex-col items-start gap-2 sm:flex">
            {showTelemetryHud && liveTelemetry ? (
              <div
                data-testid="vertex-graph-telemetry-hud"
                className="rounded-[var(--radius-control)] border border-[#3D4E68]/85 bg-[#0F172A]/90 px-3 py-2 font-mono text-[10.5px] text-[#C8D0DB] backdrop-blur-md"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span className="text-[#8EB7FF]">{liveTelemetry.profile.toUpperCase()}</span>
                  <span>p50 {liveTelemetry.p50FrameMs}ms</span>
                  <span>p95 {liveTelemetry.p95FrameMs}ms</span>
                  <span>{liveTelemetry.estimatedFps} FPS</span>
                  <span>DPR {liveTelemetry.dpr}</span>
                  <span>DC {liveTelemetry.drawCalls}</span>
                  <span>
                    {liveTelemetry.nodeCount}n / {liveTelemetry.edgeCount}e
                  </span>
                </div>
              </div>
            ) : null}

            <div className="rounded-[9px] border border-[#2A3B56]/85 bg-[#0B1325]/82 px-3 py-1.5 text-[11px] text-[#C8D0DB] shadow-[0_8px_24px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setLegendOpen((v) => !v)}
                  className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#B9CAE2] transition-colors hover:text-white"
                >
                  <Info className="h-3 w-3 text-[#8EB7FF]" aria-hidden="true" />
                  <span>
                    {snapshot.stats.totalNodes} {snapshot.stats.totalNodes === 1 ? "nó" : "nós"} ·{" "}
                    {snapshot.stats.totalEdges}{" "}
                    {snapshot.stats.totalEdges === 1 ? "vínculo" : "vínculos"}
                  </span>
                  {computing ? <span className="text-[#8EB7FF]">· layout…</span> : null}
                </button>
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {ALL_KINDS.map((kind) => (
                    <span
                      key={kind}
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: NODE_KIND_COLORS[kind] }}
                    />
                  ))}
                </div>
              </div>

              {legendOpen ? (
                <div className="mt-2.5 space-y-2 border-t border-[#22334C] pt-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {ALL_KINDS.map((kind) => (
                      <span
                        key={kind}
                        className="inline-flex items-center gap-1.5 text-[10.5px]"
                        title={NODE_KIND_SHAPES_DESCRIPTION[kind]}
                      >
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: NODE_KIND_COLORS[kind] }}
                          aria-hidden="true"
                        />
                        {NODE_KIND_LABELS[kind]}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-[#A8B9D3]">
                    <span>─── Confirmada</span>
                    <span>- - - Sugerida</span>
                    <span className="text-[#80D6AA]">─── Manual</span>
                  </div>
                  <p className="max-w-xs text-[10px] leading-relaxed text-[#8EA6C7]">
                    Escala indica conectividade estrutural no workspace, não relevância científica.
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {/* Diálogos de criação real */}
      {!benchmarkReadOnly ? (
        <>
          <CreateConceptDialog
            open={conceptDialogOpen}
            onOpenChange={setConceptDialogOpen}
            nodes={snapshot.nodes}
            busy={createConceptMutation.isPending}
            error={createConceptMutation.isError ? createConceptMutation.error.message : null}
            onSubmit={(payload) => createConceptMutation.mutate(payload)}
          />
          <CreateEdgeDialog
            open={edgeDialogOpen}
            onOpenChange={setEdgeDialogOpen}
            nodes={snapshot.nodes}
            initialFromNodeId={edgeDialogFromNodeId}
            busy={createEdgeMutation.isPending}
            error={createEdgeMutation.isError ? createEdgeMutation.error.message : null}
            onSubmit={(payload) => createEdgeMutation.mutate(payload)}
          />
        </>
      ) : null}
    </div>
  );
}
