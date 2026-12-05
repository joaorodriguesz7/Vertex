import { AppError } from "@/server/security/errors";
import type { WorkspaceRepository } from "../domain/repository";
import {
  canDeleteWorkspace,
  canEditWorkspace,
  createWorkspaceSchema,
  slugifyWorkspaceName,
  updateWorkspaceSchema,
  workspaceIdSchema,
  type WorkspaceDTO,
} from "../domain/types";

export async function listUserWorkspacesUseCase(
  repo: WorkspaceRepository,
  params: { userId: string; search?: string },
): Promise<WorkspaceDTO[]> {
  return repo.listForUser(params.userId, params.search);
}

export async function createWorkspaceUseCase(
  repo: WorkspaceRepository,
  params: { userId: string; input: unknown; requestId: string },
): Promise<WorkspaceDTO> {
  const parsed = createWorkspaceSchema.parse(params.input);
  const slug = slugifyWorkspaceName(parsed.name);

  return repo.createWithOwner({
    ownerId: params.userId,
    name: parsed.name,
    slug,
    description: parsed.description ?? null,
    requestId: params.requestId,
  });
}

export async function getWorkspaceUseCase(
  repo: WorkspaceRepository,
  params: { userId: string; workspaceId: string; requestId: string },
): Promise<WorkspaceDTO> {
  const idResult = workspaceIdSchema.safeParse(params.workspaceId);
  if (!idResult.success) {
    throw new AppError(400, "BAD_REQUEST", "Identificador de workspace inválido.");
  }

  const membership = await repo.findMembership(idResult.data, params.userId);
  if (!membership) {
    await repo.recordAuditEvent({
      workspaceId: null,
      actorUserId: params.userId,
      action: "workspace.access_denied",
      resourceType: "workspace",
      resourceId: idResult.data,
      requestId: params.requestId,
      metadata: { reason: "not_member_or_not_found" },
    });
    // Retorna 404 para não revelar existência de workspaces pertencentes a outro usuário (anti-IDOR).
    throw new AppError(404, "NOT_FOUND", "Workspace não encontrado.");
  }

  return membership.workspace;
}

export async function updateWorkspaceUseCase(
  repo: WorkspaceRepository,
  params: { userId: string; workspaceId: string; input: unknown; requestId: string },
): Promise<WorkspaceDTO> {
  const idResult = workspaceIdSchema.safeParse(params.workspaceId);
  if (!idResult.success) {
    throw new AppError(400, "BAD_REQUEST", "Identificador de workspace inválido.");
  }

  const parsed = updateWorkspaceSchema.parse(params.input);
  const membership = await repo.findMembership(idResult.data, params.userId);

  if (!membership) {
    await repo.recordAuditEvent({
      workspaceId: null,
      actorUserId: params.userId,
      action: "workspace.update_denied",
      resourceType: "workspace",
      resourceId: idResult.data,
      requestId: params.requestId,
      metadata: { reason: "not_member_or_not_found" },
    });
    throw new AppError(404, "NOT_FOUND", "Workspace não encontrado.");
  }

  if (!canEditWorkspace(membership.role)) {
    await repo.recordAuditEvent({
      workspaceId: membership.workspace.id,
      actorUserId: params.userId,
      action: "workspace.update_forbidden",
      resourceType: "workspace",
      resourceId: membership.workspace.id,
      requestId: params.requestId,
      metadata: { role: membership.role },
    });
    throw new AppError(403, "FORBIDDEN", "Você não tem permissão para editar este workspace.");
  }

  const updated = await repo.update({
    workspaceId: membership.workspace.id,
    actorUserId: params.userId,
    name: parsed.name,
    description: parsed.description,
    requestId: params.requestId,
  });

  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Workspace não encontrado.");
  }

  return updated;
}

export async function deleteWorkspaceUseCase(
  repo: WorkspaceRepository,
  params: { userId: string; workspaceId: string; requestId: string },
): Promise<void> {
  const idResult = workspaceIdSchema.safeParse(params.workspaceId);
  if (!idResult.success) {
    throw new AppError(400, "BAD_REQUEST", "Identificador de workspace inválido.");
  }

  const membership = await repo.findMembership(idResult.data, params.userId);
  if (!membership) {
    await repo.recordAuditEvent({
      workspaceId: null,
      actorUserId: params.userId,
      action: "workspace.delete_denied",
      resourceType: "workspace",
      resourceId: idResult.data,
      requestId: params.requestId,
      metadata: { reason: "not_member_or_not_found" },
    });
    throw new AppError(404, "NOT_FOUND", "Workspace não encontrado.");
  }

  if (!canDeleteWorkspace(membership.role)) {
    await repo.recordAuditEvent({
      workspaceId: membership.workspace.id,
      actorUserId: params.userId,
      action: "workspace.delete_forbidden",
      resourceType: "workspace",
      resourceId: membership.workspace.id,
      requestId: params.requestId,
      metadata: { role: membership.role },
    });
    throw new AppError(403, "FORBIDDEN", "Apenas o proprietário pode excluir este workspace.");
  }

  const deleted = await repo.softDelete({
    workspaceId: membership.workspace.id,
    actorUserId: params.userId,
    requestId: params.requestId,
  });

  if (!deleted) {
    throw new AppError(404, "NOT_FOUND", "Workspace não encontrado.");
  }
}
