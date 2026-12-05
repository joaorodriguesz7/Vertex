import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import { DrizzleWorkspaceRepository } from "@/modules/workspaces/infrastructure/drizzle-workspace-repository";
import { getOptionalPrivateBlobStorage } from "@/server/storage/private-blob";
import {
  deleteWorkspaceUseCase,
  getWorkspaceUseCase,
  updateWorkspaceUseCase,
} from "@/modules/workspaces/application/use-cases";

interface RouteContext {
  params: Promise<{ workspaceId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    const user = await requireSession(request.headers);
    const { workspaceId } = await context.params;
    const repo = new DrizzleWorkspaceRepository(getDb());
    const workspace = await getWorkspaceUseCase(repo, {
      userId: user.id,
      workspaceId,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "workspaces.get",
      status: 200,
      latencyMs: performance.now() - started,
      userId: user.id,
      workspaceId: workspace.id,
    });

    return NextResponse.json(
      { data: workspace, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const response = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "workspaces.get",
      status: response.status,
      latencyMs: performance.now() - started,
    });
    return response;
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const { workspaceId } = await context.params;
    const body: unknown = await request.json().catch(() => null);
    const repo = new DrizzleWorkspaceRepository(getDb());
    const updated = await updateWorkspaceUseCase(repo, {
      userId: user.id,
      workspaceId,
      input: body,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "workspaces.update",
      status: 200,
      latencyMs: performance.now() - started,
      userId: user.id,
      workspaceId: updated.id,
    });

    return NextResponse.json(
      { data: updated, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const response = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "workspaces.update",
      status: response.status,
      latencyMs: performance.now() - started,
    });
    return response;
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const { workspaceId } = await context.params;
    const repo = new DrizzleWorkspaceRepository(getDb(), getOptionalPrivateBlobStorage());
    await deleteWorkspaceUseCase(repo, {
      userId: user.id,
      workspaceId,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "workspaces.delete",
      status: 200,
      latencyMs: performance.now() - started,
      userId: user.id,
      workspaceId,
    });

    return NextResponse.json(
      { deleted: true, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const response = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "workspaces.delete",
      status: response.status,
      latencyMs: performance.now() - started,
    });
    return response;
  }
}
