import { createHash } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { VertexDatabase } from "@/server/db/client";
import {
  auditLogs,
  canvases,
  concepts,
  documents,
  knowledgeEdges,
  knowledgeNodes,
  notes,
  sourceChunks,
  sources,
  type KnowledgeEdgeStatus,
} from "@/server/db/schema";
import { AppError } from "@/server/security/errors";
import {
  extractLexicalConceptsFromChunks,
  normalizeConceptLabel,
} from "../domain/algorithms";
import {
  createConceptSchema,
  createEdgeSchema,
  graphEdgeIdSchema,
  updateEdgeStatusSchema,
  type CreateConceptInput,
  type CreateEdgeInput,
  type GraphClusterDTO,
  type GraphEdgeDTO,
  type GraphEdgeOrigin,
  type GraphEvidenceDTO,
  type GraphNodeDTO,
  type GraphSnapshot,
  type UpdateEdgeStatusInput,
} from "../domain/types";

const CLUSTER_LABEL_MAP: Record<string, string> = {
  pdf: "Documentos PDF",
  md: "Arquivos Markdown",
  txt: "Textos Planos",
  pasted_text: "Textos Colados",
  conceitos: "Conceitos do Workspace",
  descoberta: "Conceitos Extraídos",
  notas: "Notas",
  documentos: "Documentos Editoriais",
  canvas: "Canvas Espacial",
  geral: "Geral",
};

function formatClusterLabel(clusterKey: string | null | undefined): { id: string; label: string } {
  const raw = (clusterKey ?? "geral").trim();
  if (!raw) return { id: "geral", label: "Geral" };
  const id = normalizeConceptLabel(raw).replace(/\s+/g, "-") || "geral";
  const mapped = CLUSTER_LABEL_MAP[id];
  if (mapped) return { id, label: mapped };
  const pretty = raw.charAt(0).toUpperCase() + raw.slice(1);
  return { id, label: pretty };
}

function normalizeOrigin(raw: string): GraphEdgeOrigin {
  if (
    raw === "manual" ||
    raw === "lexical_cooccurrence" ||
    raw === "ai_suggested" ||
    raw === "citation"
  ) {
    return raw;
  }
  return "manual";
}

