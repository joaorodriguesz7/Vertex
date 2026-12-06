import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import type { VertexDatabase } from "@/server/db/client";
import {
  auditLogs,
  citations,
  contentVersions,
  knowledgeNodes,
  notes,
} from "@/server/db/schema";
import { AppError } from "@/server/security/errors";
import {
  createDocWithInitialCitation,
  createEmptyTiptapDoc,
  extractCitationsFromDoc,
  extractInternalLinksFromDoc,
  extractPlainText,
  sanitizeTiptapDocument,
  type TiptapDoc,
} from "@/modules/content-studio/domain/prosemirror";
import {
  listCitationsForContent,
  syncCitationsForContent,
  syncGraphNodeForContent,
  type ContentVersionDTO,
} from "@/modules/content-studio/application/content-sync";
import {
  createNoteSchema,
  noteIdSchema,
  updateNoteSchema,
  type CreateNoteInput,
  type NoteDetailDTO,
  type NoteListItemDTO,
  type UpdateNoteInput,
} from "../domain/types";

function sanitizeOrThrow(raw: unknown): TiptapDoc {
  try {
    return sanitizeTiptapDocument(raw);
  } catch (err) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      err instanceof Error ? err.message : "Conteúdo da nota inválido.",
    );
  }
}

function buildExcerpt(plainText: string): string {
  const compact = plainText.replace(/\s+/g, " ").trim();
  if (!compact) return "Nota sem conteúdo ainda.";
  return compact.length > 140 ? `${compact.slice(0, 137).trimEnd()}...` : compact;
}

