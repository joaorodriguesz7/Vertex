import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { AppError, createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import {
  createConfiguredTextProvider,
  createOptionalEmbeddingProvider,
} from "@/server/ai/provider";
import {
  getConversationMessages,
  listWorkspaceConversations,
  runEvidenceChatStream,
  type ChatStreamEvent,
} from "@/modules/intelligence/application/intelligence-service";

export const maxDuration = 60;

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
    const conversationId = searchParams.get("conversationId");

    if (conversationId) {
      const validConvId = z
        .string()
        .uuid("Identificador de conversa inválido.")
        .parse(conversationId);
      const msgs = await getConversationMessages(db, {
        workspaceId,
        userId: user.id,
        conversationId: validConvId,
      });
      return NextResponse.json(
        { data: { messages: msgs }, requestId },
        { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
      );
    }

    const convs = await listWorkspaceConversations(db, { workspaceId, userId: user.id });

    logServerEvent({
      requestId,
      action: "intelligence.conversations_list",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data: { conversations: convs }, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "intelligence.conversations_list",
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
    await requireWorkspaceAccess(db, { userId: user.id, workspaceId, requestId });

    const body: unknown = await request.json().catch(() => null);
    const textProvider = createConfiguredTextProvider();
    const embeddingProvider = createOptionalEmbeddingProvider();

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const push = (event: ChatStreamEvent) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        };

        try {
          await runEvidenceChatStream(db, textProvider, embeddingProvider, {
            workspaceId,
            userId: user.id,
            input: body,
            requestId,
            abortSignal: request.signal,
            onEvent: push,
          });
        } catch (err) {
          const status = err instanceof AppError ? err.status : 500;
          const code = err instanceof AppError ? err.code : "INTERNAL_ERROR";
          const message =
            err instanceof AppError
              ? err.message
              : "Falha ao gerar resposta fundamentada. Tente novamente.";
          logServerEvent({
            requestId,
            action: "intelligence.chat_stream_error",
            status,
            latencyMs: performance.now() - started,
            workspaceId,
            userId: user.id,
          });
          push({ type: "error", code, message });
        } finally {
          controller.close();
        }
      },
    });

    logServerEvent({
      requestId,
      action: "intelligence.chat_stream",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "content-type": "application/x-ndjson; charset=utf-8",
        "cache-control": "private, no-store, no-transform",
        "x-request-id": requestId,
      },
    });
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "intelligence.chat_stream",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
