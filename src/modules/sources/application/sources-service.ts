import { createHash } from "node:crypto";
import { and, asc, desc, eq, gt, ilike, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { VertexDatabase } from "@/server/db/client";
import {
  aiResponseCache,
  auditLogs,
  chunkEmbeddings,
  citations,
  knowledgeNodes,
  processingJobs,
  sourceChunks,
  sourceVersions,
  sources,
  usageMetrics,
  workspaceAiSettings,
  type JobStage,
  type SourceStatus,
  type SourceType,
} from "@/server/db/schema";
import type { PrivateBlobStorage } from "@/server/storage/private-blob";
import type { EmbeddingProvider } from "@/server/ai/provider";
import { formatUserSafeMessage } from "@/server/security/diagnostics";
import { AppError } from "@/server/security/errors";
import { SOURCE_LIMITS } from "../domain/limits";
import {
  computeSha256,
  inferSourceType,
  sanitizeFilename,
  validateFileMagicAndSafety,
} from "../domain/file-validation";
import { chunkExtractedPages, type ExtractedPage } from "../domain/chunker";
import {
  createPastedSourceSchema,
  reserveUploadSchema,
  sourceIdSchema,
  type SourceChunkDTO,
  type SourceDTO,
  type SourceJobDTO,
} from "../domain/types";
import { extractPdfPages } from "../infrastructure/pdf-extractor";

function buildIdempotencyKey(versionId: string, stage: JobStage): string {
  return createHash("sha256")
    .update(`${versionId}:${stage}:${SOURCE_LIMITS.parserVersion}`)
    .digest("hex");
}

function toJobDTO(row: typeof processingJobs.$inferSelect | undefined): SourceJobDTO | null {
  if (!row) return null;
  return {
    id: row.id,
    stage: row.stage,
    status: row.status,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    progressPct: row.progressPct,
    sanitizedError: row.sanitizedError,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toSourceDTO(
  row: typeof sources.$inferSelect,
  latestJob: typeof processingJobs.$inferSelect | undefined,
): SourceDTO {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    type: row.type,
    title: row.title,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    status: row.status,
    activeVersionId: row.activeVersionId,
    pageCount: row.pageCount,
    sanitizedError: row.sanitizedError,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    latestJob: toJobDTO(latestJob),
  };
}

export async function getRemainingUserStorageQuotaBytes(
  db: VertexDatabase,
  userId: string,
  excludeSourceId?: string,
): Promise<number> {
  const conditions = [eq(sources.createdBy, userId), isNull(sources.deletedAt)];
  if (excludeSourceId) {
    conditions.push(sql`${sources.id} <> ${excludeSourceId}`);
  }

  const result = await db
    .select({
      total: sql<number>`COALESCE(SUM(${sources.sizeBytes}), 0)::bigint`,
    })
    .from(sources)
    .where(and(...conditions));

  const currentBytes = Number(result[0]?.total ?? 0);
  return Math.max(0, SOURCE_LIMITS.maxUserStorageBytes - currentBytes);
}

export async function assertUserStorageQuota(
  db: VertexDatabase,
  userId: string,
  additionalBytes: number,
  excludeSourceId?: string,
): Promise<void> {
  const remainingBytes = await getRemainingUserStorageQuotaBytes(db, userId, excludeSourceId);
  if (additionalBytes > remainingBytes) {
    throw new AppError(
      413,
      "PAYLOAD_TOO_LARGE",
      `Cota de armazenamento do usuário excedida (limite atual: ${Math.round(SOURCE_LIMITS.maxUserStorageBytes / (1024 * 1024))} MB). Exclua fontes antigas para liberar espaço.`,
    );
  }
}

export const PROCESSING_SOURCE_STATUSES: SourceStatus[] = [
  "uploaded_unverified",
  "queued",
  "extracting",
  "chunking",
  "indexing",
];

export async function listWorkspaceSources(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    query?: string;
    type?: SourceType;
    status?: SourceStatus | "processing";
  },
): Promise<SourceDTO[]> {
  const conditions = [eq(sources.workspaceId, params.workspaceId), isNull(sources.deletedAt)];

  if (params.type) {
    conditions.push(eq(sources.type, params.type));
  }
  if (params.status === "processing") {
    conditions.push(inArray(sources.status, PROCESSING_SOURCE_STATUSES));
  } else if (params.status) {
    conditions.push(eq(sources.status, params.status));
  }
  const q = params.query?.trim();
  if (q) {
    const searchCond = or(
      ilike(sources.title, `%${q}%`),
      ilike(sources.originalFilename, `%${q}%`),
    );
    if (searchCond) conditions.push(searchCond);
  }

  const rows = await db
    .select()
    .from(sources)
    .where(and(...conditions))
    .orderBy(desc(sources.updatedAt));

  if (rows.length === 0) return [];

  const sourceIds = rows.map((r) => r.id);
  const jobRows = await db
    .select()
    .from(processingJobs)
    .where(
      and(
        eq(processingJobs.workspaceId, params.workspaceId),
        inArray(processingJobs.sourceId, sourceIds),
      ),
    )
    .orderBy(desc(processingJobs.updatedAt));

  const latestJobBySource = new Map<string, typeof processingJobs.$inferSelect>();
  for (const job of jobRows) {
    if (!latestJobBySource.has(job.sourceId)) {
      latestJobBySource.set(job.sourceId, job);
    }
  }

  return rows.map((row) => toSourceDTO(row, latestJobBySource.get(row.id)));
}

export async function getWorkspaceSourceDetail(
  db: VertexDatabase,
  params: { workspaceId: string; sourceId: string },
): Promise<{ source: SourceDTO; chunks: SourceChunkDTO[] }> {
  const idCheck = sourceIdSchema.safeParse(params.sourceId);
  if (!idCheck.success) {
    throw new AppError(400, "BAD_REQUEST", "Identificador de fonte inválido.");
  }

  const sourceRows = await db
    .select()
    .from(sources)
    .where(
      and(
        eq(sources.workspaceId, params.workspaceId),
        eq(sources.id, idCheck.data),
        isNull(sources.deletedAt),
      ),
    )
    .limit(1);

  const source = sourceRows[0];
  if (!source) {
    throw new AppError(404, "NOT_FOUND", "Fonte não encontrada.");
  }

  const jobRows = await db
    .select()
    .from(processingJobs)
    .where(
      and(
        eq(processingJobs.workspaceId, params.workspaceId),
        eq(processingJobs.sourceId, source.id),
      ),
    )
    .orderBy(desc(processingJobs.updatedAt))
    .limit(1);

  const chunks: SourceChunkDTO[] = source.activeVersionId
    ? (
        await db
          .select()
          .from(sourceChunks)
          .where(
            and(
              eq(sourceChunks.workspaceId, params.workspaceId),
              eq(sourceChunks.sourceVersionId, source.activeVersionId),
            ),
          )
          .orderBy(asc(sourceChunks.ordinal))
      ).map((c) => ({
        id: c.id,
        sourceId: c.sourceId,
        sourceVersionId: c.sourceVersionId,
        ordinal: c.ordinal,
        pageStart: c.pageStart,
        pageEnd: c.pageEnd,
        charStart: c.charStart,
        charEnd: c.charEnd,
        sectionPath: c.sectionPath,
        text: c.text,
        tokenEstimate: c.tokenEstimate,
      }))
    : [];

  return {
    source: toSourceDTO(source, jobRows[0]),
    chunks,
  };
}

export async function createPastedTextSource(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    userId: string;
    input: unknown;
    requestId: string;
  },
): Promise<{ source: SourceDTO; jobId: string }> {
  const parsed = createPastedSourceSchema.parse(params.input);
  const bytes = new TextEncoder().encode(parsed.content);
  validateFileMagicAndSafety("pasted_text", bytes);
  await assertUserStorageQuota(db, params.userId, bytes.byteLength);

  const sha256 = computeSha256(bytes);

  return db.transaction(async (tx) => {
    const [createdSource] = await tx
      .insert(sources)
      .values({
        workspaceId: params.workspaceId,
        type: "pasted_text",
        title: parsed.title,
        originalFilename: null,
        mimeType: "text/plain",
        sizeBytes: bytes.byteLength,
        sha256,
        status: "queued",
        pageCount: 1,
        createdBy: params.userId,
      })
      .returning();

    if (!createdSource) throw new Error("Falha ao criar fonte de texto.");

    const [createdVersion] = await tx
      .insert(sourceVersions)
      .values({
        workspaceId: params.workspaceId,
        sourceId: createdSource.id,
        versionNumber: 1,
        blobKey: null,
        rawText: parsed.content.normalize("NFC"),
        mimeType: "text/plain",
        sizeBytes: bytes.byteLength,
        sha256,
        parserVersion: SOURCE_LIMITS.parserVersion,
        pageCount: 1,
        status: "queued",
      })
      .returning();

    if (!createdVersion) throw new Error("Falha ao criar versão da fonte.");

    const [updatedSource] = await tx
      .update(sources)
      .set({ activeVersionId: createdVersion.id })
      .where(eq(sources.id, createdSource.id))
      .returning();

    const [createdJob] = await tx
      .insert(processingJobs)
      .values({
        workspaceId: params.workspaceId,
        sourceId: createdSource.id,
        sourceVersionId: createdVersion.id,
        stage: "chunk",
        status: "queued",
        attempts: 0,
        maxAttempts: SOURCE_LIMITS.maxJobAttempts,
        idempotencyKey: buildIdempotencyKey(createdVersion.id, "chunk"),
        progressPct: 15,
      })
      .returning();

    if (!createdJob) throw new Error("Falha ao enfileirar job.");

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "source.created_pasted",
      resourceType: "source",
      resourceId: createdSource.id,
      requestId: params.requestId,
      metadata: { sizeBytes: bytes.byteLength },
    });

    return {
      source: toSourceDTO(updatedSource ?? createdSource, createdJob),
      jobId: createdJob.id,
    };
  });
}

