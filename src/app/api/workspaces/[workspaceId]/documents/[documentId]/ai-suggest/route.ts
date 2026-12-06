import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createConfiguredTextProvider } from "@/server/ai/provider";
import { createRequestId, parseJsonBody, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { logServerEvent } from "@/server/security/logger";
import { suggestDocumentEdit } from "@/modules/documents/application/documents-service";
import { documentAiSuggestSchema } from "@/modules/documents/domain/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string; documentId: string }> },
) {
  const started = performance.now();
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const { workspaceId, documentId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requireWrite: true,
      requestId,
    });

    const body = documentAiSuggestSchema.parse(await parseJsonBody(request));
    const provider = createConfiguredTextProvider();

    const data = await suggestDocumentEdit(db, provider, {
      workspaceId,
      documentId,
      userId: user.id,
      requestId,
      input: body,
      abortSignal: request.signal,
    });

    logServerEvent({
      requestId,
      action: "document.ai_suggest",
      status: 200,
      latencyMs: performance.now() - started,
      userId: user.id,
      workspaceId,
    });

    return NextResponse.json(
      { data, requestId },
      { headers: { "x-request-id": requestId, "cache-control": "private, no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}
