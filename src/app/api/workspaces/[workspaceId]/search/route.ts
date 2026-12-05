import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { logServerEvent } from "@/server/security/logger";
import { createOptionalEmbeddingProvider } from "@/server/ai/provider";
import { searchWorkspaceChunks } from "@/modules/intelligence/application/retrieval";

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
    const query = searchParams.get("q") ?? "";
    const rawSources = searchParams.get("sourceIds");
    const parsedSourceIds = rawSources
      ? z
          .array(z.string().uuid("Identificador de fonte inválido."))
          .max(25)
          .parse(
            rawSources
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          )
      : undefined;
    const sourceIds = parsedSourceIds && parsedSourceIds.length > 0 ? parsedSourceIds : undefined;

    const embeddingProvider = createOptionalEmbeddingProvider();
    const result = await searchWorkspaceChunks(db, embeddingProvider, {
      workspaceId,
      query,
      sourceIds,
    });

    logServerEvent({
      requestId,
      action: "search.chunks",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data: result, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "search.chunks",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