export async function reserveFileSourceUpload(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    userId: string;
    input: unknown;
    requestId: string;
  },
): Promise<{
  source: SourceDTO;
  versionId: string;
  blobKey: string;
  allowedContentType: string;
}> {
  const parsed = reserveUploadSchema.parse(params.input);
  const safeFilename = sanitizeFilename(parsed.filename);
  const inferredType = inferSourceType(safeFilename, parsed.mimeType);

  if (!inferredType || inferredType === "pasted_text") {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Formato não suportado na V1. Envie arquivos PDF textual (.pdf), Texto (.txt) ou Markdown (.md).",
    );
  }

  await assertUserStorageQuota(db, params.userId, parsed.sizeBytes);

  // Limita reservas pendentes simultâneas para impedir abuso de tokens de upload sem confirmação
  const [pendingCountRow] = await db
    .select({ count: sql<number>`COUNT(*)::int` })
    .from(sources)
    .where(
      and(
        eq(sources.createdBy, params.userId),
        eq(sources.status, "pending_upload"),
        isNull(sources.deletedAt),
      ),
    );
  if ((pendingCountRow?.count ?? 0) >= 5) {
    throw new AppError(
      429,
      "RATE_LIMITED",
      "Há muitos envios pendentes simultâneos. Aguarde a conclusão ou remova registros interrompidos antes de enviar novos arquivos.",
    );
  }

  const canonicalMime =
    inferredType === "pdf"
      ? "application/pdf"
      : inferredType === "md"
        ? "text/markdown"
        : "text/plain";

  const derivedTitle =
    parsed.title && parsed.title.trim().length >= 2
      ? parsed.title.trim()
      : safeFilename.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 160) || "Nova fonte";

  return db.transaction(async (tx) => {
    const [createdSource] = await tx
      .insert(sources)
      .values({
        workspaceId: params.workspaceId,
        type: inferredType,
        title: derivedTitle,
        originalFilename: safeFilename,
        mimeType: canonicalMime,
        sizeBytes: parsed.sizeBytes,
        status: "pending_upload",
        createdBy: params.userId,
      })
      .returning();

    if (!createdSource) throw new Error("Falha ao reservar fonte.");

    const [createdVersion] = await tx
      .insert(sourceVersions)
      .values({
        workspaceId: params.workspaceId,
        sourceId: createdSource.id,
        versionNumber: 1,
        mimeType: canonicalMime,
        sizeBytes: parsed.sizeBytes,
        parserVersion: SOURCE_LIMITS.parserVersion,
        status: "pending_upload",
      })
      .returning();

    if (!createdVersion) throw new Error("Falha ao reservar versão.");

    const blobKey = `workspaces/${params.workspaceId}/sources/${createdSource.id}/${createdVersion.id}/${safeFilename}`;

    await tx
      .update(sourceVersions)
      .set({ blobKey })
      .where(eq(sourceVersions.id, createdVersion.id));

    const [updatedSource] = await tx
      .update(sources)
      .set({ activeVersionId: createdVersion.id })
      .where(eq(sources.id, createdSource.id))
      .returning();

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "source.upload_reserved",
      resourceType: "source",
      resourceId: createdSource.id,
      requestId: params.requestId,
      metadata: { type: inferredType, declaredSizeBytes: parsed.sizeBytes },
    });

    return {
      source: toSourceDTO(updatedSource ?? createdSource, undefined),
      versionId: createdVersion.id,
      blobKey,
      allowedContentType: canonicalMime,
    };
  });
}

