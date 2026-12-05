import type {
  InteractionState,
  QualityPreference,
  QualityProfileId,
  SemanticZoomTier,
  TelemetrySnapshot,
  Vec3,
} from "../types";

export class FrameTelemetryCollector {
  private readonly buffer: Float32Array;
  private writeIndex = 0;
  private filled = 0;
  private latestSnapshot: TelemetrySnapshot;

  constructor(capacity = 240) {
    this.buffer = new Float32Array(capacity);
    this.latestSnapshot = {
      profile: "balanced",
      preference: "auto",
      reducedMotion: false,
      dpr: 1,
      width: 0,
      height: 0,
      nodeCount: 0,
      edgeCount: 0,
      sampleCount: 0,
      p50FrameMs: 0,
      p95FrameMs: 0,
      avgFrameMs: 0,
      estimatedFps: 0,
      drawCalls: 0,
      triangles: 0,
      geometries: 0,
      textures: 0,
      programs: 0,
      cameraState: "overview",
      zoomTier: "mid",
      cameraPosition: [0, 0, 0],
      cameraTarget: [0, 0, 0],
      selectedNodeId: null,
      layoutComputeMs: 0,
      usedWorker: false,
      webglRenderer: null,
    };
  }

  recordFrame(deltaMs: number): void {
    const safe = Math.max(0.5, Math.min(deltaMs, 250));
    this.buffer[this.writeIndex] = safe;
    this.writeIndex = (this.writeIndex + 1) % this.buffer.length;
    if (this.filled < this.buffer.length) {
      this.filled += 1;
    }
  }

  resetSamples(): void {
    this.writeIndex = 0;
    this.filled = 0;
  }

  updateMetrics(partial: {
    profile: QualityProfileId;
    preference: QualityPreference;
    reducedMotion: boolean;
    dpr: number;
    width: number;
    height: number;
    nodeCount: number;
    edgeCount: number;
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
  }): TelemetrySnapshot {
    let p50 = 0;
    let p95 = 0;
    let avg = 0;

    if (this.filled > 0) {
      const sorted = Array.from(this.buffer.subarray(0, this.filled)).sort((a, b) => a - b);
      const sum = sorted.reduce((acc, v) => acc + v, 0);
      avg = sum / sorted.length;
      p50 = sorted[Math.floor((sorted.length - 1) * 0.5)] ?? avg;
      p95 = sorted[Math.floor((sorted.length - 1) * 0.95)] ?? avg;
    }

    this.latestSnapshot = {
      ...partial,
      sampleCount: this.filled,
      p50FrameMs: Number(p50.toFixed(2)),
      p95FrameMs: Number(p95.toFixed(2)),
      avgFrameMs: Number(avg.toFixed(2)),
      estimatedFps: avg > 0 ? Number((1000 / avg).toFixed(1)) : 0,
    };

    return this.latestSnapshot;
  }

  getSnapshot(): TelemetrySnapshot {
    return this.latestSnapshot;
  }
}

declare global {
  interface Window {
    __VERTEX_GRAPH_TELEMETRY__?: () => TelemetrySnapshot;
  }
}
