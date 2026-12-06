import { z } from "zod";

export interface TiptapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TiptapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  marks?: TiptapMark[];
  text?: string;
}

export interface TiptapDoc {
  type: "doc";
  content: TiptapNode[];
}

export interface ExtractedCitationRef {
  sourceId: string;
  sourceVersionId: string | null;
  chunkId: string | null;
  sourceTitle: string;
  pageStart: number;
  pageEnd: number;
  excerpt: string;
  quoteHash: string;
}

export type InternalLinkTargetKind = "source" | "note" | "document" | "concept" | "canvas";

export interface ExtractedInternalLinkRef {
  targetKind: InternalLinkTargetKind;
  targetId: string;
  label: string;
}

export interface OutlineHeading {
  index: number;
  level: 1 | 2 | 3;
  text: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_NODE_TYPES = new Set([
  "doc",
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "listItem",
  "taskList",
  "taskItem",
  "blockquote",
  "codeBlock",
  "horizontalRule",
  "hardBreak",
  "table",
  "tableRow",
  "tableHeader",
  "tableCell",
  "text",
  "vertexCitation",
  "vertexInternalLink",
]);

const ALLOWED_MARK_TYPES = new Set([
  "bold",
  "italic",
  "strike",
  "code",
  "underline",
  "highlight",
  "link",
]);

const ALLOWED_INTERNAL_KINDS = new Set<InternalLinkTargetKind>([
  "source",
  "note",
  "document",
  "concept",
  "canvas",
]);

export const MAX_CONTENT_JSON_BYTES = 512 * 1024;
const MAX_NODE_DEPTH = 24;
const MAX_NODE_COUNT = 8000;

export function isSafeExternalHref(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "mailto:"
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function asTrimmedString(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function asPositiveInt(value: unknown, fallback = 1, max = 100_000): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num < 1) return fallback;
  return Math.min(max, Math.floor(num));
}

function sanitizeMarks(rawMarks: unknown): TiptapMark[] | undefined {
  if (!Array.isArray(rawMarks) || rawMarks.length === 0) return undefined;
  const clean: TiptapMark[] = [];
  const seenTypes = new Set<string>();
  for (const item of rawMarks) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const type = typeof rec.type === "string" ? rec.type : "";
    if (!ALLOWED_MARK_TYPES.has(type) || seenTypes.has(type)) continue;

    if (type === "link") {
      const attrs = (rec.attrs ?? {}) as Record<string, unknown>;
      const safeHref = isSafeExternalHref(attrs.href);
      if (!safeHref) continue;
      seenTypes.add(type);
      clean.push({
        type: "link",
        attrs: {
          href: safeHref,
          target: "_blank",
          rel: "noopener noreferrer nofollow",
        },
      });
      continue;
    }

    if (type === "highlight") {
      seenTypes.add(type);
      clean.push({ type: "highlight" });
      continue;
    }

    seenTypes.add(type);
    clean.push({ type });
  }
  return clean.length > 0 ? clean : undefined;
}

