import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { sourceVersions, sources } from "@/server/db/schema";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { AppError, createRequestId, toErrorResponse } from "@/server/security/errors";
import { logServerEvent } from "@/server/security/logger";
import { getPrivateBlobStorage } from "@/server/storage/private-blob";
import { sourceIdSchema } from "@/modules/sources/domain/types";

interface RouteContext {
  params: Promise<{ workspaceId: string; sourceId: string }>;
}

/**
 * Entrega privada autenticada de conteúdo binário (PDF/TXT/MD) com suporte a HTTP Range.
 * Nunca usa URL pública nem cache compartilhado.
 */
export async function GET(request: Request, context: RouteContext) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    const user = await requireSession(request.headers);
    const { workspaceId, sourceId } = await context.params;
    const db = getDb();
    await requireWorkspaceAccess(db, { userId: user.id, workspaceId, requestId });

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

    // Nunca entrega binários em quarentena/não verificados, rejeitados ou cancelados
    if (
      source.status === "pending_upload" ||
      source.status === "uploaded_unverified" ||
      source.status === "failed" ||
      source.status === "cancelled"
    ) {
      throw new AppError(
        409,
        "CONFLICT",
        "Esta fonte ainda está em validação de segurança ou indisponível para leitura.",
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

    if (!version) {
      throw new AppError(404, "NOT_FOUND", "Versão da fonte não encontrada.");
    }

    if (!version.blobKey) {
      const textBytes = new TextEncoder().encode(version.rawText ?? "");
      return new NextResponse(Buffer.from(textBytes), {
        status: 200,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "content-length": String(textBytes.byteLength),
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
          "x-request-id": requestId,
        },
      });
    }

    const storage = getPrivateBlobStorage();
    const rangeHeader = request.headers.get("range");

    if (rangeHeader) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
      if (match) {
        const start = Number.parseInt(match[1] ?? "0", 10);
        const head = await storage.headPrivate(version.blobKey);
        if (!head) {
          throw new AppError(404, "NOT_FOUND", "Arquivo privado não encontrado.");
        }
        if (head.sizeBytes === 0 || start >= head.sizeBytes) {
          return new NextResponse(null, {
            status: 416,
            headers: {
              "content-range": `bytes */${head.sizeBytes}`,
              "cache-control": "private, no-store",
              "x-request-id": requestId,
            },
          });
        }
        const end = match[2]
          ? Math.min(Number.parseInt(match[2], 10), head.sizeBytes - 1)
          : Math.min(start + 1024 * 1024 - 1, head.sizeBytes - 1);
        if (end < start) {
          return new NextResponse(null, {
            status: 416,
            headers: {
              "content-range": `bytes */${head.sizeBytes}`,
              "cache-control": "private, no-store",
              "x-request-id": requestId,
            },
          });
        }

        const slice = await storage.getPrivateSlice(version.blobKey, start, end);
        if (!slice) {
          throw new AppError(404, "NOT_FOUND", "Arquivo privado não encontrado.");
        }

        logServerEvent({
          requestId,
          action: "sources.content_range",
          status: 206,
          latencyMs: performance.now() - started,
          workspaceId,
          userId: user.id,
        });

        return new NextResponse(Buffer.from(slice.data), {
          status: 206,
          headers: {
            "content-type": version.mimeType,
            "content-range": `bytes ${start}-${start + slice.data.byteLength - 1}/${slice.totalSize}`,
            "content-length": String(slice.data.byteLength),
            "accept-ranges": "bytes",
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
            "x-request-id": requestId,
          },
        });
      }
    }

    const opened = await storage.getPrivateStream(version.blobKey);
    if (!opened) {
      throw new AppError(404, "NOT_FOUND", "Arquivo privado não encontrado.");
    }

    logServerEvent({
      requestId,
      action: "sources.content",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    const contentLength = opened.sizeBytes ?? (version.sizeBytes > 0 ? version.sizeBytes : undefined);
    return new NextResponse(opened.stream, {
      status: 200,
      headers: {
        "content-type": version.mimeType,
        ...(contentLength !== undefined ? { "content-length": String(contentLength) } : {}),
        ...(storage.mode !== "vercel-blob" ? { "accept-ranges": "bytes" } : {}),
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "x-request-id": requestId,
      },
    });
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "sources.content",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
