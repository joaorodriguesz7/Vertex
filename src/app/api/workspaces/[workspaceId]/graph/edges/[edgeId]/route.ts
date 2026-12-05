import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import {
  deleteWorkspaceGraphEdge,
  updateWorkspaceGraphEdgeStatus,
} from "@/modules/graph/application/graph-service";
import type { UpdateEdgeStatusInput } from "@/modules/graph/domain/types";

interface RouteContext {
  params: Promise<{ workspaceId: string; edgeId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const { workspaceId, edgeId } = await context.params;
    const db = getDb();
    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requireWrite: true,
      requestId,
    });

    const body = (await request.json().catch(() => null)) as UpdateEdgeStatusInput;
    const updated = await updateWorkspaceGraphEdgeStatus(db, {
      workspaceId,
      edgeId,
      userId: user.id,
      requestId,
      input: body,
    });

    logServerEvent({
      requestId,
      action: "graph.edge_update",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data: updated, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "graph.edge_update",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const { workspaceId, edgeId } = await context.params;
    const db = getDb();
    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requireWrite: true,
      requestId,
    });

    await deleteWorkspaceGraphEdge(db, {
      workspaceId,
      edgeId,
      userId: user.id,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "graph.edge_delete",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data: { deleted: true }, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "graph.edge_delete",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
