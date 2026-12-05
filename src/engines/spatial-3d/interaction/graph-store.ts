"use client";

import { create } from "zustand";
import type { GraphExplorationMode, GraphNodeKind } from "@/modules/graph/domain/types";
import type {
  CameraPose,
  InteractionState,
  QualityPreference,
  QualityProfileId,
  SemanticZoomTier,
} from "../types";
import {
  INITIAL_AUTO_PROFILE,
  readStoredQualityPreference,
  writeStoredQualityPreference,
} from "../quality/profiles";
import {
  INITIAL_INTERACTION_SNAPSHOT,
  transitionInteractionMachine,
  type InteractionEvent,
} from "./state-machine";

export interface GraphFiltersState {
  kinds: Record<GraphNodeKind, boolean>;
  showProposed: boolean;
  clusterId: string | null;
  searchQuery: string;
}

export interface GraphInteractionStore {
  // Estado discreto da máquina de estados (zero floats por frame!)
  cameraState: InteractionState;
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  inspectorOpen: boolean;
  savedPose: CameraPose | null;
  activeFlightId: number;
  zoomTier: SemanticZoomTier;

  // Modos e exploração
  mode: GraphExplorationMode;
  expandedClusterIds: string[];
  pathFromNodeId: string | null;
  pathToNodeId: string | null;
  pathIncludeProposed: boolean;

  // Filtros
  filters: GraphFiltersState;

  // Qualidade gráfica & acessibilidade
  qualityPreference: QualityPreference;
  activeQualityProfile: QualityProfileId;
  reducedMotion: boolean;
  accessibleListOpen: boolean;
  showTelemetryHud: boolean;

  // Solicitações discretas de câmera consumidas pelo CameraRig
  cameraCommand:
    | { id: number; kind: "fly_to_node"; nodeId: string }
    | { id: number; kind: "fly_to_cluster"; clusterId: string }
    | { id: number; kind: "return_pose"; pose: CameraPose | null }
    | { id: number; kind: "reset_overview" }
    | { id: number; kind: "restore_pose"; pose: CameraPose; nodeId: string | null }
    | null;

  // Actions
  dispatchInteraction: (event: InteractionEvent) => void;
  selectAndFlyToNode: (nodeId: string, currentPose: CameraPose) => void;
  flyToCluster: (clusterId: string) => void;
  requestReturnPose: () => void;
  requestResetOverview: () => void;
  restoreSavedNavigationPose: (pose: CameraPose, nodeId: string | null) => void;
  setHoveredNodeId: (nodeId: string | null) => void;
  setZoomTier: (tier: SemanticZoomTier) => void;
  setMode: (mode: GraphExplorationMode) => void;
  toggleClusterExpanded: (clusterId: string) => void;
  setPathEndpoints: (fromId: string | null, toId: string | null) => void;
  setPathIncludeProposed: (include: boolean) => void;
  toggleKindFilter: (kind: GraphNodeKind) => void;
  setShowProposed: (show: boolean) => void;
  setClusterFilter: (clusterId: string | null) => void;
  setSearchQuery: (q: string) => void;
  setQualityPreference: (pref: QualityPreference) => void;
  setActiveQualityProfile: (profile: QualityProfileId) => void;
  setReducedMotion: (reduced: boolean) => void;
  setAccessibleListOpen: (open: boolean) => void;
  setShowTelemetryHud: (show: boolean) => void;
  resetForWorkspace: () => void;
}

const DEFAULT_FILTERS: GraphFiltersState = {
  kinds: {
    source: true,
    concept: true,
    note: true,
    document: true,
    canvas: true,
  },
  showProposed: true,
  clusterId: null,
  searchQuery: "",
};

let commandCounter = 1;