export async function listWorkspaceNotes(
  db: VertexDatabase,
  params: { workspaceId: string; query?: string },
): Promise<NoteListItemDTO[]> {
  const q = params.query?.trim();
  const baseWhere = and(eq(notes.workspaceId, params.workspaceId), isNull(notes.deletedAt));
  const whereClause =
    q && q.length > 0
      ? and(baseWhere, or(ilike(notes.title, `%${q}%`), ilike(notes.plainText, `%${q}%`)))
      : baseWhere;

  const [rows, citCountRows] = await Promise.all([
    db.select().from(notes).where(whereClause).orderBy(desc(notes.updatedAt)).limit(200),
    db
      .select({
        targetId: citations.targetId,
        total: sql<number>`COUNT(*)::int`,
      })
      .from(citations)
      .where(
        and(eq(citations.workspaceId, params.workspaceId), eq(citations.targetKind, "note")),
      )
      .groupBy(citations.targetId),
  ]);

  const citMap = new Map(citCountRows.map((r) => [r.targetId, Number(r.total)]));

  return rows.map((row) => ({
    id: row.id,
    workspaceId: row.workspaceId,
    title: row.title,
    excerpt: buildExcerpt(row.plainText),
    revision: row.revision,
    citationCount: citMap.get(row.id) ?? 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function listNoteVersions(
  db: VertexDatabase,
  params: { workspaceId: string; noteId: string },
): Promise<ContentVersionDTO[]> {
  const safeId = noteIdSchema.parse(params.noteId);
  const [parent] = await db
    .select({ id: notes.id })
    .from(notes)
    .where(
      and(
        eq(notes.workspaceId, params.workspaceId),
        eq(notes.id, safeId),
        isNull(notes.deletedAt),
      ),
    )
    .limit(1);

  if (!parent) {
    throw new AppError(404, "NOT_FOUND", "Nota não encontrada neste workspace.");
  }

  const rows = await db
    .select({
      id: contentVersions.id,
      versionNumber: contentVersions.versionNumber,
      label: contentVersions.label,
      titleSnapshot: contentVersions.titleSnapshot,
      createdAt: contentVersions.createdAt,
    })
    .from(contentVersions)
    .where(
      and(
        eq(contentVersions.workspaceId, params.workspaceId),
        eq(contentVersions.targetKind, "note"),
        eq(contentVersions.targetId, safeId),
      ),
    )
    .orderBy(desc(contentVersions.versionNumber))
    .limit(50);

  return rows.map((r) => ({
    id: r.id,
    versionNumber: r.versionNumber,
    label: r.label,
    titleSnapshot: r.titleSnapshot,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function getWorkspaceNoteDetail(
  db: VertexDatabase,
  params: { workspaceId: string; noteId: string },
): Promise<NoteDetailDTO> {
  const safeId = noteIdSchema.parse(params.noteId);
  const [row] = await db
    .select()
    .from(notes)
    .where(
      and(
        eq(notes.workspaceId, params.workspaceId),
        eq(notes.id, safeId),
        isNull(notes.deletedAt),
      ),
    )
    .limit(1);

  if (!row) {
    throw new AppError(404, "NOT_FOUND", "Nota não encontrada neste workspace.");
  }

  const [citRows, versionRows] = await Promise.all([
    listCitationsForContent(db, {
      workspaceId: params.workspaceId,
      targetKind: "note",
      targetId: row.id,
    }),
    listNoteVersions(db, { workspaceId: params.workspaceId, noteId: row.id }),
  ]);

  return {
    id: row.id,
    workspaceId: row.workspaceId,
    title: row.title,
    contentJson: sanitizeOrThrow(row.contentJson),
    plainText: row.plainText,
    revision: row.revision,
    citations: citRows,
    versions: versionRows,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function createWorkspaceNote(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    userId: string;
    requestId: string;
    input: CreateNoteInput;
  },
): Promise<NoteDetailDTO> {
  const parsed = createNoteSchema.parse(params.input);

  let doc: TiptapDoc;
  if (parsed.contentJson) {
    doc = sanitizeOrThrow(parsed.contentJson);
  } else if (parsed.initialCitation) {
    doc = createDocWithInitialCitation({
      introText: parsed.initialText,
      citation: {
        sourceId: parsed.initialCitation.sourceId,
        sourceVersionId: parsed.initialCitation.sourceVersionId ?? null,
        chunkId: parsed.initialCitation.chunkId ?? null,
        sourceTitle: parsed.initialCitation.sourceTitle,
        pageStart: parsed.initialCitation.pageStart,
        pageEnd: parsed.initialCitation.pageEnd ?? parsed.initialCitation.pageStart,
        excerpt: parsed.initialCitation.excerpt,
        quoteHash: parsed.initialCitation.quoteHash,
      },
    });
  } else {
    doc = createEmptyTiptapDoc(parsed.initialText);
  }

  const plainText = extractPlainText(doc);
  const extractedCitations = extractCitationsFromDoc(doc);
  const internalLinks = extractInternalLinksFromDoc(doc);

  const createdId = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(notes)
      .values({
        workspaceId: params.workspaceId,
        title: parsed.title,
        contentJson: doc as unknown as Record<string, unknown>,
        plainText,
        revision: 1,
        createdBy: params.userId,
        updatedBy: params.userId,
      })
      .returning();

    if (!created) {
      throw new AppError(500, "INTERNAL_ERROR", "Falha ao criar nota.");
    }

    const syncedCitations = await syncCitationsForContent(tx, {
      workspaceId: params.workspaceId,
      targetKind: "note",
      targetId: created.id,
      extractedCitations,
    });

    await syncGraphNodeForContent(tx, {
      workspaceId: params.workspaceId,
      kind: "note",
      resourceId: created.id,
      title: created.title,
      syncedCitations,
      internalLinks,
    });

    await tx.insert(contentVersions).values({
      workspaceId: params.workspaceId,
      targetKind: "note",
      targetId: created.id,
      versionNumber: 1,
      label: "Versão inicial",
      titleSnapshot: created.title,
      contentJsonSnapshot: doc as unknown as Record<string, unknown>,
      createdBy: params.userId,
    });

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "note.created",
      resourceType: "note",
      resourceId: created.id,
      requestId: params.requestId,
      metadata: {
        citationCount: syncedCitations.length,
        internalLinkCount: internalLinks.length,
      },
    });

    return created.id;
  });

  return getWorkspaceNoteDetail(db, { workspaceId: params.workspaceId, noteId: createdId });
}

export async function updateWorkspaceNote(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    noteId: string;
    userId: string;
    requestId: string;
    input: UpdateNoteInput;
  },
): Promise<NoteDetailDTO> {
  const safeId = noteIdSchema.parse(params.noteId);
  const parsed = updateNoteSchema.parse(params.input);

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(notes)
      .where(
        and(
          eq(notes.workspaceId, params.workspaceId),
          eq(notes.id, safeId),
          isNull(notes.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Nota não encontrada neste workspace.");
    }

    if (existing.revision !== parsed.expectedRevision) {
      throw new AppError(
        409,
        "CONFLICT",
        "Conflito de revisão detectado: esta nota foi alterada em outra aba ou sessão. Recarregue ou escolha como resolver antes de salvar.",
        undefined,
        {
          currentRevision: existing.revision,
          updatedAt: existing.updatedAt.toISOString(),
        },
      );
    }

    const nextTitle = parsed.title ?? existing.title;
    const nextDoc =
      parsed.contentJson !== undefined
        ? sanitizeOrThrow(parsed.contentJson)
        : sanitizeOrThrow(existing.contentJson);
    const nextPlainText = extractPlainText(nextDoc);
    const extractedCitations = extractCitationsFromDoc(nextDoc);
    const internalLinks = extractInternalLinksFromDoc(nextDoc);

    const now = new Date();
    const updatedRows = await tx
      .update(notes)
      .set({
        title: nextTitle,
        contentJson: nextDoc as unknown as Record<string, unknown>,
        plainText: nextPlainText,
        revision: existing.revision + 1,
        updatedBy: params.userId,
        updatedAt: now,
      })
      .where(
        and(
          eq(notes.workspaceId, params.workspaceId),
          eq(notes.id, safeId),
          isNull(notes.deletedAt),
          eq(notes.revision, parsed.expectedRevision),
        ),
      )
      .returning();

    if (!updatedRows[0]) {
      const [latest] = await tx
        .select({ revision: notes.revision, updatedAt: notes.updatedAt })
        .from(notes)
        .where(and(eq(notes.workspaceId, params.workspaceId), eq(notes.id, safeId)))
        .limit(1);

      throw new AppError(
        409,
        "CONFLICT",
        "Conflito de revisão detectado durante o salvamento concorrente.",
        undefined,
        {
          currentRevision: latest?.revision ?? parsed.expectedRevision + 1,
          updatedAt: latest?.updatedAt.toISOString() ?? now.toISOString(),
        },
      );
    }

    const syncedCitations = await syncCitationsForContent(tx, {
      workspaceId: params.workspaceId,
      targetKind: "note",
      targetId: safeId,
      extractedCitations,
    });

    await syncGraphNodeForContent(tx, {
      workspaceId: params.workspaceId,
      kind: "note",
      resourceId: safeId,
      title: nextTitle,
      syncedCitations,
      internalLinks,
    });
  });

  return getWorkspaceNoteDetail(db, { workspaceId: params.workspaceId, noteId: safeId });
}

export async function createNoteCheckpoint(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    noteId: string;
    userId: string;
    requestId: string;
    label?: string;
  },
): Promise<ContentVersionDTO> {
  const safeId = noteIdSchema.parse(params.noteId);

  return db.transaction(async (tx) => {
    const [note] = await tx
      .select()
      .from(notes)
      .where(
        and(
          eq(notes.workspaceId, params.workspaceId),
          eq(notes.id, safeId),
          isNull(notes.deletedAt),
        ),
      )
      .limit(1);

    if (!note) {
      throw new AppError(404, "NOT_FOUND", "Nota não encontrada neste workspace.");
    }

    const [maxVer] = await tx
      .select({ max: sql<number>`COALESCE(MAX(${contentVersions.versionNumber}), 0)::int` })
      .from(contentVersions)
      .where(
        and(
          eq(contentVersions.workspaceId, params.workspaceId),
          eq(contentVersions.targetKind, "note"),
          eq(contentVersions.targetId, safeId),
        ),
      );

    const nextVersion = Number(maxVer?.max ?? 0) + 1;
    const [inserted] = await tx
      .insert(contentVersions)
      .values({
        workspaceId: params.workspaceId,
        targetKind: "note",
        targetId: safeId,
        versionNumber: nextVersion,
        label: params.label?.trim() || `Checkpoint v${nextVersion}`,
        titleSnapshot: note.title,
        contentJsonSnapshot: note.contentJson,
        createdBy: params.userId,
      })
      .returning();

    if (!inserted) {
      throw new AppError(500, "INTERNAL_ERROR", "Falha ao criar checkpoint da nota.");
    }

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "note.checkpoint_created",
      resourceType: "note",
      resourceId: safeId,
      requestId: params.requestId,
      metadata: { versionNumber: nextVersion },
    });

    return {
      id: inserted.id,
      versionNumber: inserted.versionNumber,
      label: inserted.label,
      titleSnapshot: inserted.titleSnapshot,
      createdAt: inserted.createdAt.toISOString(),
    };
  });
}

export async function restoreNoteVersion(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    noteId: string;
    versionId: string;
    expectedRevision: number;
    userId: string;
    requestId: string;
  },
): Promise<NoteDetailDTO> {
  const safeId = noteIdSchema.parse(params.noteId);

  await db.transaction(async (tx) => {
    const [note] = await tx
      .select()
      .from(notes)
      .where(
        and(
          eq(notes.workspaceId, params.workspaceId),
          eq(notes.id, safeId),
          isNull(notes.deletedAt),
        ),
      )
      .limit(1);

    if (!note) {
      throw new AppError(404, "NOT_FOUND", "Nota não encontrada neste workspace.");
    }

    if (note.revision !== params.expectedRevision) {
      throw new AppError(
        409,
        "CONFLICT",
        "A nota foi modificada antes da restauração. Recarregue a revisão atual.",
        undefined,
        {
          currentRevision: note.revision,
          updatedAt: note.updatedAt.toISOString(),
        },
      );
    }

    const [version] = await tx
      .select()
      .from(contentVersions)
      .where(
        and(
          eq(contentVersions.workspaceId, params.workspaceId),
          eq(contentVersions.targetKind, "note"),
          eq(contentVersions.targetId, safeId),
          eq(contentVersions.id, params.versionId),
        ),
      )
      .limit(1);

    if (!version) {
      throw new AppError(404, "NOT_FOUND", "Versão solicitada não encontrada.");
    }

    // Salva checkpoint de segurança do estado anterior à restauração
    const [maxVer] = await tx
      .select({ max: sql<number>`COALESCE(MAX(${contentVersions.versionNumber}), 0)::int` })
      .from(contentVersions)
      .where(
        and(
          eq(contentVersions.workspaceId, params.workspaceId),
          eq(contentVersions.targetKind, "note"),
          eq(contentVersions.targetId, safeId),
        ),
      );
    const nextVersion = Number(maxVer?.max ?? 0) + 1;

    await tx.insert(contentVersions).values({
      workspaceId: params.workspaceId,
      targetKind: "note",
      targetId: safeId,
      versionNumber: nextVersion,
      label: `Backup antes de restaurar v${version.versionNumber}`,
      titleSnapshot: note.title,
      contentJsonSnapshot: note.contentJson,
      createdBy: params.userId,
    });

    const restoredDoc = sanitizeOrThrow(version.contentJsonSnapshot);
    const restoredPlainText = extractPlainText(restoredDoc);
    const extractedCitations = extractCitationsFromDoc(restoredDoc);
    const internalLinks = extractInternalLinksFromDoc(restoredDoc);

    const now = new Date();
    const updated = await tx
      .update(notes)
      .set({
        title: version.titleSnapshot,
        contentJson: restoredDoc as unknown as Record<string, unknown>,
        plainText: restoredPlainText,
        revision: note.revision + 1,
        updatedBy: params.userId,
        updatedAt: now,
      })
      .where(
        and(
          eq(notes.workspaceId, params.workspaceId),
          eq(notes.id, safeId),
          isNull(notes.deletedAt),
          eq(notes.revision, params.expectedRevision),
        ),
      )
      .returning();

    if (!updated[0]) {
      const [latest] = await tx
        .select({ revision: notes.revision, updatedAt: notes.updatedAt })
        .from(notes)
        .where(and(eq(notes.workspaceId, params.workspaceId), eq(notes.id, safeId)))
        .limit(1);

      throw new AppError(
        409,
        "CONFLICT",
        "Conflito de revisão ao restaurar versão.",
        undefined,
        {
          currentRevision: latest?.revision ?? params.expectedRevision + 1,
          updatedAt: latest?.updatedAt.toISOString() ?? now.toISOString(),
        },
      );
    }

    const syncedCitations = await syncCitationsForContent(tx, {
      workspaceId: params.workspaceId,
      targetKind: "note",
      targetId: safeId,
      extractedCitations,
    });

    await syncGraphNodeForContent(tx, {
      workspaceId: params.workspaceId,
      kind: "note",
      resourceId: safeId,
      title: version.titleSnapshot,
      syncedCitations,
      internalLinks,
    });

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "note.version_restored",
      resourceType: "note",
      resourceId: safeId,
      requestId: params.requestId,
      metadata: { restoredVersionNumber: version.versionNumber },
    });
  });

  return getWorkspaceNoteDetail(db, { workspaceId: params.workspaceId, noteId: safeId });
}

