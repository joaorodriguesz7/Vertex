"use client";

import { Node } from "@tiptap/react";

export interface VertexCitationAttrs {
  sourceId: string;
  sourceVersionId: string | null;
  chunkId: string | null;
  sourceTitle: string;
  pageStart: number;
  pageEnd: number;
  excerpt: string;
  quoteHash: string;
}

export interface VertexInternalLinkAttrs {
  targetKind: "source" | "note" | "document" | "concept" | "canvas";
  targetId: string;
  label: string;
}

const KIND_BADGE: Record<VertexInternalLinkAttrs["targetKind"], string> = {
  source: "Fonte",
  note: "Nota",
  document: "Doc",
  concept: "Conceito",
  canvas: "Canvas",
};

export const VertexCitationNode = Node.create({
  name: "vertexCitation",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      sourceId: { default: "" },
      sourceVersionId: { default: null },
      chunkId: { default: null },
      sourceTitle: { default: "Fonte" },
      pageStart: { default: 1 },
      pageEnd: { default: 1 },
      excerpt: { default: "" },
      quoteHash: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-vertex-citation="true"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const title = String(HTMLAttributes.sourceTitle ?? "Fonte");
    const pageStart = Number(HTMLAttributes.pageStart ?? 1);
    const shortTitle = title.length > 28 ? `${title.slice(0, 26).trimEnd()}…` : title;
    return [
      "span",
      {
        "data-vertex-citation": "true",
        "data-source-id": String(HTMLAttributes.sourceId ?? ""),
        "data-chunk-id": String(HTMLAttributes.chunkId ?? ""),
        "data-page-start": String(pageStart),
        title: `${title} — p. ${pageStart}${HTMLAttributes.excerpt ? `: "${String(HTMLAttributes.excerpt).slice(0, 140)}"` : ""}`,
        class: "vertex-citation-chip",
      },
      `[${shortTitle} · p. ${pageStart}]`,
    ];
  },
});

export const VertexInternalLinkNode = Node.create({
  name: "vertexInternalLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      targetKind: { default: "note" },
      targetId: { default: "" },
      label: { default: "Recurso" },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-vertex-internal-link="true"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const kind = (HTMLAttributes.targetKind as VertexInternalLinkAttrs["targetKind"]) ?? "note";
    const label = String(HTMLAttributes.label ?? "Recurso");
    return [
      "span",
      {
        "data-vertex-internal-link": "true",
        "data-target-kind": kind,
        "data-target-id": String(HTMLAttributes.targetId ?? ""),
        title: `Abrir ${KIND_BADGE[kind] ?? "recurso"}: ${label}`,
        class: "vertex-internal-link-chip",
      },
      `↗ ${KIND_BADGE[kind] ?? "Link"}: ${label}`,
    ];
  },
});
