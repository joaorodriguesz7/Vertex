import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { sources, sourceVersions } from "@/server/db/schema";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { AppError, createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import { formatUserSafeMessage } from "@/server/security/diagnostics";
import {
  hasVercelBlobOidcStore,
  hasVercelBlobReadWriteToken,
  isPrivateFileUploadAvailable,
} from "@/server/storage/private-blob";
import { ALLOWED_SOURCE_MIME_TYPES, SOURCE_LIMITS } from "@/modules/sources/domain/limits";
import {
  getRemainingUserStorageQuotaBytes,
  reserveFileSourceUpload,
} from "@/modules/sources/application/sources-service";

interface RouteContext {
  params: Promise<{ workspaceId: string }>;
}

function isVercelHandleUploadPayload(body: unknown): body is HandleUploadBody {
  if (!body || typeof body !== "object") return false;
  const candidate = body as { type?: unknown };
  return (
    candidate.type === "blob.generate-client-token" ||
    candidate.type === "blob.upload-completed"
  );
}

export async function POST(request: Request, context: RouteContext) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    const { workspaceId } = await context.params;
    const body: unknown = await request.json().catch(() => null);

    // Fluxo 1: Protocolo @vercel/blob/client (upload direto privado > 4.5MB até 25MB)
    if (isVercelHandleUploadPayload(body)) {
      if (!hasVercelBlobReadWriteToken()) {
        throw new AppError(
          503,
          "SERVICE_UNAVAILABLE",
          formatUserSafeMessage(
            "O armazenamento privado de arquivos está temporariamente indisponível.",
            "BLOB_READ_WRITE_TOKEN não configurada",
          ),
        );
      }

      if (body.type === "blob.generate-client-token") {
        assertSameOrigin(request);
      }

      const jsonResponse = await handleUpload({
        body,
        request,
        onBeforeGenerateToken: async (pathname) => {
          const user = await requireSession(request.headers);
          const db = getDb();
          await requireWorkspaceAccess(db, {
            userId: user.id,
            workspaceId,
            requireWrite: true,
            requestId,
          });

          const expectedPrefix = `workspaces/${workspaceId}/sources/`;
          if (!pathname.startsWith(expectedPrefix) || pathname.includes("..")) {
            throw new AppError(403, "FORBIDDEN", "Caminho de upload fora do escopo do workspace.");
          }

          // Exige reserva transacional ativa (pending_upload) exatamente para este pathname
          const [reservedRow] = await db
            .select({
              sourceId: sources.id,
              createdBy: sources.createdBy,
              mimeType: sourceVersions.mimeType,
              sizeBytes: sourceVersions.sizeBytes,
            })
            .from(sourceVersions)
            .innerJoin(
              sources,
              and(
                eq(sourceVersions.workspaceId, sources.workspaceId),
                eq(sourceVersions.sourceId, sources.id),
              ),
            )
            .where(
              and(
                eq(sourceVersions.workspaceId, workspaceId),
                eq(sourceVersions.blobKey, pathname),
                eq(sources.status, "pending_upload"),
                isNull(sources.deletedAt),
              ),
            )
            .limit(1);

          if (!reservedRow) {
            throw new AppError(
              403,
              "FORBIDDEN",
              "Nenhuma reserva de upload pendente encontrada para este arquivo.",
            );
          }

          const remainingQuotaBytes = await getRemainingUserStorageQuotaBytes(
            db,
            reservedRow.createdBy,
            reservedRow.sourceId,
          );
          if (remainingQuotaBytes <= 0) {
            throw new AppError(
              413,
              "PAYLOAD_TOO_LARGE",
              "Cota de armazenamento do usuário excedida. Exclua fontes antigas para liberar espaço.",
            );
          }

          const maxAllowedForReservation = Math.max(
            1,
            Math.min(reservedRow.sizeBytes, SOURCE_LIMITS.maxFileSizeBytes, remainingQuotaBytes),
          );

          return {
            allowedContentTypes: [
              reservedRow.mimeType &&
              (ALLOWED_SOURCE_MIME_TYPES as readonly string[]).includes(reservedRow.mimeType)
                ? reservedRow.mimeType
                : ALLOWED_SOURCE_MIME_TYPES[0],
            ],
            maximumSizeInBytes: maxAllowedForReservation,
            validUntil: Date.now() + 5 * 60 * 1000,
            addRandomSuffix: false,
            tokenPayload: JSON.stringify({
              workspaceId,
              userId: user.id,
              sourceId: reservedRow.sourceId,
            }),
          };
        },
      });

      return NextResponse.json(jsonResponse, {
        status: 200,
        headers: { "x-request-id": requestId, "cache-control": "no-store" },
      });
    }

    // Fluxo 2: Reserva transacional da fonte + decisão do transporte (Vercel Blob vs local dev)
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const db = getDb();
    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requireWrite: true,
      requestId,
    });

    const uploadMode = hasVercelBlobReadWriteToken()
      ? "vercel-blob"
      : isPrivateFileUploadAvailable()
        ? "local-direct"
        : "unavailable";

    if (uploadMode === "unavailable") {
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        formatUserSafeMessage(
          "O envio de arquivos privados está temporariamente indisponível neste ambiente. Você ainda pode adicionar fontes via texto colado.",
          "configure um store privado Vercel Blob (BLOB_READ_WRITE_TOKEN ou BLOB_STORE_ID) para habilitar upload de arquivos em produção",
        ),
      );
    }

    // Em Vercel com OIDC (BLOB_STORE_ID sem BLOB_READ_WRITE_TOKEN), o upload passa pela função serverless (limite ~4.5 MB).
    if (
      uploadMode === "local-direct" &&
      hasVercelBlobOidcStore() &&
      body &&
      typeof body === "object" &&
      "sizeBytes" in body &&
      typeof (body as { sizeBytes?: unknown }).sizeBytes === "number" &&
      (body as { sizeBytes: number }).sizeBytes > 4_200_000
    ) {
      throw new AppError(
        413,
        "PAYLOAD_TOO_LARGE",
        formatUserSafeMessage(
          "Este ambiente aceita arquivos de até 4 MB por envio direto. Reduza o tamanho do PDF ou divida o documento.",
          "configure BLOB_READ_WRITE_TOKEN para habilitar client upload direto até 25 MB",
        ),
      );
    }

    const reserved = await reserveFileSourceUpload(db, {
      workspaceId,
      userId: user.id,
      input: body,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "sources.upload_reserved",
      status: 201,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      {
        data: {
          ...reserved,
          uploadMode,
          handleUploadUrl: `/api/workspaces/${workspaceId}/sources/upload-token`,
          directUploadUrl: `/api/workspaces/${workspaceId}/sources/${reserved.source.id}/upload`,
          confirmUrl: `/api/workspaces/${workspaceId}/sources/${reserved.source.id}/confirm`,
        },
        requestId,
      },
      { status: 201, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "sources.upload_token",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
