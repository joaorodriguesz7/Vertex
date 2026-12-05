import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getOptionalSession, isAuthConfigured } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId } from "@/server/security/errors";
import { DrizzleWorkspaceRepository } from "@/modules/workspaces/infrastructure/drizzle-workspace-repository";
import { getWorkspaceUseCase } from "@/modules/workspaces/application/use-cases";
import { AppShell } from "@/design-system/patterns/app-shell";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ workspaceId: string }>;
}) {
  if (!isAuthConfigured()) {
    redirect("/workspaces");
  }

  const user = await getOptionalSession(await headers());
  if (!user) {
    redirect("/entrar");
  }

  const { workspaceId } = await params;
  const repo = new DrizzleWorkspaceRepository(getDb());

  let workspace;
  try {
    workspace = await getWorkspaceUseCase(repo, {
      userId: user.id,
      workspaceId,
      requestId: createRequestId(),
    });
  } catch {
    notFound();
  }

  return (
    <AppShell
      workspace={{ id: workspace.id, name: workspace.name, role: workspace.role }}
      userName={user.name}
    >
      {children}
    </AppShell>
  );
}
