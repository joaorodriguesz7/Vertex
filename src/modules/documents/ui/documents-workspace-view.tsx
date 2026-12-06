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
  Download,
  ExternalLink,
  FileText,
  History,
  ListTree,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Input } from "@/design-system/primitives/input";
import { Dialog, DialogContent } from "@/design-system/primitives/dialog";
import { Badge, EmptyState, ErrorBanner, Skeleton } from "@/design-system/primitives/states";
import { clearLocalDraft, loadLocalDraft, saveLocalDraft } from "@/lib/local-drafts";
import {
  extractOutlineFromDoc,
  type OutlineHeading,
  type TiptapDoc,
} from "@/modules/content-studio/domain/prosemirror";
import type { LinkableWorkspaceResourcesDTO } from "@/modules/content-studio/application/content-sync";
import type {
  EditorSelectionSnapshot,
  VertexRichEditorHandle,
} from "@/modules/content-studio/ui/vertex-rich-editor";
import {
  CitationPickerDialog,
  InternalLinkPickerDialog,
} from "@/modules/content-studio/ui/citation-link-dialogs";
import type {
  DocumentAiSuggestionDTO,
  DocumentDetailDTO,
  DocumentListItemDTO,
} from "../domain/types";

const VertexRichEditor = dynamic(
  () =>
    import("@/modules/content-studio/ui/vertex-rich-editor").then((m) => m.VertexRichEditor),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[420px] animate-pulse rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-6" />
    ),
  },
);

interface DocumentsWorkspaceViewProps {
  workspaceId: string;
  userId: string;
  canWrite: boolean;
  aiAvailable: boolean;
  aiConsentGranted: boolean;
  initialDocuments: DocumentListItemDTO[];
  initialActiveDocument: DocumentDetailDTO | null;
}

type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "conflict" | "offline_draft" | "error";

interface DocDraftPayload {
  title: string;
  subtitle: string;
  contentJson: TiptapDoc;
}

interface PendingAiDiff {
  selection: EditorSelectionSnapshot;
  suggestion: DocumentAiSuggestionDTO;
}

async function fetchDocumentsList(
  workspaceId: string,
  query: string,
): Promise<DocumentListItemDTO[]> {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
  const res = await fetch(`/api/workspaces/${workspaceId}/documents${qs}`, { cache: "no-store" });
  const json = (await res.json()) as {
    data?: DocumentListItemDTO[];
    error?: { message: string };
  };
  if (!res.ok) throw new Error(json.error?.message ?? "Não foi possível carregar os documentos.");
  return json.data ?? [];
}

async function fetchDocumentDetail(
  workspaceId: string,
  documentId: string,
): Promise<DocumentDetailDTO> {
  const res = await fetch(`/api/workspaces/${workspaceId}/documents/${documentId}`, {
    cache: "no-store",
  });
  const json = (await res.json()) as { data?: DocumentDetailDTO; error?: { message: string } };
  if (!res.ok || !json.data) {
    throw new Error(json.error?.message ?? "Não foi possível abrir o documento.");
  }
  return json.data;
}

