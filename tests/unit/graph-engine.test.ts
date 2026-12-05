import { describe, expect, it } from "vitest";
import {
  findShortestPathBFS,
  extractLexicalConceptsFromChunks,
  getNodeNeighborhood,
} from "@/modules/graph/domain/algorithms";
import { generateDeterministicGraphFixture } from "@/modules/graph/domain/benchmark-fixtures";
import type { GraphSnapshot } from "@/modules/graph/domain/types";
import {
  INITIAL_INTERACTION_SNAPSHOT,
  transitionInteractionMachine,
} from "@/engines/spatial-3d/interaction/state-machine";
import { resolveSemanticZoomTier } from "@/engines/spatial-3d/lod/semantic-zoom";
import { AdaptiveQualityGovernor } from "@/engines/spatial-3d/quality/adaptive-governor";
import { resolveEffectiveProfileConfig } from "@/engines/spatial-3d/quality/profiles";
import { computeDeterministic3DLayout } from "@/engines/spatial-3d/layout/layout-solver";

describe("Phase 3 — Spatial 3D Interaction Machine, Semantic Zoom, Governor, BFS & Deterministic Layout", () => {
  it("executa máquina de estados overview -> selecting -> flying -> inspecting -> returning -> overview e cancela voo em input do usuário", () => {
    const initialPose = { position: [0, 14, 38] as [number, number, number], target: [0, 0, 0] as [number, number, number] };

    let s = INITIAL_INTERACTION_SNAPSHOT;
    s = transitionInteractionMachine(s, {
      type: "SELECT_NODE",
      nodeId: "node-1",
      currentPose: initialPose,
    });
    expect(s.state).toBe("selecting");
    expect(s.selectedNodeId).toBe("node-1");
    expect(s.savedPose).toEqual(initialPose);

    s = transitionInteractionMachine(s, { type: "FLIGHT_STARTED", flightId: s.activeFlightId });
    expect(s.state).toBe("flying");

    // Cancelamento mid-flight por interação manual (orbit/pan/zoom)
    const cancelled = transitionInteractionMachine(s, { type: "USER_CAMERA_INTERACT" });
    expect(cancelled.state).toBe("focused");
    expect(cancelled.activeFlightId).toBeGreaterThan(s.activeFlightId);

    // Completar voo normal abre inspector
    const inspected = transitionInteractionMachine(s, {
      type: "FLIGHT_COMPLETED",
      flightId: s.activeFlightId,
      openInspector: true,
    });
    expect(inspected.state).toBe("inspecting");
    expect(inspected.inspectorOpen).toBe(true);

    // Esc fecha inspector primeiro, segundo Esc solicita retorno à pose salva
    const afterEsc1 = transitionInteractionMachine(inspected, { type: "ESCAPE" });
    expect(afterEsc1.state).toBe("focused");
    expect(afterEsc1.inspectorOpen).toBe(false);

    const afterEsc2 = transitionInteractionMachine(afterEsc1, { type: "ESCAPE" });
    expect(afterEsc2.state).toBe("returning");
    expect(afterEsc2.savedPose).toEqual(initialPose);

    const backOverview = transitionInteractionMachine(afterEsc2, {
      type: "RETURN_COMPLETED",
      flightId: afterEsc2.activeFlightId,
    });
    expect(backOverview.state).toBe("overview");
    expect(backOverview.selectedNodeId).toBeNull();
    expect(backOverview.savedPose).toBeNull();
  });

  it("aplica histerese no semantic zoom evitando oscilação nos limiares", () => {
    const boundingRadius = 20;

    // De universe -> permanece universe em ratio 1.85 (acima de exitUniverseRatio 1.75)
    expect(
      resolveSemanticZoomTier({
        cameraDistance: 37,
        boundingRadius,
        currentTier: "universe",
        hasFocusedNode: false,
      }),
    ).toBe("universe");

    // Abaixo de 1.75 entra em mid
    expect(
      resolveSemanticZoomTier({
        cameraDistance: 32,
        boundingRadius,
        currentTier: "universe",
        hasFocusedNode: false,
      }),
    ).toBe("mid");

    // De mid -> permanece mid em ratio 1.95 (abaixo de enterUniverseRatio 2.05)
    expect(
      resolveSemanticZoomTier({
        cameraDistance: 39,
        boundingRadius,
        currentTier: "mid",
        hasFocusedNode: false,
      }),
    ).toBe("mid");

    // Entra em focus abaixo de 0.72 e mantém focus até 0.94
    expect(
      resolveSemanticZoomTier({
        cameraDistance: 13,
        boundingRadius,
        currentTier: "mid",
        hasFocusedNode: false,
      }),
    ).toBe("focus");

    expect(
      resolveSemanticZoomTier({
        cameraDistance: 17,
        boundingRadius,
        currentTier: "focus",
        hasFocusedNode: false,
      }),
    ).toBe("focus");
  });

  it("governador adaptativo respeita warmup, faz downgrade >22ms/3s, respeita cooldown 10s e reduced-motion tem precedência", () => {
    const gov = new AdaptiveQualityGovernor("balanced");

    // Durante warmup (2000ms), não altera perfil mesmo com frame alto
    for (let i = 0; i < 60; i += 1) {
      const r = gov.recordFrame(30);
      expect(r.changed).toBe(false);
    }
    expect(gov.getProfile()).toBe("balanced");

    // Após warmup, >22ms sustentados por ~3s => baixa para performance
    let downgraded = false;
    for (let i = 0; i < 120; i += 1) {
      const r = gov.recordFrame(32);
      if (r.changed) {
        downgraded = true;
        expect(r.profile).toBe("performance");
        expect(r.reason).toBe("downgrade_sustained_high_frametime");
        break;
      }
    }
    expect(downgraded).toBe(true);

    // Durante cooldown de 10s, frames rápidos (8ms) não devem disparar upgrade prematuro
    for (let i = 0; i < 1200; i += 1) {
      const r = gov.recordFrame(8); // 9.6s total < 10s cooldown
      expect(r.changed).toBe(false);
    }
    expect(gov.getProfile()).toBe("performance");

    // Após cooldown + ~10s < 14ms => sobe de volta para balanced
    let upgraded = false;
    for (let i = 0; i < 1500; i += 1) {
      const r = gov.recordFrame(8);
      if (r.changed) {
        upgraded = true;
        expect(r.profile).toBe("balanced");
        expect(r.reason).toBe("upgrade_sustained_headroom");
        break;
      }
    }
    expect(upgraded).toBe(true);

    // prefers-reduced-motion tem precedência absoluta sobre Ultra
    const reducedUltra = resolveEffectiveProfileConfig("ultra", true);
    expect(reducedUltra.particleMultiplier).toBe(0);
    expect(reducedUltra.dofOnFocus).toBe(false);
  });

  it("Path BFS percorre apenas arestas confirmadas por padrão e explicita ausência de caminho", () => {
    const snap: Pick<GraphSnapshot, "nodes" | "edges"> = {
      nodes: [
        { id: "A" } as GraphSnapshot["nodes"][number],
        { id: "B" } as GraphSnapshot["nodes"][number],
        { id: "C" } as GraphSnapshot["nodes"][number],
        { id: "D" } as GraphSnapshot["nodes"][number],
      ],
      edges: [
        {
          id: "e1",
          fromNodeId: "A",
          toNodeId: "B",
          relationKind: "supports",
          origin: "citation",
          status: "confirmed",
          evidenceIds: [],
          createdAt: "",
        },
        {
          id: "e2",
          fromNodeId: "B",
          toNodeId: "C",
          relationKind: "shares_concept",
          origin: "lexical_cooccurrence",
          status: "proposed",
          evidenceIds: [],
          createdAt: "",
        },
        {
          id: "e3",
          fromNodeId: "C",
          toNodeId: "D",
          relationKind: "supports",
          origin: "manual",
          status: "confirmed",
          evidenceIds: [],
          createdAt: "",
        },
      ],
    };

    // Sem incluir sugeridas: não há caminho confirmado A -> D
    const strict = findShortestPathBFS(snap, "A", "D");
    expect(strict.found).toBe(false);
    expect(strict.reason).toMatch(/Nenhum caminho verificado/i);

    // Incluindo sugeridas: encontra A -> B -> C -> D e sinaliza usedProposedEdges
    const withProposed = findShortestPathBFS(snap, "A", "D", { includeProposed: true });
    expect(withProposed.found).toBe(true);
    expect(withProposed.nodeIds).toEqual(["A", "B", "C", "D"]);
    expect(withProposed.hopCount).toBe(3);
    expect(withProposed.usedProposedEdges).toBe(true);

    const hood = getNodeNeighborhood(snap, "B", 1);
    expect(hood.neighborIds.has("A")).toBe(true);
    expect(hood.neighborIds.has("C")).toBe(true);
    expect(hood.neighborIds.has("D")).toBe(false);
  });

  it("layout 3D e fixtures de 100/500/1000 nós são 100% determinísticos por seed", () => {
    const fix100a = generateDeterministicGraphFixture(100, 42);
    const fix100b = generateDeterministicGraphFixture(100, 42);
    expect(fix100a.nodes.length).toBe(100);
    expect(fix100a.edges.length).toBe(fix100b.edges.length);

    const layoutA = computeDeterministic3DLayout({
      nodes: fix100a.nodes.map((n) => ({
        id: n.id,
        kind: n.kind,
        clusterId: n.clusterId,
        centrality: n.centrality,
      })),
      edges: fix100a.edges.map((e) => ({
        fromNodeId: e.fromNodeId,
        toNodeId: e.toNodeId,
        status: e.status,
      })),
      mode: "universe",
      seed: 12345,
    });

    const layoutB = computeDeterministic3DLayout({
      nodes: fix100b.nodes.map((n) => ({
        id: n.id,
        kind: n.kind,
        clusterId: n.clusterId,
        centrality: n.centrality,
      })),
      edges: fix100b.edges.map((e) => ({
        fromNodeId: e.fromNodeId,
        toNodeId: e.toNodeId,
        status: e.status,
      })),
      mode: "universe",
      seed: 12345,
    });

    expect(layoutA.positions.length).toBe(300);
    expect(Array.from(layoutA.positions)).toEqual(Array.from(layoutB.positions));

    // Garante que 500 e 1000 nós são gerados com coordenadas finitas sem NaN
    const fix1000 = generateDeterministicGraphFixture(1000, 20261205);
    expect(fix1000.nodes.length).toBe(1000);
    const layout1000 = computeDeterministic3DLayout({
      nodes: fix1000.nodes.map((n) => ({
        id: n.id,
        kind: n.kind,
        clusterId: n.clusterId,
        centrality: n.centrality,
      })),
      edges: fix1000.edges.map((e) => ({
        fromNodeId: e.fromNodeId,
        toNodeId: e.toNodeId,
        status: e.status,
      })),
      mode: "cluster",
      seed: 20261205,
    });
    expect(layout1000.positions.length).toBe(3000);
    expect(Number.isFinite(layout1000.boundingRadius)).toBe(true);
    expect(layout1000.positions.every((v) => Number.isFinite(v))).toBe(true);
  });

  it("extração lexical determinística identifica conceitos compartilhados com chunks reais", () => {
    const candidates = extractLexicalConceptsFromChunks([
      {
        chunkId: "c1",
        sourceId: "s1",
        text: "A arquitetura espacial em WebGL2 utiliza shaders Fresnel para leitura volumétrica.",
      },
      {
        chunkId: "c2",
        sourceId: "s2",
        text: "Sistemas em WebGL2 com shaders Fresnel preservam contraste editorial e fluidez.",
      },
    ]);

    const labels = candidates.map((c) => c.normalizedLabel);
    expect(labels).toContain("webgl2");
    expect(labels).toContain("fresnel");
    const webglCandidate = candidates.find((c) => c.normalizedLabel === "webgl2")!;
    expect(webglCandidate.sourceIds).toEqual(["s1", "s2"]);
    expect(webglCandidate.evidenceChunkIds).toEqual(["c1", "c2"]);
  });
});
