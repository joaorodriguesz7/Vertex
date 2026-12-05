import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import { getOptionalPrivateBlobStorage } from "@/server/storage/private-blob";
import {
  deleteWorkspaceSource,
  getWorkspaceSourceDetail,
} from "@/modules/sources/application/sources-service";

interface RouteContext {
  params: Promise<{ workspaceId: string; sourceId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    const user = await requireSession(request.headers);
    const { workspaceId, sourceId } = await context.params;
    const db = getDb();
    await requireWorkspaceAccess(db, { userId: user.id, workspaceId, requestId });

    const detail = await getWorkspaceSourceDetail(db, { workspaceId, sourceId });

    logServerEvent({
      requestId,
      action: "sources.get",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data: detail, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "sources.get",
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
    const { workspaceId, sourceId } = await context.params;
    const db = getDb();
    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requireWrite: true,
      requestId,
    });

    const storage = getOptionalPrivateBlobStorage();
    await deleteWorkspaceSource(db, storage, {
      workspaceId,
      sourceId,
      userId: user.id,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "sources.delete",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { deleted: true, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "sources.delete",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
