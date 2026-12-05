import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import { createWorkspaceConcept } from "@/modules/graph/application/graph-service";
import type { CreateConceptInput } from "@/modules/graph/domain/types";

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

    const body = (await request.json().catch(() => null)) as CreateConceptInput;
    const created = await createWorkspaceConcept(db, {
      workspaceId,
      userId: user.id,
      requestId,
      input: body,
    });

    logServerEvent({
      requestId,
      action: "graph.concept_create",
      status: 201,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data: created, requestId },
      { status: 201, headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "graph.concept_create",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
