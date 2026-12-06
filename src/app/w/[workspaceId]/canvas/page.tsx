import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCachedSession, getCachedWorkspace } from "@/server/auth/request-context";
import { getDb } from "@/server/db/client";
import { canEditWorkspace } from "@/modules/workspaces/domain/types";
import {
  getWorkspaceCanvasDetail,
  listWorkspaceCanvases,
} from "@/modules/canvas/application/canvas-service";
import { CanvasWorkspaceView } from "@/modules/canvas/ui/canvas-workspace-view";

export const metadata: Metadata = { title: "Vertex Canvas" };
export const dynamic = "force-dynamic";

export default async function CanvasModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ canvasId?: string }>;
}) {
  const user = await getCachedSession();
  if (!user) redirect("/entrar");

  const { workspaceId } = await params;
  const sp = await searchParams;
  const ctx = await getCachedWorkspace(workspaceId);
  if (!ctx) notFound();

  const db = getDb();
  const initialCanvases = await listWorkspaceCanvases(db, { workspaceId });

  const targetId =
    sp.canvasId && initialCanvases.some((c) => c.id === sp.canvasId)
      ? sp.canvasId
      : initialCanvases[0]?.id ?? null;

  let initialActiveCanvas = null;
  if (targetId) {
    try {
      initialActiveCanvas = await getWorkspaceCanvasDetail(db, {
        workspaceId,
        canvasId: targetId,
      });
    } catch {
      initialActiveCanvas = null;
    }
  }

  return (
    <CanvasWorkspaceView
      workspaceId={workspaceId}
      canWrite={canEditWorkspace(ctx.workspace.role)}
      initialCanvases={initialCanvases}
      initialActiveCanvas={initialActiveCanvas}
    />
  );
}
