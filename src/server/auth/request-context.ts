import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { getOptionalSession, type AuthenticatedUser } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId } from "@/server/security/errors";
import { DrizzleWorkspaceRepository } from "@/modules/workspaces/infrastructure/drizzle-workspace-repository";
import { getWorkspaceUseCase } from "@/modules/workspaces/application/use-cases";
import type { WorkspaceDTO } from "@/modules/workspaces/domain/types";

/**
 * Deduplica a validação de sessão Better Auth dentro da mesma requisição RSC
 * (layout + page + sub-componentes server compartilham um único round-trip ao banco).
 * Nunca cacheia entre requisições HTTP distintas: revogação de sessão continua imediata.
 */
export const getCachedSession = cache(async (): Promise<AuthenticatedUser | null> => {
  return getOptionalSession(await headers());
});

/**
 * Deduplica autorização e leitura do workspace dentro da mesma requisição RSC.
 */
export const getCachedWorkspace = cache(
  async (workspaceId: string): Promise<{ user: AuthenticatedUser; workspace: WorkspaceDTO } | null> => {
    const user = await getCachedSession();
    if (!user) return null;

    const repo = new DrizzleWorkspaceRepository(getDb());
    try {
      const workspace = await getWorkspaceUseCase(repo, {
        userId: user.id,
        workspaceId,
        requestId: createRequestId(),
      });
      return { user, workspace };
    } catch {
      return null;
    }
  },
);
