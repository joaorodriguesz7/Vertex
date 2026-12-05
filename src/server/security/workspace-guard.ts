import type { VertexDatabase } from "@/server/db/client";
import type { WorkspaceRole } from "@/server/db/schema";
import { AppError } from "@/server/security/errors";
import { DrizzleWorkspaceRepository } from "@/modules/workspaces/infrastructure/drizzle-workspace-repository";
import { canEditWorkspace, workspaceIdSchema, type WorkspaceDTO } from "@/modules/workspaces/domain/types";

export interface AuthorizedWorkspaceContext {
  workspace: WorkspaceDTO;
  role: WorkspaceRole;
}

export async function requireWorkspaceAccess(
  db: VertexDatabase,
  params: {
    userId: string;
    workspaceId: string;
    requireWrite?: boolean;
    requestId: string;
  },
): Promise<AuthorizedWorkspaceContext> {
  const idCheck = workspaceIdSchema.safeParse(params.workspaceId);
  if (!idCheck.success) {
    throw new AppError(400, "BAD_REQUEST", "Identificador de workspace inválido.");
  }

  const repo = new DrizzleWorkspaceRepository(db);
  const membership = await repo.findMembership(idCheck.data, params.userId);
  if (!membership) {
    await repo.recordAuditEvent({
      workspaceId: null,
      actorUserId: params.userId,
      action: "workspace.scoped_access_denied",
      resourceType: "workspace",
      resourceId: idCheck.data,
      requestId: params.requestId,
      metadata: { requireWrite: Boolean(params.requireWrite) },
    });
    throw new AppError(404, "NOT_FOUND", "Workspace não encontrado.");
  }

  if (params.requireWrite && !canEditWorkspace(membership.role)) {
    await repo.recordAuditEvent({
      workspaceId: membership.workspace.id,
      actorUserId: params.userId,
      action: "workspace.write_forbidden",
      resourceType: "workspace",
      resourceId: membership.workspace.id,
      requestId: params.requestId,
      metadata: { role: membership.role },
    });
    throw new AppError(403, "FORBIDDEN", "Você não tem permissão de escrita neste workspace.");
  }

  return membership;
}
