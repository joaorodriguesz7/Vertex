import type { WorkspaceDTO, WorkspaceRole } from "./types";

export interface WorkspaceMembership {
  workspace: WorkspaceDTO;
  role: WorkspaceRole;
}

export interface WorkspaceRepository {
  listForUser(userId: string, search?: string): Promise<WorkspaceDTO[]>;
  findMembership(workspaceId: string, userId: string): Promise<WorkspaceMembership | null>;
  createWithOwner(params: {
    ownerId: string;
    name: string;
    slug: string;
    description: string | null;
    requestId: string;
  }): Promise<WorkspaceDTO>;
  update(params: {
    workspaceId: string;
    actorUserId: string;
    name?: string;
    description?: string | null;
    requestId: string;
  }): Promise<WorkspaceDTO | null>;
  softDelete(params: {
    workspaceId: string;
    actorUserId: string;
    requestId: string;
  }): Promise<boolean>;
  recordAuditEvent(params: {
    workspaceId: string | null;
    actorUserId: string;
    action: string;
    resourceType: string;
    resourceId: string | null;
    requestId: string;
    metadata?: Record<string, string | number | boolean | null>;
  }): Promise<void>;
}