export async function getWorkspaceGraphSnapshot(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    includeRejected?: boolean;
  },
): Promise<GraphSnapshot> {
  const includeRejected = params.includeRejected ?? false;

  const [nodeRows, edgeRows, sourceRows, conceptRows, chunkCountRows, noteRows, documentRows, canvasRows] =
    await Promise.all([
      db
        .select()
        .from(knowledgeNodes)
        .where(eq(knowledgeNodes.workspaceId, params.workspaceId))
        .orderBy(asc(knowledgeNodes.createdAt), asc(knowledgeNodes.id)),
      db
        .select()
        .from(knowledgeEdges)
        .where(eq(knowledgeEdges.workspaceId, params.workspaceId))
        .orderBy(asc(knowledgeEdges.createdAt), asc(knowledgeEdges.id)),
      db
        .select({
          id: sources.id,
          title: sources.title,
          type: sources.type,
          status: sources.status,
          pageCount: sources.pageCount,
          updatedAt: sources.updatedAt,
        })
        .from(sources)
        .where(and(eq(sources.workspaceId, params.workspaceId), isNull(sources.deletedAt))),
      db
        .select()
        .from(concepts)
        .where(eq(concepts.workspaceId, params.workspaceId)),
      db
        .select({
          sourceId: sourceChunks.sourceId,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(sourceChunks)
        .where(eq(sourceChunks.workspaceId, params.workspaceId))
        .groupBy(sourceChunks.sourceId),
      db
        .select({
          id: notes.id,
          title: notes.title,
          plainText: notes.plainText,
          revision: notes.revision,
          updatedAt: notes.updatedAt,
        })
        .from(notes)
        .where(and(eq(notes.workspaceId, params.workspaceId), isNull(notes.deletedAt))),
      db
        .select({
          id: documents.id,
          title: documents.title,
          subtitle: documents.subtitle,
          plainText: documents.plainText,
          revision: documents.revision,
          updatedAt: documents.updatedAt,
        })
        .from(documents)
        .where(and(eq(documents.workspaceId, params.workspaceId), isNull(documents.deletedAt))),
      db
        .select({
          id: canvases.id,
          title: canvases.title,
          description: canvases.description,
          revision: canvases.revision,
          updatedAt: canvases.updatedAt,
        })
        .from(canvases)
        .where(and(eq(canvases.workspaceId, params.workspaceId), isNull(canvases.deletedAt))),
    ]);

  const sourceMap = new Map(sourceRows.map((s) => [s.id, s]));
  const conceptMap = new Map(conceptRows.map((c) => [c.id, c]));
  const chunkCountMap = new Map(chunkCountRows.map((r) => [r.sourceId, Number(r.count)]));
  const noteMap = new Map(noteRows.map((n) => [n.id, n]));
  const documentMap = new Map(documentRows.map((d) => [d.id, d]));
  const canvasMap = new Map(canvasRows.map((c) => [c.id, c]));

  // Filtra nós órfãos de recursos excluídos (integridade defensiva)
  const validNodeRows = nodeRows.filter((row) => {
    if (row.kind === "source") return sourceMap.has(row.resourceId);
    if (row.kind === "note") return noteMap.has(row.resourceId);
    if (row.kind === "document") return documentMap.has(row.resourceId);
    if (row.kind === "canvas") return canvasMap.has(row.resourceId);
    return true;
  });

  const validNodeIds = new Set(validNodeRows.map((n) => n.id));
  const filteredEdges: GraphEdgeDTO[] = [];
  const evidenceChunkIdSet = new Set<string>();

  for (const edge of edgeRows) {
    if (!validNodeIds.has(edge.fromNodeId) || !validNodeIds.has(edge.toNodeId)) continue;
    if (!includeRejected && edge.status === "rejected") continue;

    const evidenceIds = Array.isArray(edge.evidenceChunkIds) ? edge.evidenceChunkIds : [];
    for (const cid of evidenceIds) {
      evidenceChunkIdSet.add(cid);
    }

    filteredEdges.push({
      id: edge.id,
      fromNodeId: edge.fromNodeId,
      toNodeId: edge.toNodeId,
      relationKind: edge.relationKind,
      origin: normalizeOrigin(edge.origin),
      status: edge.status,
      evidenceIds,
      createdAt: edge.createdAt.toISOString(),
    });
  }

  // Carrega apenas evidências realmente referenciadas (DTO mínimo)
  const evidenceById: Record<string, GraphEvidenceDTO> = {};
  if (evidenceChunkIdSet.size > 0) {
    const chunkRows = await db
      .select({
        id: sourceChunks.id,
        sourceId: sourceChunks.sourceId,
        pageStart: sourceChunks.pageStart,
        pageEnd: sourceChunks.pageEnd,
        text: sourceChunks.text,
        sectionPath: sourceChunks.sectionPath,
      })
      .from(sourceChunks)
      .where(
        and(
          eq(sourceChunks.workspaceId, params.workspaceId),
          inArray(sourceChunks.id, Array.from(evidenceChunkIdSet)),
        ),
      );

    for (const chunk of chunkRows) {
      const src = sourceMap.get(chunk.sourceId);
      if (!src) continue;
      evidenceById[chunk.id] = {
        chunkId: chunk.id,
        sourceId: chunk.sourceId,
        sourceTitle: src.title,
        pageStart: chunk.pageStart,
        pageEnd: chunk.pageEnd,
        excerpt: chunk.text.length > 320 ? `${chunk.text.slice(0, 317).trimEnd()}...` : chunk.text,
        sectionPath: chunk.sectionPath,
      };
    }
  }

  // Grau e centralidade (somente arestas não rejeitadas)
  const degreeMap = new Map<string, number>();
  for (const edge of filteredEdges) {
    if (edge.status === "rejected") continue;
    degreeMap.set(edge.fromNodeId, (degreeMap.get(edge.fromNodeId) ?? 0) + 1);
    degreeMap.set(edge.toNodeId, (degreeMap.get(edge.toNodeId) ?? 0) + 1);
  }

  let maxDegree = 1;
  for (const d of degreeMap.values()) {
    if (d > maxDegree) maxDegree = d;
  }

  const clusterGroups = new Map<string, { id: string; label: string; nodeIds: string[] }>();

  const nodes: GraphNodeDTO[] = validNodeRows.map((row) => {
    const cluster = formatClusterLabel(row.clusterKey);
    const group = clusterGroups.get(cluster.id) ?? {
      id: cluster.id,
      label: cluster.label,
      nodeIds: [],
    };
    group.nodeIds.push(row.id);
    clusterGroups.set(cluster.id, group);

    const degree = degreeMap.get(row.id) ?? 0;
    const centrality = Number((degree / maxDegree).toFixed(4));

    if (row.kind === "source") {
      const src = sourceMap.get(row.resourceId);
      const chunkCount = chunkCountMap.get(row.resourceId) ?? 0;
      return {
        id: row.id,
        kind: row.kind,
        label: src?.title ?? row.label,
        resourceId: row.resourceId,
        clusterId: cluster.id,
        clusterLabel: cluster.label,
        degree,
        centrality,
        summary: src
          ? `${src.type.toUpperCase()}${src.pageCount ? ` · ${src.pageCount} pág.` : ""} · ${chunkCount} trecho(s) indexado(s)`
          : null,
        metadata: {
          sourceType: src?.type,
          pageCount: src?.pageCount ?? null,
          status: src?.status,
          chunkCount,
        },
        href: `/w/${params.workspaceId}/sources/${row.resourceId}`,
        updatedAt: (src?.updatedAt ?? row.updatedAt).toISOString(),
      };
    }

    if (row.kind === "concept") {
      const concept = conceptMap.get(row.resourceId);
      return {
        id: row.id,
        kind: row.kind,
        label: concept?.label ?? row.label,
        resourceId: row.resourceId,
        clusterId: cluster.id,
        clusterLabel: cluster.label,
        degree,
        centrality,
        summary: concept?.description ?? "Conceito conectado às evidências do workspace.",
        metadata: {
          provenance: concept?.provenance ?? "manual",
        },
        href: null,
        updatedAt: (concept?.updatedAt ?? row.updatedAt).toISOString(),
      };
    }

    if (row.kind === "note") {
      const note = noteMap.get(row.resourceId);
      const snippet = note?.plainText.trim() ?? "";
      return {
        id: row.id,
        kind: row.kind,
        label: note?.title ?? row.label,
        resourceId: row.resourceId,
        clusterId: cluster.id,
        clusterLabel: cluster.label,
        degree,
        centrality,
        summary: snippet
          ? snippet.length > 160
            ? `${snippet.slice(0, 157).trimEnd()}...`
            : snippet
          : "Nota do Content Studio vinculada ao workspace.",
        metadata: { revision: note?.revision ?? 1 },
        href: `/w/${params.workspaceId}/notes?noteId=${row.resourceId}`,
        updatedAt: (note?.updatedAt ?? row.updatedAt).toISOString(),
      };
    }

    if (row.kind === "document") {
      const doc = documentMap.get(row.resourceId);
      const snippet = doc?.subtitle?.trim() || doc?.plainText.trim() || "";
      return {
        id: row.id,
        kind: row.kind,
        label: doc?.title ?? row.label,
        resourceId: row.resourceId,
        clusterId: cluster.id,
        clusterLabel: cluster.label,
        degree,
        centrality,
        summary: snippet
          ? snippet.length > 160
            ? `${snippet.slice(0, 157).trimEnd()}...`
            : snippet
          : "Documento editorial do Content Studio.",
        metadata: { revision: doc?.revision ?? 1 },
        href: `/w/${params.workspaceId}/documents?documentId=${row.resourceId}`,
        updatedAt: (doc?.updatedAt ?? row.updatedAt).toISOString(),
      };
    }

    if (row.kind === "canvas") {
      const canvas = canvasMap.get(row.resourceId);
      return {
        id: row.id,
        kind: row.kind,
        label: canvas?.title ?? row.label,
        resourceId: row.resourceId,
        clusterId: cluster.id,
        clusterLabel: cluster.label,
        degree,
        centrality,
        summary: canvas?.description ?? "Canvas espacial com cards e conectores reais do workspace.",
        metadata: { revision: canvas?.revision ?? 1 },
        href: `/w/${params.workspaceId}/canvas?canvasId=${row.resourceId}`,
        updatedAt: (canvas?.updatedAt ?? row.updatedAt).toISOString(),
      };
    }

    return {
      id: row.id,
      kind: row.kind,
      label: row.label,
      resourceId: row.resourceId,
      clusterId: cluster.id,
      clusterLabel: cluster.label,
      degree,
      centrality,
      summary: null,
      metadata: {},
      href: null,
      updatedAt: row.updatedAt.toISOString(),
    };
  });

  const clusters: GraphClusterDTO[] = Array.from(clusterGroups.values())
    .map((g) => ({
      id: g.id,
      label: g.label,
      nodeIds: g.nodeIds,
      count: g.nodeIds.length,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const revisionHash = createHash("sha256")
    .update(
      JSON.stringify({
        n: nodes.map((n) => [n.id, n.label, n.clusterId, n.updatedAt]),
        e: filteredEdges.map((e) => [e.id, e.status, e.relationKind, e.evidenceIds.length]),
      }),
    )
    .digest("hex")
    .slice(0, 16);

  const confirmedEdges = filteredEdges.filter((e) => e.status === "confirmed").length;
  const proposedEdges = filteredEdges.filter((e) => e.status === "proposed").length;

  return {
    workspaceId: params.workspaceId,
    revision: revisionHash,
    nodes,
    edges: filteredEdges,
    clusters,
    evidenceById,
    stats: {
      totalNodes: nodes.length,
      totalEdges: filteredEdges.length,
      confirmedEdges,
      proposedEdges,
      clusterCount: clusters.length,
    },
  };
}

export async function createWorkspaceConcept(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    userId: string;
    requestId: string;
    input: CreateConceptInput;
  },
): Promise<{ nodeId: string; conceptId: string }> {
  const parsed = createConceptSchema.parse(params.input);
  const normalizedLabel = normalizeConceptLabel(parsed.label);
  if (normalizedLabel.length < 2) {
    throw new AppError(400, "BAD_REQUEST", "Informe um rótulo de conceito válido.");
  }

  // Valida que todos os nós referenciados pertencem ao workspace
  if (parsed.linkedNodeIds.length > 0) {
    const existingTargets = await db
      .select({ id: knowledgeNodes.id })
      .from(knowledgeNodes)
      .where(
        and(
          eq(knowledgeNodes.workspaceId, params.workspaceId),
          inArray(knowledgeNodes.id, parsed.linkedNodeIds),
        ),
      );
    if (existingTargets.length !== new Set(parsed.linkedNodeIds).size) {
      throw new AppError(404, "NOT_FOUND", "Um ou mais nós informados não pertencem a este workspace.");
    }
  }

  // Valida que todos os chunks de evidência pertencem ao workspace
  if (parsed.evidenceChunkIds.length > 0) {
    const existingChunks = await db
      .select({ id: sourceChunks.id })
      .from(sourceChunks)
      .where(
        and(
          eq(sourceChunks.workspaceId, params.workspaceId),
          inArray(sourceChunks.id, parsed.evidenceChunkIds),
        ),
      );
    if (existingChunks.length !== new Set(parsed.evidenceChunkIds).size) {
      throw new AppError(404, "NOT_FOUND", "Uma ou mais evidências informadas não pertencem a este workspace.");
    }
  }

  const clusterKey = parsed.clusterKey?.trim() || "conceitos";

  const result = await db.transaction(async (tx) => {
    const [existingConcept] = await tx
      .select()
      .from(concepts)
      .where(
        and(
          eq(concepts.workspaceId, params.workspaceId),
          eq(concepts.normalizedLabel, normalizedLabel),
        ),
      )
      .limit(1);

    if (existingConcept) {
      throw new AppError(409, "CONFLICT", `Já existe um conceito chamado "${existingConcept.label}" neste workspace.`);
    }

    const [createdConcept] = await tx
      .insert(concepts)
      .values({
        workspaceId: params.workspaceId,
        label: parsed.label,
        normalizedLabel,
        description: parsed.description ?? null,
        clusterKey,
        provenance: "manual",
        createdBy: params.userId,
      })
      .returning();

    if (!createdConcept) {
      throw new AppError(500, "INTERNAL_ERROR", "Falha ao criar conceito.");
    }

    const [createdNode] = await tx
      .insert(knowledgeNodes)
      .values({
        workspaceId: params.workspaceId,
        kind: "concept",
        resourceId: createdConcept.id,
        label: createdConcept.label,
        clusterKey,
      })
      .returning();

    if (!createdNode) {
      throw new AppError(500, "INTERNAL_ERROR", "Falha ao registrar nó do conceito.");
    }

    for (const targetNodeId of new Set(parsed.linkedNodeIds)) {
      await tx
        .insert(knowledgeEdges)
        .values({
          workspaceId: params.workspaceId,
          fromNodeId: createdNode.id,
          toNodeId: targetNodeId,
          relationKind: "manual_link",
          origin: "manual",
          status: "confirmed",
          evidenceChunkIds: parsed.evidenceChunkIds,
        })
        .onConflictDoNothing();
    }

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "graph.concept_created",
      resourceType: "concept",
      resourceId: createdConcept.id,
      requestId: params.requestId,
      metadata: {
        linkedCount: parsed.linkedNodeIds.length,
        evidenceCount: parsed.evidenceChunkIds.length,
      },
    });

    return { nodeId: createdNode.id, conceptId: createdConcept.id };
  });

  return result;
}

export async function createWorkspaceGraphEdge(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    userId: string;
    requestId: string;
    input: CreateEdgeInput;
  },
): Promise<GraphEdgeDTO> {
  const parsed = createEdgeSchema.parse(params.input);

  // Garante isolamento: ambos os nós precisam existir dentro do workspace autorizado
  const matchingNodes = await db
    .select({ id: knowledgeNodes.id })
    .from(knowledgeNodes)
    .where(
      and(
        eq(knowledgeNodes.workspaceId, params.workspaceId),
        inArray(knowledgeNodes.id, [parsed.fromNodeId, parsed.toNodeId]),
      ),
    );

  if (matchingNodes.length !== 2) {
    throw new AppError(404, "NOT_FOUND", "Os nós informados não foram encontrados neste workspace.");
  }

  // Garante isolamento de evidências: chunks precisam pertencer ao mesmo workspace
  if (parsed.evidenceChunkIds.length > 0) {
    const validChunks = await db
      .select({ id: sourceChunks.id })
      .from(sourceChunks)
      .where(
        and(
          eq(sourceChunks.workspaceId, params.workspaceId),
          inArray(sourceChunks.id, parsed.evidenceChunkIds),
        ),
      );
    if (validChunks.length !== new Set(parsed.evidenceChunkIds).size) {
      throw new AppError(
        404,
        "NOT_FOUND",
        "Um ou mais trechos de evidência não pertencem a este workspace.",
      );
    }
  }

  const [existing] = await db
    .select()
    .from(knowledgeEdges)
    .where(
      and(
        eq(knowledgeEdges.workspaceId, params.workspaceId),
        eq(knowledgeEdges.fromNodeId, parsed.fromNodeId),
        eq(knowledgeEdges.toNodeId, parsed.toNodeId),
        eq(knowledgeEdges.relationKind, parsed.relationKind),
      ),
    )
    .limit(1);

  if (existing) {
    throw new AppError(409, "CONFLICT", "Esta relação já existe entre os nós selecionados.");
  }

  const [inserted] = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(knowledgeEdges)
      .values({
        workspaceId: params.workspaceId,
        fromNodeId: parsed.fromNodeId,
        toNodeId: parsed.toNodeId,
        relationKind: parsed.relationKind,
        origin: "manual",
        status: "confirmed",
        evidenceChunkIds: parsed.evidenceChunkIds,
      })
      .returning();

    if (row) {
      await tx.insert(auditLogs).values({
        workspaceId: params.workspaceId,
        actorUserId: params.userId,
        action: "graph.edge_created",
        resourceType: "knowledge_edge",
        resourceId: row.id,
        requestId: params.requestId,
        metadata: {
          relationKind: parsed.relationKind,
          evidenceCount: parsed.evidenceChunkIds.length,
        },
      });
    }

    return [row];
  });

  if (!inserted) {
    throw new AppError(500, "INTERNAL_ERROR", "Não foi possível criar a relação.");
  }

  return {
    id: inserted.id,
    fromNodeId: inserted.fromNodeId,
    toNodeId: inserted.toNodeId,
    relationKind: inserted.relationKind,
    origin: normalizeOrigin(inserted.origin),
    status: inserted.status,
    evidenceIds: inserted.evidenceChunkIds ?? [],
    createdAt: inserted.createdAt.toISOString(),
  };
}

