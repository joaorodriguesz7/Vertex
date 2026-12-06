import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCachedSession, getCachedWorkspace } from "@/server/auth/request-context";
import { getDb } from "@/server/db/client";
import { canEditWorkspace } from "@/modules/workspaces/domain/types";
import { getWorkspaceGraphSnapshot } from "@/modules/graph/application/graph-service";
import { VertexGraphWorkspace } from "@/modules/graph/ui/vertex-graph-workspace";

export const metadata: Metadata = { title: "Vertex Graph 3D" };
export const dynamic = "force-dynamic";

export default async function GraphModulePage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await getCachedSession();
  if (!user) redirect("/entrar");

  const { workspaceId } = await params;
  const ctx = await getCachedWorkspace(workspaceId);
  if (!ctx) notFound();

  const db = getDb();
  const initialSnapshot = await getWorkspaceGraphSnapshot(db, {
    workspaceId: ctx.workspace.id,
  });

  return (
    <VertexGraphWorkspace
      workspaceId={ctx.workspace.id}
      initialSnapshot={initialSnapshot}
      canEdit={canEditWorkspace(ctx.workspace.role)}
    />
  );
}
