import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import { getPrivateBlobStorage } from "@/server/storage/private-blob";
import { confirmUploadedFileSource } from "@/modules/sources/application/sources-service";

interface RouteContext {
  params: Promise<{ workspaceId: string; sourceId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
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

    const storage = getPrivateBlobStorage();
    const result = await confirmUploadedFileSource(db, storage, {
      workspaceId,
      sourceId,
      userId: user.id,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "sources.confirm_upload",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data: result.source, jobId: result.jobId, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "sources.confirm_upload",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