export async function updateWorkspaceGraphEdgeStatus(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    edgeId: string;
    userId: string;
    requestId: string;
    input: UpdateEdgeStatusInput;
  },
): Promise<GraphEdgeDTO> {
  const edgeId = graphEdgeIdSchema.parse(params.edgeId);
  const parsed = updateEdgeStatusSchema.parse(params.input);

  const [updated] = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(knowledgeEdges)
      .set({ status: parsed.status as KnowledgeEdgeStatus })
      .where(
        and(eq(knowledgeEdges.workspaceId, params.workspaceId), eq(knowledgeEdges.id, edgeId)),
      )
      .returning();

    if (!row) {
      throw new AppError(404, "NOT_FOUND", "Relação não encontrada neste workspace.");
    }

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "graph.edge_status_updated",
      resourceType: "knowledge_edge",
      resourceId: row.id,
      requestId: params.requestId,
      metadata: { status: parsed.status },
    });

    return [row];
  });

  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Relação não encontrada neste workspace.");
  }

  return {
    id: updated.id,
    fromNodeId: updated.fromNodeId,
    toNodeId: updated.toNodeId,
    relationKind: updated.relationKind,
    origin: normalizeOrigin(updated.origin),
    status: updated.status,
    evidenceIds: updated.evidenceChunkIds ?? [],
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function deleteWorkspaceGraphEdge(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    edgeId: string;
    userId: string;
    requestId: string;
  },
): Promise<void> {
  const edgeId = graphEdgeIdSchema.parse(params.edgeId);

  await db.transaction(async (tx) => {
    const [deleted] = await tx
      .delete(knowledgeEdges)
      .where(
        and(eq(knowledgeEdges.workspaceId, params.workspaceId), eq(knowledgeEdges.id, edgeId)),
      )
      .returning();

    if (!deleted) {
      throw new AppError(404, "NOT_FOUND", "Relação não encontrada neste workspace.");
    }

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "graph.edge_deleted",
      resourceType: "knowledge_edge",
      resourceId: deleted.id,
      requestId: params.requestId,
      metadata: null,
    });
  });
}

