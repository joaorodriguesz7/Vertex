import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { AppError, createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import { isVercelBlobConfigured } from "@/server/storage/private-blob";
import { ALLOWED_SOURCE_MIME_TYPES, SOURCE_LIMITS } from "@/modules/sources/domain/limits";
import { reserveFileSourceUpload } from "@/modules/sources/application/sources-service";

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
      if (!isVercelBlobConfigured()) {
        throw new AppError(
          503,
          "SERVICE_UNAVAILABLE",
          "Vercel Blob privado não configurado neste ambiente.",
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

          return {
            allowedContentTypes: [...ALLOWED_SOURCE_MIME_TYPES],
            maximumSizeInBytes: SOURCE_LIMITS.maxFileSizeBytes,
            addRandomSuffix: false,
            tokenPayload: JSON.stringify({ workspaceId, userId: user.id }),
          };
        },
        onUploadCompleted: async () => {
          // A confirmação formal e validação de magic bytes ocorrem em POST /sources/:id/confirm
        },
      });

      return NextResponse.json(jsonResponse, { status: 200 });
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

    const reserved = await reserveFileSourceUpload(db, {
      workspaceId,
      userId: user.id,
      input: body,
      requestId,
    });

    const uploadMode = isVercelBlobConfigured()
      ? "vercel-blob"
      : process.env.NODE_ENV === "production"
        ? "unavailable"
        : "local-direct";

    if (uploadMode === "unavailable") {
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        "Armazenamento privado indisponível: configure BLOB_READ_WRITE_TOKEN.",
      );
    }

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
