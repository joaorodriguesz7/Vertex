import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { AppError, createRequestId, toErrorResponse } from "@/server/security/errors";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { logServerEvent } from "@/server/security/logger";
import { exportWorkspaceDocumentPdf } from "@/modules/documents/application/documents-service";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string; documentId: string }> },
) {
  const started = performance.now();
  const requestId = createRequestId(request);
  try {
    const user = await requireSession(request.headers);
    const { workspaceId, documentId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requestId,
    });

    const url = new URL(request.url);
    const format = (url.searchParams.get("format") ?? "pdf").toLowerCase();
    if (format !== "pdf") {
      throw new AppError(400, "BAD_REQUEST", "Formato de exportação não suportado. Use format=pdf.");
    }

    const { buffer, asciiFilename, rfc5987Encoded } = await exportWorkspaceDocumentPdf(db, {
      workspaceId,
      documentId,
      userId: user.id,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "document.export_pdf",
      status: 200,
      latencyMs: performance.now() - started,
      userId: user.id,
      workspaceId,
    });

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-length": String(buffer.byteLength),
        "content-disposition": `attachment; filename="${asciiFilename}"; filename*=UTF-8''${rfc5987Encoded}`,
        "x-content-type-options": "nosniff",
        "cache-control": "private, no-store",
        "x-request-id": requestId,
      },
    });
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "document.export_pdf",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
