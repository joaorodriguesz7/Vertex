"use client";

import * as React from "react";
import type { GraphExplorationMode, GraphSnapshot } from "@/modules/graph/domain/types";
import type { GraphLayoutResult, Vec3 } from "../types";
import type { LayoutWorkerRequest, LayoutWorkerResponse } from "./layout-protocol";
import { computeDeterministic3DLayout } from "./layout-solver";

function hashWorkspaceSeed(workspaceId: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < workspaceId.length; i += 1) {
    h ^= workspaceId.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface UseGraphLayoutState {
  layout: GraphLayoutResult | null;
  computing: boolean;
}

/**
 * Executa d3-force-3d em Web Worker dedicado, com cancelamento automático
 * de jobs obsoletos e preservação incremental de posições anteriores.
 */
export function useGraphLayout(
  snapshot: GraphSnapshot,
  mode: GraphExplorationMode,
): UseGraphLayoutState {
  const layoutMode: GraphExplorationMode = mode === "cluster" ? "cluster" : "universe";
  const [solvedLayout, setSolvedLayout] = React.useState<GraphLayoutResult | null>(null);

  const workerRef = React.useRef<Worker | null>(null);
  const latestJobIdRef = React.useRef(0);
  const previousPositionsRef = React.useRef<Record<string, Vec3>>({});
  const lastWorkspaceIdRef = React.useRef<string>(snapshot.workspaceId);

  const emptyLayout = React.useMemo<GraphLayoutResult>(
    () => ({
      revision: snapshot.revision,
      mode: layoutMode,
      nodeIds: [],
      positions: new Float32Array(0),
      indexById: new Map(),
      clusters: {},
      boundingRadius: 16,
      computeMs: 0,
      usedWorker: false,
    }),
    [snapshot.revision, layoutMode],
  );

  React.useEffect(() => {
    if (lastWorkspaceIdRef.current !== snapshot.workspaceId) {
      previousPositionsRef.current = {};
      lastWorkspaceIdRef.current = snapshot.workspaceId;
    }
  }, [snapshot.workspaceId]);

  React.useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (snapshot.nodes.length === 0) return;

    const jobId = latestJobIdRef.current + 1;
    latestJobIdRef.current = jobId;

    const requestPayload: LayoutWorkerRequest = {
      jobId,
      revision: snapshot.revision,
      seed: hashWorkspaceSeed(snapshot.workspaceId),
      mode: layoutMode,
      nodes: snapshot.nodes.map((n) => ({
        id: n.id,
        kind: n.kind,
        clusterId: n.clusterId,
        centrality: n.centrality,
      })),
      edges: snapshot.edges.map((e) => ({
        fromNodeId: e.fromNodeId,
        toNodeId: e.toNodeId,
        status: e.status,
      })),
      previousPositions:
        Object.keys(previousPositionsRef.current).length > 0
          ? previousPositionsRef.current
          : undefined,
    };

    const applyResult = (
      nodeIds: string[],
      positions: Float32Array,
      clusters: GraphLayoutResult["clusters"],
      boundingRadius: number,
      computeMs: number,
      usedWorker: boolean,
    ) => {
      const indexById = new Map<string, number>();
      const nextPrev: Record<string, Vec3> = {};
      for (let i = 0; i < nodeIds.length; i += 1) {
        const id = nodeIds[i]!;
        indexById.set(id, i);
        nextPrev[id] = [positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!];
      }
      previousPositionsRef.current = nextPrev;

      setSolvedLayout({
        revision: snapshot.revision,
        mode: layoutMode,
        nodeIds,
        positions,
        indexById,
        clusters,
        boundingRadius,
        computeMs,
        usedWorker,
      });
    };

    const runSyncFallback = () => {
      const solved = computeDeterministic3DLayout({
        nodes: requestPayload.nodes,
        edges: requestPayload.edges,
        mode: requestPayload.mode,
        seed: requestPayload.seed,
        previousPositions: requestPayload.previousPositions,
      });
      applyResult(
        solved.nodeIds,
        solved.positions,
        solved.clusters,
        solved.boundingRadius,
        solved.computeMs,
        false,
      );
    };

    if (typeof window !== "undefined" && typeof Worker !== "undefined") {
      try {
        if (workerRef.current) {
          workerRef.current.terminate();
          workerRef.current = null;
        }

        const worker = new Worker(
          new URL("../../../workers/graph-layout.worker.ts", import.meta.url),
          { type: "module" },
        );
        workerRef.current = worker;

        worker.onmessage = (event: MessageEvent<LayoutWorkerResponse>) => {
          const data = event.data;
          if (!data || data.jobId !== latestJobIdRef.current) return;
          applyResult(
            data.nodeIds,
            new Float32Array(data.positionsBuffer),
            data.clusters,
            data.boundingRadius,
            data.computeMs,
            true,
          );
        };

        worker.onerror = () => {
          if (jobId !== latestJobIdRef.current) return;
          worker.terminate();
          if (workerRef.current === worker) {
            workerRef.current = null;
          }
          runSyncFallback();
        };

        worker.postMessage(requestPayload);
        return;
      } catch {
        // Fallback assíncrono abaixo
      }
    }

    const timer = window.setTimeout(() => {
      if (jobId === latestJobIdRef.current) {
        runSyncFallback();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [snapshot.workspaceId, snapshot.revision, snapshot.nodes, snapshot.edges, layoutMode]);

  if (snapshot.nodes.length === 0) {
    return { layout: emptyLayout, computing: false };
  }

  const computing =
    !solvedLayout ||
    solvedLayout.revision !== snapshot.revision ||
    solvedLayout.mode !== layoutMode;

  return { layout: solvedLayout, computing };
}
