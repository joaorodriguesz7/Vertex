export { SpatialGraphCanvas, type SpatialGraphCanvasProps } from "./scene/SpatialGraphCanvas";
export { useGraphLayout } from "./layout/useGraphLayout";
export { computeDeterministic3DLayout } from "./layout/layout-solver";
export { useGraphStore } from "./interaction/graph-store";
export {
  INITIAL_INTERACTION_SNAPSHOT,
  transitionInteractionMachine,
} from "./interaction/state-machine";
export {
  DEFAULT_ZOOM_THRESHOLDS,
  resolveSemanticZoomTier,
} from "./lod/semantic-zoom";
export {
  AdaptiveQualityGovernor,
  DEFAULT_GOVERNOR_THRESHOLDS,
} from "./quality/adaptive-governor";
export {
  GRAPH_QUALITY_STORAGE_KEY,
  INITIAL_AUTO_PROFILE,
  QUALITY_PROFILES,
  QUALITY_PROFILE_ORDER,
  readStoredQualityPreference,
  resolveEffectiveProfileConfig,
  stepQualityProfile,
  writeStoredQualityPreference,
} from "./quality/profiles";
export { detectWebGL2Support } from "./quality/webgl-support";
export {
  NODE_KIND_COLORS,
  NODE_KIND_SHAPES_DESCRIPTION,
} from "./materials/node-materials";
export {
  clearAllGraphReturnPoses,
  consumeGraphReturnPose,
  saveGraphReturnPose,
} from "./camera/pose-storage";
export type {
  CameraPose,
  GraphClusterLayout,
  GraphLayoutResult,
  InteractionState,
  QualityPreference,
  QualityProfileConfig,
  QualityProfileId,
  SemanticZoomTier,
  TelemetrySnapshot,
  Vec3,
} from "./types";