export async function confirmUploadedFileSource(
  db: VertexDatabase,
  storage: PrivateBlobStorage,
  params: {
    workspaceId: string;
    sourceId: string;
    userId: string;
    requestId: string;
  },
): Promise<{ source: SourceDTO; jobId: string }> {
  const idCheck = sourceIdSchema.safeParse(params.sourceId);
  if (!idCheck.success) {
    throw new AppError(400, "BAD_REQUEST", "Identificador de fonte inválido.");
  }

  const [source] = await db
    .select()
    .from(sources)
    .where(
      and(
        eq(sources.workspaceId, params.workspaceId),
        eq(sources.id, idCheck.data),
        isNull(sources.deletedAt),
      ),
    )
    .limit(1);

  if (!source || !source.activeVersionId) {
    throw new AppError(404, "NOT_FOUND", "Fonte não encontrada.");
  }

  // Idempotência segura: só confirma fontes em `pending_upload`; impede regredir fontes já prontas
  if (source.status === "uploaded_unverified" || source.status === "queued") {
    const existingJobs = await db
      .select()
      .from(processingJobs)
      .where(
        and(
          eq(processingJobs.workspaceId, params.workspaceId),
          eq(processingJobs.sourceVersionId, source.activeVersionId),
        ),
      )
      .orderBy(desc(processingJobs.updatedAt))
      .limit(1);
    if (existingJobs[0]) {
      return {
        source: toSourceDTO(source, existingJobs[0]),
        jobId: existingJobs[0].id,
      };
    }
  }

  if (source.status !== "pending_upload") {
    throw new AppError(
      409,
      "CONFLICT",
      "Esta fonte não está aguardando confirmação de upload.",
    );
  }

  const [version] = await db
    .select()
    .from(sourceVersions)
    .where(
      and(
        eq(sourceVersions.workspaceId, params.workspaceId),
        eq(sourceVersions.id, source.activeVersionId),
      ),
    )
    .limit(1);

  if (!version || !version.blobKey) {
    throw new AppError(400, "BAD_REQUEST", "Esta fonte não possui upload binário pendente.");
  }

  const blobMeta = await storage.headPrivate(version.blobKey);
  if (!blobMeta) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Arquivo ainda não encontrado no armazenamento privado. Reenvie o arquivo.",
    );
  }

  if (blobMeta.sizeBytes > SOURCE_LIMITS.maxFileSizeBytes) {
    await storage.deletePrivate(version.blobKey);
    await db
      .update(sourceVersions)
      .set({ sizeBytes: 0, blobKey: null, status: "failed", updatedAt: new Date() })
      .where(eq(sourceVersions.id, version.id));
    await db
      .update(sources)
      .set({
        sizeBytes: 0,
        status: "failed",
        sanitizedError: "O arquivo enviado excede o limite permitido por fonte.",
        updatedAt: new Date(),
      })
      .where(eq(sources.id, source.id));
    throw new AppError(413, "PAYLOAD_TOO_LARGE", "O arquivo enviado excede o limite permitido.");
  }

  try {
    await assertUserStorageQuota(db, source.createdBy, blobMeta.sizeBytes, source.id);
  } catch (quotaErr) {
    await storage.deletePrivate(version.blobKey);
    await db
      .update(sourceVersions)
      .set({ sizeBytes: 0, blobKey: null, status: "failed", updatedAt: new Date() })
      .where(eq(sourceVersions.id, version.id));
    await db
      .update(sources)
      .set({
        sizeBytes: 0,
        status: "failed",
        sanitizedError: "Cota de armazenamento do usuário excedida.",
        updatedAt: new Date(),
      })
      .where(eq(sources.id, source.id));
    throw quotaErr;
  }

  return db.transaction(async (tx) => {
    const now = new Date();
    await tx
      .update(sourceVersions)
      .set({ sizeBytes: blobMeta.sizeBytes, status: "uploaded_unverified", updatedAt: now })
      .where(eq(sourceVersions.id, version.id));

    const [updatedSource] = await tx
      .update(sources)
      .set({ sizeBytes: blobMeta.sizeBytes, status: "uploaded_unverified", updatedAt: now })
      .where(eq(sources.id, source.id))
      .returning();

    const idempotencyKey = buildIdempotencyKey(version.id, "validate");

    // Idempotente: se já existir job para validate desta versão, reaproveita
    const existingJobs = await tx
      .select()
      .from(processingJobs)
      .where(eq(processingJobs.idempotencyKey, idempotencyKey))
      .limit(1);

    let job = existingJobs[0];
    if (!job) {
      const [inserted] = await tx
        .insert(processingJobs)
        .values({
          workspaceId: params.workspaceId,
          sourceId: source.id,
          sourceVersionId: version.id,
          stage: "validate",
          status: "queued",
          attempts: 0,
          maxAttempts: SOURCE_LIMITS.maxJobAttempts,
          idempotencyKey,
          progressPct: 10,
        })
        .returning();
      job = inserted;
    }

    if (!job) throw new Error("Falha ao criar job de validação.");

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "source.upload_confirmed",
      resourceType: "source",
      resourceId: source.id,
      requestId: params.requestId,
      metadata: { realSizeBytes: blobMeta.sizeBytes },
    });

    return {
      source: toSourceDTO(updatedSource ?? source, job),
      jobId: job.id,
    };
  });
}

