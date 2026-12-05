import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getOptionalSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId } from "@/server/security/errors";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { canEditWorkspace } from "@/modules/workspaces/domain/types";
import { getWorkspaceGraphSnapshot } from "@/modules/graph/application/graph-service";
import { VertexGraphWorkspace } from "@/modules/graph/ui/vertex-graph-workspace";

export const dynamic = "force-dynamic";

export default async function GraphModulePage({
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

  const initialSnapshot = await getWorkspaceGraphSnapshot(db, {
    workspaceId: access.workspace.id,
  });

  return (
    <VertexGraphWorkspace
      workspaceId={access.workspace.id}
      initialSnapshot={initialSnapshot}
      canEdit={canEditWorkspace(access.role)}
    />
  );
}
