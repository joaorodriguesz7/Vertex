"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { upload } from "@vercel/blob/client";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  Loader2,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import type { SourceDTO } from "@/modules/sources/domain/types";
import type { SourceStatus, SourceType } from "@/server/db/schema";
import { Button } from "@/design-system/primitives/button";
import { Input, Select, Textarea } from "@/design-system/primitives/input";
import { Dialog, DialogContent } from "@/design-system/primitives/dialog";
import { Badge, EmptyState, ErrorBanner, Skeleton } from "@/design-system/primitives/states";
import { ProgressBar } from "@/design-system/primitives/progress";

interface SourcesViewProps {
  workspaceId: string;
  canWrite: boolean;
  initialSources: SourceDTO[];
}

const STATUS_META: Record<
  SourceStatus,
  { label: string; tone: "neutral" | "success" | "warning" | "danger" | "action" }
> = {
  pending_upload: { label: "Aguardando envio", tone: "neutral" },
  uploaded_unverified: { label: "Em quarentena", tone: "action" },
  queued: { label: "Na fila", tone: "action" },
  extracting: { label: "Extraindo texto", tone: "action" },
  chunking: { label: "Fragmentando", tone: "action" },
  indexing: { label: "Indexando", tone: "action" },
  ready: { label: "Pronta", tone: "success" },
  needs_ocr: { label: "Sem texto (OCR)", tone: "warning" },
  failed: { label: "Falhou", tone: "danger" },
  cancelled: { label: "Cancelada", tone: "neutral" },
};

