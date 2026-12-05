import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { logServerEvent } from "@/server/security/logger";
import { getWorkspaceGraphSnapshot } from "@/modules/graph/application/graph-service";

interface RouteContext {
  params: Promise<{ workspaceId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    const user = await requireSession(request.headers);
    const { workspaceId } = await context.params;
    const db = getDb();
    await requireWorkspaceAccess(db, { userId: user.id, workspaceId, requestId });

    const { searchParams } = new URL(request.url);
    const includeRejected = searchParams.get("includeRejected") === "true";

    const snapshot = await getWorkspaceGraphSnapshot(db, {
      workspaceId,
      includeRejected,
    });

    logServerEvent({
      requestId,
      action: "graph.snapshot",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data: snapshot, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "graph.snapshot",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
