import type { GraphEdgeStatus, GraphExplorationMode, GraphNodeKind } from "@/modules/graph/domain/types";
import type { GraphClusterLayout, Vec3 } from "../types";

export interface LayoutNodeInput {
  id: string;
  kind: GraphNodeKind;
  clusterId: string;
  centrality: number;
}

export interface LayoutEdgeInput {
  fromNodeId: string;
  toNodeId: string;
  status: GraphEdgeStatus;
}

export interface LayoutWorkerRequest {
  jobId: number;
  revision: string;
  seed: number;
  mode: GraphExplorationMode;
  nodes: LayoutNodeInput[];
  edges: LayoutEdgeInput[];
  previousPositions?: Record<string, Vec3>;
}

export interface LayoutWorkerResponse {
  jobId: number;
  revision: string;
  mode: GraphExplorationMode;
  nodeIds: string[];
  /** Transferable buffer de Float32Array [x0, y0, z0, ...] */
  positionsBuffer: ArrayBuffer;
  clusters: Record<string, GraphClusterLayout>;
  boundingRadius: number;
  computeMs: number;
}