async function enqueueStageIfMissing(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    sourceId: string;
    sourceVersionId: string;
    stage: JobStage;
    progressPct: number;
  },
): Promise<typeof processingJobs.$inferSelect> {
  const key = buildIdempotencyKey(params.sourceVersionId, params.stage);
  const existing = await db
    .select()
    .from(processingJobs)
    .where(eq(processingJobs.idempotencyKey, key))
    .limit(1);

  if (existing[0]) {
    const [reset] = await db
      .update(processingJobs)
      .set({
        status: "queued",
        leaseUntil: null,
        nextRunAt: new Date(),
        progressPct: params.progressPct,
        updatedAt: new Date(),
      })
      .where(eq(processingJobs.id, existing[0].id))
      .returning();
    return reset ?? existing[0];
  }

  const [created] = await db
    .insert(processingJobs)
    .values({
      workspaceId: params.workspaceId,
      sourceId: params.sourceId,
      sourceVersionId: params.sourceVersionId,
      stage: params.stage,
      status: "queued",
      attempts: 0,
      maxAttempts: SOURCE_LIMITS.maxJobAttempts,
      idempotencyKey: key,
      progressPct: params.progressPct,
    })
    .returning();

  if (!created) throw new Error("Falha ao enfileirar etapa.");
  return created;
}

/**
 * Executa UMA etapa do job persistente com lease/lock seguro contra duplicidade e teto de concorrência.
 * Projetado para invocações serverless curtas e retomáveis (ADR-0002).
 */
