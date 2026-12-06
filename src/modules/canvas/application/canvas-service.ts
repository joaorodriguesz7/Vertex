import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { VertexDatabase } from "@/server/db/client";
import {
  auditLogs,
  canvasEdges,
  canvasElements,
  canvases,
  concepts,
  documents,
  knowledgeEdges,
  knowledgeNodes,
  notes,
  sources,
  type CanvasResourceKind,
  type KnowledgeNodeKind,
} from "@/server/db/schema";
import { AppError } from "@/server/security/errors";
import {
  canvasIdSchema,
  createCanvasSchema,
  saveCanvasBatchSchema,
  type CanvasDetailDTO,
  type CanvasEdgeDTO,
  type CanvasElementDTO,
  type CanvasListItemDTO,
  type CreateCanvasInput,
  type SaveCanvasBatchInput,
} from "../domain/types";

function buildResourceHref(
  workspaceId: string,
  kind: CanvasResourceKind | null,
  resourceId: string | null,
): string | null {
  if (!kind || !resourceId) return null;
  if (kind === "source") return `/w/${workspaceId}/sources/${resourceId}`;
  if (kind === "note") return `/w/${workspaceId}/notes?noteId=${resourceId}`;
  if (kind === "document") return `/w/${workspaceId}/documents?documentId=${resourceId}`;
  if (kind === "concept") return `/w/${workspaceId}/graph`;
  return null;
}

