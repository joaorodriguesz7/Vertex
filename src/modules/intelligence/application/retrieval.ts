import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { VertexDatabase } from "@/server/db/client";
import {
  chunkEmbeddings,
  sourceChunks,
  sources,
  workspaceAiSettings,
} from "@/server/db/schema";
import type { EmbeddingProvider } from "@/server/ai/provider";
import { AI_LIMITS, fuseWithRRF, type RetrievedChunk } from "../domain/evidence";

export interface HybridRetrievalParams {
  workspaceId: string;
  query: string;
  sourceIds?: string[];
  topK?: number;
}

export interface HybridRetrievalResult {
  chunks: RetrievedChunk[];
  modeUsed: "fts_only" | "hybrid";
  totalCandidates: number;
}

/**
 * Busca híbrida isolada por workspace:
 * - Camada 1: FTS PostgreSQL ('portuguese' + fallback 'simple' + fallback termos) — sempre disponível sem IA.
 * - Camada 2: pgvector (cosine distance <=>) quando consentido + embeddings ativos + provedor disponível.
 * - Fusão: Reciprocal Rank Fusion (RRF).
 */
export async function searchWorkspaceChunks(
  db: VertexDatabase,
  embeddingProvider: EmbeddingProvider | null,
  params: HybridRetrievalParams,
): Promise<HybridRetrievalResult> {
  const cleanQuery = params.query.trim();
  const topK = params.topK ?? AI_LIMITS.defaultTopK;

  if (!cleanQuery) {
    return { chunks: [], modeUsed: "fts_only", totalCandidates: 0 };
  }

  const baseFilters = [
    eq(sourceChunks.workspaceId, params.workspaceId),
    eq(sources.workspaceId, params.workspaceId),
    isNull(sources.deletedAt),
    eq(sources.status, "ready"),
  ];

  if (params.sourceIds && params.sourceIds.length > 0) {
    baseFilters.push(inArray(sources.id, params.sourceIds));
  }

  // 1. Full-Text Search em português + fallback simple
  const rankExpr = sql<number>`
    GREATEST(
      ts_rank_cd(to_tsvector('portuguese', ${sourceChunks.text}), plainto_tsquery('portuguese', ${cleanQuery})),
      ts_rank_cd(to_tsvector('simple', ${sourceChunks.text}), plainto_tsquery('simple', ${cleanQuery})) * 0.85
    )
  `;

  const ftsMatchExpr = sql`(
    to_tsvector('portuguese', ${sourceChunks.text}) @@ plainto_tsquery('portuguese', ${cleanQuery})
    OR to_tsvector('simple', ${sourceChunks.text}) @@ plainto_tsquery('simple', ${cleanQuery})
  )`;

  const ftsRows = await db
    .select({
      chunkId: sourceChunks.id,
      sourceId: sourceChunks.sourceId,
      sourceVersionId: sourceChunks.sourceVersionId,
      sourceTitle: sources.title,
      pageStart: sourceChunks.pageStart,
      pageEnd: sourceChunks.pageEnd,
      sectionPath: sourceChunks.sectionPath,
      text: sourceChunks.text,
      tokenEstimate: sourceChunks.tokenEstimate,
      score: rankExpr,
    })
    .from(sourceChunks)
    .innerJoin(
      sources,
      and(
        eq(sourceChunks.sourceId, sources.id),
        eq(sourceChunks.sourceVersionId, sources.activeVersionId),
      ),
    )
    .where(and(...baseFilters, ftsMatchExpr))
    .orderBy(sql`${rankExpr} DESC`)
    .limit(topK * 2);

  let ftsChunks: RetrievedChunk[] = ftsRows.map((row) => ({
    chunkId: row.chunkId,
    sourceId: row.sourceId,
    sourceVersionId: row.sourceVersionId,
    sourceTitle: row.sourceTitle,
    pageStart: row.pageStart,
    pageEnd: row.pageEnd,
    sectionPath: row.sectionPath,
    text: row.text,
    tokenEstimate: row.tokenEstimate,
    score: Number(row.score ?? 0),
    matchOrigin: "fts",
  }));

  // Fallback substring controlado caso consulta seja muito específica (ex.: sigla ou número de página/termo)
  if (ftsChunks.length === 0) {
    const terms = cleanQuery
      .split(/\s+/)
      .map((t) => t.replace(/[^\p{L}\p{N}-]/gu, ""))
      .filter((t) => t.length >= 3)
      .slice(0, 4);

    if (terms.length > 0) {
      const likeConds = terms.map((term) => sql`${sourceChunks.text} ILIKE ${`%${term}%`}`);
      const anyLike = sql.join(likeConds, sql` OR `);
      const fallbackRows = await db
        .select({
          chunkId: sourceChunks.id,
          sourceId: sourceChunks.sourceId,
          sourceVersionId: sourceChunks.sourceVersionId,
          sourceTitle: sources.title,
          pageStart: sourceChunks.pageStart,
          pageEnd: sourceChunks.pageEnd,
          sectionPath: sourceChunks.sectionPath,
          text: sourceChunks.text,
          tokenEstimate: sourceChunks.tokenEstimate,
        })
        .from(sourceChunks)
        .innerJoin(
          sources,
          and(
            eq(sourceChunks.sourceId, sources.id),
            eq(sourceChunks.sourceVersionId, sources.activeVersionId),
          ),
        )
        .where(and(...baseFilters, sql`(${anyLike})`))
        .limit(topK);

      ftsChunks = fallbackRows.map((row, i) => ({
        ...row,
        score: Number((1 / (i + 2)).toFixed(4)),
        matchOrigin: "fts" as const,
      }));
    }
  }

  // 2. Busca vetorial pgvector (somente se consentido + embeddings habilitados + provedor ativo)
  let vectorChunks: RetrievedChunk[] = [];
  if (embeddingProvider) {
    const [aiSettings] = await db
      .select()
      .from(workspaceAiSettings)
      .where(eq(workspaceAiSettings.workspaceId, params.workspaceId))
      .limit(1);

    if (aiSettings?.consentGranted && aiSettings.embeddingsEnabled) {
      try {
        const queryVector = await embeddingProvider.embedQuery(cleanQuery);
        if (queryVector.length === embeddingProvider.dimensions) {
          const vecLiteral = `[${queryVector.join(",")}]`;
          const distanceExpr = sql<number>`(${chunkEmbeddings.embedding} <=> ${vecLiteral}::vector)`;

          const vectorRows = await db
            .select({
              chunkId: sourceChunks.id,
              sourceId: sourceChunks.sourceId,
              sourceVersionId: sourceChunks.sourceVersionId,
              sourceTitle: sources.title,
              pageStart: sourceChunks.pageStart,
              pageEnd: sourceChunks.pageEnd,
              sectionPath: sourceChunks.sectionPath,
              text: sourceChunks.text,
              tokenEstimate: sourceChunks.tokenEstimate,
              distance: distanceExpr,
            })
            .from(chunkEmbeddings)
            .innerJoin(sourceChunks, eq(chunkEmbeddings.chunkId, sourceChunks.id))
            .innerJoin(
              sources,
              and(
                eq(sourceChunks.sourceId, sources.id),
                eq(sourceChunks.sourceVersionId, sources.activeVersionId),
              ),
            )
            .where(
              and(
                ...baseFilters,
                eq(chunkEmbeddings.workspaceId, params.workspaceId),
                eq(chunkEmbeddings.provider, embeddingProvider.providerName),
                eq(chunkEmbeddings.model, embeddingProvider.modelId),
                eq(chunkEmbeddings.dimension, embeddingProvider.dimensions),
              ),
            )
            .orderBy(sql`${distanceExpr} ASC`)
            .limit(topK * 2);

          vectorChunks = vectorRows
            .filter((r) => Number(r.distance) < 0.85)
            .map((row) => ({
              chunkId: row.chunkId,
              sourceId: row.sourceId,
              sourceVersionId: row.sourceVersionId,
              sourceTitle: row.sourceTitle,
              pageStart: row.pageStart,
              pageEnd: row.pageEnd,
              sectionPath: row.sectionPath,
              text: row.text,
              tokenEstimate: row.tokenEstimate,
              score: Number((1 - Number(row.distance)).toFixed(4)),
              matchOrigin: "vector" as const,
            }));
        }
      } catch {
        // Degrada graciosamente para FTS puro se o endpoint de embedding falhar
        vectorChunks = [];
      }
    }
  }

  const fused = fuseWithRRF(ftsChunks, vectorChunks, { topK });

  return {
    chunks: fused,
    modeUsed: vectorChunks.length > 0 ? "hybrid" : "fts_only",
    totalCandidates: ftsChunks.length + vectorChunks.length,
  };
}
