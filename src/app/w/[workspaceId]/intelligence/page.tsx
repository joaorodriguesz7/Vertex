import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCachedSession, getCachedWorkspace } from "@/server/auth/request-context";
import { getDb } from "@/server/db/client";
import { isDevDiagnosticsEnabled } from "@/server/security/diagnostics";
import { canEditWorkspace } from "@/modules/workspaces/domain/types";
import { listWorkspaceSources } from "@/modules/sources/application/sources-service";
import {
  getWorkspaceAiSettingsDTO,
  listWorkspaceConversations,
} from "@/modules/intelligence/application/intelligence-service";
import { IntelligenceView } from "@/modules/intelligence/ui/intelligence-view";

export const metadata: Metadata = { title: "Vertex Intelligence" };
export const dynamic = "force-dynamic";

export default async function IntelligenceModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ sourceId?: string }>;
}) {
  const user = await getCachedSession();
  if (!user) redirect("/entrar");

  const { workspaceId } = await params;
  const sp = await searchParams;
  const ctx = await getCachedWorkspace(workspaceId);
  if (!ctx) notFound();

  const db = getDb();
  const [readySources, aiSettings, conversations] = await Promise.all([
    listWorkspaceSources(db, { workspaceId, status: "ready" }),
    getWorkspaceAiSettingsDTO(db, { workspaceId, userId: user.id }),
    listWorkspaceConversations(db, { workspaceId, userId: user.id }),
  ]);

  const initialSelected =
    sp.sourceId && readySources.some((s) => s.id === sp.sourceId) ? [sp.sourceId] : [];

  return (
    <IntelligenceView
      workspaceId={workspaceId}
      canWrite={canEditWorkspace(ctx.workspace.role)}
      readySources={readySources}
      initialSelectedSourceIds={initialSelected}
      initialAiSettings={aiSettings}
      initialConversations={conversations}
      showDevDiagnostics={isDevDiagnosticsEnabled()}
    />
  );
}
