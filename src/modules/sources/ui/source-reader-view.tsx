"use client";

import * as React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Copy, FileText, Layers, Orbit, Sparkles, StickyNote } from "lucide-react";
import type { SourceChunkDTO, SourceDTO } from "@/modules/sources/domain/types";
import { Button } from "@/design-system/primitives/button";
import { Badge, EmptyState, ErrorBanner, Skeleton } from "@/design-system/primitives/states";
import { SegmentedControl } from "@/design-system/primitives/tabs";

const SOURCE_TYPE_DISPLAY: Record<string, string> = {
  pdf: "PDF",
  txt: "TXT",
  md: "Markdown",
  pasted_text: "Texto colado",
};

const PdfCanvasViewer = dynamic(
  () => import("./pdf-canvas-viewer").then((m) => m.PdfCanvasViewer),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[460px] w-full" />,
  },
);

interface SourceReaderViewProps {
  workspaceId: string;
  source: SourceDTO;
  chunks: SourceChunkDTO[];
  initialChunkId?: string;
  initialPage?: number;
  openedFromGraph?: boolean;
  returnConversationId?: string;
}

export function SourceReaderView({
  workspaceId,
  source,
  chunks,
  initialChunkId,
  initialPage = 1,
  openedFromGraph = false,
  returnConversationId,
}: SourceReaderViewProps) {
  const router = useRouter();
  const isPdf = source.type === "pdf";
  const [viewMode, setViewMode] = React.useState<"pdf" | "chunks">(
    isPdf && !initialChunkId ? "pdf" : "chunks",
  );
  const [activePage, setActivePage] = React.useState<number>(initialPage);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [creatingNoteChunkId, setCreatingNoteChunkId] = React.useState<string | null>(null);
  const [noteError, setNoteError] = React.useState<string | null>(null);

  const createLinkedNoteFromChunk = async (chunk: SourceChunkDTO) => {
    setNoteError(null);
    setCreatingNoteChunkId(chunk.id);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/notes`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: `Nota — ${source.title} (p. ${chunk.pageStart})`.slice(0, 170),
          initialCitation: {
            sourceId: source.id,
            sourceVersionId: source.activeVersionId ?? null,
            chunkId: chunk.id,
            sourceTitle: source.title,
            pageStart: chunk.pageStart,
            pageEnd: chunk.pageEnd,
            excerpt: chunk.text.slice(0, 500),
            quoteHash: "",
          },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: { id: string };
        error?: { message: string };
      };
      if (res.ok && json.data?.id) {
        router.push(`/w/${workspaceId}/notes?noteId=${json.data.id}`);
      } else {
        setNoteError(json.error?.message ?? "Não foi possível criar a nota vinculada.");
      }
    } catch {
      setNoteError("Falha de conexão ao criar a nota vinculada.");
    } finally {
      setCreatingNoteChunkId(null);
    }
  };

  React.useEffect(() => {
    if (!initialChunkId) return;
    const target = document.getElementById(`chunk-${initialChunkId}`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [initialChunkId, viewMode]);

  const copyExcerpt = async (chunk: SourceChunkDTO) => {
    const pageInfo =
      chunk.pageStart === chunk.pageEnd
        ? `p. ${chunk.pageStart}`
        : `pp. ${chunk.pageStart}-${chunk.pageEnd}`;
    const payload = `"${chunk.text}"\n— ${source.title} (${pageInfo})`;
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedId(chunk.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // clipboard bloqueado
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-4 sm:flex-row sm:items-center">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {openedFromGraph ? (
              <Button variant="secondary" size="sm" asChild>
                <Link href={`/w/${workspaceId}/graph`}>
                  <Orbit className="h-4 w-4" aria-hidden="true" />
                  Voltar ao Graph 3D
                </Link>
              </Button>
            ) : null}
            {returnConversationId ? (
              <Button variant="secondary" size="sm" asChild>
                <Link
                  href={`/w/${workspaceId}/intelligence?conversationId=${encodeURIComponent(returnConversationId)}`}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Voltar à conversa
                </Link>
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              asChild
              className={openedFromGraph || returnConversationId ? "" : "-ml-2"}
            >
              <Link href={`/w/${workspaceId}/sources`}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Fontes
              </Link>
            </Button>
            <Badge>{SOURCE_TYPE_DISPLAY[source.type] ?? source.type.toUpperCase()}</Badge>
            {source.pageCount ? (
              <Badge>{source.pageCount === 1 ? "1 pág." : `${source.pageCount} págs.`}</Badge>
            ) : null}
          </div>
          <h1 className="truncate text-xl font-semibold tracking-[-0.02em] text-fg sm:text-2xl">
            {source.title}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {isPdf ? (
            <SegmentedControl
              ariaLabel="Modo de leitura"
              layoutId="source-reader-mode"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: "pdf", label: "Visualizar PDF" },
                { value: "chunks", label: "Trechos", badge: chunks.length },
              ]}
            />
          ) : null}

          <Button variant="secondary" size="sm" asChild>
            <Link href={`/w/${workspaceId}/intelligence?sourceId=${source.id}`}>
              Perguntar sobre esta fonte
            </Link>
          </Button>
        </div>
      </div>

      {noteError ? <ErrorBanner title="Falha ao criar nota" message={noteError} /> : null}

      {viewMode === "pdf" && isPdf ? (
        <PdfCanvasViewer
          contentUrl={`/api/workspaces/${workspaceId}/sources/${source.id}/content`}
          page={activePage}
          onPageChange={setActivePage}
        />
      ) : chunks.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" aria-hidden="true" />}
          title="Nenhum trecho extraído disponível"
          description={
            source.sanitizedError ??
            "Esta fonte ainda não concluiu a indexação ou não possui camada de texto."
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Sumário / navegação de trechos */}
          <aside className="space-y-2.5 lg:col-span-3">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-fg-muted">
              <Layers className="h-3.5 w-3.5 text-action" aria-hidden="true" />
              <span>
                Âncoras ({chunks.length} {chunks.length === 1 ? "trecho" : "trechos"})
              </span>
            </div>
            <div className="vertex-card max-h-[65vh] space-y-1 overflow-y-auto rounded-[var(--radius-panel)] p-2">
              {chunks.map((c) => {
                const isTarget = c.id === initialChunkId;
                return (
                  <a
                    key={c.id}
                    href={`#chunk-${c.id}`}
                    className={`block rounded-[var(--radius-control)] px-2.5 py-1.5 text-xs transition-colors ${
                      isTarget
                        ? "bg-surface-muted font-medium text-action"
                        : "text-fg-secondary hover:bg-surface-muted/70 hover:text-fg"
                    }`}
                  >
                    <span className="font-mono text-[10px] text-fg-muted">
                      #{c.ordinal + 1} · p.{c.pageStart}
                    </span>
                    <span className="block truncate">
                      {c.sectionPath ?? c.text.slice(0, 48)}
                    </span>
                  </a>
                );
              })}
            </div>
          </aside>

          {/* Leitura editorial (~72ch) */}
          <div className="space-y-4 lg:col-span-9">
            {chunks.map((chunk) => {
              const highlighted = chunk.id === initialChunkId;
              const pageInfo =
                chunk.pageStart === chunk.pageEnd
                  ? `Página ${chunk.pageStart}`
                  : `Páginas ${chunk.pageStart}–${chunk.pageEnd}`;

              return (
                <article
                  key={chunk.id}
                  id={`chunk-${chunk.id}`}
                  className={`vertex-card rounded-[var(--radius-panel)] p-6 transition-all ${
                    highlighted
                      ? "border-action ring-2 ring-action/20"
                      : ""
                  }`}
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-fg-muted">
                      <span>Trecho #{chunk.ordinal + 1}</span>
                      <span>·</span>
                      <span>{pageInfo}</span>
                      {chunk.sectionPath ? (
                        <>
                          <span>·</span>
                          <span className="text-fg-secondary">{chunk.sectionPath}</span>
                        </>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isPdf ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setActivePage(chunk.pageStart);
                            setViewMode("pdf");
                          }}
                          className="h-7 px-2 text-xs"
                        >
                          Ver pág. {chunk.pageStart}
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={creatingNoteChunkId === chunk.id}
                        onClick={() => void createLinkedNoteFromChunk(chunk)}
                        className="h-7 px-2 text-xs text-action"
                      >
                        <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                        {creatingNoteChunkId === chunk.id ? "Criando..." : "Criar nota"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void copyExcerpt(chunk)}
                        className="h-7 px-2 text-xs"
                      >
                        {copiedId === chunk.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Copiar citação
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  <p className="max-w-[72ch] whitespace-pre-wrap text-[15px] leading-[1.68] text-fg">
                    {chunk.text}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
