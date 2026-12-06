import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId, parseJsonBody, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { logServerEvent } from "@/server/security/logger";
import {
  deleteWorkspaceCanvas,
  getWorkspaceCanvasDetail,
  saveWorkspaceCanvasBatch,
} from "@/modules/canvas/application/canvas-service";
import { saveCanvasBatchSchema } from "@/modules/canvas/domain/types";

export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string; canvasId: string }> },
) {
  const requestId = createRequestId(request);
  try {
    const user = await requireSession(request.headers);
    const { workspaceId, canvasId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, { userId: user.id, workspaceId, requestId });

    const data = await getWorkspaceCanvasDetail(db, { workspaceId, canvasId });
    return NextResponse.json(
      { data, requestId },
      { headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ workspaceId: string; canvasId: string }> },
) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const { workspaceId, canvasId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requireWrite: true,
      requestId,
    });

    const body = saveCanvasBatchSchema.parse(await parseJsonBody(request));
    const data = await saveWorkspaceCanvasBatch(db, {
      workspaceId,
      canvasId,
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
  context: { params: Promise<{ workspaceId: string; canvasId: string }> },
) {
  const started = performance.now();
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const { workspaceId, canvasId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requireWrite: true,
      requestId,
    });

    await deleteWorkspaceCanvas(db, {
      workspaceId,
      canvasId,
      userId: user.id,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "canvas.deleted",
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
