import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { sourceVersions, sources } from "@/server/db/schema";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { AppError, createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import { getPrivateBlobStorage } from "@/server/storage/private-blob";
import { SOURCE_LIMITS } from "@/modules/sources/domain/limits";
import { sourceIdSchema } from "@/modules/sources/domain/types";
import { assertUserStorageQuota } from "@/modules/sources/application/sources-service";

interface RouteContext {
  params: Promise<{ workspaceId: string; sourceId: string }>;
}

/**
 * Rota de upload direto autenticado (usada em desenvolvimento local sem BLOB_READ_WRITE_TOKEN
 * ou para arquivos pequenos). Em produção na Vercel, arquivos > 4.5 MB usam client upload direto ao Blob privado.
 */
export async function PUT(request: Request, context: RouteContext) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const { workspaceId, sourceId } = await context.params;
    const db = getDb();
    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requireWrite: true,
      requestId,
    });

    const idCheck = sourceIdSchema.safeParse(sourceId);
    if (!idCheck.success) {
      throw new AppError(400, "BAD_REQUEST", "Identificador de fonte inválido.");
    }

    const [source] = await db
      .select()
      .from(sources)
      .where(
        and(
          eq(sources.workspaceId, workspaceId),
          eq(sources.id, idCheck.data),
          isNull(sources.deletedAt),
        ),
      )
      .limit(1);

    if (!source || !source.activeVersionId) {
      throw new AppError(404, "NOT_FOUND", "Fonte não encontrada.");
    }

    if (source.status !== "pending_upload") {
      throw new AppError(
        409,
        "CONFLICT",
        "Esta fonte não está aguardando envio de arquivo.",
      );
    }

    const [version] = await db
      .select()
      .from(sourceVersions)
      .where(
        and(
          eq(sourceVersions.workspaceId, workspaceId),
          eq(sourceVersions.id, source.activeVersionId),
        ),
      )
      .limit(1);

    if (!version || !version.blobKey) {
      throw new AppError(400, "BAD_REQUEST", "Reserva de upload ausente para esta fonte.");
    }

    const declaredLimit = Math.min(version.sizeBytes, SOURCE_LIMITS.maxFileSizeBytes);
    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const parsedLen = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(parsedLen) && parsedLen > declaredLimit) {
        throw new AppError(
          413,
          "PAYLOAD_TOO_LARGE",
          "Arquivo excede o tamanho reservado para este envio.",
        );
      }
    }

    const buffer = await request.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    if (bytes.byteLength === 0) {
      throw new AppError(400, "BAD_REQUEST", "Corpo do arquivo está vazio.");
    }
    if (bytes.byteLength > declaredLimit) {
      throw new AppError(
        413,
        "PAYLOAD_TOO_LARGE",
        "Arquivo excede o tamanho reservado ou o limite permitido.",
      );
    }

    await assertUserStorageQuota(db, source.createdBy, bytes.byteLength, source.id);

    const storage = getPrivateBlobStorage();
    await storage.putPrivate(version.blobKey, bytes, version.mimeType);

    logServerEvent({
      requestId,
      action: "sources.direct_upload",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { uploaded: true, sizeBytes: bytes.byteLength, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "sources.direct_upload",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
