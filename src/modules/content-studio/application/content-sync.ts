import { createHash } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import type { VertexDatabase } from "@/server/db/client";
import {
  canvases,
  citations,
  concepts,
  documents,
  knowledgeEdges,
  knowledgeNodes,
  notes,
  sourceChunks,
  sources,
  type CitationStatus,
  type ContentTargetKind,
  type KnowledgeNodeKind,
} from "@/server/db/schema";
import { AppError } from "@/server/security/errors";
import type {
  ExtractedCitationRef,
  ExtractedInternalLinkRef,
} from "../domain/prosemirror";

export interface ContentCitationDTO {
  id: string;
  sourceId: string;
  sourceVersionId: string | null;
  chunkId: string | null;
  sourceTitle: string;
  pageStart: number;
  pageEnd: number;
  excerpt: string;
  quoteHash: string;
  status: CitationStatus;
  updatedAt: string;
}

export interface ContentVersionDTO {
  id: string;
  versionNumber: number;
  label: string | null;
  titleSnapshot: string;
  createdAt: string;
}

export interface LinkableChunkOption {
  chunkId: string;
  sourceId: string;
  sourceVersionId: string;
  sourceTitle: string;
  pageStart: number;
  pageEnd: number;
  excerpt: string;
  quoteHash: string;
}

export interface LinkableWorkspaceResourcesDTO {
  sources: Array<{
    id: string;
    title: string;
    type: string;
    status: string;
    chunks: LinkableChunkOption[];
  }>;
  notes: Array<{ id: string; title: string; updatedAt: string }>;
  documents: Array<{ id: string; title: string; updatedAt: string }>;
  concepts: Array<{ id: string; label: string }>;
  canvases: Array<{ id: string; title: string; updatedAt: string }>;
}

type DbExecutor = Pick<VertexDatabase, "select" | "insert" | "update" | "delete">;

/**
 * Sincroniza citações estruturadas de uma Nota ou Documento validando estritamente
 * o isolamento por workspace (anti-IDOR) e preservando status explícito (valid / outdated / source_deleted).
 */
