"use client";

import * as React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BookMarked,
  Check,
  Clock,
  ExternalLink,
  History,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  StickyNote,
  Trash2,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Input } from "@/design-system/primitives/input";
import { Dialog, DialogContent } from "@/design-system/primitives/dialog";
import { Badge, EmptyState, ErrorBanner, Skeleton } from "@/design-system/primitives/states";
import {
  clearLocalDraft,
  loadLocalDraft,
  saveLocalDraft,
} from "@/lib/local-drafts";
import type { TiptapDoc } from "@/modules/content-studio/domain/prosemirror";
import type { LinkableWorkspaceResourcesDTO } from "@/modules/content-studio/application/content-sync";
import type { VertexRichEditorHandle } from "@/modules/content-studio/ui/vertex-rich-editor";
import {
  CitationPickerDialog,
  InternalLinkPickerDialog,
} from "@/modules/content-studio/ui/citation-link-dialogs";
import type { NoteDetailDTO, NoteListItemDTO } from "../domain/types";

const VertexRichEditor = dynamic(
  () =>
    import("@/modules/content-studio/ui/vertex-rich-editor").then((m) => m.VertexRichEditor),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[360px] animate-pulse rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-6" />
    ),
  },
);

interface NotesWorkspaceViewProps {
  workspaceId: string;
  userId: string;
  canWrite: boolean;
  initialNotes: NoteListItemDTO[];
  initialActiveNote: NoteDetailDTO | null;
}

type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "conflict" | "offline_draft" | "error";

interface NoteDraftPayload {
  title: string;
  contentJson: TiptapDoc;
}

async function fetchNotesList(workspaceId: string, query: string): Promise<NoteListItemDTO[]> {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
  const res = await fetch(`/api/workspaces/${workspaceId}/notes${qs}`, { cache: "no-store" });
  const json = (await res.json()) as { data?: NoteListItemDTO[]; error?: { message: string } };
  if (!res.ok) throw new Error(json.error?.message ?? "Não foi possível carregar as notas.");
  return json.data ?? [];
}

async function fetchNoteDetail(workspaceId: string, noteId: string): Promise<NoteDetailDTO> {
  const res = await fetch(`/api/workspaces/${workspaceId}/notes/${noteId}`, { cache: "no-store" });
  const json = (await res.json()) as { data?: NoteDetailDTO; error?: { message: string } };
  if (!res.ok || !json.data) {
    throw new Error(json.error?.message ?? "Não foi possível abrir a nota.");
  }
  return json.data;
}

async function fetchWorkspaceResources(workspaceId: string): Promise<LinkableWorkspaceResourcesDTO> {
  const res = await fetch(`/api/workspaces/${workspaceId}/resources`, { cache: "no-store" });
  const json = (await res.json()) as {
    data?: LinkableWorkspaceResourcesDTO;
    error?: { message: string };
  };
  if (!res.ok || !json.data) {
    throw new Error(json.error?.message ?? "Não foi possível carregar recursos do workspace.");
  }
  return json.data;
}

