import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getOptionalSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId } from "@/server/security/errors";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { canEditWorkspace } from "@/modules/workspaces/domain/types";
import { listWorkspaceSources } from "@/modules/sources/application/sources-service";
import { SourcesView } from "@/modules/sources/ui/sources-view";

export const dynamic = "force-dynamic";

export default async function SourcesModulePage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await getOptionalSession(await headers());
  if (!user) redirect("/entrar");

  const { workspaceId } = await params;
  const db = getDb();

  let access;
  try {
    access = await requireWorkspaceAccess(db, {
      userId: user.id,
      workspaceId,
      requestId: createRequestId(),
    });
  } catch {
    notFound();
  }

  const initialSources = await listWorkspaceSources(db, { workspaceId });

  return (
    <SourcesView
      workspaceId={workspaceId}
      canWrite={canEditWorkspace(access.role)}
      initialSources={initialSources}
    />
  );
}
