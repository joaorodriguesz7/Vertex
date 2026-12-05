import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import { getOptionalPrivateBlobStorage } from "@/server/storage/private-blob";
import { createOptionalEmbeddingProvider } from "@/server/ai/provider";
import type { SourceStatus, SourceType } from "@/server/db/schema";
import {
  createPastedTextSource,
  listWorkspaceSources,
  runAllSourceStepsUntilPause,
} from "@/modules/sources/application/sources-service";

interface RouteContext {
  params: Promise<{ workspaceId: string }>;
}

const VALID_TYPES = new Set<SourceType>(["pdf", "txt", "md", "pasted_text"]);
const VALID_STATUSES = new Set<SourceStatus>([
  "pending_upload",
  "uploaded_unverified",
  "queued",
  "extracting",
  "chunking",
  "indexing",
  "ready",
  "needs_ocr",
  "failed",
  "cancelled",
]);

export async function GET(request: Request, context: RouteContext) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    const user = await requireSession(request.headers);
    const { workspaceId } = await context.params;
    const db = getDb();
    await requireWorkspaceAccess(db, { userId: user.id, workspaceId, requestId });

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? undefined;
    const rawType = searchParams.get("type");
    const rawStatus = searchParams.get("status");

    const type = rawType && VALID_TYPES.has(rawType as SourceType) ? (rawType as SourceType) : undefined;
    const status: SourceStatus | "processing" | undefined =
      rawStatus === "processing"
        ? "processing"
        : rawStatus && VALID_STATUSES.has(rawStatus as SourceStatus)
          ? (rawStatus as SourceStatus)
          : undefined;

    const list = await listWorkspaceSources(db, { workspaceId, query: q, type, status });

    logServerEvent({
      requestId,
      action: "sources.list",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data: list, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "sources.list",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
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

    const body: unknown = await request.json().catch(() => null);
    const created = await createPastedTextSource(db, {
      workspaceId,
      userId: user.id,
      input: body,
      requestId,
    });

    // Processa imediatamente as etapas curtas do texto colado (não depende de Blob)
    const storage = getOptionalPrivateBlobStorage();
    const embeddingProvider = createOptionalEmbeddingProvider();
    const finalSource = await runAllSourceStepsUntilPause(db, storage, embeddingProvider, {
      workspaceId,
      sourceId: created.source.id,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "sources.create_pasted",
      status: 201,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data: finalSource, requestId },
      { status: 201, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "sources.create_pasted",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
