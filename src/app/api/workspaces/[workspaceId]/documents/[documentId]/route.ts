import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId, parseJsonBody, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { logServerEvent } from "@/server/security/logger";
import {
  deleteWorkspaceDocument,
  getWorkspaceDocumentDetail,
  updateWorkspaceDocument,
} from "@/modules/documents/application/documents-service";
import { updateDocumentSchema } from "@/modules/documents/domain/types";

export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string; documentId: string }> },
) {
  const requestId = createRequestId(request);
  try {
    const user = await requireSession(request.headers);
    const { workspaceId, documentId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, { userId: user.id, workspaceId, requestId });

    const data = await getWorkspaceDocumentDetail(db, { workspaceId, documentId });
    return NextResponse.json(
      { data, requestId },
      { headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string; documentId: string }> },
) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const { workspaceId, documentId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requireWrite: true,
      requestId,
    });

    const body = updateDocumentSchema.parse(await parseJsonBody(request));
    const data = await updateWorkspaceDocument(db, {
      workspaceId,
      documentId,
      userId: user.id,
      requestId,
      input: body,
    });

    return NextResponse.json(
      { data, requestId },
      { headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ workspaceId: string; documentId: string }> },
) {
  const started = performance.now();
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const { workspaceId, documentId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requireWrite: true,
      requestId,
    });

    await deleteWorkspaceDocument(db, {
      workspaceId,
      documentId,
      userId: user.id,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "document.deleted",
      status: 200,
      latencyMs: performance.now() - started,
      userId: user.id,
      workspaceId,
    });

    return NextResponse.json(
      { deleted: true, requestId },
      { headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}
