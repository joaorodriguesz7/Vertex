import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId, parseJsonBody, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { logServerEvent } from "@/server/security/logger";
import {
  createWorkspaceCanvas,
  listWorkspaceCanvases,
} from "@/modules/canvas/application/canvas-service";
import { createCanvasSchema } from "@/modules/canvas/domain/types";

export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> },
) {
  const requestId = createRequestId(request);
  try {
    const user = await requireSession(request.headers);
    const { workspaceId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, { userId: user.id, workspaceId, requestId });

    const data = await listWorkspaceCanvases(db, { workspaceId });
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
  context: { params: Promise<{ workspaceId: string }> },
) {
  const started = performance.now();
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const { workspaceId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requireWrite: true,
      requestId,
    });

    const body = createCanvasSchema.parse(await parseJsonBody(request));
    const data = await createWorkspaceCanvas(db, {
      workspaceId,
      userId: user.id,
      requestId,
      input: body,
    });

    logServerEvent({
      requestId,
      action: "canvas.created",
      status: 201,
      latencyMs: performance.now() - started,
      userId: user.id,
      workspaceId,
    });

    return NextResponse.json(
      { data, requestId },
      { status: 201, headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}
