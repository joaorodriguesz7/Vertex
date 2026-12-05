import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getOptionalSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId } from "@/server/security/errors";
import { isDevDiagnosticsEnabled } from "@/server/security/diagnostics";
import { requireWorkspaceAccess } from "@/server/security/workspace-guard";
import { canEditWorkspace } from "@/modules/workspaces/domain/types";
import { listWorkspaceSources } from "@/modules/sources/application/sources-service";
import {
  getWorkspaceAiSettingsDTO,
  listWorkspaceConversations,
} from "@/modules/intelligence/application/intelligence-service";
import { IntelligenceView } from "@/modules/intelligence/ui/intelligence-view";

export const dynamic = "force-dynamic";

export default async function IntelligenceModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ sourceId?: string }>;
}) {
  const user = await getOptionalSession(await headers());
  if (!user) redirect("/entrar");

  const { workspaceId } = await params;
  const sp = await searchParams;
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
      canWrite={canEditWorkspace(access.role)}
      readySources={readySources}
      initialSelectedSourceIds={initialSelected}
      initialAiSettings={aiSettings}
      initialConversations={conversations}
      showDevDiagnostics={isDevDiagnosticsEnabled()}
    />
  );
}
