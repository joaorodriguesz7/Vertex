import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId, parseJsonBody, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import {
  createDocumentCheckpoint,
  listDocumentVersions,
  restoreDocumentVersion,
} from "@/modules/documents/application/documents-service";
import { documentVersionActionSchema } from "@/modules/documents/domain/types";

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

    const data = await listDocumentVersions(db, { workspaceId, documentId });
    return NextResponse.json(
      { data, requestId },
      { headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}

export async function POST(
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

    const body = documentVersionActionSchema.parse(await parseJsonBody(request));

    if (body.action === "checkpoint") {
      const version = await createDocumentCheckpoint(db, {
        workspaceId,
        documentId,
        userId: user.id,
        requestId,
        label: body.label,
      });
      return NextResponse.json(
        { data: version, requestId },
        { status: 201, headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
      );
    }

    const restored = await restoreDocumentVersion(db, {
      workspaceId,
      documentId,
      versionId: body.versionId,
      expectedRevision: body.expectedRevision,
      userId: user.id,
      requestId,
    });

    return NextResponse.json(
      { data: restored, requestId },
      { headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}
