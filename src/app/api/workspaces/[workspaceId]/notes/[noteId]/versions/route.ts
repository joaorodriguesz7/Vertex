import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId, parseJsonBody, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import {
  createNoteCheckpoint,
  listNoteVersions,
  restoreNoteVersion,
} from "@/modules/notes/application/notes-service";
import { noteVersionActionSchema } from "@/modules/notes/domain/types";

export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string; noteId: string }> },
) {
  const requestId = createRequestId(request);
  try {
    const user = await requireSession(request.headers);
    const { workspaceId, noteId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, { userId: user.id, workspaceId, requestId });

    const data = await listNoteVersions(db, { workspaceId, noteId });
    return NextResponse.json(
      { data, requestId },
      { headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string; noteId: string }> },
) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const { workspaceId, noteId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requireWrite: true,
      requestId,
    });

    const body = noteVersionActionSchema.parse(await parseJsonBody(request));

    if (body.action === "checkpoint") {
      const version = await createNoteCheckpoint(db, {
        workspaceId,
        noteId,
        userId: user.id,
        requestId,
        label: body.label,
      });
      return NextResponse.json(
        { data: version, requestId },
        { status: 201, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
      );
    }

    const restored = await restoreNoteVersion(db, {
      workspaceId,
      noteId,
      versionId: body.versionId,
      expectedRevision: body.expectedRevision,
      userId: user.id,
      requestId,
    });

    return NextResponse.json(
      { data: restored, requestId },
      { headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}