function sanitizeNode(
  raw: unknown,
  depth: number,
  counter: { count: number },
): TiptapNode | null {
  if (depth > MAX_NODE_DEPTH) return null;
  if (!raw || typeof raw !== "object") return null;

  counter.count += 1;
  if (counter.count > MAX_NODE_COUNT) {
    throw new Error("Documento excede o limite máximo de elementos permitidos.");
  }

  const rec = raw as Record<string, unknown>;
  const type = typeof rec.type === "string" ? rec.type : "";
  if (!ALLOWED_NODE_TYPES.has(type) || type === "doc") return null;

  if (type === "text") {
    const text = typeof rec.text === "string" ? rec.text.normalize("NFC") : "";
    if (!text) return null;
    const marks = sanitizeMarks(rec.marks);
    return marks ? { type: "text", text, marks } : { type: "text", text };
  }

  if (type === "vertexCitation") {
    const attrs = (rec.attrs ?? {}) as Record<string, unknown>;
    const sourceId = asTrimmedString(attrs.sourceId, 64);
    if (!UUID_REGEX.test(sourceId)) return null;
    const rawChunkId = asTrimmedString(attrs.chunkId, 64);
    const rawVersionId = asTrimmedString(attrs.sourceVersionId, 64);
    const pageStart = asPositiveInt(attrs.pageStart, 1);
    const pageEnd = Math.max(pageStart, asPositiveInt(attrs.pageEnd, pageStart));
    return {
      type: "vertexCitation",
      attrs: {
        sourceId,
        sourceVersionId: UUID_REGEX.test(rawVersionId) ? rawVersionId : null,
        chunkId: UUID_REGEX.test(rawChunkId) ? rawChunkId : null,
        sourceTitle: asTrimmedString(attrs.sourceTitle, 200) || "Fonte citada",
        pageStart,
        pageEnd,
        excerpt: asTrimmedString(attrs.excerpt, 600),
        quoteHash: asTrimmedString(attrs.quoteHash, 128),
      },
    };
  }

  if (type === "vertexInternalLink") {
    const attrs = (rec.attrs ?? {}) as Record<string, unknown>;
    const targetKind = asTrimmedString(attrs.targetKind, 32) as InternalLinkTargetKind;
    const targetId = asTrimmedString(attrs.targetId, 64);
    if (!ALLOWED_INTERNAL_KINDS.has(targetKind) || !UUID_REGEX.test(targetId)) {
      return null;
    }
    return {
      type: "vertexInternalLink",
      attrs: {
        targetKind,
        targetId,
        label: asTrimmedString(attrs.label, 180) || "Recurso vinculado",
      },
    };
  }

  let attrs: Record<string, unknown> | undefined;
  const rawAttrs = (rec.attrs ?? {}) as Record<string, unknown>;

  if (type === "heading") {
    const rawLevel = Number(rawAttrs.level);
    const level = rawLevel === 1 || rawLevel === 2 || rawLevel === 3 ? rawLevel : 2;
    attrs = { level };
  } else if (type === "taskItem") {
    attrs = { checked: Boolean(rawAttrs.checked) };
  } else if (type === "codeBlock") {
    const language = asTrimmedString(rawAttrs.language, 32).replace(/[^a-zA-Z0-9_-]/g, "");
    attrs = language ? { language } : { language: null };
  } else if (type === "orderedList") {
    attrs = { start: asPositiveInt(rawAttrs.start, 1) };
  } else if (type === "tableHeader" || type === "tableCell") {
    attrs = {
      colspan: asPositiveInt(rawAttrs.colspan, 1, 50),
      rowspan: asPositiveInt(rawAttrs.rowspan, 1, 50),
    };
  }

  const sanitizedChildren: TiptapNode[] = [];
  if (Array.isArray(rec.content)) {
    for (const child of rec.content) {
      const cleanChild = sanitizeNode(child, depth + 1, counter);
      if (cleanChild) {
        sanitizedChildren.push(cleanChild);
      }
    }
  }

  const out: TiptapNode = { type };
  if (attrs) out.attrs = attrs;
  if (sanitizedChildren.length > 0) out.content = sanitizedChildren;
  return out;
}

export function createEmptyTiptapDoc(initialParagraph?: string): TiptapDoc {
  const trimmed = initialParagraph?.trim();
  if (trimmed) {
    return {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: trimmed.normalize("NFC") }],
        },
      ],
    };
  }
  return {
    type: "doc",
    content: [{ type: "paragraph" }],
  };
}

export function createDocWithInitialCitation(params: {
  introText?: string;
  citation: ExtractedCitationRef;
}): TiptapDoc {
  const content: TiptapNode[] = [];

  if (params.introText?.trim()) {
    content.push({
      type: "paragraph",
      content: [{ type: "text", text: params.introText.trim().normalize("NFC") }],
    });
  }

  if (params.citation.excerpt.trim()) {
    content.push({
      type: "blockquote",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: params.citation.excerpt.trim().normalize("NFC") }],
        },
      ],
    });
  }

  content.push({
    type: "paragraph",
    content: [
      { type: "text", text: "Referência vinculada: " },
      {
        type: "vertexCitation",
        attrs: {
          sourceId: params.citation.sourceId,
          sourceVersionId: params.citation.sourceVersionId,
          chunkId: params.citation.chunkId,
          sourceTitle: params.citation.sourceTitle,
          pageStart: params.citation.pageStart,
          pageEnd: params.citation.pageEnd,
          excerpt: params.citation.excerpt,
          quoteHash: params.citation.quoteHash,
        },
      },
    ],
  });

  content.push({ type: "paragraph" });

  return { type: "doc", content };
}

/**
 * Valida e sanitiza JSON canônico ProseMirror/Tiptap contra XSS, nós desconhecidos e payloads abusivos.
 */
export function sanitizeTiptapDocument(raw: unknown): TiptapDoc {
  const serialized = JSON.stringify(raw ?? null);
  if (Buffer.byteLength(serialized, "utf8") > MAX_CONTENT_JSON_BYTES) {
    throw new Error("O conteúdo excede o tamanho máximo suportado (512 KB).");
  }

  if (!raw || typeof raw !== "object") {
    return createEmptyTiptapDoc();
  }

  const rec = raw as Record<string, unknown>;
  if (rec.type !== "doc") {
    throw new Error("Formato de conteúdo inválido: raiz precisa ser um documento Tiptap.");
  }

  const counter = { count: 0 };
  const cleanChildren: TiptapNode[] = [];
  if (Array.isArray(rec.content)) {
    for (const child of rec.content) {
      const cleanChild = sanitizeNode(child, 1, counter);
      if (cleanChild) {
        cleanChildren.push(cleanChild);
      }
    }
  }

  return {
    type: "doc",
    content: cleanChildren.length > 0 ? cleanChildren : [{ type: "paragraph" }],
  };
}