export async function listWorkspaceCanvases(
  db: VertexDatabase,
  params: { workspaceId: string },
): Promise<CanvasListItemDTO[]> {
  const [rows, elCounts, edgeCounts] = await Promise.all([
    db
      .select()
      .from(canvases)
      .where(and(eq(canvases.workspaceId, params.workspaceId), isNull(canvases.deletedAt)))
      .orderBy(desc(canvases.updatedAt))
      .limit(100),
    db
      .select({
        canvasId: canvasElements.canvasId,
        total: sql<number>`COUNT(*)::int`,
      })
      .from(canvasElements)
      .where(eq(canvasElements.workspaceId, params.workspaceId))
      .groupBy(canvasElements.canvasId),
    db
      .select({
        canvasId: canvasEdges.canvasId,
        total: sql<number>`COUNT(*)::int`,
      })
      .from(canvasEdges)
      .where(eq(canvasEdges.workspaceId, params.workspaceId))
      .groupBy(canvasEdges.canvasId),
  ]);

  const elMap = new Map(elCounts.map((r) => [r.canvasId, Number(r.total)]));
  const edgeMap = new Map(edgeCounts.map((r) => [r.canvasId, Number(r.total)]));

  return rows.map((row) => ({
    id: row.id,
    workspaceId: row.workspaceId,
    title: row.title,
    description: row.description,
    revision: row.revision,
    elementCount: elMap.get(row.id) ?? 0,
    edgeCount: edgeMap.get(row.id) ?? 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function getWorkspaceCanvasDetail(
  db: VertexDatabase,
  params: { workspaceId: string; canvasId: string },
): Promise<CanvasDetailDTO> {
  const safeId = canvasIdSchema.parse(params.canvasId);

  const [canvasRow] = await db
    .select()
    .from(canvases)
    .where(
      and(
        eq(canvases.workspaceId, params.workspaceId),
        eq(canvases.id, safeId),
        isNull(canvases.deletedAt),
      ),
    )
    .limit(1);

  if (!canvasRow) {
    throw new AppError(404, "NOT_FOUND", "Canvas não encontrado neste workspace.");
  }

  const [elementRows, edgeRows] = await Promise.all([
    db
      .select()
      .from(canvasElements)
      .where(
        and(
          eq(canvasElements.workspaceId, params.workspaceId),
          eq(canvasElements.canvasId, safeId),
        ),
      )
      .orderBy(asc(canvasElements.zIndex), asc(canvasElements.createdAt)),
    db
      .select()
      .from(canvasEdges)
      .where(
        and(eq(canvasEdges.workspaceId, params.workspaceId), eq(canvasEdges.canvasId, safeId)),
      )
      .orderBy(asc(canvasEdges.createdAt)),
  ]);

  // Resolve títulos e estado vivo (ativo vs. removido) dos recursos referenciados
  const sourceIds = elementRows
    .filter((e) => e.type === "resource_card" && e.resourceKind === "source" && e.resourceId)
    .map((e) => e.resourceId!);
  const noteIds = elementRows
    .filter((e) => e.type === "resource_card" && e.resourceKind === "note" && e.resourceId)
    .map((e) => e.resourceId!);
  const docIds = elementRows
    .filter((e) => e.type === "resource_card" && e.resourceKind === "document" && e.resourceId)
    .map((e) => e.resourceId!);
  const conceptIds = elementRows
    .filter((e) => e.type === "resource_card" && e.resourceKind === "concept" && e.resourceId)
    .map((e) => e.resourceId!);

  const [srcRows, noteRows, docRows, conceptRows] = await Promise.all([
    sourceIds.length > 0
      ? db
          .select({ id: sources.id, title: sources.title, deletedAt: sources.deletedAt })
          .from(sources)
          .where(and(eq(sources.workspaceId, params.workspaceId), inArray(sources.id, sourceIds)))
      : Promise.resolve([]),
    noteIds.length > 0
      ? db
          .select({ id: notes.id, title: notes.title, deletedAt: notes.deletedAt })
          .from(notes)
          .where(and(eq(notes.workspaceId, params.workspaceId), inArray(notes.id, noteIds)))
      : Promise.resolve([]),
    docIds.length > 0
      ? db
          .select({ id: documents.id, title: documents.title, deletedAt: documents.deletedAt })
          .from(documents)
          .where(and(eq(documents.workspaceId, params.workspaceId), inArray(documents.id, docIds)))
      : Promise.resolve([]),
    conceptIds.length > 0
      ? db
          .select({ id: concepts.id, label: concepts.label })
          .from(concepts)
          .where(and(eq(concepts.workspaceId, params.workspaceId), inArray(concepts.id, conceptIds)))
      : Promise.resolve([]),
  ]);

  const srcMap = new Map(srcRows.map((s) => [s.id, s]));
  const noteMap = new Map(noteRows.map((n) => [n.id, n]));
  const docMap = new Map(docRows.map((d) => [d.id, d]));
  const conceptMap = new Map(conceptRows.map((c) => [c.id, c]));

  const elements: CanvasElementDTO[] = elementRows.map((el) => {
    let label = el.label;
    let resourceDeleted = false;

    if (el.type === "resource_card" && el.resourceKind && el.resourceId) {
      if (el.resourceKind === "source") {
        const s = srcMap.get(el.resourceId);
        if (!s || s.deletedAt) resourceDeleted = true;
        else label = s.title;
      } else if (el.resourceKind === "note") {
        const n = noteMap.get(el.resourceId);
        if (!n || n.deletedAt) resourceDeleted = true;
        else label = n.title;
      } else if (el.resourceKind === "document") {
        const d = docMap.get(el.resourceId);
        if (!d || d.deletedAt) resourceDeleted = true;
        else label = d.title;
      } else if (el.resourceKind === "concept") {
        const c = conceptMap.get(el.resourceId);
        if (!c) resourceDeleted = true;
        else label = c.label;
      }
    }

    return {
      elementKey: el.elementKey,
      type: el.type,
      resourceKind: el.resourceKind,
      resourceId: el.resourceId,
      resourceDeleted,
      resourceHref: resourceDeleted
        ? null
        : buildResourceHref(params.workspaceId, el.resourceKind, el.resourceId),
      parentElementKey: el.parentElementKey,
      label,
      body: el.body,
      positionX: el.positionX,
      positionY: el.positionY,
      width: el.width,
      height: el.height,
      zIndex: el.zIndex,
      styleJson: el.styleJson ?? null,
    };
  });

  const edges: CanvasEdgeDTO[] = edgeRows.map((ed) => ({
    edgeKey: ed.edgeKey,
    sourceElementKey: ed.sourceElementKey,
    targetElementKey: ed.targetElementKey,
    label: ed.label,
    relationKind: ed.relationKind,
  }));

  return {
    id: canvasRow.id,
    workspaceId: canvasRow.workspaceId,
    title: canvasRow.title,
    description: canvasRow.description,
    viewport: canvasRow.viewportJson ?? { x: 0, y: 0, zoom: 1 },
    revision: canvasRow.revision,
    elements,
    edges,
    createdAt: canvasRow.createdAt.toISOString(),
    updatedAt: canvasRow.updatedAt.toISOString(),
  };
}

export async function createWorkspaceCanvas(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    userId: string;
    requestId: string;
    input: CreateCanvasInput;
  },
): Promise<CanvasDetailDTO> {
  const parsed = createCanvasSchema.parse(params.input);

  const createdId = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(canvases)
      .values({
        workspaceId: params.workspaceId,
        title: parsed.title,
        description: parsed.description?.trim() || null,
        viewportJson: { x: 0, y: 0, zoom: 1 },
        revision: 1,
        createdBy: params.userId,
        updatedBy: params.userId,
      })
      .returning();

    if (!created) {
      throw new AppError(500, "INTERNAL_ERROR", "Falha ao criar canvas.");
    }

    await tx
      .insert(knowledgeNodes)
      .values({
        workspaceId: params.workspaceId,
        kind: "canvas",
        resourceId: created.id,
        label: created.title,
        clusterKey: "canvas",
      })
      .onConflictDoNothing();

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "canvas.created",
      resourceType: "canvas",
      resourceId: created.id,
      requestId: params.requestId,
      metadata: null,
    });

    return created.id;
  });

  return getWorkspaceCanvasDetail(db, { workspaceId: params.workspaceId, canvasId: createdId });
}