async function fetchWorkspaceResources(
  workspaceId: string,
): Promise<LinkableWorkspaceResourcesDTO> {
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

export function DocumentsWorkspaceView({
  workspaceId,
  userId,
  canWrite,
  aiAvailable,
  aiConsentGranted,
  initialDocuments,
  initialActiveDocument,
}: DocumentsWorkspaceViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [search, setSearch] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(
    initialActiveDocument?.id ?? initialDocuments[0]?.id ?? null,
  );
  const [activeDoc, setActiveDoc] = React.useState<DocumentDetailDTO | null>(initialActiveDocument);
  const [loadingDetail, setLoadingDetail] = React.useState(false);

  const [title, setTitle] = React.useState(initialActiveDocument?.title ?? "");
  const [subtitle, setSubtitle] = React.useState(initialActiveDocument?.subtitle ?? "");
  const [contentJson, setContentJson] = React.useState<TiptapDoc | null>(
    initialActiveDocument?.contentJson ?? null,
  );
  const [outline, setOutline] = React.useState<OutlineHeading[]>(
    initialActiveDocument?.outline ?? [],
  );
  const [revision, setRevision] = React.useState(initialActiveDocument?.revision ?? 1);
  const [editorContentKey, setEditorContentKey] = React.useState(
    initialActiveDocument ? `${initialActiveDocument.id}:r${initialActiveDocument.revision}` : "empty",
  );

  const [saveStatus, setSaveStatus] = React.useState<SaveStatus>("idle");
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [conflictServerRev, setConflictServerRev] = React.useState<number | null>(null);
  const [recoverableDraft, setRecoverableDraft] = React.useState<DocDraftPayload | null>(null);

  const [rightTab, setRightTab] = React.useState<"outline" | "references" | "versions">("outline");
  const [citationPickerOpen, setCitationPickerOpen] = React.useState(false);
  const [linkPickerOpen, setLinkPickerOpen] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<DocumentListItemDTO | null>(null);
  const [checkpointLabel, setCheckpointLabel] = React.useState("");
  const [busyAction, setBusyAction] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);

  // Estado de sugestão IA revisável em diff
  const [aiDialogSelection, setAiDialogSelection] =
    React.useState<EditorSelectionSnapshot | null>(null);
  const [aiInstruction, setAiInstruction] = React.useState<
    "clarify" | "summarize" | "editorial_tone" | "grammar"
  >("clarify");
  const [aiLoading, setAiLoading] = React.useState(false);
  const [aiError, setAiError] = React.useState<string | null>(null);
  const [pendingDiff, setPendingDiff] = React.useState<PendingAiDiff | null>(null);

  const editorRef = React.useRef<VertexRichEditorHandle | null>(null);
  const autosaveTimerRef = React.useRef<number | null>(null);
  const latestRef = React.useRef({
    docId: selectedId,
    title,
    subtitle,
    contentJson,
    revision,
  });

  React.useEffect(() => {
    latestRef.current = { docId: selectedId, title, subtitle, contentJson, revision };
  }, [selectedId, title, subtitle, contentJson, revision]);

  const docsQuery = useQuery({
    queryKey: ["workspace-documents", workspaceId, search],
    queryFn: () => fetchDocumentsList(workspaceId, search),
    initialData: search.trim() === "" ? initialDocuments : undefined,
  });

  const resourcesQuery = useQuery({
    queryKey: ["workspace-linkable-resources", workspaceId],
    queryFn: () => fetchWorkspaceResources(workspaceId),
    enabled: citationPickerOpen || linkPickerOpen,
  });

  const hydrateDocument = React.useCallback(
    (doc: DocumentDetailDTO, keySuffix?: string) => {
      setActiveDoc(doc);
      setTitle(doc.title);
      setSubtitle(doc.subtitle ?? "");
      setContentJson(doc.contentJson);
      setOutline(doc.outline);
      setRevision(doc.revision);
      setSaveStatus("idle");
      setSaveError(null);
      setConflictServerRev(null);
      setPendingDiff(null);
      setEditorContentKey(`${doc.id}:r${doc.revision}${keySuffix ?? ""}`);

      const draft = loadLocalDraft<DocDraftPayload>({
        userId,
        workspaceId,
        kind: "document",
        resourceId: doc.id,
      });
      if (draft && draft.baseRevision >= doc.revision) {
        setRecoverableDraft(draft.payload);
      } else {
        setRecoverableDraft(null);
      }
    },
    [userId, workspaceId],
  );

  const selectDocument = React.useCallback(
    async (docId: string) => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      setSelectedId(docId);
      setLoadingDetail(true);
      setSaveError(null);
      try {
        const detail = await fetchDocumentDetail(workspaceId, docId);
        hydrateDocument(detail);
        router.replace(`/w/${workspaceId}/documents?documentId=${docId}`, { scroll: false });
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : "Erro ao abrir documento.");
      } finally {
        setLoadingDetail(false);
      }
    },
    [workspaceId, hydrateDocument, router],
  );

  const persistDocument = React.useCallback(
    async (overrideRevision?: number): Promise<DocumentDetailDTO | null> => {
      const snap = latestRef.current;
      if (!canWrite || !snap.docId || !snap.contentJson) return null;

      const cleanTitle = snap.title.trim() || "Documento sem título";
      const cleanSubtitle = snap.subtitle.trim() || null;
      const expectedRevision = overrideRevision ?? snap.revision;

      setSaveStatus("saving");
      setSaveError(null);

      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/documents/${snap.docId}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: cleanTitle,
            subtitle: cleanSubtitle,
            contentJson: snap.contentJson,
            expectedRevision,
          }),
        });

        const json = (await res.json()) as {
          data?: DocumentDetailDTO;
          error?: { code?: string; message?: string; meta?: { currentRevision?: number } };
        };

        if (res.status === 409) {
          setSaveStatus("conflict");
          setConflictServerRev(json.error?.meta?.currentRevision ?? expectedRevision + 1);
          setSaveError(
            json.error?.message ??
              "Conflito de revisão detectado: este documento foi atualizado em outra sessão.",
          );
          saveLocalDraft<DocDraftPayload>({
            userId,
            workspaceId,
            kind: "document",
            resourceId: snap.docId,
            baseRevision: expectedRevision,
            payload: { title: cleanTitle, subtitle: snap.subtitle, contentJson: snap.contentJson },
          });
          return null;
        }

        if (res.status === 401 || res.status === 403) {
          clearLocalDraft({ userId, workspaceId, kind: "document", resourceId: snap.docId });
          setSaveStatus("error");
          setSaveError(
            json.error?.message ?? "Sessão encerrada ou sem permissão para salvar este documento.",
          );
          return null;
        }

        if (!res.ok || !json.data) {
          throw new Error(json.error?.message ?? "Falha ao salvar documento.");
        }

        const updated = json.data;
        setActiveDoc(updated);
        setOutline(updated.outline);
        setRevision(updated.revision);
        setConflictServerRev(null);
        setSaveStatus("saved");
        clearLocalDraft({ userId, workspaceId, kind: "document", resourceId: updated.id });
        setRecoverableDraft(null);
        void queryClient.invalidateQueries({ queryKey: ["workspace-documents", workspaceId] });
        return updated;
      } catch (err) {
        saveLocalDraft<DocDraftPayload>({
          userId,
          workspaceId,
          kind: "document",
          resourceId: snap.docId,
          baseRevision: expectedRevision,
          payload: { title: cleanTitle, subtitle: snap.subtitle, contentJson: snap.contentJson },
        });
        const isNetwork = err instanceof TypeError;
        setSaveStatus(isNetwork ? "offline_draft" : "error");
        setSaveError(
          isNetwork
            ? "Sem conexão no momento. Rascunho salvo localmente."
            : err instanceof Error
              ? err.message
              : "Falha ao salvar documento.",
        );
        return null;
      }
    },
    [canWrite, workspaceId, userId, queryClient],
  );

  const scheduleAutosave = React.useCallback(
    (nextTitle: string, nextSubtitle: string, nextDoc: TiptapDoc) => {
      if (!canWrite || !selectedId) return;
      setSaveStatus("dirty");
      saveLocalDraft<DocDraftPayload>({
        userId,
        workspaceId,
        kind: "document",
        resourceId: selectedId,
        baseRevision: latestRef.current.revision,
        payload: { title: nextTitle, subtitle: nextSubtitle, contentJson: nextDoc },
      });

      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      autosaveTimerRef.current = window.setTimeout(() => {
        void persistDocument();
      }, 750);
    },
    [canWrite, selectedId, userId, workspaceId, persistDocument],
  );

  React.useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  const handleCreateDocument = async () => {
    if (!canWrite) return;
    setBusyAction(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/documents`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "Novo documento editorial",
          subtitle: "Síntese estruturada com referências verificadas",
        }),
      });
      const json = (await res.json()) as { data?: DocumentDetailDTO; error?: { message: string } };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Não foi possível criar o documento.");
      }
      setSelectedId(json.data.id);
      hydrateDocument(json.data, ":new");
      await queryClient.invalidateQueries({ queryKey: ["workspace-documents", workspaceId] });
      router.replace(`/w/${workspaceId}/documents?documentId=${json.data.id}`, { scroll: false });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Erro ao criar documento.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteDocument = async () => {
    if (!deleteTarget) return;
    setBusyAction(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/documents/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: { message: string } };
        throw new Error(json.error?.message ?? "Não foi possível excluir o documento.");
      }
      clearLocalDraft({ userId, workspaceId, kind: "document", resourceId: deleteTarget.id });
      const remaining = (docsQuery.data ?? []).filter((d) => d.id !== deleteTarget.id);
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["workspace-documents", workspaceId] });
      if (selectedId === deleteTarget.id) {
        const next = remaining[0];
        if (next) {
          void selectDocument(next.id);
        } else {
          setSelectedId(null);
          setActiveDoc(null);
          setContentJson(null);
          setTitle("");
          setSubtitle("");
          setOutline([]);
        }
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Erro ao excluir documento.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveCheckpoint = async () => {
    if (!activeDoc || !canWrite) return;
    setBusyAction(true);
    setSaveError(null);
    try {
      if (saveStatus === "dirty") {
        await persistDocument();
      }
      const res = await fetch(`/api/workspaces/${workspaceId}/documents/${activeDoc.id}/versions`, {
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
      const refreshed = await fetchDocumentDetail(workspaceId, activeDoc.id);
      setActiveDoc(refreshed);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Erro ao criar checkpoint.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!activeDoc || !canWrite) return;
    setBusyAction(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/documents/${activeDoc.id}/versions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "restore",
          versionId,
          expectedRevision: revision,
        }),
      });
      const json = (await res.json()) as { data?: DocumentDetailDTO; error?: { message: string } };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Não foi possível restaurar esta versão.");
      }
      hydrateDocument(json.data, `:restored-${json.data.updatedAt}`);
      await queryClient.invalidateQueries({ queryKey: ["workspace-documents", workspaceId] });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Erro ao restaurar versão.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleRequestAiSuggestion = async () => {
    if (!activeDoc || !aiDialogSelection) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/documents/${activeDoc.id}/ai-suggest`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            selectedText: aiDialogSelection.text,
            instruction: aiInstruction,
          }),
        },
      );
      const json = (await res.json()) as {
        data?: DocumentAiSuggestionDTO;
        error?: { message: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Não foi possível gerar sugestão IA.");
      }
      setPendingDiff({
        selection: aiDialogSelection,
        suggestion: json.data,
      });
      setAiDialogSelection(null);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Falha ao solicitar sugestão.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleExportPdf = async () => {
    if (!activeDoc) return;
    setExportingPdf(true);
    setSaveError(null);
    try {
      if (canWrite && saveStatus === "dirty") {
        await persistDocument();
      }
      // Para editores/owners, registra checkpoint explícito via POST (protegido por CSRF/write) antes do GET read-only
      if (canWrite) {
        await fetch(`/api/workspaces/${workspaceId}/documents/${activeDoc.id}/versions`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "checkpoint", label: "Exportação PDF" }),
        }).catch(() => {
          // não bloqueia o download se o checkpoint opcional falhar
        });
      }
      const res = await fetch(
        `/api/workspaces/${workspaceId}/documents/${activeDoc.id}/export?format=pdf`,
        { cache: "no-store" },
      );
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: { message: string } } | null;
        throw new Error(json?.error?.message ?? "Não foi possível exportar o PDF.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      const safeName = (title.trim() || "documento-vertex").replace(/[\\/:*?"<>|]+/g, " ");
      anchor.download = `${safeName}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      // Atualiza lista de checkpoints (checkpoint automático de exportação PDF)
      const refreshed = await fetchDocumentDetail(workspaceId, activeDoc.id);
      setActiveDoc(refreshed);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Erro ao exportar PDF.");
    } finally {
      setExportingPdf(false);
    }
  };

  const docsList = docsQuery.data ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-col justify-between gap-3 border-b border-border-subtle pb-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-action" aria-hidden="true" />
            <h1 className="text-xl font-semibold tracking-tight text-fg">Vertex Documents</h1>
            <Badge tone="action">PDF OSS</Badge>
          </div>
          <p className="text-xs text-fg-secondary">
            Produção documental contínua com tabelas, sumário automático, referências verificáveis,
            sugestões IA em diff e exportação PDF real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeDoc ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleExportPdf()}
              disabled={exportingPdf}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {exportingPdf ? "Gerando PDF..." : "Exportar PDF"}
            </Button>
          ) : null}
          {canWrite ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleCreateDocument()}
              disabled={busyAction}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo documento
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Lista lateral de documentos */}
        <aside className="space-y-3 lg:col-span-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar documentos..."
              aria-label="Filtrar documentos do workspace"
              className="h-9 pl-8 text-xs"
            />
          </div>

          <div className="max-h-[70vh] space-y-1.5 overflow-y-auto rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-2">
            {docsQuery.isLoading ? (
              <div className="space-y-2 p-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : docsList.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-fg-muted">
                {search.trim()
                  ? "Nenhum documento corresponde ao filtro."
                  : "Nenhum documento editorial neste workspace ainda."}
              </p>
            ) : (
              docsList.map((doc) => {
                const isSelected = doc.id === selectedId;
                return (
                  <div
                    key={doc.id}
                    className={`group flex items-start justify-between gap-2 rounded-[var(--radius-control)] border px-3 py-2.5 transition-colors ${
                      isSelected
                        ? "border-action/50 bg-surface-muted/90"
                        : "border-transparent hover:border-border-subtle hover:bg-surface-muted/45"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void selectDocument(doc.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate text-xs font-semibold text-fg">
                        {doc.title}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-[11px] text-fg-secondary">
                        {doc.subtitle || doc.excerpt}
                      </span>
                      <span className="mt-1 block font-mono text-[10px] text-fg-muted">
                        rev. {doc.revision} · {doc.citationCount} ref.
                      </span>
                    </button>
                    {canWrite ? (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(doc)}
                        aria-label={`Excluir documento ${doc.title}`}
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

        {/* Área editorial central */}
        <section className="space-y-4 lg:col-span-6">
          {loadingDetail ? (
            <Skeleton className="h-[520px] w-full" />
          ) : !activeDoc || !contentJson ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" aria-hidden="true" />}
              title="Crie seu primeiro documento editorial"
              description="Redija artigos, relatórios e sínteses com citações reais das suas fontes, sumário vivo e exportação direta em PDF."
              action={
                canWrite ? (
                  <Button
                    variant="primary"
                    onClick={() => void handleCreateDocument()}
                    disabled={busyAction}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Criar documento
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              {/* Cabeçalho da folha editorial */}
              <div className="space-y-2 rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <DocStatusPill status={saveStatus} revision={revision} />
                  {canWrite ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void persistDocument()}
                      disabled={saveStatus === "saving"}
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      Salvar agora
                    </Button>
                  ) : null}
                </div>

                <Input
                  value={title}
                  disabled={!canWrite}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setTitle(nextTitle);
                    if (contentJson) scheduleAutosave(nextTitle, subtitle, contentJson);
                  }}
                  aria-label="Título do documento"
                  placeholder="Título do documento..."
                  className="border-0 bg-transparent px-0 text-2xl font-semibold tracking-tight focus-visible:outline-none"
                />

                <Input
                  value={subtitle}
                  disabled={!canWrite}
                  onChange={(e) => {
                    const nextSubtitle = e.target.value;
                    setSubtitle(nextSubtitle);
                    if (contentJson) scheduleAutosave(title, nextSubtitle, contentJson);
                  }}
                  aria-label="Subtítulo do documento"
                  placeholder="Subtítulo ou linha editorial (opcional)..."
                  className="h-8 border-0 bg-transparent px-0 text-sm text-fg-secondary focus-visible:outline-none"
                />
              </div>

              {/* Recuperação de rascunho local */}
              {recoverableDraft ? (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-warning/40 bg-warning/10 px-4 py-2.5 text-xs text-fg"
                >
                  <span>Existe um rascunho local pendente para este documento.</span>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setTitle(recoverableDraft.title);
                        setSubtitle(recoverableDraft.subtitle);
                        setContentJson(recoverableDraft.contentJson);
                        setOutline(extractOutlineFromDoc(recoverableDraft.contentJson));
                        setEditorContentKey(`${activeDoc.id}:draft-${Date.now()}`);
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
                          kind: "document",
                          resourceId: activeDoc.id,
                        });
                        setRecoverableDraft(null);
                      }}
                    >
                      Descartar
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Conflito 409 */}
              {saveStatus === "conflict" ? (
                <div
                  role="alert"
                  className="space-y-3 rounded-[var(--radius-panel)] border border-danger/50 bg-danger/10 p-4 text-xs text-fg"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="font-semibold text-danger">
                        Conflito de revisão (HTTP 409) — servidor na rev. {conflictServerRev}
                      </p>
                      <p className="text-fg-secondary">
                        Recarregue a revisão atual ou aplique sua versão explicitamente para evitar
                        perda silenciosa.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void selectDocument(activeDoc.id)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Recarregar do servidor
                    </Button>
                    {conflictServerRev ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void persistDocument(conflictServerRev)}
                      >
                        Aplicar minha edição (rev. {conflictServerRev + 1})
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : saveError ? (
                <ErrorBanner title="Atenção" message={saveError} />
              ) : null}

              {/* Cartão de Diff IA revisável (Aceitar / Rejeitar — nunca aplica automaticamente) */}
              {pendingDiff ? (
                <section
                  aria-label="Revisão de sugestão IA em diff"
                  className="space-y-3 rounded-[var(--radius-panel)] border border-action/50 bg-surface p-4 shadow-[var(--shadow-subtle)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-action" aria-hidden="true" />
                      <h2 className="text-xs font-semibold text-fg">
                        Sugestão revisável em diff ({pendingDiff.suggestion.modelId})
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingDiff(null)}
                      aria-label="Fechar diff"
                      className="rounded p-1 text-fg-muted hover:bg-surface-muted hover:text-fg"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="rounded-[var(--radius-control)] border border-danger/35 bg-danger/5 p-3">
                      <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-danger">
                        − Original selecionado
                      </span>
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-fg-secondary">
                        {pendingDiff.suggestion.originalText}
                      </p>
                    </div>
                    <div className="rounded-[var(--radius-control)] border border-success/40 bg-success/5 p-3">
                      <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-success">
                        + Sugestão proposta
                      </span>
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-fg">
                        {pendingDiff.suggestion.suggestedText}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setPendingDiff(null)}>
                      Rejeitar
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        editorRef.current?.replaceRange(
                          pendingDiff.selection.from,
                          pendingDiff.selection.to,
                          pendingDiff.suggestion.suggestedText,
                        );
                        setPendingDiff(null);
                      }}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Aceitar e substituir seleção
                    </Button>
                  </div>
                </section>
              ) : null}

              <VertexRichEditor
                workspaceId={workspaceId}
                mode="document"
                initialContent={contentJson}
                contentKey={editorContentKey}
                editable={canWrite}
                editorRef={editorRef}
                aiSuggestAvailable={aiAvailable && aiConsentGranted}
                onChange={(nextDoc) => {
                  setContentJson(nextDoc);
                  setOutline(extractOutlineFromDoc(nextDoc));
                  scheduleAutosave(title, subtitle, nextDoc);
                }}
                onOpenCitationPicker={() => setCitationPickerOpen(true)}
                onOpenInternalLinkPicker={() => setLinkPickerOpen(true)}
                onRequestAiSuggest={(selection) => {
                  setAiError(null);
                  setAiDialogSelection(selection);
                }}
              />
            </>
          )}
        </section>

        {/* Painel direito: Outline, Referências e Versões */}
        <aside className="space-y-3 lg:col-span-3">
          <div
            role="tablist"
            aria-label="Painéis do documento"
            className="grid grid-cols-3 rounded-[var(--radius-control)] border border-border-subtle bg-surface-muted p-0.5 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "outline"}
              onClick={() => setRightTab("outline")}
              className={`inline-flex items-center justify-center gap-1 rounded-[var(--radius-control)] py-1.5 font-medium ${
                rightTab === "outline" ? "bg-surface text-fg shadow-xs" : "text-fg-secondary"
              }`}
            >
              <ListTree className="h-3.5 w-3.5" aria-hidden="true" />
              Sumário
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "references"}
              onClick={() => setRightTab("references")}
              className={`inline-flex items-center justify-center gap-1 rounded-[var(--radius-control)] py-1.5 font-medium ${
                rightTab === "references" ? "bg-surface text-fg shadow-xs" : "text-fg-secondary"
              }`}
            >
              <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
              Ref. ({activeDoc?.citations.length ?? 0})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "versions"}
              onClick={() => setRightTab("versions")}
              className={`inline-flex items-center justify-center gap-1 rounded-[var(--radius-control)] py-1.5 font-medium ${
                rightTab === "versions" ? "bg-surface text-fg shadow-xs" : "text-fg-secondary"
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Versões
            </button>
          </div>

          <div className="rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-4">
            {rightTab === "outline" ? (
              <div className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  Estrutura do documento
                </h2>
                {outline.length === 0 ? (
                  <p className="text-xs text-fg-muted">
                    Adicione títulos (H1, H2 ou H3) para montar o sumário navegável automaticamente.
                  </p>
                ) : (
                  <nav aria-label="Sumário do documento" className="space-y-1">
                    {outline.map((item) => (
                      <button
                        key={item.index}
                        type="button"
                        onClick={() => editorRef.current?.scrollToHeading(item.index)}
                        style={{ paddingLeft: `${(item.level - 1) * 12 + 8}px` }}
                        className="block w-full truncate rounded-[var(--radius-control)] py-1.5 pr-2 text-left text-xs text-fg-secondary transition-colors hover:bg-surface-muted hover:text-fg"
                      >
                        <span className="mr-1.5 font-mono text-[10px] text-fg-muted">
                          H{item.level}
                        </span>
                        {item.text}
                      </button>
                    ))}
                  </nav>
                )}
              </div>
            ) : rightTab === "references" ? (
              <div className="space-y-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  Referências citadas ({activeDoc?.citations.length ?? 0})
                </h2>
                {!activeDoc || activeDoc.citations.length === 0 ? (
                  <p className="text-xs text-fg-muted">
                    Nenhuma citação vinculada ainda. Citações inseridas aqui são numeradas
                    automaticamente na exportação PDF.
                  </p>
                ) : (
                  <ol className="space-y-2">
                    {activeDoc.citations.map((cit, idx) => (
                      <li
                        key={cit.id}
                        className="space-y-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-bg/60 p-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="font-medium text-fg">
                            [{idx + 1}] {cit.sourceTitle}
                          </span>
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
                            <span className="text-danger">Removida</span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  Checkpoints ({activeDoc?.versions.length ?? 0})
                </h2>

                {activeDoc && canWrite ? (
                  <div className="flex gap-1.5">
                    <Input
                      value={checkpointLabel}
                      onChange={(e) => setCheckpointLabel(e.target.value)}
                      placeholder="Rótulo do checkpoint..."
                      aria-label="Rótulo do checkpoint do documento"
                      className="h-8 text-xs"
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleSaveCheckpoint()}
                      disabled={busyAction}
                    >
                      Salvar
                    </Button>
                  </div>
                ) : null}

                {!activeDoc || activeDoc.versions.length === 0 ? (
                  <p className="text-xs text-fg-muted">Nenhum checkpoint ainda.</p>
                ) : (
                  <ul className="max-h-72 space-y-1.5 overflow-y-auto">
                    {activeDoc.versions.map((ver) => (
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
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Modal de solicitação de sugestão IA em diff */}
      <Dialog
        open={Boolean(aiDialogSelection)}
        onOpenChange={(open) => !open && setAiDialogSelection(null)}
      >
        <DialogContent
          title="Sugestão IA revisável (diff)"
          description="A sugestão será apresentada lado a lado para sua aprovação explícita — o documento nunca é alterado sem você clicar em Aceitar."
          className="max-w-xl"
        >
          <div className="space-y-4">
            {!aiConsentGranted ? (
              <ErrorBanner
                title="Consentimento de privacidade necessário"
                message="Ative o consentimento de envio ao Google Gemini Free nas Configurações ou em Vertex Intelligence para usar sugestões IA."
              />
            ) : !aiAvailable ? (
              <ErrorBanner
                title="Provedor de IA indisponível neste ambiente"
                message="A geração por IA não está ativa neste ambiente no momento. A edição, referências e exportação PDF funcionam integralmente."
              />
            ) : null}

            {aiError ? <ErrorBanner title="Não foi possível gerar sugestão" message={aiError} /> : null}

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-fg">Trecho selecionado</span>
              <div className="max-h-36 overflow-y-auto rounded-[var(--radius-control)] border border-border-subtle bg-surface-muted/60 p-3 text-xs leading-relaxed text-fg-secondary">
                {aiDialogSelection?.text}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-fg">Objetivo da revisão</span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["clarify", "Melhorar clareza"],
                    ["summarize", "Sintetizar trecho"],
                    ["editorial_tone", "Tom editorial/técnico"],
                    ["grammar", "Corrigir gramática"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAiInstruction(key)}
                    className={`rounded-[var(--radius-control)] border px-3 py-2 text-left text-xs transition-colors ${
                      aiInstruction === key
                        ? "border-action bg-action/10 font-medium text-action"
                        : "border-border-subtle text-fg-secondary hover:border-border-control"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setAiDialogSelection(null)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={aiLoading || !aiConsentGranted || !aiAvailable}
                onClick={() => void handleRequestAiSuggestion()}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {aiLoading ? "Gerando diff..." : "Gerar sugestão"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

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
        excludeId={activeDoc?.id}
        onSelect={(link) => editorRef.current?.insertInternalLink(link)}
      />

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent
          title="Excluir documento"
          description={
            deleteTarget
              ? `Tem certeza que deseja excluir "${deleteTarget.title}"? O nó correspondente também será removido do Vertex Graph.`
              : undefined
          }
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={busyAction}
              onClick={() => void handleDeleteDocument()}
            >
              {busyAction ? "Excluindo..." : "Confirmar exclusão"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DocStatusPill({ status, revision }: { status: SaveStatus; revision: number }) {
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
  if (status === "dirty") return <Badge tone="warning">Alterações pendentes · rev. {revision}</Badge>;
  if (status === "conflict") return <Badge tone="danger">Conflito 409</Badge>;
  if (status === "offline_draft") return <Badge tone="warning">Rascunho local</Badge>;
  if (status === "error") return <Badge tone="danger">Erro ao salvar</Badge>;
  return <Badge>rev. {revision}</Badge>;
}
