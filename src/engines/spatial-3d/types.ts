import type { GraphExplorationMode } from "@/modules/graph/domain/types";

export type Vec3 = [number, number, number];

export interface CameraPose {
  position: Vec3;
  target: Vec3;
}

export type QualityProfileId = "ultra" | "high" | "balanced" | "performance";
export type QualityPreference = "auto" | QualityProfileId;

export interface QualityProfileConfig {
  id: QualityProfileId;
  label: string;
  dprCap: number;
  bloomMode: "selective" | "light" | "off";
  bloomIntensity: number;
  bloomThreshold: number;
  dofOnFocus: boolean;
  dofBokehScale: number;
  volumetricMode: "raymarch_reduced" | "approx_cone" | "halo" | "off";
  particleMultiplier: number;
  antialias: boolean;
  maxLabels: number;
}

export type InteractionState =
  | "overview"
  | "selecting"
  | "flying"
  | "focused"
  | "inspecting"
  | "returning";

export type SemanticZoomTier = "universe" | "mid" | "focus";

export interface GraphClusterLayout {
  clusterId: string;
  centroid: Vec3;
  radius: number;
  nodeCount: number;
}

export interface GraphLayoutResult {
  revision: string;
  mode: GraphExplorationMode;
  nodeIds: string[];
  /** Float32Array empacotado [x0, y0, z0, x1, y1, z1, ...] */
  positions: Float32Array;
  indexById: Map<string, number>;
  clusters: Record<string, GraphClusterLayout>;
  boundingRadius: number;
  computeMs: number;
  usedWorker: boolean;
}

export interface TelemetrySnapshot {
  profile: QualityProfileId;
  preference: QualityPreference;
  reducedMotion: boolean;
  dpr: number;
  width: number;
  height: number;
  nodeCount: number;
  edgeCount: number;
  sampleCount: number;
  p50FrameMs: number;
  p95FrameMs: number;
  avgFrameMs: number;
  estimatedFps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  cameraState: InteractionState;
  zoomTier: SemanticZoomTier;
  cameraPosition: Vec3;
  cameraTarget: Vec3;
  selectedNodeId: string | null;
  layoutComputeMs: number;
  usedWorker: boolean;
  webglRenderer: string | null;
}