export function extractPlainText(doc: TiptapDoc): string {
  const parts: string[] = [];

  const visit = (node: TiptapNode) => {
    if (node.type === "text" && node.text) {
      parts.push(node.text);
      return;
    }
    if (node.type === "hardBreak") {
      parts.push("\n");
      return;
    }
    if (node.type === "vertexCitation") {
      const title = typeof node.attrs?.sourceTitle === "string" ? node.attrs.sourceTitle : "";
      const page = typeof node.attrs?.pageStart === "number" ? node.attrs.pageStart : 1;
      parts.push(`[${title}, p. ${page}]`);
      return;
    }
    if (node.type === "vertexInternalLink") {
      const label = typeof node.attrs?.label === "string" ? node.attrs.label : "";
      if (label) parts.push(label);
      return;
    }
    if (node.content) {
      for (const child of node.content) {
        visit(child);
      }
    }
    if (
      node.type === "paragraph" ||
      node.type === "heading" ||
      node.type === "listItem" ||
      node.type === "taskItem" ||
      node.type === "blockquote" ||
      node.type === "codeBlock" ||
      node.type === "tableRow"
    ) {
      parts.push("\n");
    }
  };

  for (const child of doc.content) {
    visit(child);
  }

  return parts
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractCitationsFromDoc(doc: TiptapDoc): ExtractedCitationRef[] {
  const refs: ExtractedCitationRef[] = [];
  const seen = new Set<string>();

  const visit = (node: TiptapNode) => {
    if (node.type === "vertexCitation" && node.attrs) {
      const sourceId = asTrimmedString(node.attrs.sourceId, 64);
      if (UUID_REGEX.test(sourceId)) {
        const chunkRaw = asTrimmedString(node.attrs.chunkId, 64);
        const versionRaw = asTrimmedString(node.attrs.sourceVersionId, 64);
        const chunkId = UUID_REGEX.test(chunkRaw) ? chunkRaw : null;
        const pageStart = asPositiveInt(node.attrs.pageStart, 1);
        const pageEnd = Math.max(pageStart, asPositiveInt(node.attrs.pageEnd, pageStart));
        const dedupKey = `${sourceId}:${chunkId ?? "source"}:${pageStart}`;
        if (!seen.has(dedupKey)) {
          seen.add(dedupKey);
          refs.push({
            sourceId,
            sourceVersionId: UUID_REGEX.test(versionRaw) ? versionRaw : null,
            chunkId,
            sourceTitle: asTrimmedString(node.attrs.sourceTitle, 200) || "Fonte citada",
            pageStart,
            pageEnd,
            excerpt: asTrimmedString(node.attrs.excerpt, 600),
            quoteHash: asTrimmedString(node.attrs.quoteHash, 128),
          });
        }
      }
    }
    if (node.content) {
      for (const child of node.content) visit(child);
    }
  };

  for (const child of doc.content) visit(child);
  return refs;
}

export function extractInternalLinksFromDoc(doc: TiptapDoc): ExtractedInternalLinkRef[] {
  const links: ExtractedInternalLinkRef[] = [];
  const seen = new Set<string>();

  const visit = (node: TiptapNode) => {
    if (node.type === "vertexInternalLink" && node.attrs) {
      const targetKind = asTrimmedString(node.attrs.targetKind, 32) as InternalLinkTargetKind;
      const targetId = asTrimmedString(node.attrs.targetId, 64);
      if (ALLOWED_INTERNAL_KINDS.has(targetKind) && UUID_REGEX.test(targetId)) {
        const key = `${targetKind}:${targetId}`;
        if (!seen.has(key)) {
          seen.add(key);
          links.push({
            targetKind,
            targetId,
            label: asTrimmedString(node.attrs.label, 180) || "Recurso vinculado",
          });
        }
      }
    }
    if (node.content) {
      for (const child of node.content) visit(child);
    }
  };

  for (const child of doc.content) visit(child);
  return links;
}

export function extractOutlineFromDoc(doc: TiptapDoc): OutlineHeading[] {
  const headings: OutlineHeading[] = [];
  let idx = 0;

  const collectText = (node: TiptapNode): string => {
    if (node.type === "text" && node.text) return node.text;
    if (!node.content) return "";
    return node.content.map(collectText).join("");
  };

  const visit = (node: TiptapNode) => {
    if (node.type === "heading") {
      const levelRaw = Number(node.attrs?.level);
      const level: 1 | 2 | 3 = levelRaw === 1 || levelRaw === 2 || levelRaw === 3 ? levelRaw : 2;
      const text = collectText(node).trim();
      if (text) {
        headings.push({ index: idx, level, text });
        idx += 1;
      }
    }
    if (node.content) {
      for (const child of node.content) visit(child);
    }
  };

  for (const child of doc.content) visit(child);
  return headings;
}

export const initialCitationInputSchema = z.object({
  sourceId: z.string().uuid(),
  sourceVersionId: z.string().uuid().nullable().optional(),
  chunkId: z.string().uuid().nullable().optional(),
  sourceTitle: z.string().trim().min(1).max(200),
  pageStart: z.number().int().min(1).default(1),
  pageEnd: z.number().int().min(1).optional(),
  excerpt: z.string().trim().max(600).default(""),
  quoteHash: z.string().trim().max(128).default(""),
});