export const useGraphStore = create<GraphInteractionStore>((set, get) => ({
  cameraState: INITIAL_INTERACTION_SNAPSHOT.state,
  selectedNodeId: INITIAL_INTERACTION_SNAPSHOT.selectedNodeId,
  hoveredNodeId: null,
  inspectorOpen: INITIAL_INTERACTION_SNAPSHOT.inspectorOpen,
  savedPose: INITIAL_INTERACTION_SNAPSHOT.savedPose,
  activeFlightId: INITIAL_INTERACTION_SNAPSHOT.activeFlightId,
  zoomTier: "mid",

  mode: "universe",
  expandedClusterIds: [],
  pathFromNodeId: null,
  pathToNodeId: null,
  pathIncludeProposed: false,

  filters: DEFAULT_FILTERS,

  qualityPreference: readStoredQualityPreference(),
  activeQualityProfile: (() => {
    const pref = readStoredQualityPreference();
    return pref === "auto" ? INITIAL_AUTO_PROFILE : pref;
  })(),
  reducedMotion: false,
  accessibleListOpen: false,
  showTelemetryHud: false,

  cameraCommand: null,

  dispatchInteraction: (event) => {
    const s = get();
    const next = transitionInteractionMachine(
      {
        state: s.cameraState,
        selectedNodeId: s.selectedNodeId,
        inspectorOpen: s.inspectorOpen,
        savedPose: s.savedPose,
        activeFlightId: s.activeFlightId,
      },
      event,
    );
    set({
      cameraState: next.state,
      selectedNodeId: next.selectedNodeId,
      inspectorOpen: next.inspectorOpen,
      savedPose: next.savedPose,
      activeFlightId: next.activeFlightId,
    });
  },

  selectAndFlyToNode: (nodeId, currentPose) => {
    const s = get();
    const next = transitionInteractionMachine(
      {
        state: s.cameraState,
        selectedNodeId: s.selectedNodeId,
        inspectorOpen: s.inspectorOpen,
        savedPose: s.savedPose,
        activeFlightId: s.activeFlightId,
      },
      { type: "SELECT_NODE", nodeId, currentPose },
    );
    commandCounter += 1;
    set({
      cameraState: next.state,
      selectedNodeId: next.selectedNodeId,
      inspectorOpen: next.inspectorOpen,
      savedPose: next.savedPose,
      activeFlightId: next.activeFlightId,
      cameraCommand: { id: commandCounter, kind: "fly_to_node", nodeId },
    });
  },

  flyToCluster: (clusterId) => {
    commandCounter += 1;
    set((s) => ({
      expandedClusterIds: s.expandedClusterIds.includes(clusterId)
        ? s.expandedClusterIds
        : [...s.expandedClusterIds, clusterId],
      cameraCommand: { id: commandCounter, kind: "fly_to_cluster", clusterId },
    }));
  },

  requestReturnPose: () => {
    const s = get();
    const targetPose = s.savedPose;
    const next = transitionInteractionMachine(
      {
        state: s.cameraState,
        selectedNodeId: s.selectedNodeId,
        inspectorOpen: s.inspectorOpen,
        savedPose: s.savedPose,
        activeFlightId: s.activeFlightId,
      },
      { type: "REQUEST_RETURN" },
    );
    commandCounter += 1;
    set({
      cameraState: next.state,
      selectedNodeId: next.selectedNodeId,
      inspectorOpen: next.inspectorOpen,
      savedPose: next.savedPose,
      activeFlightId: next.activeFlightId,
      cameraCommand: { id: commandCounter, kind: "return_pose", pose: targetPose },
    });
  },

  requestResetOverview: () => {
    const s = get();
    const next = transitionInteractionMachine(
      {
        state: s.cameraState,
        selectedNodeId: s.selectedNodeId,
        inspectorOpen: s.inspectorOpen,
        savedPose: s.savedPose,
        activeFlightId: s.activeFlightId,
      },
      { type: "RESET_OVERVIEW" },
    );
    commandCounter += 1;
    set({
      cameraState: next.state,
      selectedNodeId: next.selectedNodeId,
      inspectorOpen: next.inspectorOpen,
      savedPose: next.savedPose,
      activeFlightId: next.activeFlightId,
      cameraCommand: { id: commandCounter, kind: "reset_overview" },
    });
  },

  restoreSavedNavigationPose: (pose, nodeId) => {
    commandCounter += 1;
    set({
      cameraState: nodeId ? "inspecting" : "overview",
      selectedNodeId: nodeId,
      inspectorOpen: Boolean(nodeId),
      cameraCommand: { id: commandCounter, kind: "restore_pose", pose, nodeId },
    });
  },

  setHoveredNodeId: (hoveredNodeId) => set({ hoveredNodeId }),
  setZoomTier: (zoomTier) => set((s) => (s.zoomTier === zoomTier ? s : { zoomTier })),

  setMode: (mode) =>
    set((s) => {
      if (mode === "focus" && !s.selectedNodeId) {
        return { mode };
      }
      return { mode };
    }),

  toggleClusterExpanded: (clusterId) =>
    set((s) => ({
      expandedClusterIds: s.expandedClusterIds.includes(clusterId)
        ? s.expandedClusterIds.filter((id) => id !== clusterId)
        : [...s.expandedClusterIds, clusterId],
    })),

  setPathEndpoints: (pathFromNodeId, pathToNodeId) => set({ pathFromNodeId, pathToNodeId }),
  setPathIncludeProposed: (pathIncludeProposed) => set({ pathIncludeProposed }),

  toggleKindFilter: (kind) =>
    set((s) => ({
      filters: {
        ...s.filters,
        kinds: { ...s.filters.kinds, [kind]: !s.filters.kinds[kind] },
      },
    })),

  setShowProposed: (showProposed) =>
    set((s) => ({ filters: { ...s.filters, showProposed } })),

  setClusterFilter: (clusterId) =>
    set((s) => ({ filters: { ...s.filters, clusterId } })),

  setSearchQuery: (searchQuery) =>
    set((s) => ({ filters: { ...s.filters, searchQuery } })),

  setQualityPreference: (pref) => {
    writeStoredQualityPreference(pref);
    set({
      qualityPreference: pref,
      activeQualityProfile: pref === "auto" ? INITIAL_AUTO_PROFILE : pref,
    });
  },

  setActiveQualityProfile: (activeQualityProfile) => set({ activeQualityProfile }),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  setAccessibleListOpen: (accessibleListOpen) => set({ accessibleListOpen }),
  setShowTelemetryHud: (showTelemetryHud) => set({ showTelemetryHud }),

  resetForWorkspace: () =>
    set({
      cameraState: "overview",
      selectedNodeId: null,
      hoveredNodeId: null,
      inspectorOpen: false,
      savedPose: null,
      activeFlightId: 0,
      zoomTier: "mid",
      mode: "universe",
      expandedClusterIds: [],
      pathFromNodeId: null,
      pathToNodeId: null,
      pathIncludeProposed: false,
      filters: DEFAULT_FILTERS,
      cameraCommand: null,
    }),
}));
