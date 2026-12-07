import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import { getOptionalPrivateBlobStorage } from "@/server/storage/private-blob";
import { createOptionalEmbeddingProvider } from "@/server/ai/provider";
import {
  cancelSourceProcessing,
  reprocessSource,
  runSourceProcessingStep,
} from "@/modules/sources/application/sources-service";

export const maxDuration = 60;

interface RouteContext {
  params: Promise<{ workspaceId: string; sourceId: string }>;
}

const processActionSchema = z
  .object({
    action: z.enum(["step", "reprocess", "cancel"]).optional(),
  })
  .optional();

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

    const rawBody: unknown = await request.json().catch(() => ({}));
    const parsed = processActionSchema.parse(rawBody);
    const action = parsed?.action ?? "step";

    if (action === "cancel") {
      const source = await cancelSourceProcessing(db, {
        workspaceId,
        sourceId,
        userId: user.id,
        requestId,
      });
      return NextResponse.json(
        { data: source, finished: true, requestId },
        { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
      );
    }

    if (action === "reprocess") {
      await reprocessSource(db, { workspaceId, sourceId, userId: user.id, requestId });
    }

    const storage = getOptionalPrivateBlobStorage();
    const embeddingProvider = createOptionalEmbeddingProvider();
    const step = await runSourceProcessingStep(db, storage, embeddingProvider, {
      workspaceId,
      sourceId,
      requestId,
    });

    logServerEvent({
      requestId,
      action: `sources.process_${action}`,
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      {
        data: step.source,
        progressed: step.progressed,
        finished: step.finished,
        requestId,
      },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "sources.process",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
