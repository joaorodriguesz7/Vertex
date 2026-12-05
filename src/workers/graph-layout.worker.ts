/// <reference lib="webworker" />

import { computeDeterministic3DLayout } from "@/engines/spatial-3d/layout/layout-solver";
import type {
  LayoutWorkerRequest,
  LayoutWorkerResponse,
} from "@/engines/spatial-3d/layout/layout-protocol";

declare const self: DedicatedWorkerGlobalScope;

self.onmessage = (event: MessageEvent<LayoutWorkerRequest>) => {
  const req = event.data;
  if (!req || typeof req.jobId !== "number") return;

  const solved = computeDeterministic3DLayout({
    nodes: req.nodes,
    edges: req.edges,
    mode: req.mode,
    seed: req.seed,
    previousPositions: req.previousPositions,
  });

  const buffer = solved.positions.buffer as ArrayBuffer;
  const response: LayoutWorkerResponse = {
    jobId: req.jobId,
    revision: req.revision,
    mode: req.mode,
    nodeIds: solved.nodeIds,
    positionsBuffer: buffer,
    clusters: solved.clusters,
    boundingRadius: solved.boundingRadius,
    computeMs: solved.computeMs,
  };

  // Transfere Float32Array com cópia zero para a main thread
  self.postMessage(response, [buffer]);
};