export interface DiscoverGraphRelationsResult {
  createdConcepts: number;
  proposedEdges: number;
  analyzedChunks: number;
}

/**
 * Descoberta lexical determinística (0 chamadas pagas de IA):
 * Extrai conceitos recorrentes dos trechos reais (source_chunks) do workspace e
 * propõe arestas com status "proposed" + evidenceChunkIds verificáveis para revisão humana.
 * Nunca sobrescreve relações já confirmadas ou rejeitadas pelo usuário.
 */
export async function discoverWorkspaceGraphRelations(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    userId: string;
    requestId: string;
  },
): Promise<DiscoverGraphRelationsResult> {
  const activeSources = await db
    .select({
      id: sources.id,
      title: sources.title,
      type: sources.type,
      activeVersionId: sources.activeVersionId,
    })
    .from(sources)
    .where(
      and(
        eq(sources.workspaceId, params.workspaceId),
        eq(sources.status, "ready"),
        isNull(sources.deletedAt),
      ),
    );

  if (activeSources.length === 0) {
    return { createdConcepts: 0, proposedEdges: 0, analyzedChunks: 0 };
  }

  const versionIds = activeSources
    .map((s) => s.activeVersionId)
    .filter((id): id is string => Boolean(id));

  if (versionIds.length === 0) {
    return { createdConcepts: 0, proposedEdges: 0, analyzedChunks: 0 };
  }

  const chunks = await db
    .select({
      chunkId: sourceChunks.id,
      sourceId: sourceChunks.sourceId,
      text: sourceChunks.text,
    })
    .from(sourceChunks)
    .where(
      and(
        eq(sourceChunks.workspaceId, params.workspaceId),
        inArray(sourceChunks.sourceVersionId, versionIds),
      ),
    )
    .orderBy(desc(sourceChunks.createdAt))
    .limit(400);

  const candidates = extractLexicalConceptsFromChunks(chunks, 12);
  if (candidates.length === 0) {
    return { createdConcepts: 0, proposedEdges: 0, analyzedChunks: chunks.length };
  }

  let createdConcepts = 0;
  let proposedEdges = 0;

  await db.transaction(async (tx) => {
    // Garante que cada fonte pronta possui seu knowledge_node
    const sourceNodeBySourceId = new Map<string, string>();
    for (const src of activeSources) {
      const [upserted] = await tx
        .insert(knowledgeNodes)
        .values({
          workspaceId: params.workspaceId,
          kind: "source",
          resourceId: src.id,
          label: src.title,
          clusterKey: src.type,
        })
        .onConflictDoUpdate({
          target: [knowledgeNodes.workspaceId, knowledgeNodes.kind, knowledgeNodes.resourceId],
          set: { label: src.title, updatedAt: new Date() },
        })
        .returning();

      if (upserted) {
        sourceNodeBySourceId.set(src.id, upserted.id);
      }
    }

    for (const candidate of candidates) {
      let [conceptRow] = await tx
        .select()
        .from(concepts)
        .where(
          and(
            eq(concepts.workspaceId, params.workspaceId),
            eq(concepts.normalizedLabel, candidate.normalizedLabel),
          ),
        )
        .limit(1);

      if (!conceptRow) {
        const [insertedConcept] = await tx
          .insert(concepts)
          .values({
            workspaceId: params.workspaceId,
            label: candidate.displayLabel,
            normalizedLabel: candidate.normalizedLabel,
            description: `Termo recorrente identificado em ${candidate.evidenceChunkIds.length} trecho(s) do workspace.`,
            clusterKey: "descoberta",
            provenance: "lexical_discovery",
            createdBy: params.userId,
          })
          .returning();
        conceptRow = insertedConcept;
        if (conceptRow) createdConcepts += 1;
      }

      if (!conceptRow) continue;

      const [conceptNode] = await tx
        .insert(knowledgeNodes)
        .values({
          workspaceId: params.workspaceId,
          kind: "concept",
          resourceId: conceptRow.id,
          label: conceptRow.label,
          clusterKey: conceptRow.clusterKey ?? "descoberta",
        })
        .onConflictDoUpdate({
          target: [knowledgeNodes.workspaceId, knowledgeNodes.kind, knowledgeNodes.resourceId],
          set: { label: conceptRow.label, updatedAt: new Date() },
        })
        .returning();

      if (!conceptNode) continue;

      // Arestas Fonte -> Conceito (propostas com evidências reais)
      for (const srcId of candidate.sourceIds) {
        const sourceNodeId = sourceNodeBySourceId.get(srcId);
        if (!sourceNodeId) continue;

        const inserted = await tx
          .insert(knowledgeEdges)
          .values({
            workspaceId: params.workspaceId,
            fromNodeId: sourceNodeId,
            toNodeId: conceptNode.id,
            relationKind: "mentions",
            origin: "lexical_cooccurrence",
            status: "proposed",
            evidenceChunkIds: candidate.evidenceChunkIds,
          })
          .onConflictDoNothing()
          .returning();

        if (inserted.length > 0) proposedEdges += 1;
      }

      // Se múltiplas fontes compartilham este conceito, propõe relação direta entre fontes (pares ordenados)
      if (candidate.sourceIds.length >= 2) {
        const sortedSrc = [...candidate.sourceIds].sort();
        for (let i = 0; i < Math.min(sortedSrc.length, 4); i += 1) {
          for (let j = i + 1; j < Math.min(sortedSrc.length, 4); j += 1) {
            const nodeA = sourceNodeBySourceId.get(sortedSrc[i]!);
            const nodeB = sourceNodeBySourceId.get(sortedSrc[j]!);
            if (!nodeA || !nodeB) continue;

            const inserted = await tx
              .insert(knowledgeEdges)
              .values({
                workspaceId: params.workspaceId,
                fromNodeId: nodeA,
                toNodeId: nodeB,
                relationKind: "shares_concept",
                origin: "lexical_cooccurrence",
                status: "proposed",
                evidenceChunkIds: candidate.evidenceChunkIds,
              })
              .onConflictDoNothing()
              .returning();

            if (inserted.length > 0) proposedEdges += 1;
          }
        }
      }
    }

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "graph.relations_discovered",
      resourceType: "knowledge_graph",
      resourceId: params.workspaceId,
      requestId: params.requestId,
      metadata: {
        createdConcepts,
        proposedEdges,
        analyzedChunks: chunks.length,
      },
    });
  });

  return {
    createdConcepts,
    proposedEdges,
    analyzedChunks: chunks.length,
  };
}