export async function saveWorkspaceCanvasBatch(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    canvasId: string;
    userId: string;
    requestId: string;
    input: SaveCanvasBatchInput;
  },
): Promise<CanvasDetailDTO> {
  const safeId = canvasIdSchema.parse(params.canvasId);
  const parsed = saveCanvasBatchSchema.parse(params.input);

  if (Buffer.byteLength(JSON.stringify(parsed), "utf8") > 512 * 1024) {
    throw new AppError(413, "PAYLOAD_TOO_LARGE", "O lote do Canvas excede o limite de 512 KB.");
  }

  // Validação estrutural do lote (chaves únicas, grupos pai existentes sem ciclos e conectores válidos)
  const elementKeySet = new Set<string>();
  const groupKeySet = new Set<string>();
  const parentByKey = new Map<string, string | null>();
  for (const el of parsed.elements) {
    if (elementKeySet.has(el.elementKey)) {
      throw new AppError(400, "BAD_REQUEST", `Elemento duplicado no lote: ${el.elementKey}.`);
    }
    elementKeySet.add(el.elementKey);
    parentByKey.set(el.elementKey, el.parentElementKey ?? null);
    if (el.type === "group") {
      groupKeySet.add(el.elementKey);
    }
  }

  for (const el of parsed.elements) {
    if (el.parentElementKey) {
      if (el.parentElementKey === el.elementKey || !groupKeySet.has(el.parentElementKey)) {
        throw new AppError(
          400,
          "BAD_REQUEST",
          "Agrupamento inválido: o elemento pai precisa ser um grupo existente neste canvas.",
        );
      }
      // Detecta ciclos indiretos (ex.: G1 -> G2 -> G1)
      const visited = new Set<string>([el.elementKey]);
      let curr: string | null = el.parentElementKey;
      while (curr) {
        if (visited.has(curr)) {
          throw new AppError(
            400,
            "BAD_REQUEST",
            "Agrupamento inválido: ciclo detectado na hierarquia de grupos.",
          );
        }
        visited.add(curr);
        curr = parentByKey.get(curr) ?? null;
      }
    }
  }

  const edgeKeySet = new Set<string>();
  for (const ed of parsed.edges) {
    if (edgeKeySet.has(ed.edgeKey)) {
      throw new AppError(400, "BAD_REQUEST", `Conector duplicado no lote: ${ed.edgeKey}.`);
    }
    edgeKeySet.add(ed.edgeKey);
    if (!elementKeySet.has(ed.sourceElementKey) || !elementKeySet.has(ed.targetElementKey)) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Conector referencia elemento inexistente neste canvas.",
      );
    }
  }

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(canvases)
      .where(
        and(
          eq(canvases.workspaceId, params.workspaceId),
          eq(canvases.id, safeId),
          isNull(canvases.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Canvas não encontrado neste workspace.");
    }

    if (existing.revision !== parsed.expectedRevision) {
      throw new AppError(
        409,
        "CONFLICT",
        "Conflito de revisão no Canvas: o quadro foi atualizado em outra sessão.",
        undefined,
        {
          currentRevision: existing.revision,
          updatedAt: existing.updatedAt.toISOString(),
        },
      );
    }

    // Validação anti-IDOR: todo resource_card precisa apontar para recurso pertencente a este workspace
    const byKind: Record<CanvasResourceKind, Set<string>> = {
      source: new Set(),
      note: new Set(),
      document: new Set(),
      concept: new Set(),
    };
    for (const el of parsed.elements) {
      if (el.type === "resource_card" && el.resourceKind && el.resourceId) {
        byKind[el.resourceKind].add(el.resourceId);
      }
    }

    const assertWorkspaceOwned = async (
      kind: CanvasResourceKind,
      ids: string[],
    ): Promise<void> => {
      if (ids.length === 0) return;
      let foundIds: string[] = [];
      if (kind === "source") {
        const rows = await tx
          .select({ id: sources.id })
          .from(sources)
          .where(and(eq(sources.workspaceId, params.workspaceId), inArray(sources.id, ids)));
        foundIds = rows.map((r) => r.id);
      } else if (kind === "note") {
        const rows = await tx
          .select({ id: notes.id })
          .from(notes)
          .where(and(eq(notes.workspaceId, params.workspaceId), inArray(notes.id, ids)));
        foundIds = rows.map((r) => r.id);
      } else if (kind === "document") {
        const rows = await tx
          .select({ id: documents.id })
          .from(documents)
          .where(and(eq(documents.workspaceId, params.workspaceId), inArray(documents.id, ids)));
        foundIds = rows.map((r) => r.id);
      } else if (kind === "concept") {
        const rows = await tx
          .select({ id: concepts.id })
          .from(concepts)
          .where(and(eq(concepts.workspaceId, params.workspaceId), inArray(concepts.id, ids)));
        foundIds = rows.map((r) => r.id);
      }

      if (foundIds.length !== ids.length) {
        throw new AppError(
          404,
          "NOT_FOUND",
          "Um ou mais recursos adicionados ao Canvas não pertencem a este workspace.",
        );
      }
    };

    await assertWorkspaceOwned("source", Array.from(byKind.source));
    await assertWorkspaceOwned("note", Array.from(byKind.note));
    await assertWorkspaceOwned("document", Array.from(byKind.document));
    await assertWorkspaceOwned("concept", Array.from(byKind.concept));

    const nextTitle = parsed.title ?? existing.title;
    const nextDescription =
      parsed.description !== undefined ? parsed.description?.trim() || null : existing.description;
    const now = new Date();

    const updatedRows = await tx
      .update(canvases)
      .set({
        title: nextTitle,
        description: nextDescription,
        viewportJson: parsed.viewport,
        revision: existing.revision + 1,
        updatedBy: params.userId,
        updatedAt: now,
      })
      .where(
        and(
          eq(canvases.workspaceId, params.workspaceId),
          eq(canvases.id, safeId),
          isNull(canvases.deletedAt),
          eq(canvases.revision, parsed.expectedRevision),
        ),
      )
      .returning();

    if (!updatedRows[0]) {
      const [latest] = await tx
        .select({ revision: canvases.revision, updatedAt: canvases.updatedAt })
        .from(canvases)
        .where(and(eq(canvases.workspaceId, params.workspaceId), eq(canvases.id, safeId)))
        .limit(1);

      throw new AppError(
        409,
        "CONFLICT",
        "Conflito concorrente ao salvar o Canvas.",
        undefined,
        {
          currentRevision: latest?.revision ?? parsed.expectedRevision + 1,
          updatedAt: latest?.updatedAt.toISOString() ?? now.toISOString(),
        },
      );
    }

    // Persistência em lote atômica dos elementos e conectores
    await tx
      .delete(canvasEdges)
      .where(and(eq(canvasEdges.workspaceId, params.workspaceId), eq(canvasEdges.canvasId, safeId)));
    await tx
      .delete(canvasElements)
      .where(
        and(eq(canvasElements.workspaceId, params.workspaceId), eq(canvasElements.canvasId, safeId)),
      );

    if (parsed.elements.length > 0) {
      await tx.insert(canvasElements).values(
        parsed.elements.map((el) => ({
          workspaceId: params.workspaceId,
          canvasId: safeId,
          elementKey: el.elementKey,
          type: el.type,
          resourceKind: el.type === "resource_card" ? (el.resourceKind ?? null) : null,
          resourceId: el.type === "resource_card" ? (el.resourceId ?? null) : null,
          parentElementKey: el.parentElementKey ?? null,
          label: el.label,
          body: el.body ?? null,
          positionX: el.positionX,
          positionY: el.positionY,
          width: el.width ?? null,
          height: el.height ?? null,
          zIndex: el.zIndex,
          styleJson: el.styleJson ?? null,
          updatedAt: now,
        })),
      );
    }

    if (parsed.edges.length > 0) {
      await tx.insert(canvasEdges).values(
        parsed.edges.map((ed) => ({
          workspaceId: params.workspaceId,
          canvasId: safeId,
          edgeKey: ed.edgeKey,
          sourceElementKey: ed.sourceElementKey,
          targetElementKey: ed.targetElementKey,
          label: ed.label ?? null,
          relationKind: ed.relationKind,
        })),
      );
    }

    // Sincroniza nó do Canvas e conexões reais com o Vertex Graph 3D
    const [canvasNode] = await tx
      .insert(knowledgeNodes)
      .values({
        workspaceId: params.workspaceId,
        kind: "canvas",
        resourceId: safeId,
        label: nextTitle,
        clusterKey: "canvas",
      })
      .onConflictDoUpdate({
        target: [knowledgeNodes.workspaceId, knowledgeNodes.kind, knowledgeNodes.resourceId],
        set: { label: nextTitle, updatedAt: now },
      })
      .returning();

    if (canvasNode) {
      await tx
        .delete(knowledgeEdges)
        .where(
          and(
            eq(knowledgeEdges.workspaceId, params.workspaceId),
            eq(knowledgeEdges.fromNodeId, canvasNode.id),
            eq(knowledgeEdges.origin, "citation"),
          ),
        );

      const allResourceIds = Array.from(
        new Set([
          ...byKind.source,
          ...byKind.note,
          ...byKind.document,
          ...byKind.concept,
        ]),
      );

      if (allResourceIds.length > 0) {
        const resourceNodes = await tx
          .select({
            id: knowledgeNodes.id,
            kind: knowledgeNodes.kind,
            resourceId: knowledgeNodes.resourceId,
          })
          .from(knowledgeNodes)
          .where(
            and(
              eq(knowledgeNodes.workspaceId, params.workspaceId),
              inArray(knowledgeNodes.resourceId, allResourceIds),
            ),
          );

        const nodeIdByResourceKey = new Map<string, string>();
        for (const rn of resourceNodes) {
          nodeIdByResourceKey.set(`${rn.kind}:${rn.resourceId}`, rn.id);
        }

        // Liga Canvas -> cada recurso presente nele
        for (const rn of resourceNodes) {
          if (rn.id === canvasNode.id) continue;
          await tx
            .insert(knowledgeEdges)
            .values({
              workspaceId: params.workspaceId,
              fromNodeId: canvasNode.id,
              toNodeId: rn.id,
              relationKind: "references",
              origin: "citation",
              status: "confirmed",
              evidenceChunkIds: [],
            })
            .onConflictDoNothing();
        }

        // Liga diretamente dois recursos conectados por conector no Canvas
        const elementByKey = new Map(parsed.elements.map((el) => [el.elementKey, el]));
        for (const ed of parsed.edges) {
          const fromEl = elementByKey.get(ed.sourceElementKey);
          const toEl = elementByKey.get(ed.targetElementKey);
          if (
            fromEl?.type === "resource_card" &&
            toEl?.type === "resource_card" &&
            fromEl.resourceKind &&
            fromEl.resourceId &&
            toEl.resourceKind &&
            toEl.resourceId
          ) {
            const fromNodeId = nodeIdByResourceKey.get(
              `${fromEl.resourceKind as KnowledgeNodeKind}:${fromEl.resourceId}`,
            );
            const toNodeId = nodeIdByResourceKey.get(
              `${toEl.resourceKind as KnowledgeNodeKind}:${toEl.resourceId}`,
            );
            if (fromNodeId && toNodeId && fromNodeId !== toNodeId) {
              await tx
                .insert(knowledgeEdges)
                .values({
                  workspaceId: params.workspaceId,
                  fromNodeId,
                  toNodeId,
                  relationKind: "related_to",
                  origin: "manual",
                  status: "confirmed",
                  evidenceChunkIds: [],
                })
                .onConflictDoNothing();
            }
          }
        }
      }
    }
  });

  return getWorkspaceCanvasDetail(db, { workspaceId: params.workspaceId, canvasId: safeId });
}