export function NotesWorkspaceView({
  workspaceId,
  userId,
  canWrite,
  initialNotes,
  initialActiveNote,
}: NotesWorkspaceViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [search, setSearch] = React.useState("");
  const [selectedNoteId, setSelectedNoteId] = React.useState<string | null>(
    initialActiveNote?.id ?? initialNotes[0]?.id ?? null,
  );
  const [activeNote, setActiveNote] = React.useState<NoteDetailDTO | null>(initialActiveNote);
  const [loadingDetail, setLoadingDetail] = React.useState(false);

  // Estado editável da nota aberta
  const [title, setTitle] = React.useState(initialActiveNote?.title ?? "");
  const [contentJson, setContentJson] = React.useState<TiptapDoc | null>(
    initialActiveNote?.contentJson ?? null,
  );
  const [revision, setRevision] = React.useState<number>(initialActiveNote?.revision ?? 1);
  const [editorContentKey, setEditorContentKey] = React.useState<string>(
    initialActiveNote ? `${initialActiveNote.id}:r${initialActiveNote.revision}` : "empty",
  );

  const [saveStatus, setSaveStatus] = React.useState<SaveStatus>("idle");
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [conflictServerRev, setConflictServerRev] = React.useState<number | null>(null);
  const [recoverableDraft, setRecoverableDraft] = React.useState<NoteDraftPayload | null>(null);

  const [citationPickerOpen, setCitationPickerOpen] = React.useState(false);
  const [linkPickerOpen, setLinkPickerOpen] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<NoteListItemDTO | null>(null);
  const [checkpointLabel, setCheckpointLabel] = React.useState("");
  const [busyAction, setBusyAction] = React.useState(false);

  const editorRef = React.useRef<VertexRichEditorHandle | null>(null);
  const autosaveTimerRef = React.useRef<number | null>(null);
  const latestStateRef = React.useRef({
    noteId: selectedNoteId,
    title,
    contentJson,
    revision,
  });

  React.useEffect(() => {
    latestStateRef.current = { noteId: selectedNoteId, title, contentJson, revision };
  }, [selectedNoteId, title, contentJson, revision]);

  const notesQuery = useQuery({
    queryKey: ["workspace-notes", workspaceId, search],
    queryFn: () => fetchNotesList(workspaceId, search),
    initialData: search.trim() === "" ? initialNotes : undefined,
  });

  const resourcesQuery = useQuery({
    queryKey: ["workspace-linkable-resources", workspaceId],
    queryFn: () => fetchWorkspaceResources(workspaceId),
    enabled: citationPickerOpen || linkPickerOpen,
  });

  const hydrateNoteIntoEditor = React.useCallback(
    (note: NoteDetailDTO, forceKeySuffix?: string) => {
      setActiveNote(note);
      setTitle(note.title);
      setContentJson(note.contentJson);
      setRevision(note.revision);
      setSaveStatus("idle");
      setSaveError(null);
      setConflictServerRev(null);
      setEditorContentKey(`${note.id}:r${note.revision}${forceKeySuffix ?? ""}`);

      const draft = loadLocalDraft<NoteDraftPayload>({
        userId,
        workspaceId,
        kind: "note",
        resourceId: note.id,
      });
      if (draft && draft.baseRevision >= note.revision) {
        setRecoverableDraft(draft.payload);
      } else {
        setRecoverableDraft(null);
      }
    },
    [userId, workspaceId],
  );

  // Carrega detalhes ao trocar de nota selecionada
  const selectNote = React.useCallback(
    async (noteId: string) => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      setSelectedNoteId(noteId);
      setLoadingDetail(true);
      setSaveError(null);
      try {
        const detail = await fetchNoteDetail(workspaceId, noteId);
        hydrateNoteIntoEditor(detail);
        router.replace(`/w/${workspaceId}/notes?noteId=${noteId}`, { scroll: false });
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : "Erro ao carregar nota.");
      } finally {
        setLoadingDetail(false);
      }
    },
    [workspaceId, hydrateNoteIntoEditor, router],
  );

  // Persiste nota com controle otimista de concorrência (expectedRevision -> HTTP 409)
  const persistNote = React.useCallback(
    async (overrideRevision?: number) => {
      const snap = latestStateRef.current;
      if (!canWrite || !snap.noteId || !snap.contentJson) return;
      const cleanTitle = snap.title.trim() || "Nota sem título";
      const expectedRevision = overrideRevision ?? snap.revision;

      setSaveStatus("saving");
      setSaveError(null);

      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/notes/${snap.noteId}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: cleanTitle,
            contentJson: snap.contentJson,
            expectedRevision,
          }),
        });

        const json = (await res.json()) as {
          data?: NoteDetailDTO;
          error?: { code?: string; message?: string; meta?: { currentRevision?: number } };
        };

        if (res.status === 409) {
          setSaveStatus("conflict");
          setConflictServerRev(json.error?.meta?.currentRevision ?? expectedRevision + 1);
          setSaveError(
            json.error?.message ??
              "Conflito de revisão detectado: esta nota foi alterada em outra sessão.",
          );
          saveLocalDraft<NoteDraftPayload>({
            userId,
            workspaceId,
            kind: "note",
            resourceId: snap.noteId,
            baseRevision: expectedRevision,
            payload: { title: cleanTitle, contentJson: snap.contentJson },
          });
          return;
        }

        if (res.status === 401 || res.status === 403) {
          // Sessão revogada/sem permissão: nunca regrava rascunho privado em localStorage
          clearLocalDraft({ userId, workspaceId, kind: "note", resourceId: snap.noteId });
          setSaveStatus("error");
          setSaveError(
            json.error?.message ?? "Sessão encerrada ou sem permissão para salvar esta nota.",
          );
          return;
        }

        if (!res.ok || !json.data) {
          throw new Error(json.error?.message ?? "Falha ao salvar nota.");
        }

        const updated = json.data;
        setActiveNote(updated);
        setRevision(updated.revision);
        setConflictServerRev(null);
        setSaveStatus("saved");
        clearLocalDraft({
          userId,
          workspaceId,
          kind: "note",
          resourceId: updated.id,
        });
        setRecoverableDraft(null);
        void queryClient.invalidateQueries({ queryKey: ["workspace-notes", workspaceId] });
      } catch (err) {
        saveLocalDraft<NoteDraftPayload>({
          userId,
          workspaceId,
          kind: "note",
          resourceId: snap.noteId,
          baseRevision: expectedRevision,
          payload: { title: cleanTitle, contentJson: snap.contentJson },
        });
        const isNetwork = err instanceof TypeError;
        setSaveStatus(isNetwork ? "offline_draft" : "error");
        setSaveError(
          isNetwork
            ? "Sem conexão no momento. Rascunho salvo localmente para recuperação."
            : err instanceof Error
              ? err.message
              : "Falha ao salvar nota.",
        );
      }
    },
    [canWrite, workspaceId, userId, queryClient],
  );

  const scheduleAutosave = React.useCallback(
    (nextTitle: string, nextDoc: TiptapDoc) => {
      if (!canWrite || !selectedNoteId) return;
      setSaveStatus("dirty");
      saveLocalDraft<NoteDraftPayload>({
        userId,
        workspaceId,
        kind: "note",
        resourceId: selectedNoteId,
        baseRevision: latestStateRef.current.revision,
        payload: { title: nextTitle, contentJson: nextDoc },
      });

      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      autosaveTimerRef.current = window.setTimeout(() => {
        void persistNote();
      }, 700);
    },
    [canWrite, selectedNoteId, userId, workspaceId, persistNote],
  );

  React.useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, []);

  const handleCreateNote = async () => {
    if (!canWrite) return;
    setBusyAction(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/notes`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "Nova nota de pesquisa" }),
      });
      const json = (await res.json()) as { data?: NoteDetailDTO; error?: { message: string } };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Não foi possível criar a nota.");
      }
      setSelectedNoteId(json.data.id);
      hydrateNoteIntoEditor(json.data, ":new");
      await queryClient.invalidateQueries({ queryKey: ["workspace-notes", workspaceId] });
      router.replace(`/w/${workspaceId}/notes?noteId=${json.data.id}`, { scroll: false });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Erro ao criar nota.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteNote = async () => {
    if (!deleteTarget) return;
    setBusyAction(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/notes/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: { message: string } };
        throw new Error(json.error?.message ?? "Não foi possível excluir a nota.");
      }
      clearLocalDraft({ userId, workspaceId, kind: "note", resourceId: deleteTarget.id });
      const remaining = (notesQuery.data ?? []).filter((n) => n.id !== deleteTarget.id);
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["workspace-notes", workspaceId] });
      if (selectedNoteId === deleteTarget.id) {
        const next = remaining[0];
        if (next) {
          void selectNote(next.id);
        } else {
          setSelectedNoteId(null);
          setActiveNote(null);
          setContentJson(null);
          setTitle("");
        }
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Erro ao excluir nota.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveCheckpoint = async () => {
    if (!activeNote || !canWrite) return;
    setBusyAction(true);
    setSaveError(null);
    try {
      if (saveStatus === "dirty") {
        await persistNote();
      }
      const res = await fetch(`/api/workspaces/${workspaceId}/notes/${activeNote.id}/versions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "checkpoint",
          label: checkpointLabel.trim() || undefined,
        }),
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Falha ao salvar checkpoint.");
      setCheckpointLabel("");
      const refreshed = await fetchNoteDetail(workspaceId, activeNote.id);
      setActiveNote(refreshed);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Erro ao criar checkpoint.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!activeNote || !canWrite) return;
    setBusyAction(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/notes/${activeNote.id}/versions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "restore",
          versionId,
          expectedRevision: revision,
        }),
      });
      const json = (await res.json()) as { data?: NoteDetailDTO; error?: { message: string } };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Não foi possível restaurar esta versão.");
      }
      hydrateNoteIntoEditor(json.data, `:restored-${json.data.updatedAt}`);
      await queryClient.invalidateQueries({ queryKey: ["workspace-notes", workspaceId] });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Erro ao restaurar versão.");
    } finally {
      setBusyAction(false);
    }
  };

  const notesList = notesQuery.data ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-col justify-between gap-3 border-b border-border-subtle pb-5 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-action">
            Escrita em blocos
          </p>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-[-0.025em] text-fg sm:text-[26px]">
              Vertex Notes
            </h1>
          </div>
          <p className="text-sm text-fg-secondary">
            Citações verificáveis, links internos no Graph 3D, autosave seguro e checkpoints
            restauráveis.
          </p>
        </div>

        {canWrite ? (
          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleCreateNote()}
            loading={busyAction}
          >
            {!busyAction ? <Plus className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            Nova nota
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Lista lateral de notas */}
        <aside className="space-y-3 lg:col-span-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar notas..."
              aria-label="Filtrar notas do workspace"
              className="h-9 pl-8 text-xs"
            />
          </div>

          <div className="vertex-card max-h-[68vh] space-y-1.5 overflow-y-auto rounded-[var(--radius-panel)] p-2">
            {notesQuery.isLoading ? (
              <div className="space-y-2 p-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : notesList.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-fg-muted">
                {search.trim()
                  ? "Nenhuma nota corresponde ao filtro."
                  : "Nenhuma nota neste workspace ainda."}
              </p>
            ) : (
              notesList.map((note) => {
                const isSelected = note.id === selectedNoteId;
                return (
                  <div
                    key={note.id}
                    className={`group relative flex items-start justify-between gap-2 rounded-[var(--radius-control)] border px-3 py-2.5 transition-all duration-[var(--duration-quick)] ${
                      isSelected
                        ? "border-action/40 bg-surface-muted/90 shadow-[var(--shadow-subtle)]"
                        : "border-transparent hover:border-border-subtle hover:bg-surface-muted/45"
                    }`}
                  >
                    {isSelected ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 bottom-2 left-0 w-[2.5px] rounded-r-full bg-action"
                      />
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void selectNote(note.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate text-xs font-semibold text-fg">
                        {note.title}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-[11px] text-fg-secondary">
                        {note.excerpt}
                      </span>
                      <span className="mt-1 block font-mono text-[10px] text-fg-muted">
                        rev. {note.revision} · {note.citationCount}{" "}
                        {note.citationCount === 1 ? "citação" : "citações"}
                      </span>
                    </button>
                    {canWrite ? (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(note)}
                        aria-label={`Excluir nota ${note.title}`}
                        className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-fg-muted opacity-70 hover:bg-danger/10 hover:text-danger group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Área central do editor */}
        <section className="space-y-4 lg:col-span-6">
          {loadingDetail ? (
            <Skeleton className="h-[460px] w-full" />
          ) : !activeNote || !contentJson ? (
            <EmptyState
              icon={<StickyNote className="h-6 w-6" aria-hidden="true" />}
              title="Crie sua primeira nota"
              description="Organize ideias, trechos citados das fontes e conexões que aparecem automaticamente no Vertex Graph 3D."
              action={
                canWrite ? (
                  <Button variant="primary" onClick={() => void handleCreateNote()} disabled={busyAction}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Criar nota
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              {/* Barra de título + status de salvamento */}
              <div className="vertex-card space-y-2 rounded-[var(--radius-panel)] px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusPill status={saveStatus} revision={revision} />
                    <span className="font-mono text-[11px] text-fg-muted">
                      Atualizado em {new Date(activeNote.updatedAt).toLocaleTimeString("pt-BR")}
                    </span>
                  </div>
                  {canWrite ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void persistNote()}
                      loading={saveStatus === "saving"}
                    >
                      {saveStatus !== "saving" ? (
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : null}
                      Salvar agora
                    </Button>
                  ) : null}
                </div>

                <input
                  value={title}
                  disabled={!canWrite}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setTitle(nextTitle);
                    if (contentJson) scheduleAutosave(nextTitle, contentJson);
                  }}
                  aria-label="Título da nota"
                  placeholder="Título da nota..."
                  className="w-full bg-transparent py-1 text-xl font-semibold tracking-[-0.02em] text-fg placeholder:text-fg-muted focus:outline-none"
                />
              </div>

              {/* Banner de recuperação de rascunho local */}
              {recoverableDraft ? (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-warning/40 bg-warning/10 px-4 py-2.5 text-xs text-fg"
                >
                  <span>Existe um rascunho local não sincronizado para esta nota.</span>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setTitle(recoverableDraft.title);
                        setContentJson(recoverableDraft.contentJson);
                        setEditorContentKey(`${activeNote.id}:draft-${Date.now()}`);
                        setSaveStatus("dirty");
                        setRecoverableDraft(null);
                      }}
                    >
                      Restaurar rascunho
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        clearLocalDraft({
                          userId,
                          workspaceId,
                          kind: "note",
                          resourceId: activeNote.id,
                        });
                        setRecoverableDraft(null);
                      }}
                    >
                      Descartar
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Banner de conflito HTTP 409 */}
              {saveStatus === "conflict" ? (
                <div
                  role="alert"
                  className="space-y-3 rounded-[var(--radius-panel)] border border-danger/50 bg-danger/10 p-4 text-xs text-fg"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="font-semibold text-danger">
                        Conflito de revisão (HTTP 409) — servidor está na rev. {conflictServerRev}
                      </p>
                      <p className="text-fg-secondary">
                        Para evitar sobrescrita silenciosa, escolha se deseja carregar a revisão do
                        servidor ou aplicar suas alterações locais por cima da rev.{" "}
                        {conflictServerRev}.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void selectNote(activeNote.id)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Recarregar versão do servidor
                    </Button>
                    {conflictServerRev ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void persistNote(conflictServerRev)}
                      >
                        Aplicar minha versão (rev. {conflictServerRev + 1})
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : saveError ? (
                <ErrorBanner title="Atenção ao salvar" message={saveError} />
              ) : null}

              <VertexRichEditor
                workspaceId={workspaceId}
                mode="note"
                initialContent={contentJson}
                contentKey={editorContentKey}
                editable={canWrite}
                editorRef={editorRef}
                onChange={(nextDoc) => {
                  setContentJson(nextDoc);
                  scheduleAutosave(title, nextDoc);
                }}
                onOpenCitationPicker={() => setCitationPickerOpen(true)}
                onOpenInternalLinkPicker={() => setLinkPickerOpen(true)}
              />
            </>
          )}
        </section>

        {/* Inspetor lateral: Citações verificáveis + Histórico de checkpoints */}
        <aside className="space-y-4 lg:col-span-3">
          <section className="vertex-card space-y-3 rounded-[var(--radius-panel)] p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-fg-muted">
                <BookMarked className="h-3.5 w-3.5 text-action" aria-hidden="true" />
                Citações ({activeNote?.citations.length ?? 0})
              </h2>
            </div>

            {!activeNote || activeNote.citations.length === 0 ? (
              <p className="text-xs text-fg-muted">
                Use &ldquo;Citar fonte&rdquo; ou digite &ldquo;/&rdquo; no editor para anexar
                trechos verificáveis e conectar esta nota no Graph 3D.
              </p>
            ) : (
              <ul className="space-y-2">
                {activeNote.citations.map((cit) => (
                  <li
                    key={cit.id}
                    className="space-y-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-bg/60 p-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="font-medium text-fg">{cit.sourceTitle}</span>
                      <Badge
                        tone={
                          cit.status === "valid"
                            ? "success"
                            : cit.status === "outdated"
                              ? "warning"
                              : "danger"
                        }
                      >
                        {cit.status === "valid"
                          ? "Válida"
                          : cit.status === "outdated"
                            ? "Desatualizada"
                            : "Fonte removida"}
                      </Badge>
                    </div>
                    <p className="line-clamp-3 text-[11px] text-fg-secondary">
                      &ldquo;{cit.excerpt}&rdquo;
                    </p>
                    <div className="flex items-center justify-between font-mono text-[10px] text-fg-muted">
                      <span>p. {cit.pageStart}</span>
                      {cit.status !== "source_deleted" ? (
                        <Link
                          href={`/w/${workspaceId}/sources/${cit.sourceId}${cit.chunkId ? `?chunk=${cit.chunkId}&page=${cit.pageStart}` : `?page=${cit.pageStart}`}`}
                          className="inline-flex items-center gap-1 text-action hover:underline"
                        >
                          Abrir fonte
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      ) : (
                        <span className="text-danger">Fonte excluída do workspace</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="vertex-card space-y-3 rounded-[var(--radius-panel)] p-4">
            <h2 className="flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-fg-muted">
              <History className="h-3.5 w-3.5 text-action" aria-hidden="true" />
              Versões ({activeNote?.versions.length ?? 0})
            </h2>

            {activeNote && canWrite ? (
              <div className="flex gap-1.5">
                <Input
                  value={checkpointLabel}
                  onChange={(e) => setCheckpointLabel(e.target.value)}
                  placeholder="Rótulo do checkpoint..."
                  aria-label="Rótulo do checkpoint da nota"
                  className="h-8 text-xs"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleSaveCheckpoint()}
                  disabled={busyAction}
                  className="shrink-0"
                >
                  Salvar
                </Button>
              </div>
            ) : null}

            {!activeNote || activeNote.versions.length === 0 ? (
              <p className="text-xs text-fg-muted">Nenhum checkpoint registrado ainda.</p>
            ) : (
              <ul className="max-h-60 space-y-1.5 overflow-y-auto">
                {activeNote.versions.map((ver) => (
                  <li
                    key={ver.id}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border-subtle bg-bg/50 px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="block truncate font-medium text-fg">
                        v{ver.versionNumber} · {ver.label ?? "Checkpoint"}
                      </span>
                      <span className="block font-mono text-[10px] text-fg-muted">
                        {new Date(ver.createdAt).toLocaleString("pt-BR")}
                      </span>
                    </div>
                    {canWrite ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busyAction}
                        onClick={() => void handleRestoreVersion(ver.id)}
                        className="h-7 shrink-0 px-2 text-[11px]"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Restaurar
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <CitationPickerDialog
        open={citationPickerOpen}
        onOpenChange={setCitationPickerOpen}
        resources={resourcesQuery.data}
        isLoading={resourcesQuery.isLoading}
        onSelect={(cit) => editorRef.current?.insertCitation(cit)}
      />

      <InternalLinkPickerDialog
        open={linkPickerOpen}
        onOpenChange={setLinkPickerOpen}
        resources={resourcesQuery.data}
        isLoading={resourcesQuery.isLoading}
        excludeId={activeNote?.id}
        onSelect={(link) => editorRef.current?.insertInternalLink(link)}
      />

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent
          title="Excluir nota"
          description={
            deleteTarget
              ? `Tem certeza que deseja excluir "${deleteTarget.title}"? Ela também será removida do Vertex Graph.`
              : undefined
          }
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancelar
            </Button>
            <Button variant="danger" disabled={busyAction} onClick={() => void handleDeleteNote()}>
              {busyAction ? "Excluindo..." : "Confirmar exclusão"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatusPill({ status, revision }: { status: SaveStatus; revision: number }) {
  if (status === "saving") {
    return (
      <Badge tone="action">
        <Clock className="mr-1 h-3 w-3" aria-hidden="true" />
        Salvando…
      </Badge>
    );
  }
  if (status === "saved") {
    return (
      <Badge tone="success">
        <Check className="mr-1 h-3 w-3" aria-hidden="true" />
        Salvo · rev. {revision}
      </Badge>
    );
  }
  if (status === "dirty") {
    return <Badge tone="warning">Alterações pendentes · rev. {revision}</Badge>;
  }
  if (status === "conflict") {
    return <Badge tone="danger">Conflito 409</Badge>;
  }
  if (status === "offline_draft") {
    return <Badge tone="warning">Rascunho local</Badge>;
  }
  if (status === "error") {
    return <Badge tone="danger">Erro ao salvar</Badge>;
  }
  return <Badge>rev. {revision}</Badge>;
}