const TYPE_LABEL: Record<SourceType, string> = {
  pdf: "PDF",
  txt: "TXT",
  md: "Markdown",
  pasted_text: "Texto colado",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isProcessingStatus(status: SourceStatus): boolean {
  return (
    status === "uploaded_unverified" ||
    status === "queued" ||
    status === "extracting" ||
    status === "chunking" ||
    status === "indexing"
  );
}

export function SourcesView({ workspaceId, canWrite, initialSources }: SourcesViewProps) {
  const queryClient = useQueryClient();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<string>("");
  const [statusFilter, setStatusFilter] = React.useState<string>("");
  const [dragActive, setDragActive] = React.useState(false);

  const [pasteOpen, setPasteOpen] = React.useState(false);
  const [pasteTitle, setPasteTitle] = React.useState("");
  const [pasteContent, setPasteContent] = React.useState("");
  const [pasteError, setPasteError] = React.useState<string | null>(null);

  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [uploadingName, setUploadingName] = React.useState<string | null>(null);
  const [deletingSource, setDeletingSource] = React.useState<SourceDTO | null>(null);
  const [activeTickIds, setActiveTickIds] = React.useState<Record<string, boolean>>({});

  const sourcesQuery = useQuery({
    queryKey: ["sources", workspaceId, search, typeFilter, statusFilter],
    queryFn: async (): Promise<SourceDTO[]> => {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("q", search.trim());
      if (typeFilter) qs.set("type", typeFilter);
      if (statusFilter) qs.set("status", statusFilter);
      const res = await fetch(`/api/workspaces/${workspaceId}/sources?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as { data?: SourceDTO[]; error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Erro ao carregar fontes.");
      return json.data ?? [];
    },
    initialData:
      search === "" && typeFilter === "" && statusFilter === "" ? initialSources : undefined,
  });

  const advanceProcessing = React.useCallback(
    async (sourceId: string) => {
      setActiveTickIds((prev) => ({ ...prev, [sourceId]: true }));
      try {
        for (let step = 0; step < 8; step += 1) {
          const res = await fetch(`/api/workspaces/${workspaceId}/sources/${sourceId}/process`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "step" }),
          });
          const json = (await res.json().catch(() => ({}))) as {
            data?: SourceDTO;
            finished?: boolean;
            progressed?: boolean;
            error?: { message: string };
          };
          await queryClient.invalidateQueries({ queryKey: ["sources", workspaceId] });
          if (!res.ok) {
            setUploadError(json.error?.message ?? "Falha durante o processamento da fonte.");
            break;
          }
          if (json.finished || !json.progressed) {
            break;
          }
        }
      } finally {
        setActiveTickIds((prev) => {
          const next = { ...prev };
          delete next[sourceId];
          return next;
        });
      }
    },
    [workspaceId, queryClient],
  );

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    if (file.size === 0) {
      setUploadError("O arquivo selecionado está vazio.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setUploadError("O arquivo excede o limite de 25 MB por fonte.");
      return;
    }
    setUploadingName(file.name);

    try {
      // 1. Reserva transacional + cota atômica
      const reserveRes = await fetch(`/api/workspaces/${workspaceId}/sources/upload-token`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type || "application/octet-stream",
          sizeBytes: file.size,
        }),
      });
      const reserveJson = (await reserveRes.json()) as {
        data?: {
          source: SourceDTO;
          blobKey: string;
          allowedContentType?: string;
          uploadMode: "vercel-blob" | "local-direct";
          handleUploadUrl: string;
          directUploadUrl: string;
          confirmUrl: string;
        };
        error?: { message: string };
      };
      if (!reserveRes.ok || !reserveJson.data) {
        throw new Error(reserveJson.error?.message ?? "Não foi possível iniciar o upload.");
      }

      const {
        source,
        blobKey,
        allowedContentType,
        uploadMode,
        handleUploadUrl,
        directUploadUrl,
        confirmUrl,
      } = reserveJson.data;

      // 2. Envio privado (client upload direto Vercel Blob ou rota autenticada local/OIDC)
      if (uploadMode === "vercel-blob") {
        await upload(blobKey, file, {
          access: "private",
          contentType: allowedContentType || file.type || "application/pdf",
          handleUploadUrl,
        });
      } else {
        const putRes = await fetch(directUploadUrl, {
          method: "PUT",
          headers: { "content-type": allowedContentType || file.type || "application/octet-stream" },
          body: file,
        });
        if (!putRes.ok) {
          const errJson = (await putRes.json().catch(() => ({}))) as { error?: { message: string } };
          throw new Error(errJson.error?.message ?? "Falha ao enviar arquivo ao armazenamento privado.");
        }
      }

      // 3. Confirmação autenticada + quarentena
      const confirmRes = await fetch(confirmUrl, { method: "POST" });
      if (!confirmRes.ok) {
        const errJson = (await confirmRes.json().catch(() => ({}))) as { error?: { message: string } };
        throw new Error(errJson.error?.message ?? "Falha ao confirmar arquivo enviado.");
      }

      await queryClient.invalidateQueries({ queryKey: ["sources", workspaceId] });

      // 4. Avança pipeline persistente etapa a etapa
      await advanceProcessing(source.id);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Erro inesperado ao enviar arquivo.");
    } finally {
      setUploadingName(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const pasteMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/workspaces/${workspaceId}/sources`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: pasteTitle, content: pasteContent }),
      });
      const json = (await res.json()) as { data?: SourceDTO; error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Falha ao salvar texto.");
      return json.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["sources", workspaceId] });
      setPasteOpen(false);
      setPasteTitle("");
      setPasteContent("");
      setPasteError(null);
    },
    onError: (err: Error) => {
      setPasteError(err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (sourceId: string) => {
      const res = await fetch(`/api/workspaces/${workspaceId}/sources/${sourceId}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) throw new Error(json.error?.message ?? "Falha ao excluir fonte.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["sources", workspaceId] });
      setDeletingSource(null);
    },
  });

  const processActionMutation = useMutation({
    mutationFn: async (payload: { sourceId: string; action: "reprocess" | "cancel" }) => {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/sources/${payload.sourceId}/process`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: payload.action }),
        },
      );
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: { message: string } };
        throw new Error(json.error?.message ?? "Falha na ação de processamento.");
      }
      return payload;
    },
    onSuccess: async (payload) => {
      setUploadError(null);
      await queryClient.invalidateQueries({ queryKey: ["sources", workspaceId] });
      if (payload.action === "reprocess") {
        await advanceProcessing(payload.sourceId);
      }
    },
    onError: (err: Error) => {
      setUploadError(err.message);
    },
  });

  const list = sourcesQuery.data ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-6 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-action">
            Biblioteca privada
          </p>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-fg sm:text-[28px]">
            Vertex Sources
          </h1>
          <p className="text-sm text-fg-secondary">
            PDF textual, Markdown, TXT e texto colado com extração rastreável e leitor ancorado.
          </p>
        </div>

        {canWrite ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPasteOpen(true)}>
              <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
              Colar texto
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={Boolean(uploadingName)}
              onClick={() => fileInputRef.current?.click()}
            >
              {!uploadingName ? <Upload className="h-3.5 w-3.5" aria-hidden="true" /> : null}
              {uploadingName ? "Enviando..." : "Importar arquivo"}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown"
              className="sr-only"
              aria-label="Selecionar arquivo PDF, TXT ou Markdown"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileUpload(file);
              }}
            />
          </div>
        ) : null}
      </div>

      {/* Área arquitetural de ingestão por drag and drop */}
      {canWrite ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFileUpload(file);
          }}
          className={`vertex-card relative overflow-hidden rounded-[var(--radius-panel)] border-dashed p-4 transition-all duration-[var(--duration-quick)] ${
            dragActive
              ? "border-action bg-action/[0.05] shadow-[var(--shadow-card-hover)]"
              : "border-border-control/50 bg-surface/85"
          }`}
        >
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-border-subtle bg-success/10 text-success">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="space-y-0.5 text-xs text-fg-secondary">
                <p className="font-medium text-fg">
                  Arraste um PDF textual, TXT ou Markdown aqui (máx. 25 MB · 200 páginas por fonte)
                </p>
                <p className="leading-relaxed">
                  Armazenamento privado com validação de assinatura binária (magic bytes). Sem
                  varredura antivírus no servidor neste plano gratuito — envie apenas materiais
                  confiáveis.
                </p>
              </div>
            </div>
            {uploadingName ? (
              <div role="status" className="w-full space-y-1.5 sm:w-52">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-action">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Processando {uploadingName}
                </span>
                <ProgressBar indeterminate label={`Processando ${uploadingName}`} />
              </div>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                className="shrink-0"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Selecionar arquivo
              </Button>
            )}
          </div>
        </div>
      ) : null}

      {uploadError ? (
        <ErrorBanner title="Falha na importação" message={uploadError} />
      ) : null}

      {/* Filtros e busca */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar fontes por título ou nome de arquivo..."
            aria-label="Buscar fontes"
            className="pl-9"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <div className="sm:w-44">
            <Select
              aria-label="Filtrar por formato"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="">Todos os formatos</option>
              <option value="pdf">PDF</option>
              <option value="md">Markdown</option>
              <option value="txt">TXT</option>
              <option value="pasted_text">Texto colado</option>
            </Select>
          </div>

          <div className="sm:w-44">
            <Select
              aria-label="Filtrar por estado"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">Todos os estados</option>
              <option value="ready">Prontas</option>
              <option value="processing">Em processamento</option>
              <option value="needs_ocr">Sem texto (OCR)</option>
              <option value="failed">Com falha</option>
            </Select>
          </div>
        </div>
      </div>

      {/* Lista de fontes */}
      {sourcesQuery.isError ? (
        <ErrorBanner
          title="Erro ao carregar biblioteca"
          message={sourcesQuery.error.message}
          onRetry={() => void sourcesQuery.refetch()}
        />
      ) : sourcesQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" aria-hidden="true" />}
          title="Nenhuma fonte encontrada neste workspace"
          description="Importe um PDF textual, arquivo Markdown/TXT ou cole um trecho para indexar e pesquisar com citações verificáveis."
          action={
            canWrite ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Importar arquivo
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setPasteOpen(true)}>
                  <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                  Colar texto
                </Button>
              </div>
            ) : undefined
          }
        />
      ) : (
        <div className="vertex-card divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-panel)]">
          {list.map((item) => {
            const meta = STATUS_META[item.status];
            const inProgress = isProcessingStatus(item.status);
            const ticking = Boolean(activeTickIds[item.id]);
            const progressPct =
              item.status === "ready" ? 100 : (item.latestJob?.progressPct ?? 10);

            return (
              <article
                key={item.id}
                className="group flex flex-col justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-muted/40 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-border-subtle bg-surface-muted/80 text-fg-muted transition-colors group-hover:text-action">
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <Link
                      href={`/w/${workspaceId}/sources/${item.id}`}
                      className="truncate text-sm font-semibold tracking-[-0.01em] text-fg transition-colors hover:text-action"
                    >
                      {item.title}
                    </Link>
                    <Badge>{TYPE_LABEL[item.type]}</Badge>
                    <Badge tone={meta.tone}>
                      {item.status === "ready" ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : item.status === "needs_ocr" ? (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      ) : item.status === "failed" ? (
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                      ) : null}
                      {meta.label}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pl-9 font-mono text-[11px] text-fg-muted">
                    <span>{formatBytes(item.sizeBytes)}</span>
                    {item.pageCount ? (
                      <span>{item.pageCount === 1 ? "1 pág." : `${item.pageCount} págs.`}</span>
                    ) : null}
                    <span>{new Date(item.updatedAt).toLocaleDateString("pt-BR")}</span>
                  </div>

                  {item.sanitizedError ? (
                    <p className="pl-9 text-xs text-danger">{item.sanitizedError}</p>
                  ) : item.status === "pending_upload" ? (
                    <p className="pl-9 text-xs text-fg-muted">
                      Envio interrompido antes da conclusão. Exclua este registro e importe o arquivo novamente.
                    </p>
                  ) : null}

                  {inProgress ? (
                    <div className="max-w-xs space-y-1.5 pt-1 pl-9">
                      <ProgressBar
                        value={progressPct}
                        label={`Progresso de processamento de ${item.title}`}
                      />
                      <p className="font-mono text-[11px] text-fg-muted">
                        Etapa: {item.latestJob?.stage ?? "fila"} ({progressPct}%)
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {inProgress && canWrite ? (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={ticking}
                        onClick={() => void advanceProcessing(item.id)}
                      >
                        {ticking ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {ticking ? "Processando..." : "Retomar"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          processActionMutation.mutate({ sourceId: item.id, action: "cancel" })
                        }
                      >
                        Cancelar
                      </Button>
                    </>
                  ) : null}

                  {(item.status === "failed" || item.status === "cancelled" || item.status === "ready") &&
                  canWrite ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Reprocessar fonte"
                      aria-label={`Reprocessar ${item.title}`}
                      onClick={() =>
                        processActionMutation.mutate({ sourceId: item.id, action: "reprocess" })
                      }
                      className="h-8 w-8 min-h-8 min-w-8"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  ) : null}

                  <Button variant="secondary" size="sm" asChild>
                    <Link href={`/w/${workspaceId}/sources/${item.id}`}>Abrir leitor</Link>
                  </Button>

                  {canWrite ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Excluir ${item.title}`}
                      onClick={() => setDeletingSource(item)}
                      className="h-8 w-8 min-h-8 min-w-8 text-danger hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Diálogo colar texto */}
      <Dialog open={pasteOpen} onOpenChange={setPasteOpen}>
        <DialogContent
          title="Adicionar texto colado"
          description="Cole trechos de artigos, entrevistas ou anotações para indexar no workspace."
          className="max-w-2xl"
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              pasteMutation.mutate();
            }}
          >
            {pasteError ? <p className="text-xs text-danger">{pasteError}</p> : null}
            <div className="space-y-1.5">
              <label htmlFor="paste-title" className="block text-sm font-medium text-fg">
                Título da fonte
              </label>
              <Input
                id="paste-title"
                required
                minLength={2}
                maxLength={160}
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                placeholder="Ex.: Resumo — Artigo Raft Consensus (2014)"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="paste-body" className="block text-sm font-medium text-fg">
                Conteúdo textual
              </label>
              <Textarea
                id="paste-body"
                required
                minLength={10}
                rows={10}
                value={pasteContent}
                onChange={(e) => setPasteContent(e.target.value)}
                placeholder="Cole aqui o texto ou Markdown..."
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setPasteOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={pasteMutation.isPending}>
                {pasteMutation.isPending ? "Indexando..." : "Salvar e indexar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Diálogo confirmar exclusão */}
      <Dialog
        open={Boolean(deletingSource)}
        onOpenChange={(open) => !open && setDeletingSource(null)}
      >
        <DialogContent
          title="Excluir fonte"
          description={
            deletingSource
              ? `Deseja excluir "${deletingSource.title}"? O arquivo privado, trechos indexados, embeddings e cache relacionado serão removidos.`
              : undefined
          }
        >
          {deleteMutation.isError ? (
            <p className="mb-3 text-xs text-danger">{deleteMutation.error.message}</p>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setDeletingSource(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={deleteMutation.isPending}
              onClick={() => deletingSource && deleteMutation.mutate(deletingSource.id)}
            >
              {deleteMutation.isPending ? "Excluindo..." : "Confirmar exclusão"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
