import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  forceZ,
} from "d3-force-3d";
import type { GraphExplorationMode } from "@/modules/graph/domain/types";
import type { GraphClusterLayout, Vec3 } from "../types";
import type { LayoutEdgeInput, LayoutNodeInput } from "./layout-protocol";

interface SimNode {
  id: string;
  clusterId: string;
  centrality: number;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  x?: number;
  y?: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
}

interface SimLink {
  source: string | SimNode;
  target: string | SimNode;
  status: LayoutEdgeInput["status"];
}

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Distribui âncoras de clusters numa esfera de Fibonacci 3D determinística,
 * evitando aglomeração planar e garantindo leitura volumétrica real.
 */
function buildClusterAnchors(
  clusterIds: string[],
  clusterMode: boolean,
  nodeCount: number,
): Map<string, Vec3> {
  const unique = Array.from(new Set(clusterIds)).sort();
  const anchors = new Map<string, Vec3>();
  const n = unique.length;
  if (n === 0) return anchors;

  if (n === 1) {
    anchors.set(unique[0]!, [0, 0, 0]);
    return anchors;
  }

  const baseSpread = Math.min(34, Math.max(12, Math.cbrt(Math.max(1, nodeCount)) * 4.4));
  const radius = clusterMode ? baseSpread * 1.45 : baseSpread * 0.72;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < n; i += 1) {
    const y = 1 - (i / Math.max(1, n - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    anchors.set(unique[i]!, [
      Math.cos(theta) * r * radius,
      y * radius * 0.78,
      Math.sin(theta) * r * radius,
    ]);
  }

  return anchors;
}

export interface SolvedLayoutOutput {
  nodeIds: string[];
  positions: Float32Array;
  clusters: Record<string, GraphClusterLayout>;
  boundingRadius: number;
  computeMs: number;
}

export function computeDeterministic3DLayout(params: {
  nodes: LayoutNodeInput[];
  edges: LayoutEdgeInput[];
  mode: GraphExplorationMode;
  seed: number;
  previousPositions?: Record<string, Vec3>;
}): SolvedLayoutOutput {
  const started = performance.now();
  const { nodes, edges, mode, seed, previousPositions } = params;
  const count = nodes.length;

  if (count === 0) {
    return {
      nodeIds: [],
      positions: new Float32Array(0),
      clusters: {},
      boundingRadius: 18,
      computeMs: performance.now() - started,
    };
  }

  const clusterMode = mode === "cluster";
  const anchors = buildClusterAnchors(
    nodes.map((n) => n.clusterId),
    clusterMode,
    count,
  );
  const rng = mulberry32(seed ^ hashString(`${count}:${mode}`));

  const simNodes: SimNode[] = nodes.map((node) => {
    const anchor = anchors.get(node.clusterId) ?? [0, 0, 0];
    const prev = previousPositions?.[node.id];

    // Se já existe posição anterior (atualização incremental), preserva contexto espacial
    // sem reorganizar toda a cena
    if (prev && !clusterMode) {
      return {
        id: node.id,
        clusterId: node.clusterId,
        centrality: node.centrality,
        anchorX: anchor[0],
        anchorY: anchor[1],
        anchorZ: anchor[2],
        x: prev[0],
        y: prev[1],
        z: prev[2],
      };
    }

    const nodeRng = mulberry32(seed ^ hashString(node.id));
    const jitterRadius = clusterMode ? 4.5 : 8.5;
    const u = nodeRng() * 2 - 1;
    const phi = nodeRng() * Math.PI * 2;
    const rad = Math.cbrt(nodeRng()) * jitterRadius;
    const s = Math.sqrt(Math.max(0, 1 - u * u));

    return {
      id: node.id,
      clusterId: node.clusterId,
      centrality: node.centrality,
      anchorX: anchor[0],
      anchorY: anchor[1],
      anchorZ: anchor[2],
      x: anchor[0] + Math.cos(phi) * s * rad,
      y: anchor[1] + u * rad,
      z: anchor[2] + Math.sin(phi) * s * rad,
    };
  });

  const nodeIdSet = new Set(simNodes.map((n) => n.id));
  const simLinks: SimLink[] = edges
    .filter((e) => e.status !== "rejected" && nodeIdSet.has(e.fromNodeId) && nodeIdSet.has(e.toNodeId))
    .map((e) => ({
      source: e.fromNodeId,
      target: e.toNodeId,
      status: e.status,
    }));

  const chargeStrength = count > 600 ? -36 : count > 200 ? -54 : -78;
  const clusterPull = clusterMode ? 0.24 : 0.075;
  const hasWarmStart = Boolean(previousPositions && Object.keys(previousPositions).length > 0 && !clusterMode);

  // Iterações calibradas para convergência suave e rápida em Worker (1000 nós < 800ms em M1)
  const ticks = hasWarmStart ? 48 : count >= 750 ? 52 : count >= 300 ? 78 : 135;

  const simulation = forceSimulation<SimNode>(simNodes, 3)
    .randomSource(rng)
    .alpha(hasWarmStart ? 0.42 : 0.95)
    .alphaDecay(count >= 750 ? 0.052 : 0.038)
    .velocityDecay(0.38)
    .force(
      "charge",
      forceManyBody<SimNode>()
        .strength(chargeStrength)
        .distanceMin(1.8)
        .distanceMax(count >= 750 ? 32 : count > 400 ? 44 : 85)
        .theta(count >= 750 ? 1.15 : count > 400 ? 0.95 : 0.78),
    )
    .force(
      "link",
      forceLink<SimNode, SimLink>(simLinks)
        .id((d) => d.id)
        .distance((l) => {
          const base = l.status === "confirmed" ? 6.8 : 9.8;
          return clusterMode ? base * 1.15 : base;
        })
        .strength((l) => (l.status === "confirmed" ? 0.42 : 0.16)),
    )
    .force("center", forceCenter<SimNode>(0, 0, 0).strength(0.08))
    .force("clusterX", forceX<SimNode>((d) => d.anchorX).strength(clusterPull))
    .force("clusterY", forceY<SimNode>((d) => d.anchorY).strength(clusterPull))
    .force("clusterZ", forceZ<SimNode>((d) => d.anchorZ).strength(clusterPull))
    .force(
      "collide",
      forceCollide<SimNode>((d) => 1.55 + d.centrality * 0.95).strength(0.75).iterations(1),
    )
    .stop();

  simulation.tick(ticks);

  // Normalização de escala para manter o universo dentro de um raio previsível e cinematográfico
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const n of simNodes) {
    cx += n.x ?? 0;
    cy += n.y ?? 0;
    cz += n.z ?? 0;
  }
  cx /= count;
  cy /= count;
  cz /= count;

  let maxDist = 1;
  for (const n of simNodes) {
    const dx = (n.x ?? 0) - cx;
    const dy = (n.y ?? 0) - cy;
    const dz = (n.z ?? 0) - cz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > maxDist) maxDist = dist;
  }

  const targetRadius = Math.min(46, Math.max(13, Math.cbrt(count) * 5.2));
  const scale = count === 1 ? 1 : targetRadius / maxDist;

  const positions = new Float32Array(count * 3);
  const nodeIds: string[] = new Array(count);

  const clusterAccum = new Map<
    string,
    { sumX: number; sumY: number; sumZ: number; indices: number[] }
  >();

  let boundingRadius = 10;

  for (let i = 0; i < count; i += 1) {
    const n = simNodes[i]!;
    const x = count === 1 ? 0 : ((n.x ?? 0) - cx) * scale;
    const y = count === 1 ? 0 : ((n.y ?? 0) - cy) * scale;
    const z = count === 1 ? 0 : ((n.z ?? 0) - cz) * scale;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    nodeIds[i] = n.id;

    const r = Math.hypot(x, y, z);
    if (r > boundingRadius) boundingRadius = r;

    const acc = clusterAccum.get(n.clusterId) ?? { sumX: 0, sumY: 0, sumZ: 0, indices: [] };
    acc.sumX += x;
    acc.sumY += y;
    acc.sumZ += z;
    acc.indices.push(i);
    clusterAccum.set(n.clusterId, acc);
  }

  const clusters: Record<string, GraphClusterLayout> = {};
  for (const [clusterId, acc] of clusterAccum.entries()) {
    const len = acc.indices.length;
    const mx = acc.sumX / len;
    const my = acc.sumY / len;
    const mz = acc.sumZ / len;
    let cRadius = 3.2;
    for (const idx of acc.indices) {
      const dx = positions[idx * 3]! - mx;
      const dy = positions[idx * 3 + 1]! - my;
      const dz = positions[idx * 3 + 2]! - mz;
      const d = Math.hypot(dx, dy, dz) + 2.0;
      if (d > cRadius) cRadius = d;
    }
    clusters[clusterId] = {
      clusterId,
      centroid: [mx, my, mz],
      radius: cRadius,
      nodeCount: len,
    };
  }

  return {
    nodeIds,
    positions,
    clusters,
    boundingRadius: Math.max(12, boundingRadius + 3),
    computeMs: performance.now() - started,
  };
}