export async function deleteWorkspaceCanvas(
  db: VertexDatabase,
  params: { workspaceId: string; canvasId: string; userId: string; requestId: string },
): Promise<void> {
  const safeId = canvasIdSchema.parse(params.canvasId);
  const now = new Date();

  await db.transaction(async (tx) => {
    const [deleted] = await tx
      .update(canvases)
      .set({ deletedAt: now, updatedAt: now, updatedBy: params.userId })
      .where(
        and(
          eq(canvases.workspaceId, params.workspaceId),
          eq(canvases.id, safeId),
          isNull(canvases.deletedAt),
        ),
      )
      .returning();

    if (!deleted) {
      throw new AppError(404, "NOT_FOUND", "Canvas não encontrado neste workspace.");
    }

    await tx
      .delete(canvasEdges)
      .where(and(eq(canvasEdges.workspaceId, params.workspaceId), eq(canvasEdges.canvasId, safeId)));
    await tx
      .delete(canvasElements)
      .where(
        and(eq(canvasElements.workspaceId, params.workspaceId), eq(canvasElements.canvasId, safeId)),
      );
    await tx
      .delete(knowledgeNodes)
      .where(
        and(
          eq(knowledgeNodes.workspaceId, params.workspaceId),
          eq(knowledgeNodes.kind, "canvas"),
          eq(knowledgeNodes.resourceId, safeId),
        ),
      );

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: "canvas.deleted",
      resourceType: "canvas",
      resourceId: safeId,
      requestId: params.requestId,
      metadata: null,
    });
  });
}
