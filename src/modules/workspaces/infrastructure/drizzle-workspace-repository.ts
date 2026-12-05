import { randomBytes } from "node:crypto";
import { and, desc, eq, ilike, isNull, or } from "drizzle-orm";
import type { VertexDatabase } from "@/server/db/client";
import { auditLogs, workspaceMembers, workspaces } from "@/server/db/schema";
import type { WorkspaceMembership, WorkspaceRepository } from "../domain/repository";
import type { WorkspaceDTO, WorkspaceRole } from "../domain/types";

function toWorkspaceDTO(
  row: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    createdAt: Date;
    updatedAt: Date;
  },
  role: WorkspaceRole,
): WorkspaceDTO {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    role,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class DrizzleWorkspaceRepository implements WorkspaceRepository {
  constructor(private readonly db: VertexDatabase) {}

  async listForUser(userId: string, search?: string): Promise<WorkspaceDTO[]> {
    const trimmedSearch = search?.trim();
    const baseFilter = and(
      eq(workspaceMembers.userId, userId),
      isNull(workspaces.deletedAt),
    );

    const whereClause =
      trimmedSearch && trimmedSearch.length > 0
        ? and(
            baseFilter,
            or(
              ilike(workspaces.name, `%${trimmedSearch}%`),
              ilike(workspaces.description, `%${trimmedSearch}%`),
            ),
          )
        : baseFilter;

    const rows = await this.db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        slug: workspaces.slug,
        description: workspaces.description,
        createdAt: workspaces.createdAt,
        updatedAt: workspaces.updatedAt,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
      .where(whereClause)
      .orderBy(desc(workspaces.updatedAt));

    return rows.map((row) => toWorkspaceDTO(row, row.role));
  }

  async findMembership(workspaceId: string, userId: string): Promise<WorkspaceMembership | null> {
    const rows = await this.db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        slug: workspaces.slug,
        description: workspaces.description,
        createdAt: workspaces.createdAt,
        updatedAt: workspaces.updatedAt,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, userId),
          isNull(workspaces.deletedAt),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) {
      return null;
    }

    return {
      workspace: toWorkspaceDTO(row, row.role),
      role: row.role,
    };
  }

  async createWithOwner(params: {
    ownerId: string;
    name: string;
    slug: string;
    description: string | null;
    requestId: string;
  }): Promise<WorkspaceDTO> {
    return this.db.transaction(async (tx) => {
      const existingSlug = await tx
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(
          and(
            eq(workspaces.ownerId, params.ownerId),
            eq(workspaces.slug, params.slug),
            isNull(workspaces.deletedAt),
          ),
        )
        .limit(1);

      const finalSlug =
        existingSlug.length > 0
          ? `${params.slug}-${randomBytes(3).toString("hex")}`
          : params.slug;

      const inserted = await tx
        .insert(workspaces)
        .values({
          name: params.name,
          slug: finalSlug,
          description: params.description,
          ownerId: params.ownerId,
        })
        .returning();

      const created = inserted[0];
      if (!created) {
        throw new Error("Falha ao criar registro de workspace.");
      }

      await tx.insert(workspaceMembers).values({
        workspaceId: created.id,
        userId: params.ownerId,
        role: "owner",
      });

      await tx.insert(auditLogs).values({
        workspaceId: created.id,
        actorUserId: params.ownerId,
        action: "workspace.created",
        resourceType: "workspace",
        resourceId: created.id,
        requestId: params.requestId,
        metadata: { slug: created.slug },
      });

      return toWorkspaceDTO(created, "owner");
    });
  }

  async update(params: {
    workspaceId: string;
    actorUserId: string;
    name?: string;
    description?: string | null;
    requestId: string;
  }): Promise<WorkspaceDTO | null> {
    return this.db.transaction(async (tx) => {
      const memberRows = await tx
        .select({ role: workspaceMembers.role })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, params.workspaceId),
            eq(workspaceMembers.userId, params.actorUserId),
          ),
        )
        .limit(1);

      const member = memberRows[0];
      if (!member) {
        return null;
      }

      const patch: { name?: string; description?: string | null; updatedAt: Date } = {
        updatedAt: new Date(),
      };
      if (params.name !== undefined) {
        patch.name = params.name;
      }
      if (params.description !== undefined) {
        patch.description = params.description;
      }

      const updatedRows = await tx
        .update(workspaces)
        .set(patch)
        .where(and(eq(workspaces.id, params.workspaceId), isNull(workspaces.deletedAt)))
        .returning();

      const updated = updatedRows[0];
      if (!updated) {
        return null;
      }

      await tx.insert(auditLogs).values({
        workspaceId: updated.id,
        actorUserId: params.actorUserId,
        action: "workspace.updated",
        resourceType: "workspace",
        resourceId: updated.id,
        requestId: params.requestId,
        metadata: {
          updatedName: params.name !== undefined,
          updatedDescription: params.description !== undefined,
        },
      });

      return toWorkspaceDTO(updated, member.role);
    });
  }

  async softDelete(params: {
    workspaceId: string;
    actorUserId: string;
    requestId: string;
  }): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const now = new Date();
      const deletedRows = await tx
        .update(workspaces)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(eq(workspaces.id, params.workspaceId), isNull(workspaces.deletedAt)))
        .returning();

      const deleted = deletedRows[0];
      if (!deleted) {
        return false;
      }

      await tx.insert(auditLogs).values({
        workspaceId: deleted.id,
        actorUserId: params.actorUserId,
        action: "workspace.deleted",
        resourceType: "workspace",
        resourceId: deleted.id,
        requestId: params.requestId,
        metadata: { softDeleted: true },
      });

      return true;
    });
  }

  async recordAuditEvent(params: {
    workspaceId: string | null;
    actorUserId: string;
    action: string;
    resourceType: string;
    resourceId: string | null;
    requestId: string;
    metadata?: Record<string, string | number | boolean | null>;
  }): Promise<void> {
    await this.db.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.actorUserId,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      requestId: params.requestId,
      metadata: params.metadata ?? null,
    });
  }
}
