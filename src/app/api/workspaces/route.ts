import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import { DrizzleWorkspaceRepository } from "@/modules/workspaces/infrastructure/drizzle-workspace-repository";
import {
  createWorkspaceUseCase,
  listUserWorkspacesUseCase,
} from "@/modules/workspaces/application/use-cases";

export async function GET(request: Request) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    const user = await requireSession(request.headers);
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("q") ?? undefined;
    const repo = new DrizzleWorkspaceRepository(getDb());
    const workspaces = await listUserWorkspacesUseCase(repo, { userId: user.id, search });

    logServerEvent({
      requestId,
      action: "workspaces.list",
      status: 200,
      latencyMs: performance.now() - started,
      userId: user.id,
    });

    return NextResponse.json(
      { data: workspaces, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const response = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "workspaces.list",
      status: response.status,
      latencyMs: performance.now() - started,
    });
    return response;
  }
}

export async function POST(request: Request) {
  const started = performance.now();
  const requestId = createRequestId(request);

  try {
    assertSameOrigin(request);
    const user = await requireSession(request.headers);
    const body: unknown = await request.json().catch(() => null);
    const repo = new DrizzleWorkspaceRepository(getDb());
    const created = await createWorkspaceUseCase(repo, {
      userId: user.id,
      input: body,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "workspaces.create",
      status: 201,
      latencyMs: performance.now() - started,
      userId: user.id,
      workspaceId: created.id,
    });

    return NextResponse.json(
      { data: created, requestId },
      { status: 201, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const response = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "workspaces.create",
      status: response.status,
      latencyMs: performance.now() - started,
    });
    return response;
  }
}
