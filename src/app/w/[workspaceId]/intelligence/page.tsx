import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCachedSession, getCachedWorkspace } from "@/server/auth/request-context";
import { getDb } from "@/server/db/client";
import { isDevDiagnosticsEnabled } from "@/server/security/diagnostics";
import { canEditWorkspace } from "@/modules/workspaces/domain/types";
import { listWorkspaceSources } from "@/modules/sources/application/sources-service";
import {
  getConversationMessages,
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
  searchParams: Promise<{ sourceId?: string; conversationId?: string }>;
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

  const matchedConversationId =
    sp.conversationId && conversations.some((c) => c.id === sp.conversationId)
      ? sp.conversationId
      : undefined;

  let initialMessages: Awaited<ReturnType<typeof getConversationMessages>> = [];
  if (matchedConversationId) {
    try {
      initialMessages = await getConversationMessages(db, {
        workspaceId,
        userId: user.id,
        conversationId: matchedConversationId,
      });
    } catch {
      initialMessages = [];
    }
  }

  return (
    <IntelligenceView
      workspaceId={workspaceId}
      canWrite={canEditWorkspace(ctx.workspace.role)}
      readySources={readySources}
      initialSelectedSourceIds={initialSelected}
      initialAiSettings={aiSettings}
      initialConversations={conversations}
      initialConversationId={matchedConversationId}
      initialMessages={initialMessages}
      showDevDiagnostics={isDevDiagnosticsEnabled()}
    />
  );
}
