import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCachedSession, getCachedWorkspace } from "@/server/auth/request-context";
import { getDb } from "@/server/db/client";
import { getAiRuntimeStatus } from "@/server/ai/provider";
import { canEditWorkspace } from "@/modules/workspaces/domain/types";
import { getWorkspaceAiSettingsDTO } from "@/modules/intelligence/application/intelligence-service";
import {
  getWorkspaceDocumentDetail,
  listWorkspaceDocuments,
} from "@/modules/documents/application/documents-service";
import { DocumentsWorkspaceView } from "@/modules/documents/ui/documents-workspace-view";

export const metadata: Metadata = { title: "Vertex Documents" };
export const dynamic = "force-dynamic";

export default async function DocumentsModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ documentId?: string }>;
}) {
  const user = await getCachedSession();
  if (!user) redirect("/entrar");

  const { workspaceId } = await params;
  const sp = await searchParams;
  const ctx = await getCachedWorkspace(workspaceId);
  if (!ctx) notFound();

  const db = getDb();
  const [initialDocuments, aiSettings] = await Promise.all([
    listWorkspaceDocuments(db, { workspaceId }),
    getWorkspaceAiSettingsDTO(db, { workspaceId, userId: user.id }),
  ]);

  const targetId =
    sp.documentId && initialDocuments.some((d) => d.id === sp.documentId)
      ? sp.documentId
      : initialDocuments[0]?.id ?? null;

  let initialActiveDocument = null;
  if (targetId) {
    try {
      initialActiveDocument = await getWorkspaceDocumentDetail(db, {
        workspaceId,
        documentId: targetId,
      });
    } catch {
      initialActiveDocument = null;
    }
  }

  const aiRuntime = getAiRuntimeStatus();

  return (
    <DocumentsWorkspaceView
      workspaceId={workspaceId}
      userId={user.id}
      canWrite={canEditWorkspace(ctx.workspace.role)}
      aiAvailable={aiRuntime.generationAvailable}
      aiConsentGranted={aiSettings.consentGranted}
      initialDocuments={initialDocuments}
      initialActiveDocument={initialActiveDocument}
    />
  );
}
