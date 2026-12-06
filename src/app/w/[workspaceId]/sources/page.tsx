import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCachedSession, getCachedWorkspace } from "@/server/auth/request-context";
import { getDb } from "@/server/db/client";
import { canEditWorkspace } from "@/modules/workspaces/domain/types";
import { listWorkspaceSources } from "@/modules/sources/application/sources-service";
import { SourcesView } from "@/modules/sources/ui/sources-view";

export const metadata: Metadata = { title: "Vertex Sources" };
export const dynamic = "force-dynamic";

export default async function SourcesModulePage({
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
  const initialSources = await listWorkspaceSources(db, { workspaceId });

  return (
    <SourcesView
      workspaceId={workspaceId}
      canWrite={canEditWorkspace(ctx.workspace.role)}
      initialSources={initialSources}
    />
  );
}