export async function runSourceProcessingStep(
  db: VertexDatabase,
  storage: PrivateBlobStorage | null,
  embeddingProvider: EmbeddingProvider | null,
  params: {
    workspaceId: string;
    sourceId: string;
    requestId: string;
  },
): Promise<{
  progressed: boolean;
  finished: boolean;
  source: SourceDTO;
}> {
  const idCheck = sourceIdSchema.safeParse(params.sourceId);
  if (!idCheck.success) {
    throw new AppError(400, "BAD_REQUEST", "Identificador de fonte inválido.");
  }
  const safeSourceId = idCheck.data;

  const now = new Date();
  const leaseUntil = new Date(now.getTime() + SOURCE_LIMITS.jobLeaseDurationMs);

  // 1. Checa limite de concorrência por workspace (jobs rodando com lease ativo)
  const activeRunning = await db
    .select({ count: sql<number>`COUNT(*)::int` })
    .from(processingJobs)
    .where(
      and(
        eq(processingJobs.workspaceId, params.workspaceId),
        eq(processingJobs.status, "running"),
        gt(processingJobs.leaseUntil, now),
      ),
    );

  if ((activeRunning[0]?.count ?? 0) >= SOURCE_LIMITS.maxConcurrentJobsPerWorkspace) {
    const detail = await getWorkspaceSourceDetail(db, {
      workspaceId: params.workspaceId,
      sourceId: safeSourceId,
    });
    return { progressed: false, finished: false, source: detail.source };
  }

  // 2. Aquisição atômica de lease (compare-and-swap via transação)
  const claimedJob = await db.transaction(async (tx) => {
    const candidates = await tx
      .select()
      .from(processingJobs)
      .where(
        and(
          eq(processingJobs.workspaceId, params.workspaceId),
          eq(processingJobs.sourceId, safeSourceId),
          or(
            and(eq(processingJobs.status, "queued"), lte(processingJobs.nextRunAt, now)),
            and(eq(processingJobs.status, "running"), lte(processingJobs.leaseUntil, now)),
          ),
        ),
      )
      .orderBy(asc(processingJobs.createdAt))
      .limit(1);

    const candidate = candidates[0];
    if (!candidate) return null;

    const updatedRows = await tx
      .update(processingJobs)
      .set({
        status: "running",
        leaseUntil,
        attempts: candidate.attempts + 1,
        updatedAt: now,
      })
      .where(
        and(
          eq(processingJobs.id, candidate.id),
          or(
            eq(processingJobs.status, "queued"),
            and(eq(processingJobs.status, "running"), lte(processingJobs.leaseUntil, now)),
          ),
        ),
      )
      .returning();

    return updatedRows[0] ?? null;
  });

  if (!claimedJob) {
    const detail = await getWorkspaceSourceDetail(db, params);
    const terminal: SourceStatus[] = ["ready", "needs_ocr", "failed", "cancelled"];
    return {
      progressed: false,
      finished: terminal.includes(detail.source.status),
      source: detail.source,
    };
  }

  const [source] = await db
    .select()
    .from(sources)
    .where(and(eq(sources.workspaceId, params.workspaceId), eq(sources.id, claimedJob.sourceId)))
    .limit(1);

  const [version] = await db
    .select()
    .from(sourceVersions)
    .where(
      and(
        eq(sourceVersions.workspaceId, params.workspaceId),
        eq(sourceVersions.id, claimedJob.sourceVersionId),
      ),
    )
    .limit(1);

  if (!source || !version || source.deletedAt || source.status === "cancelled") {
    await db
      .update(processingJobs)
      .set({ status: "cancelled", leaseUntil: null, updatedAt: new Date() })
      .where(eq(processingJobs.id, claimedJob.id));
    const detail = await getWorkspaceSourceDetail(db, params);
    return { progressed: true, finished: true, source: detail.source };
  }

  try {
    if (claimedJob.stage === "validate") {
      if (!version.blobKey) {
        throw new AppError(400, "BAD_REQUEST", "Blob ausente para validação.");
      }
      if (!storage) {
        throw new AppError(
          503,
          "SERVICE_UNAVAILABLE",
          formatUserSafeMessage(
            "Armazenamento privado indisponível para validar esta fonte.",
            "BLOB_READ_WRITE_TOKEN ausente",
          ),
        );
      }
      const bytes = await storage.getPrivateBuffer(version.blobKey);
      if (!bytes) {
        throw new AppError(400, "BAD_REQUEST", "Arquivo não encontrado no armazenamento privado.");
      }

      try {
        validateFileMagicAndSafety(source.type, bytes);
      } catch (validationErr) {
        // Arquivo inválido/perigoso em quarentena: excluir imediatamente do blob e liberar cota
        await storage.deletePrivate(version.blobKey);
        await db
          .update(sourceVersions)
          .set({ sizeBytes: 0, blobKey: null, updatedAt: new Date() })
          .where(eq(sourceVersions.id, version.id));
        await db
          .update(sources)
          .set({ sizeBytes: 0, updatedAt: new Date() })
          .where(eq(sources.id, source.id));
        throw validationErr;
      }

      const sha256 = computeSha256(bytes);

      // Detecta duplicado informativo dentro do mesmo workspace (sem vazar entre usuários)
      const dup = await db
        .select({ id: sources.id })
        .from(sources)
        .where(
          and(
            eq(sources.workspaceId, params.workspaceId),
            eq(sources.sha256, sha256),
            isNull(sources.deletedAt),
            sql`${sources.id} <> ${source.id}`,
          ),
        )
        .limit(1);

      await db
        .update(sourceVersions)
        .set({
          sha256,
          sizeBytes: bytes.byteLength,
          status: "extracting",
          metadata: { duplicateOfSourceId: dup[0]?.id ?? null },
          updatedAt: new Date(),
        })
        .where(eq(sourceVersions.id, version.id));

      await db
        .update(sources)
        .set({
          sha256,
          sizeBytes: bytes.byteLength,
          status: "extracting",
          updatedAt: new Date(),
        })
        .where(eq(sources.id, source.id));

      await db
        .update(processingJobs)
        .set({ status: "completed", progressPct: 25, leaseUntil: null, updatedAt: new Date() })
        .where(eq(processingJobs.id, claimedJob.id));

      await enqueueStageIfMissing(db, {
        workspaceId: params.workspaceId,
        sourceId: source.id,
        sourceVersionId: version.id,
        stage: "extract",
        progressPct: 30,
      });

      const detail = await getWorkspaceSourceDetail(db, params);
      return { progressed: true, finished: false, source: detail.source };
    }

    if (claimedJob.stage === "extract") {
      if (!version.blobKey) {
        throw new AppError(400, "BAD_REQUEST", "Blob ausente para extração.");
      }
      if (!storage) {
        throw new AppError(
          503,
          "SERVICE_UNAVAILABLE",
          formatUserSafeMessage(
            "Armazenamento privado indisponível para extrair esta fonte.",
            "BLOB_READ_WRITE_TOKEN ausente",
          ),
        );
      }
      const bytes = await storage.getPrivateBuffer(version.blobKey);
      if (!bytes) {
        throw new AppError(400, "BAD_REQUEST", "Arquivo não encontrado no armazenamento privado.");
      }

      let pages: ExtractedPage[];
      let totalPages = 1;

      if (source.type === "pdf") {
        let pdfResult: Awaited<ReturnType<typeof extractPdfPages>>;
        try {
          pdfResult = await extractPdfPages(bytes);
        } catch (extractErr) {
          // Em rejeição permanente (ex.: PDF corrompido, criptografado ou acima de 200 págs), limpa blob e libera cota do usuário
          if (extractErr instanceof AppError && extractErr.status >= 400 && extractErr.status < 500) {
            await storage.deletePrivate(version.blobKey).catch(() => {});
            await db
              .update(sourceVersions)
              .set({ sizeBytes: 0, blobKey: null, updatedAt: new Date() })
              .where(eq(sourceVersions.id, version.id));
            await db
              .update(sources)
              .set({ sizeBytes: 0, updatedAt: new Date() })
              .where(eq(sources.id, source.id));
          }
          throw extractErr;
        }
        totalPages = pdfResult.totalPages;
        if (pdfResult.status === "needs_ocr") {
          const msg =
            "PDF sem camada de texto detectável (possivelmente escaneado). OCR não está ativo nesta etapa.";
          await db
            .update(sourceVersions)
            .set({ status: "needs_ocr", pageCount: totalPages, sanitizedError: msg, updatedAt: new Date() })
            .where(eq(sourceVersions.id, version.id));
          await db
            .update(sources)
            .set({ status: "needs_ocr", pageCount: totalPages, sanitizedError: msg, updatedAt: new Date() })
            .where(eq(sources.id, source.id));
          await db
            .update(processingJobs)
            .set({
              status: "needs_ocr",
              progressPct: 100,
              sanitizedError: msg,
              leaseUntil: null,
              updatedAt: new Date(),
            })
            .where(eq(processingJobs.id, claimedJob.id));
          const detail = await getWorkspaceSourceDetail(db, params);
          return { progressed: true, finished: true, source: detail.source };
        }
        pages = pdfResult.pages;
      } else {
        const text = new TextDecoder("utf-8").decode(bytes).normalize("NFC");
        pages = [{ pageNumber: 1, text }];
      }

      // Persiste páginas serializadas em rawText (JSON de páginas) para a etapa seguinte ser retomável
      await db
        .update(sourceVersions)
        .set({
          rawText: JSON.stringify(pages),
          pageCount: totalPages,
          status: "chunking",
          updatedAt: new Date(),
        })
        .where(eq(sourceVersions.id, version.id));

      await db
        .update(sources)
        .set({ pageCount: totalPages, status: "chunking", updatedAt: new Date() })
        .where(eq(sources.id, source.id));

      await db
        .update(processingJobs)
        .set({ status: "completed", progressPct: 55, leaseUntil: null, updatedAt: new Date() })
        .where(eq(processingJobs.id, claimedJob.id));

      await enqueueStageIfMissing(db, {
        workspaceId: params.workspaceId,
        sourceId: source.id,
        sourceVersionId: version.id,
        stage: "chunk",
        progressPct: 60,
      });

      const detail = await getWorkspaceSourceDetail(db, params);
      return { progressed: true, finished: false, source: detail.source };
    }

    if (claimedJob.stage === "chunk") {
      if (!version.rawText) {
        throw new AppError(400, "BAD_REQUEST", "Conteúdo extraído ausente para fragmentação.");
      }

      let pages: ExtractedPage[];
      if (source.type === "pasted_text") {
        pages = [{ pageNumber: 1, text: version.rawText }];
      } else {
        try {
          pages = JSON.parse(version.rawText) as ExtractedPage[];
        } catch {
          pages = [{ pageNumber: 1, text: version.rawText }];
        }
      }

      const chunks = chunkExtractedPages(pages);
      if (chunks.length === 0) {
        throw new AppError(400, "BAD_REQUEST", "Nenhum trecho textual útil foi encontrado na fonte.");
      }

      await db.transaction(async (tx) => {
        // Idempotente: limpa chunks anteriores desta versão antes de gravar
        await tx
          .delete(sourceChunks)
          .where(
            and(
              eq(sourceChunks.workspaceId, params.workspaceId),
              eq(sourceChunks.sourceVersionId, version.id),
            ),
          );

        const CHUNK_BATCH_SIZE = 200;
        for (let offset = 0; offset < chunks.length; offset += CHUNK_BATCH_SIZE) {
          const batch = chunks.slice(offset, offset + CHUNK_BATCH_SIZE);
          await tx.insert(sourceChunks).values(
            batch.map((c) => ({
              workspaceId: params.workspaceId,
              sourceId: source.id,
              sourceVersionId: version.id,
              ordinal: c.ordinal,
              pageStart: c.pageStart,
              pageEnd: c.pageEnd,
              charStart: c.charStart,
              charEnd: c.charEnd,
              sectionPath: c.sectionPath,
              text: c.text,
              contentHash: c.contentHash,
              tokenEstimate: c.tokenEstimate,
            })),
          );
        }

        await tx
          .update(sourceVersions)
          .set({ status: "indexing", updatedAt: new Date() })
          .where(eq(sourceVersions.id, version.id));

        await tx
          .update(sources)
          .set({ status: "indexing", updatedAt: new Date() })
          .where(eq(sources.id, source.id));
      });

      await db
        .update(processingJobs)
        .set({ status: "completed", progressPct: 80, leaseUntil: null, updatedAt: new Date() })
        .where(eq(processingJobs.id, claimedJob.id));

      await enqueueStageIfMissing(db, {
        workspaceId: params.workspaceId,
        sourceId: source.id,
        sourceVersionId: version.id,
        stage: "index_fts",
        progressPct: 85,
      });

      const detail = await getWorkspaceSourceDetail(db, params);
      return { progressed: true, finished: false, source: detail.source };
    }

    if (claimedJob.stage === "index_fts") {
      // FTS GIN index no PostgreSQL já é mantido automaticamente ao inserir em source_chunks.
      // Cria/atualiza nó real no knowledge_nodes (base para Fase 3 Graph 3D) e invalida cache IA do workspace.
      await db.transaction(async (tx) => {
        await tx
          .insert(knowledgeNodes)
          .values({
            workspaceId: params.workspaceId,
            kind: "source",
            resourceId: source.id,
            label: source.title,
            clusterKey: source.type,
          })
          .onConflictDoUpdate({
            target: [knowledgeNodes.workspaceId, knowledgeNodes.kind, knowledgeNodes.resourceId],
            set: { label: source.title, updatedAt: new Date() },
          });

        await tx
          .delete(aiResponseCache)
          .where(eq(aiResponseCache.workspaceId, params.workspaceId));

        await tx
          .update(sourceVersions)
          .set({ status: "ready", sanitizedError: null, updatedAt: new Date() })
          .where(eq(sourceVersions.id, version.id));

        await tx
          .update(sources)
          .set({ status: "ready", sanitizedError: null, updatedAt: new Date() })
          .where(eq(sources.id, source.id));
      });

      // Verifica se embeddings externos estão consentidos e disponíveis
      const [aiSettings] = await db
        .select()
        .from(workspaceAiSettings)
        .where(eq(workspaceAiSettings.workspaceId, params.workspaceId))
        .limit(1);

      const shouldEmbed = Boolean(
        aiSettings?.consentGranted && aiSettings?.embeddingsEnabled && embeddingProvider,
      );

      await db
        .update(processingJobs)
        .set({
          status: "completed",
          progressPct: shouldEmbed ? 90 : 100,
          leaseUntil: null,
          updatedAt: new Date(),
        })
        .where(eq(processingJobs.id, claimedJob.id));

      if (shouldEmbed) {
        await enqueueStageIfMissing(db, {
          workspaceId: params.workspaceId,
          sourceId: source.id,
          sourceVersionId: version.id,
          stage: "index_embeddings",
          progressPct: 92,
        });
        const detail = await getWorkspaceSourceDetail(db, params);
        return { progressed: true, finished: false, source: detail.source };
      }

      const detail = await getWorkspaceSourceDetail(db, params);
      return { progressed: true, finished: true, source: detail.source };
    }

    if (claimedJob.stage === "index_embeddings") {
      const checkConsentActive = async (): Promise<boolean> => {
        const [currentAi] = await db
          .select({
            consentGranted: workspaceAiSettings.consentGranted,
            embeddingsEnabled: workspaceAiSettings.embeddingsEnabled,
          })
          .from(workspaceAiSettings)
          .where(eq(workspaceAiSettings.workspaceId, params.workspaceId))
          .limit(1);
        return Boolean(currentAi?.consentGranted && currentAi?.embeddingsEnabled);
      };

      const cancelRevokedJob = async () => {
        await db
          .update(processingJobs)
          .set({
            status: "cancelled",
            leaseUntil: null,
            sanitizedError: "Envio externo de embeddings interrompido por revogação de consentimento.",
            updatedAt: new Date(),
          })
          .where(eq(processingJobs.id, claimedJob.id));
        const detail = await getWorkspaceSourceDetail(db, params);
        return { progressed: true, finished: true, source: detail.source };
      };

      // Revalidação obrigatória de consentimento LGPD antes de qualquer envio externo (H-01)
      if (!(await checkConsentActive())) {
        return cancelRevokedJob();
      }

      if (!embeddingProvider) {
        await db
          .update(processingJobs)
          .set({ status: "completed", progressPct: 100, leaseUntil: null, updatedAt: new Date() })
          .where(eq(processingJobs.id, claimedJob.id));
        const detail = await getWorkspaceSourceDetail(db, params);
        return { progressed: true, finished: true, source: detail.source };
      }

      const chunks = await db
        .select()
        .from(sourceChunks)
        .where(
          and(
            eq(sourceChunks.workspaceId, params.workspaceId),
            eq(sourceChunks.sourceVersionId, version.id),
          ),
        )
        .orderBy(asc(sourceChunks.ordinal));

      const todayBucket = new Date().toISOString().slice(0, 10);
      // Reserva orçamento diário agregado por usuário (todos os workspaces) de forma atômica antes de enviar à API externa
      const reservedBudget = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT id FROM "user" WHERE id = ${source.createdBy} FOR UPDATE`);

        const [usageSum] = await tx
          .select({ total: sql<number>`COALESCE(SUM(${usageMetrics.count}), 0)::int` })
          .from(usageMetrics)
          .where(
            and(
              eq(usageMetrics.userId, source.createdBy),
              eq(usageMetrics.bucketDate, todayBucket),
              eq(usageMetrics.metric, "ai_embedding_chunks"),
            ),
          );

        const usedToday = Number(usageSum?.total ?? 0);
        const remaining = Math.max(0, SOURCE_LIMITS.maxEmbeddingChunksPerWorkspacePerDay - usedToday);
        const toReserve = Math.min(chunks.length, remaining);

        if (toReserve > 0) {
          await tx
            .insert(usageMetrics)
            .values({
              workspaceId: params.workspaceId,
              userId: source.createdBy,
              bucketDate: todayBucket,
              metric: "ai_embedding_chunks",
              count: toReserve,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: [
                usageMetrics.workspaceId,
                usageMetrics.userId,
                usageMetrics.bucketDate,
                usageMetrics.metric,
              ],
              set: {
                count: sql`${usageMetrics.count} + ${toReserve}`,
                updatedAt: new Date(),
              },
            });
        }
        return toReserve;
      });

      const chunksToEmbed = chunks.slice(0, reservedBudget);
      const batchSize = 16;
      for (let i = 0; i < chunksToEmbed.length; i += batchSize) {
        // Revalida consentimento antes de cada lote enviado ao provedor externo
        if (!(await checkConsentActive())) {
          return cancelRevokedJob();
        }
        const batch = chunksToEmbed.slice(i, i + batchSize);
        const vectors = await embeddingProvider.embedBatch(batch.map((c) => c.text));
        for (let j = 0; j < batch.length; j += 1) {
          const chunk = batch[j]!;
          const vec = vectors[j];
          if (!vec || vec.length !== embeddingProvider.dimensions) continue;
          await db
            .insert(chunkEmbeddings)
            .values({
              workspaceId: params.workspaceId,
              chunkId: chunk.id,
              sourceVersionId: version.id,
              provider: embeddingProvider.providerName,
              model: embeddingProvider.modelId,
              modelVersion: embeddingProvider.modelVersion,
              dimension: embeddingProvider.dimensions,
              embedding: vec,
            })
            .onConflictDoNothing();
        }
      }

      await db
        .update(processingJobs)
        .set({ status: "completed", progressPct: 100, leaseUntil: null, updatedAt: new Date() })
        .where(eq(processingJobs.id, claimedJob.id));

      const detail = await getWorkspaceSourceDetail(db, params);
      return { progressed: true, finished: true, source: detail.source };
    }

    const detail = await getWorkspaceSourceDetail(db, params);
    return { progressed: false, finished: true, source: detail.source };
  } catch (err) {
    const isClientRejection = err instanceof AppError && err.status >= 400 && err.status < 500;
    const sanitizedError =
      err instanceof AppError
        ? err.message
        : "Falha temporária durante o processamento da fonte. Tente retomar.";

    const exhausted = isClientRejection || claimedJob.attempts >= claimedJob.maxAttempts;
    const backoffSeconds = Math.min(300, 5 * 2 ** claimedJob.attempts);
    const nextRunAt = new Date(Date.now() + backoffSeconds * 1000);

    await db
      .update(processingJobs)
      .set({
        status: exhausted ? "failed" : "queued",
        leaseUntil: null,
        nextRunAt: exhausted ? new Date() : nextRunAt,
        sanitizedError,
        updatedAt: new Date(),
      })
      .where(eq(processingJobs.id, claimedJob.id));

    if (exhausted) {
      await db
        .update(sourceVersions)
        .set({ status: "failed", sanitizedError, updatedAt: new Date() })
        .where(eq(sourceVersions.id, version.id));
      await db
        .update(sources)
        .set({ status: "failed", sanitizedError, updatedAt: new Date() })
        .where(eq(sources.id, source.id));
    }

    const detail = await getWorkspaceSourceDetail(db, params);
    return { progressed: true, finished: exhausted, source: detail.source };
  }
}

export async function runAllSourceStepsUntilPause(
  db: VertexDatabase,
  storage: PrivateBlobStorage | null,
  embeddingProvider: EmbeddingProvider | null,
  params: { workspaceId: string; sourceId: string; requestId: string; maxSteps?: number },
): Promise<SourceDTO> {
  const maxSteps = params.maxSteps ?? 6;
  let lastResult = await runSourceProcessingStep(db, storage, embeddingProvider, params);
  for (let i = 1; i < maxSteps && !lastResult.finished && lastResult.progressed; i += 1) {
    lastResult = await runSourceProcessingStep(db, storage, embeddingProvider, params);
  }
  return lastResult.source;
}

export async function cancelSourceProcessing(
  db: VertexDatabase,
  params: { workspaceId: string; sourceId: string; userId: string; requestId: string },
): Promise<SourceDTO> {
  const idCheck = sourceIdSchema.safeParse(params.sourceId);
  if (!idCheck.success) {
    throw new AppError(400, "BAD_REQUEST", "Identificador de fonte inválido.");
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(processingJobs)
      .set({ status: "cancelled", leaseUntil: null, updatedAt: now })
      .where(
        and(
          eq(processingJobs.workspaceId, params.workspaceId),
          eq(processingJobs.sourceId, idCheck.data),
          inArray(processingJobs.status, ["queued", "running"]),
        ),
      );

    await tx
      .update(sources)
      .set({ status: "cancelled", updatedAt: now })
      .where(
        and(
          eq(sources.workspaceId, params.workspaceId),
          eq(sources.id, idCheck.data),
          isNull(sources.deletedAt),
        ),
      );

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "source.processing_cancelled",
      resourceType: "source",
      resourceId: idCheck.data,
      requestId: params.requestId,
    });
  });

  const detail = await getWorkspaceSourceDetail(db, params);
  return detail.source;
}

export async function reprocessSource(
  db: VertexDatabase,
  params: { workspaceId: string; sourceId: string; userId: string; requestId: string },
): Promise<SourceDTO> {
  const idCheck = sourceIdSchema.safeParse(params.sourceId);
  if (!idCheck.success) {
    throw new AppError(400, "BAD_REQUEST", "Identificador de fonte inválido.");
  }

  const [source] = await db
    .select()
    .from(sources)
    .where(
      and(
        eq(sources.workspaceId, params.workspaceId),
        eq(sources.id, idCheck.data),
        isNull(sources.deletedAt),
      ),
    )
    .limit(1);

  if (!source || !source.activeVersionId) {
    throw new AppError(404, "NOT_FOUND", "Fonte não encontrada.");
  }

  const firstStage: JobStage = source.type === "pasted_text" ? "chunk" : "validate";

  await db.transaction(async (tx) => {
    await tx
      .delete(processingJobs)
      .where(
        and(
          eq(processingJobs.workspaceId, params.workspaceId),
          eq(processingJobs.sourceVersionId, source.activeVersionId!),
        ),
      );

    await tx
      .update(sources)
      .set({ status: "queued", sanitizedError: null, updatedAt: new Date() })
      .where(eq(sources.id, source.id));

    await tx
      .update(sourceVersions)
      .set({ status: "queued", sanitizedError: null, updatedAt: new Date() })
      .where(eq(sourceVersions.id, source.activeVersionId!));

    await tx.insert(processingJobs).values({
      workspaceId: params.workspaceId,
      sourceId: source.id,
      sourceVersionId: source.activeVersionId!,
      stage: firstStage,
      status: "queued",
      attempts: 0,
      maxAttempts: SOURCE_LIMITS.maxJobAttempts,
      idempotencyKey: buildIdempotencyKey(source.activeVersionId!, firstStage),
      progressPct: 5,
    });

    await tx
      .update(citations)
      .set({ status: "outdated", updatedAt: new Date() })
      .where(
        and(
          eq(citations.workspaceId, params.workspaceId),
          eq(citations.sourceId, source.id),
          eq(citations.status, "valid"),
        ),
      );

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "source.reprocess_requested",
      resourceType: "source",
      resourceId: source.id,
      requestId: params.requestId,
    });
  });

  const detail = await getWorkspaceSourceDetail(db, params);
  return detail.source;
}

export async function deleteWorkspaceSource(
  db: VertexDatabase,
  storage: PrivateBlobStorage | null,
  params: { workspaceId: string; sourceId: string; userId: string; requestId: string },
): Promise<void> {
  const idCheck = sourceIdSchema.safeParse(params.sourceId);
  if (!idCheck.success) {
    throw new AppError(400, "BAD_REQUEST", "Identificador de fonte inválido.");
  }

  const [source] = await db
    .select()
    .from(sources)
    .where(
      and(
        eq(sources.workspaceId, params.workspaceId),
        eq(sources.id, idCheck.data),
        isNull(sources.deletedAt),
      ),
    )
    .limit(1);

  if (!source) {
    throw new AppError(404, "NOT_FOUND", "Fonte não encontrada.");
  }

  const versions = await db
    .select({ blobKey: sourceVersions.blobKey })
    .from(sourceVersions)
    .where(
      and(
        eq(sourceVersions.workspaceId, params.workspaceId),
        eq(sourceVersions.sourceId, source.id),
      ),
    );

  // Limpa blobs privados antes/junto do tombstone (nunca silencia blob órfão se storage indisponível)
  const blobKeys = versions
    .map((v) => v.blobKey)
    .filter((key): key is string => Boolean(key));

  if (blobKeys.length > 0 && !storage) {
    throw new AppError(
      503,
      "SERVICE_UNAVAILABLE",
      formatUserSafeMessage(
        "Não foi possível remover os arquivos privados desta fonte no momento. Tente novamente em instantes.",
        "BLOB_READ_WRITE_TOKEN ausente ao excluir fonte com blob privado",
      ),
    );
  }

  let blobsRemoved = 0;
  for (const blobKey of blobKeys) {
    await storage!.deletePrivate(blobKey);
    blobsRemoved += 1;
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .delete(sourceChunks)
      .where(
        and(eq(sourceChunks.workspaceId, params.workspaceId), eq(sourceChunks.sourceId, source.id)),
      );

    await tx
      .update(sourceVersions)
      .set({ rawText: null, blobKey: null, updatedAt: now })
      .where(
        and(
          eq(sourceVersions.workspaceId, params.workspaceId),
          eq(sourceVersions.sourceId, source.id),
        ),
      );

    await tx
      .delete(processingJobs)
      .where(
        and(
          eq(processingJobs.workspaceId, params.workspaceId),
          eq(processingJobs.sourceId, source.id),
        ),
      );

    await tx
      .update(citations)
      .set({ status: "source_deleted", updatedAt: now })
      .where(
        and(eq(citations.workspaceId, params.workspaceId), eq(citations.sourceId, source.id)),
      );

    await tx
      .delete(knowledgeNodes)
      .where(
        and(
          eq(knowledgeNodes.workspaceId, params.workspaceId),
          eq(knowledgeNodes.kind, "source"),
          eq(knowledgeNodes.resourceId, source.id),
        ),
      );

    await tx
      .delete(aiResponseCache)
      .where(eq(aiResponseCache.workspaceId, params.workspaceId));

    await tx
      .update(sources)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(sources.id, source.id));

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "source.deleted",
      resourceType: "source",
      resourceId: source.id,
      requestId: params.requestId,
      metadata: { blobsRemoved },
    });
  });
}
