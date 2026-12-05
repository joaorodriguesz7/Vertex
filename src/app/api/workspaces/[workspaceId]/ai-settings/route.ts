import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { logServerEvent } from "@/server/security/logger";
import {
  getWorkspaceAiSettingsDTO,
  updateWorkspaceAiSettings,
} from "@/modules/intelligence/application/intelligence-service";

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

    const data = await getWorkspaceAiSettingsDTO(db, { workspaceId, userId: user.id });

    logServerEvent({
      requestId,
      action: "ai_settings.get",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "ai_settings.get",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}

export async function PUT(request: Request, context: RouteContext) {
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
    const data = await updateWorkspaceAiSettings(db, {
      workspaceId,
      userId: user.id,
      input: body,
      requestId,
    });

    logServerEvent({
      requestId,
      action: "ai_settings.update",
      status: 200,
      latencyMs: performance.now() - started,
      workspaceId,
      userId: user.id,
    });

    return NextResponse.json(
      { data, requestId },
      { status: 200, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    const res = toErrorResponse(error, requestId);
    logServerEvent({
      requestId,
      action: "ai_settings.update",
      status: res.status,
      latencyMs: performance.now() - started,
    });
    return res;
  }
}
