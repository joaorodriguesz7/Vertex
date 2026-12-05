import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getOptionalSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId } from "@/server/security/errors";
import { DrizzleWorkspaceRepository } from "@/modules/workspaces/infrastructure/drizzle-workspace-repository";
import { getWorkspaceUseCase } from "@/modules/workspaces/application/use-cases";
import { getWorkspaceAiSettingsDTO } from "@/modules/intelligence/application/intelligence-service";
import { WorkspaceSettingsView } from "@/modules/workspaces/ui/workspace-settings-view";

export default async function WorkspaceSettingsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await getOptionalSession(await headers());
  if (!user) {
    redirect("/entrar");
  }

  const { workspaceId } = await params;
  const db = getDb();
  const repo = new DrizzleWorkspaceRepository(db);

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

  const aiSettings = await getWorkspaceAiSettingsDTO(db, {
    workspaceId: workspace.id,
    userId: user.id,
  });

  return (
    <WorkspaceSettingsView
      workspace={workspace}
      capabilities={{
        blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim()),
        aiConfigured: Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()),
      }}
      initialAiSettings={aiSettings}
    />
  );
}
