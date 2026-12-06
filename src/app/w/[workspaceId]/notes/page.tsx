import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCachedSession, getCachedWorkspace } from "@/server/auth/request-context";
import { getDb } from "@/server/db/client";
import { canEditWorkspace } from "@/modules/workspaces/domain/types";
import {
  getWorkspaceNoteDetail,
  listWorkspaceNotes,
} from "@/modules/notes/application/notes-service";
import { NotesWorkspaceView } from "@/modules/notes/ui/notes-workspace-view";

export const metadata: Metadata = { title: "Vertex Notes" };
export const dynamic = "force-dynamic";

export default async function NotesModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ noteId?: string }>;
}) {
  const user = await getCachedSession();
  if (!user) redirect("/entrar");

  const { workspaceId } = await params;
  const sp = await searchParams;
  const ctx = await getCachedWorkspace(workspaceId);
  if (!ctx) notFound();

  const db = getDb();
  const initialNotes = await listWorkspaceNotes(db, { workspaceId });

  const targetId =
    sp.noteId && initialNotes.some((n) => n.id === sp.noteId)
      ? sp.noteId
      : initialNotes[0]?.id ?? null;

  let initialActiveNote = null;
  if (targetId) {
    try {
      initialActiveNote = await getWorkspaceNoteDetail(db, { workspaceId, noteId: targetId });
    } catch {
      initialActiveNote = null;
    }
  }

  return (
    <NotesWorkspaceView
      workspaceId={workspaceId}
      userId={user.id}
      canWrite={canEditWorkspace(ctx.workspace.role)}
      initialNotes={initialNotes}
      initialActiveNote={initialActiveNote}
    />
  );
}
