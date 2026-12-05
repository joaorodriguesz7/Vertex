import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/server/db/schema";
import { MemoryPrivateBlobStorage } from "@/server/storage/private-blob";
import { DrizzleWorkspaceRepository } from "@/modules/workspaces/infrastructure/drizzle-workspace-repository";
import { createWorkspaceUseCase } from "@/modules/workspaces/application/use-cases";
import {
  createPastedTextSource,
  getWorkspaceSourceDetail,
  runAllSourceStepsUntilPause,
} from "@/modules/sources/application/sources-service";
import {
  createWorkspaceConcept,
  createWorkspaceGraphEdge,
  deleteWorkspaceGraphEdge,
  discoverWorkspaceGraphRelations,
  getWorkspaceGraphSnapshot,
  updateWorkspaceGraphEdgeStatus,
} from "@/modules/graph/application/graph-service";
import { findShortestPathBFS } from "@/modules/graph/domain/algorithms";
import { FIXTURE_USERS } from "../fixtures/users-and-workspaces";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "db/migrations");

describe("Phase 3 — Vertex Graph Integration (Real Snapshot, Discovery, Approval & Anti-IDOR)", () => {
  let client: PGlite;
  let db: PgliteDatabase<typeof schema>;
  let storage: MemoryPrivateBlobStorage;

  beforeEach(async () => {
    client = new PGlite({ extensions: { vector } });
    db = drizzle({ client, schema });
    storage = new MemoryPrivateBlobStorage();
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR });

    await db.insert(schema.user).values([
      { id: FIXTURE_USERS.alice.id, name: FIXTURE_USERS.alice.name, email: FIXTURE_USERS.alice.email },
      { id: FIXTURE_USERS.bob.id, name: FIXTURE_USERS.bob.name, email: FIXTURE_USERS.bob.email },
    ]);
  });

  afterEach(async () => {
    await client.close();
  });

  it("popula Graph 3D com fontes reais, descobre vínculos sugeridos com evidência verificável, aprova/rejeita e calcula caminho BFS", async () => {
    const wsRepo = new DrizzleWorkspaceRepository(db);
    const wsA = await createWorkspaceUseCase(wsRepo, {
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-g1",
      input: { name: "Pesquisa Espacial", description: "Graph real" },
    });

    const src1 = await createPastedTextSource(db, {
      workspaceId: wsA.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-g2",
      input: {
        title: "Arquitetura WebGL2 Editorial",
        content:
          "O motor espacial utiliza WebGL2 com shaders Fresnel e layout determinístico para organizar evidências de pesquisa acadêmica com rastreabilidade completa.",
      },
    });
    await runAllSourceStepsUntilPause(db, storage, null, {
      workspaceId: wsA.id,
      sourceId: src1.source.id,
      requestId: "req-g2",
    });

    const src2 = await createPastedTextSource(db, {
      workspaceId: wsA.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-g3",
      input: {
        title: "Estudo sobre Evidência e Fresnel",
        content:
          "Neste estudo analisamos como shaders Fresnel em WebGL2 preservam contraste editorial e mantêm rastreabilidade de evidências em grafos de conhecimento.",
      },
    });
    await runAllSourceStepsUntilPause(db, storage, null, {
      workspaceId: wsA.id,
      sourceId: src2.source.id,
      requestId: "req-g3",
    });

    // 1. Descoberta lexical determinística (0 chamadas externas)
    const discovered = await discoverWorkspaceGraphRelations(db, {
      workspaceId: wsA.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-g4",
    });
    expect(discovered.createdConcepts).toBeGreaterThan(0);
    expect(discovered.proposedEdges).toBeGreaterThan(0);
    expect(discovered.analyzedChunks).toBeGreaterThanOrEqual(2);

    // 2. Snapshot real contém nós de fonte, conceitos e arestas propostas COM evidenceById real
    const snap1 = await getWorkspaceGraphSnapshot(db, { workspaceId: wsA.id });
    expect(snap1.stats.totalNodes).toBeGreaterThanOrEqual(3);
    expect(snap1.stats.proposedEdges).toBeGreaterThan(0);
    expect(Object.keys(snap1.evidenceById).length).toBeGreaterThan(0);

    // Encontra uma aresta proposta entre as duas fontes (shares_concept)
    const sourceNodes = snap1.nodes.filter((n) => n.kind === "source");
    expect(sourceNodes).toHaveLength(2);
    const proposedBetweenSources = snap1.edges.find(
      (e) =>
        e.status === "proposed" &&
        e.relationKind === "shares_concept" &&
        e.evidenceIds.length > 0,
    );
    expect(proposedBetweenSources).toBeDefined();

    // Antes de aprovar, BFS estrito não encontra caminho confirmado entre as duas fontes
    const pathBefore = findShortestPathBFS(snap1, sourceNodes[0]!.id, sourceNodes[1]!.id);
    expect(pathBefore.found).toBe(false);

    // 3. Revisão humana aprova a relação sugerida -> vira confirmed
    const approved = await updateWorkspaceGraphEdgeStatus(db, {
      workspaceId: wsA.id,
      edgeId: proposedBetweenSources!.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-g5",
      input: { status: "confirmed" },
    });
    expect(approved.status).toBe("confirmed");

    // Agora BFS estrito encontra caminho confirmado de 1 passo!
    const snap2 = await getWorkspaceGraphSnapshot(db, { workspaceId: wsA.id });
    const pathAfter = findShortestPathBFS(snap2, sourceNodes[0]!.id, sourceNodes[1]!.id);
    expect(pathAfter.found).toBe(true);
    expect(pathAfter.hopCount).toBe(1);
    expect(pathAfter.usedProposedEdges).toBe(false);

    // 4. Criar conceito manual + conexão manual e excluir aresta
    const concept = await createWorkspaceConcept(db, {
      workspaceId: wsA.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-g6",
      input: {
        label: "Síntese Criativa",
        description: "Conceito manual de teste",
        clusterKey: "metodologia",
        linkedNodeIds: [sourceNodes[0]!.id],
        evidenceChunkIds: [],
      },
    });
    expect(concept.nodeId).toBeTruthy();

    const manualEdge = await createWorkspaceGraphEdge(db, {
      workspaceId: wsA.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-g7",
      input: {
        fromNodeId: concept.nodeId,
        toNodeId: sourceNodes[1]!.id,
        relationKind: "supports",
        evidenceChunkIds: [],
      },
    });
    expect(manualEdge.origin).toBe("manual");
    expect(manualEdge.status).toBe("confirmed");

    await deleteWorkspaceGraphEdge(db, {
      workspaceId: wsA.id,
      edgeId: manualEdge.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-g8",
    });

    const snap3 = await getWorkspaceGraphSnapshot(db, { workspaceId: wsA.id });
    expect(snap3.edges.some((e) => e.id === manualEdge.id)).toBe(false);
  });

  it("bloqueia cruzamento de workspace (anti-IDOR) em nós, evidências e mutações de arestas", async () => {
    const wsRepo = new DrizzleWorkspaceRepository(db);
    const wsA = await createWorkspaceUseCase(wsRepo, {
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-iso-1",
      input: { name: "Workspace A" },
    });
    const wsB = await createWorkspaceUseCase(wsRepo, {
      userId: FIXTURE_USERS.bob.id,
      requestId: "req-iso-2",
      input: { name: "Workspace B" },
    });

    const srcA = await createPastedTextSource(db, {
      workspaceId: wsA.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-iso-3",
      input: {
        title: "Fonte Sigilosa Alice",
        content: "Conteúdo privado exclusivo do workspace da Alice sobre criptografia.",
      },
    });
    await runAllSourceStepsUntilPause(db, storage, null, {
      workspaceId: wsA.id,
      sourceId: srcA.source.id,
      requestId: "req-iso-3",
    });
    const detailA = await getWorkspaceSourceDetail(db, {
      workspaceId: wsA.id,
      sourceId: srcA.source.id,
    });
    const chunkAId = detailA.chunks[0]!.id;

    const snapA = await getWorkspaceGraphSnapshot(db, { workspaceId: wsA.id });
    const nodeAId = snapA.nodes[0]!.id;

    // Cria dois nós no workspace B
    const cB1 = await createWorkspaceConcept(db, {
      workspaceId: wsB.id,
      userId: FIXTURE_USERS.bob.id,
      requestId: "req-iso-4",
      input: { label: "Conceito Bob 1", linkedNodeIds: [], evidenceChunkIds: [] },
    });
    const cB2 = await createWorkspaceConcept(db, {
      workspaceId: wsB.id,
      userId: FIXTURE_USERS.bob.id,
      requestId: "req-iso-5",
      input: { label: "Conceito Bob 2", linkedNodeIds: [], evidenceChunkIds: [] },
    });

    // Tentativa 1: Bob tenta conectar nó de B a nó de A -> 404
    await expect(
      createWorkspaceGraphEdge(db, {
        workspaceId: wsB.id,
        userId: FIXTURE_USERS.bob.id,
        requestId: "req-iso-6",
        input: {
          fromNodeId: cB1.nodeId,
          toNodeId: nodeAId,
          relationKind: "manual_link",
          evidenceChunkIds: [],
        },
      }),
    ).rejects.toMatchObject({ status: 404 });

    // Tentativa 2: Bob tenta anexar chunk de evidência da Alice numa aresta de B -> 404
    await expect(
      createWorkspaceGraphEdge(db, {
        workspaceId: wsB.id,
        userId: FIXTURE_USERS.bob.id,
        requestId: "req-iso-7",
        input: {
          fromNodeId: cB1.nodeId,
          toNodeId: cB2.nodeId,
          relationKind: "supports",
          evidenceChunkIds: [chunkAId],
        },
      }),
    ).rejects.toMatchObject({ status: 404 });

    // Snapshot de Bob nunca contém nó da Alice
    const snapB = await getWorkspaceGraphSnapshot(db, { workspaceId: wsB.id });
    expect(snapB.nodes.some((n) => n.id === nodeAId)).toBe(false);
  });
});