export async function syncCitationsForContent(
  tx: DbExecutor,
  params: {
    workspaceId: string;
    targetKind: ContentTargetKind;
    targetId: string;
    extractedCitations: ExtractedCitationRef[];
  },
): Promise<Array<{ sourceId: string; chunkId: string | null; status: CitationStatus }>> {
  // Limpa citações anteriores deste alvo e regrava o conjunto canônico atual
  await tx
    .delete(citations)
    .where(
      and(
        eq(citations.workspaceId, params.workspaceId),
        eq(citations.targetKind, params.targetKind),
        eq(citations.targetId, params.targetId),
      ),
    );

  if (params.extractedCitations.length === 0) {
    return [];
  }

  const uniqueSourceIds = Array.from(new Set(params.extractedCitations.map((c) => c.sourceId)));
  const sourceRows = await tx
    .select({
      id: sources.id,
      title: sources.title,
      activeVersionId: sources.activeVersionId,
      deletedAt: sources.deletedAt,
    })
    .from(sources)
    .where(and(eq(sources.workspaceId, params.workspaceId), inArray(sources.id, uniqueSourceIds)));

  const sourceMap = new Map(sourceRows.map((s) => [s.id, s]));

  // Bloqueio anti-IDOR: toda fonte citada precisa existir neste workspace (mesmo se soft-deleted)
  for (const sid of uniqueSourceIds) {
    if (!sourceMap.has(sid)) {
      throw new AppError(
        404,
        "NOT_FOUND",
        "Uma ou mais fontes citadas não pertencem a este workspace.",
      );
    }
  }

  const chunkIds = Array.from(
    new Set(
      params.extractedCitations
        .map((c) => c.chunkId)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const chunkMap = new Map<
    string,
    {
      id: string;
      sourceId: string;
      sourceVersionId: string;
      pageStart: number;
      pageEnd: number;
      text: string;
      contentHash: string;
    }
  >();

  if (chunkIds.length > 0) {
    const chunkRows = await tx
      .select({
        id: sourceChunks.id,
        sourceId: sourceChunks.sourceId,
        sourceVersionId: sourceChunks.sourceVersionId,
        pageStart: sourceChunks.pageStart,
        pageEnd: sourceChunks.pageEnd,
        text: sourceChunks.text,
        contentHash: sourceChunks.contentHash,
      })
      .from(sourceChunks)
      .where(and(eq(sourceChunks.workspaceId, params.workspaceId), inArray(sourceChunks.id, chunkIds)));

    for (const row of chunkRows) {
      chunkMap.set(row.id, row);
    }
  }

  const now = new Date();
  const synced: Array<{ sourceId: string; chunkId: string | null; status: CitationStatus }> = [];

  for (const ref of params.extractedCitations) {
    const src = sourceMap.get(ref.sourceId)!;
    const chunk = ref.chunkId ? chunkMap.get(ref.chunkId) : undefined;

    // Anti-IDOR em chunkId: se um chunkId foi enviado mas pertence a outra fonte, rejeita
    if (chunk && chunk.sourceId !== src.id) {
      throw new AppError(400, "BAD_REQUEST", "Trecho citado não corresponde à fonte informada.");
    }

    let status: CitationStatus = "valid";
    if (src.deletedAt) {
      status = "source_deleted";
    } else if (ref.chunkId && !chunk) {
      status = "outdated";
    } else if (chunk && src.activeVersionId && chunk.sourceVersionId !== src.activeVersionId) {
      status = "outdated";
    }

    const excerpt =
      chunk?.text
        ? chunk.text.length > 360
          ? `${chunk.text.slice(0, 357).trimEnd()}...`
          : chunk.text
        : ref.excerpt || "Trecho referenciado";

    const quoteHash =
      chunk?.contentHash ||
      ref.quoteHash ||
      createHash("sha256").update(excerpt).digest("hex").slice(0, 32);

    // Nunca persiste chunkId/sourceVersionId não verificados neste workspace
    const verifiedChunkId = chunk ? chunk.id : null;
    const verifiedVersionId = chunk
      ? chunk.sourceVersionId
      : src.deletedAt
        ? null
        : src.activeVersionId;

    await tx.insert(citations).values({
      workspaceId: params.workspaceId,
      targetKind: params.targetKind,
      targetId: params.targetId,
      sourceId: src.id,
      sourceVersionId: verifiedVersionId,
      chunkId: verifiedChunkId,
      sourceTitleSnapshot: src.deletedAt ? ref.sourceTitle || src.title : src.title,
      pageStart: chunk?.pageStart ?? ref.pageStart,
      pageEnd: chunk?.pageEnd ?? ref.pageEnd,
      excerpt,
      quoteHash,
      status,
      updatedAt: now,
    });

    synced.push({ sourceId: src.id, chunkId: chunk?.id ?? null, status });
  }

  return synced;
}

/**
 * Sincroniza o nó (note/document) e suas arestas reais derivadas de citações e links internos
 * diretamente no Vertex Graph 3D (knowledge_nodes + knowledge_edges), sem apagar arestas manuais.
 */
export async function syncGraphNodeForContent(
  tx: DbExecutor,
  params: {
    workspaceId: string;
    kind: ContentTargetKind;
    resourceId: string;
    title: string;
    syncedCitations: Array<{ sourceId: string; chunkId: string | null; status: CitationStatus }>;
    internalLinks: ExtractedInternalLinkRef[];
  },
): Promise<string> {
  const clusterKey = params.kind === "note" ? "notas" : "documentos";
  const now = new Date();

  const [contentNode] = await tx
    .insert(knowledgeNodes)
    .values({
      workspaceId: params.workspaceId,
      kind: params.kind,
      resourceId: params.resourceId,
      label: params.title,
      clusterKey,
    })
    .onConflictDoUpdate({
      target: [knowledgeNodes.workspaceId, knowledgeNodes.kind, knowledgeNodes.resourceId],
      set: { label: params.title, updatedAt: now },
    })
    .returning();

  if (!contentNode) {
    throw new AppError(500, "INTERNAL_ERROR", "Falha ao sincronizar nó no Vertex Graph.");
  }

  // Reconcilia apenas arestas automáticas originadas do conteúdo (origin = "citation"), preservando vínculos manuais do Graph 3D
  await tx
    .delete(knowledgeEdges)
    .where(
      and(
        eq(knowledgeEdges.workspaceId, params.workspaceId),
        eq(knowledgeEdges.fromNodeId, contentNode.id),
        eq(knowledgeEdges.origin, "citation"),
      ),
    );

  // 1. Arestas de citação -> fontes válidas com evidenceChunkIds reais
  const chunksBySource = new Map<string, string[]>();
  for (const cit of params.syncedCitations) {
    if (cit.status === "source_deleted") continue;
    const arr = chunksBySource.get(cit.sourceId) ?? [];
    if (cit.chunkId && !arr.includes(cit.chunkId)) {
      arr.push(cit.chunkId);
    }
    chunksBySource.set(cit.sourceId, arr);
  }

  if (chunksBySource.size > 0) {
    const targetSourceIds = Array.from(chunksBySource.keys());
    const sourceNodes = await tx
      .select({ id: knowledgeNodes.id, resourceId: knowledgeNodes.resourceId })
      .from(knowledgeNodes)
      .where(
        and(
          eq(knowledgeNodes.workspaceId, params.workspaceId),
          eq(knowledgeNodes.kind, "source"),
          inArray(knowledgeNodes.resourceId, targetSourceIds),
        ),
      );

    for (const srcNode of sourceNodes) {
      if (srcNode.id === contentNode.id) continue;
      const evidenceChunkIds = chunksBySource.get(srcNode.resourceId) ?? [];
      await tx
        .insert(knowledgeEdges)
        .values({
          workspaceId: params.workspaceId,
          fromNodeId: contentNode.id,
          toNodeId: srcNode.id,
          relationKind: "cites",
          origin: "citation",
          status: "confirmed",
          evidenceChunkIds,
        })
        .onConflictDoNothing();
    }
  }

  // 2. Arestas de links internos -> recursos do mesmo workspace
  if (params.internalLinks.length > 0) {
    const targetIds = Array.from(new Set(params.internalLinks.map((l) => l.targetId)));
    const existingNodes = await tx
      .select({
        id: knowledgeNodes.id,
        kind: knowledgeNodes.kind,
        resourceId: knowledgeNodes.resourceId,
      })
      .from(knowledgeNodes)
      .where(
        and(
          eq(knowledgeNodes.workspaceId, params.workspaceId),
          inArray(knowledgeNodes.resourceId, targetIds),
        ),
      );

    const nodeByKey = new Map<string, string>();
    for (const n of existingNodes) {
      nodeByKey.set(`${n.kind}:${n.resourceId}`, n.id);
    }

    for (const link of params.internalLinks) {
      const toNodeId = nodeByKey.get(`${link.targetKind as KnowledgeNodeKind}:${link.targetId}`);
      if (!toNodeId || toNodeId === contentNode.id) continue;
      await tx
        .insert(knowledgeEdges)
        .values({
          workspaceId: params.workspaceId,
          fromNodeId: contentNode.id,
          toNodeId,
          relationKind: "references",
          origin: "citation",
          status: "confirmed",
          evidenceChunkIds: [],
        })
        .onConflictDoNothing();
    }
  }

  return contentNode.id;
}

export async function listCitationsForContent(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    targetKind: ContentTargetKind;
    targetId: string;
  },
): Promise<ContentCitationDTO[]> {
  const rows = await db
    .select()
    .from(citations)
    .where(
      and(
        eq(citations.workspaceId, params.workspaceId),
        eq(citations.targetKind, params.targetKind),
        eq(citations.targetId, params.targetId),
      ),
    )
    .orderBy(asc(citations.createdAt));

  return rows.map((row) => ({
    id: row.id,
    sourceId: row.sourceId,
    sourceVersionId: row.sourceVersionId,
    chunkId: row.chunkId,
    sourceTitle: row.sourceTitleSnapshot,
    pageStart: row.pageStart,
    pageEnd: row.pageEnd,
    excerpt: row.excerpt,
    quoteHash: row.quoteHash,
    status: row.status,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

/**
 * Carrega recursos reais do workspace (Fontes + trechos citáveis, Notas, Documentos, Conceitos, Canvases)
 * para seletores de citação, links internos e cards do Vertex Canvas.
 */
export async function getLinkableWorkspaceResources(
  db: VertexDatabase,
  workspaceId: string,
): Promise<LinkableWorkspaceResourcesDTO> {
  const [sourceRows, noteRows, documentRows, conceptRows, canvasRows] = await Promise.all([
    db
      .select({
        id: sources.id,
        title: sources.title,
        type: sources.type,
        status: sources.status,
        activeVersionId: sources.activeVersionId,
      })
      .from(sources)
      .where(and(eq(sources.workspaceId, workspaceId), isNull(sources.deletedAt)))
      .orderBy(desc(sources.updatedAt))
      .limit(80),
    db
      .select({
        id: notes.id,
        title: notes.title,
        updatedAt: notes.updatedAt,
      })
      .from(notes)
      .where(and(eq(notes.workspaceId, workspaceId), isNull(notes.deletedAt)))
      .orderBy(desc(notes.updatedAt))
      .limit(80),
    db
      .select({
        id: documents.id,
        title: documents.title,
        updatedAt: documents.updatedAt,
      })
      .from(documents)
      .where(and(eq(documents.workspaceId, workspaceId), isNull(documents.deletedAt)))
      .orderBy(desc(documents.updatedAt))
      .limit(80),
    db
      .select({
        id: concepts.id,
        label: concepts.label,
      })
      .from(concepts)
      .where(eq(concepts.workspaceId, workspaceId))
      .orderBy(desc(concepts.updatedAt))
      .limit(80),
    db
      .select({
        id: canvases.id,
        title: canvases.title,
        updatedAt: canvases.updatedAt,
      })
      .from(canvases)
      .where(and(eq(canvases.workspaceId, workspaceId), isNull(canvases.deletedAt)))
      .orderBy(desc(canvases.updatedAt))
      .limit(40),
  ]);

  const activeVersionIds = sourceRows
    .map((s) => s.activeVersionId)
    .filter((id): id is string => Boolean(id));

  const chunksBySourceId = new Map<string, LinkableChunkOption[]>();
  const sourceTitleById = new Map(sourceRows.map((s) => [s.id, s.title]));

  if (activeVersionIds.length > 0) {
    const chunkRows = await db
      .select({
        id: sourceChunks.id,
        sourceId: sourceChunks.sourceId,
        sourceVersionId: sourceChunks.sourceVersionId,
        ordinal: sourceChunks.ordinal,
        pageStart: sourceChunks.pageStart,
        pageEnd: sourceChunks.pageEnd,
        text: sourceChunks.text,
        contentHash: sourceChunks.contentHash,
      })
      .from(sourceChunks)
      .where(
        and(
          eq(sourceChunks.workspaceId, workspaceId),
          inArray(sourceChunks.sourceVersionId, activeVersionIds),
        ),
      )
      .orderBy(asc(sourceChunks.ordinal))
      .limit(300);

    for (const chunk of chunkRows) {
      const existing = chunksBySourceId.get(chunk.sourceId) ?? [];
      if (existing.length >= 12) continue;
      existing.push({
        chunkId: chunk.id,
        sourceId: chunk.sourceId,
        sourceVersionId: chunk.sourceVersionId,
        sourceTitle: sourceTitleById.get(chunk.sourceId) ?? "Fonte",
        pageStart: chunk.pageStart,
        pageEnd: chunk.pageEnd,
        excerpt: chunk.text.length > 260 ? `${chunk.text.slice(0, 257).trimEnd()}...` : chunk.text,
        quoteHash: chunk.contentHash,
      });
      chunksBySourceId.set(chunk.sourceId, existing);
    }
  }

  return {
    sources: sourceRows.map((s) => ({
      id: s.id,
      title: s.title,
      type: s.type,
      status: s.status,
      chunks: chunksBySourceId.get(s.id) ?? [],
    })),
    notes: noteRows.map((n) => ({
      id: n.id,
      title: n.title,
      updatedAt: n.updatedAt.toISOString(),
    })),
    documents: documentRows.map((d) => ({
      id: d.id,
      title: d.title,
      updatedAt: d.updatedAt.toISOString(),
    })),
    concepts: conceptRows,
    canvases: canvasRows.map((c) => ({
      id: c.id,
      title: c.title,
      updatedAt: c.updatedAt.toISOString(),
    })),
  };
}
