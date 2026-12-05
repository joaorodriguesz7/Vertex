import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import { discoverWorkspaceGraphRelations } from "@/modules/graph/application/graph-service";

interface RouteContext {
  params: Promise<{ workspaceId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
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

    const summary = await discoverWorkspaceGraphRelations(db, {
      workspaceId,
      userId: user.id,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "graph.discover",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data: summary, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "graph.discover",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
