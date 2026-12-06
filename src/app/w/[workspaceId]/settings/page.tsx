import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCachedSession, getCachedWorkspace } from "@/server/auth/request-context";
import { getDb } from "@/server/db/client";
import { getWorkspaceAiSettingsDTO } from "@/modules/intelligence/application/intelligence-service";
import { getAiRuntimeStatus } from "@/server/ai/provider";
import { isPrivateFileUploadAvailable, isVercelBlobConfigured } from "@/server/storage/private-blob";
import { WorkspaceSettingsView } from "@/modules/workspaces/ui/workspace-settings-view";

export const metadata: Metadata = { title: "Configurações" };
export const dynamic = "force-dynamic";

export default async function WorkspaceSettingsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await getCachedSession();
  if (!user) {
    redirect("/entrar");
  }

  const { workspaceId } = await params;
  const ctx = await getCachedWorkspace(workspaceId);
  if (!ctx) {
    notFound();
  }

  const db = getDb();
  const aiSettings = await getWorkspaceAiSettingsDTO(db, {
    workspaceId: ctx.workspace.id,
    userId: user.id,
  });

  const aiRuntime = getAiRuntimeStatus();
  const storageMode = isVercelBlobConfigured()
    ? "vercel-blob"
    : isPrivateFileUploadAvailable()
      ? "local-dev"
      : "unavailable";

  return (
    <WorkspaceSettingsView
      workspace={ctx.workspace}
      capabilities={{
        storageMode,
        aiConfigured: aiRuntime.generationAvailable,
      }}
      initialAiSettings={aiSettings}
    />
  );
}
