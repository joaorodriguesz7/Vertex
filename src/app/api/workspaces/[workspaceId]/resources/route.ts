import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId, toErrorResponse } from "@/server/security/errors";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { getLinkableWorkspaceResources } from "@/modules/content-studio/application/content-sync";

export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> },
) {
  const requestId = createRequestId(request);
  try {
    const user = await requireSession(request.headers);
    const { workspaceId } = await context.params;
    const db = getDb();

    await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requestId,
    });

    const data = await getLinkableWorkspaceResources(db, workspaceId);
    return NextResponse.json(
      { data, requestId },
      { headers: { "x-request-id": requestId, "cache-control": "no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error, requestId);
  }
}
