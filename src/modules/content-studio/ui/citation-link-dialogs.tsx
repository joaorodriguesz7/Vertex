"use client";

import * as React from "react";
import { BookOpen, FileText, LayoutGrid, Orbit, Search, StickyNote } from "lucide-react";
import { Dialog, DialogContent } from "@/design-system/primitives/dialog";
import { Input } from "@/design-system/primitives/input";
import { Button } from "@/design-system/primitives/button";
import { Badge } from "@/design-system/primitives/states";
import type {
  LinkableChunkOption,
  LinkableWorkspaceResourcesDTO,
} from "../application/content-sync";
import type { VertexCitationAttrs, VertexInternalLinkAttrs } from "./tiptap-extensions";

interface CitationPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resources: LinkableWorkspaceResourcesDTO | undefined;
  isLoading: boolean;
  onSelect: (citation: VertexCitationAttrs) => void;
}

export function CitationPickerDialog({
  open,
  onOpenChange,
  resources,
  isLoading,
  onSelect,
}: CitationPickerDialogProps) {
  const [query, setQuery] = React.useState("");

  const readySources = React.useMemo(
    () => (resources?.sources ?? []).filter((s) => s.status === "ready"),
    [resources],
  );

  const filteredChunks = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: LinkableChunkOption[] = [];
    for (const src of readySources) {
      for (const ch of src.chunks) {
        if (
          !q ||
          src.title.toLowerCase().includes(q) ||
          ch.excerpt.toLowerCase().includes(q)
        ) {
          list.push(ch);
        }
      }
    }
    return list.slice(0, 60);
  }, [readySources, query]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Inserir citação verificável"
        description="Selecione um trecho real indexado nas fontes deste workspace. A citação vincula este conteúdo ao Graph 3D e ao leitor."
        className="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar por fonte ou trecho..."
              aria-label="Filtrar trechos citáveis"
              className="pl-9"
            />
          </div>

          {isLoading ? (
            <p className="py-6 text-center text-xs text-fg-muted">
              Carregando fontes e trechos do workspace...
            </p>
          ) : readySources.length === 0 ? (
            <div className="rounded-[var(--radius-control)] border border-dashed border-border-subtle p-6 text-center text-sm text-fg-secondary">
              Nenhuma fonte pronta neste workspace ainda. Importe e processe uma fonte em{" "}
              <span className="font-medium text-fg">Fontes</span> para citá-la aqui.
            </div>
          ) : filteredChunks.length === 0 ? (
            <p className="py-6 text-center text-xs text-fg-muted">
              Nenhum trecho encontrado para &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {filteredChunks.map((chunk) => (
                <button
                  key={chunk.chunkId}
                  type="button"
                  onClick={() => {
                    onSelect({
                      sourceId: chunk.sourceId,
                      sourceVersionId: chunk.sourceVersionId,
                      chunkId: chunk.chunkId,
                      sourceTitle: chunk.sourceTitle,
                      pageStart: chunk.pageStart,
                      pageEnd: chunk.pageEnd,
                      excerpt: chunk.excerpt,
                      quoteHash: chunk.quoteHash,
                    });
                    onOpenChange(false);
                  }}
                  className="block w-full rounded-[var(--radius-control)] border border-border-subtle bg-bg/60 p-3 text-left transition-colors hover:border-action hover:bg-surface-muted/70"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-fg">
                      {chunk.sourceTitle}
                    </span>
                    <Badge tone="action">p. {chunk.pageStart}</Badge>
                  </div>
                  <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-fg-secondary">
                    &ldquo;{chunk.excerpt}&rdquo;
                  </p>
                </button>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface InternalLinkPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resources: LinkableWorkspaceResourcesDTO | undefined;
  isLoading: boolean;
  excludeId?: string;
  onSelect: (link: VertexInternalLinkAttrs) => void;
}

export function InternalLinkPickerDialog({
  open,
  onOpenChange,
  resources,
  isLoading,
  excludeId,
  onSelect,
}: InternalLinkPickerDialogProps) {
  const [query, setQuery] = React.useState("");

  const items = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: Array<VertexInternalLinkAttrs & { badge: string }> = [];

    for (const s of resources?.sources ?? []) {
      list.push({ targetKind: "source", targetId: s.id, label: s.title, badge: "Fonte" });
    }
    for (const n of resources?.notes ?? []) {
      if (n.id === excludeId) continue;
      list.push({ targetKind: "note", targetId: n.id, label: n.title, badge: "Nota" });
    }
    for (const d of resources?.documents ?? []) {
      if (d.id === excludeId) continue;
      list.push({ targetKind: "document", targetId: d.id, label: d.title, badge: "Documento" });
    }
    for (const c of resources?.concepts ?? []) {
      list.push({ targetKind: "concept", targetId: c.id, label: c.label, badge: "Conceito" });
    }
    for (const cv of resources?.canvases ?? []) {
      list.push({ targetKind: "canvas", targetId: cv.id, label: cv.title, badge: "Canvas" });
    }

    if (!q) return list.slice(0, 60);
    return list
      .filter((item) => item.label.toLowerCase().includes(q) || item.badge.toLowerCase().includes(q))
      .slice(0, 60);
  }, [resources, query, excludeId]);

  const iconForKind = (kind: VertexInternalLinkAttrs["targetKind"]) => {
    if (kind === "source") return <BookOpen className="h-3.5 w-3.5 text-action" aria-hidden="true" />;
    if (kind === "note") return <StickyNote className="h-3.5 w-3.5 text-action" aria-hidden="true" />;
    if (kind === "document") return <FileText className="h-3.5 w-3.5 text-action" aria-hidden="true" />;
    if (kind === "canvas") return <LayoutGrid className="h-3.5 w-3.5 text-action" aria-hidden="true" />;
    return <Orbit className="h-3.5 w-3.5 text-action" aria-hidden="true" />;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Inserir link interno"
        description="Conecte este texto a outra fonte, nota, documento, conceito ou canvas real do mesmo workspace."
        className="max-w-xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar recurso do workspace..."
              aria-label="Buscar recurso para link interno"
              className="pl-9"
            />
          </div>

          {isLoading ? (
            <p className="py-6 text-center text-xs text-fg-muted">Carregando recursos...</p>
          ) : items.length === 0 ? (
            <p className="py-6 text-center text-xs text-fg-muted">
              Nenhum recurso disponível para vincular.
            </p>
          ) : (
            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {items.map((item) => (
                <button
                  key={`${item.targetKind}:${item.targetId}`}
                  type="button"
                  onClick={() => {
                    onSelect({
                      targetKind: item.targetKind,
                      targetId: item.targetId,
                      label: item.label,
                    });
                    onOpenChange(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border-subtle bg-bg/60 px-3 py-2 text-left text-xs transition-colors hover:border-action hover:bg-surface-muted/70"
                >
                  <span className="flex min-w-0 items-center gap-2 font-medium text-fg">
                    {iconForKind(item.targetKind)}
                    <span className="truncate">{item.label}</span>
                  </span>
                  <Badge>{item.badge}</Badge>
                </button>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