export async function deleteWorkspaceNote(
  db: VertexDatabase,
  params: { workspaceId: string; noteId: string; userId: string; requestId: string },
): Promise<void> {
  const safeId = noteIdSchema.parse(params.noteId);
  const now = new Date();

  await db.transaction(async (tx) => {
    const [deleted] = await tx
      .update(notes)
      .set({ deletedAt: now, updatedAt: now, updatedBy: params.userId })
      .where(
        and(
          eq(notes.workspaceId, params.workspaceId),
          eq(notes.id, safeId),
          isNull(notes.deletedAt),
        ),
      )
      .returning();

    if (!deleted) {
      throw new AppError(404, "NOT_FOUND", "Nota não encontrada neste workspace.");
    }

    await tx
      .delete(contentVersions)
      .where(
        and(
          eq(contentVersions.workspaceId, params.workspaceId),
          eq(contentVersions.targetKind, "note"),
          eq(contentVersions.targetId, safeId),
        ),
      );

    await tx
      .delete(citations)
      .where(
        and(
          eq(citations.workspaceId, params.workspaceId),
          eq(citations.targetKind, "note"),
          eq(citations.targetId, safeId),
        ),
      );

    await tx
      .delete(knowledgeNodes)
      .where(
        and(
          eq(knowledgeNodes.workspaceId, params.workspaceId),
          eq(knowledgeNodes.kind, "note"),
          eq(knowledgeNodes.resourceId, safeId),
        ),
      );

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "note.deleted",
      resourceType: "note",
      resourceId: safeId,
      requestId: params.requestId,
      metadata: null,
    });
  });
}
