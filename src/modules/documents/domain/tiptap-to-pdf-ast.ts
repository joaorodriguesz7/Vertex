import type { TiptapDoc, TiptapMark, TiptapNode } from "@/modules/content-studio/domain/prosemirror";
import type { ContentCitationDTO } from "@/modules/content-studio/application/content-sync";

export interface PdfTextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  code?: boolean;
  highlight?: boolean;
  isCitationRef?: boolean;
}

export type PdfBlock =
  | { kind: "heading"; level: 1 | 2 | 3; runs: PdfTextRun[] }
  | { kind: "paragraph"; runs: PdfTextRun[] }
  | { kind: "blockquote"; runs: PdfTextRun[] }
  | { kind: "codeBlock"; code: string }
  | { kind: "list"; ordered: boolean; items: Array<{ checked?: boolean; runs: PdfTextRun[] }> }
  | { kind: "table"; rows: Array<{ isHeader: boolean; cells: PdfTextRun[][] }> }
  | { kind: "divider" };

export interface PdfReferenceEntry {
  number: number;
  sourceTitle: string;
  pageLabel: string;
  excerpt: string;
  status: "valid" | "outdated" | "source_deleted";
}

export interface PdfDocumentAst {
  title: string;
  subtitle: string | null;
  exportedAtIso: string;
  blocks: PdfBlock[];
  references: PdfReferenceEntry[];
}

function marksToStyle(marks?: TiptapMark[]): Omit<PdfTextRun, "text"> {
  if (!marks || marks.length === 0) return {};
  const style: Omit<PdfTextRun, "text"> = {};
  for (const m of marks) {
    if (m.type === "bold") style.bold = true;
    else if (m.type === "italic") style.italic = true;
    else if (m.type === "underline") style.underline = true;
    else if (m.type === "code") style.code = true;
    else if (m.type === "highlight") style.highlight = true;
  }
  return style;
}

function collectPlainText(node: TiptapNode): string {
  if (node.type === "text" && node.text) return node.text;
  if (node.type === "hardBreak") return "\n";
  if (!node.content) return "";
  return node.content.map(collectPlainText).join("");
}

/**
 * Converte o JSON canônico Tiptap/ProseMirror em AST estruturado para renderização PDF OSS,
 * numerando citações inline ([1], [2], ...) e gerando a seção final de Referências verificadas.
 */
export function convertTiptapToPdfAst(params: {
  title: string;
  subtitle: string | null;
  doc: TiptapDoc;
  citations: ContentCitationDTO[];
  exportedAtIso?: string;
}): PdfDocumentAst {
  const referenceIndexByKey = new Map<string, number>();
  const references: PdfReferenceEntry[] = [];

  const dbCitationByKey = new Map<string, ContentCitationDTO>();
  for (const cit of params.citations) {
    const k = `${cit.sourceId}:${cit.chunkId ?? "source"}:${cit.pageStart}`;
    dbCitationByKey.set(k, cit);
  }

  const registerCitation = (attrs: Record<string, unknown>): number => {
    const sourceId = String(attrs.sourceId ?? "");
    const chunkId = attrs.chunkId ? String(attrs.chunkId) : null;
    const pageStart = Number(attrs.pageStart ?? 1) || 1;
    const pageEnd = Number(attrs.pageEnd ?? pageStart) || pageStart;
    const key = `${sourceId}:${chunkId ?? "source"}:${pageStart}`;

    const existing = referenceIndexByKey.get(key);
    if (existing !== undefined) return existing;

    const dbMatch = dbCitationByKey.get(key);
    const num = references.length + 1;
    referenceIndexByKey.set(key, num);

    const pStart = dbMatch?.pageStart ?? pageStart;
    const pEnd = dbMatch?.pageEnd ?? pageEnd;
    references.push({
      number: num,
      sourceTitle: dbMatch?.sourceTitle ?? String(attrs.sourceTitle ?? "Fonte citada"),
      pageLabel: pStart === pEnd ? `p. ${pStart}` : `pp. ${pStart}–${pEnd}`,
      excerpt: (dbMatch?.excerpt ?? String(attrs.excerpt ?? "")).trim(),
      status: dbMatch?.status ?? "valid",
    });
    return num;
  };

  const collectInlineRuns = (nodes?: TiptapNode[]): PdfTextRun[] => {
    if (!nodes || nodes.length === 0) return [];
    const runs: PdfTextRun[] = [];

    const visitInline = (node: TiptapNode) => {
      if (node.type === "text" && node.text) {
        runs.push({ text: node.text, ...marksToStyle(node.marks) });
        return;
      }
      if (node.type === "hardBreak") {
        runs.push({ text: "\n" });
        return;
      }
      if (node.type === "vertexCitation" && node.attrs) {
        const refNum = registerCitation(node.attrs);
        runs.push({ text: `[${refNum}]`, bold: true, isCitationRef: true });
        return;
      }
      if (node.type === "vertexInternalLink" && node.attrs) {
        const label = String(node.attrs.label ?? "Recurso vinculado");
        runs.push({ text: label, underline: true });
        return;
      }
      if (node.content) {
        for (const child of node.content) {
          visitInline(child);
        }
      }
    };

    for (const node of nodes) {
      visitInline(node);
    }
    return runs;
  };

  const blocks: PdfBlock[] = [];

  for (const node of params.doc.content) {
    if (node.type === "heading") {
      const rawLevel = Number(node.attrs?.level);
      const level: 1 | 2 | 3 = rawLevel === 1 || rawLevel === 2 || rawLevel === 3 ? rawLevel : 2;
      const runs = collectInlineRuns(node.content);
      if (runs.length > 0) {
        blocks.push({ kind: "heading", level, runs });
      }
      continue;
    }

    if (node.type === "paragraph") {
      const runs = collectInlineRuns(node.content);
      if (runs.length > 0) {
        blocks.push({ kind: "paragraph", runs });
      }
      continue;
    }

    if (node.type === "blockquote") {
      const runs = collectInlineRuns(node.content);
      if (runs.length > 0) {
        blocks.push({ kind: "blockquote", runs });
      }
      continue;
    }

    if (node.type === "codeBlock") {
      const code = collectPlainText(node).trimEnd();
      if (code) {
        blocks.push({ kind: "codeBlock", code });
      }
      continue;
    }

    if (node.type === "bulletList" || node.type === "orderedList" || node.type === "taskList") {
      const ordered = node.type === "orderedList";
      const items: Array<{ checked?: boolean; runs: PdfTextRun[] }> = [];
      for (const child of node.content ?? []) {
        if (child.type === "listItem" || child.type === "taskItem") {
          const runs = collectInlineRuns(child.content);
          if (runs.length > 0) {
            items.push({
              checked: child.type === "taskItem" ? Boolean(child.attrs?.checked) : undefined,
              runs,
            });
          }
        }
      }
      if (items.length > 0) {
        blocks.push({ kind: "list", ordered, items });
      }
      continue;
    }

    if (node.type === "table") {
      const rows: Array<{ isHeader: boolean; cells: PdfTextRun[][] }> = [];
      for (const rowNode of node.content ?? []) {
        if (rowNode.type !== "tableRow") continue;
        const cells: PdfTextRun[][] = [];
        let isHeader = false;
        for (const cellNode of rowNode.content ?? []) {
          if (cellNode.type === "tableHeader") isHeader = true;
          cells.push(collectInlineRuns(cellNode.content));
        }
        if (cells.length > 0) {
          rows.push({ isHeader, cells });
        }
      }
      if (rows.length > 0) {
        blocks.push({ kind: "table", rows });
      }
      continue;
    }

    if (node.type === "horizontalRule") {
      blocks.push({ kind: "divider" });
    }
  }

  // Garante que citações persistidas no banco também constem em Referências caso não tenham sido duplicadas
  for (const cit of params.citations) {
    const key = `${cit.sourceId}:${cit.chunkId ?? "source"}:${cit.pageStart}`;
    if (!referenceIndexByKey.has(key)) {
      const num = references.length + 1;
      referenceIndexByKey.set(key, num);
      references.push({
        number: num,
        sourceTitle: cit.sourceTitle,
        pageLabel:
          cit.pageStart === cit.pageEnd ? `p. ${cit.pageStart}` : `pp. ${cit.pageStart}–${cit.pageEnd}`,
        excerpt: cit.excerpt,
        status: cit.status,
      });
    }
  }

  return {
    title: params.title.trim() || "Documento VERTEX",
    subtitle: params.subtitle?.trim() || null,
    exportedAtIso: params.exportedAtIso ?? new Date().toISOString(),
    blocks,
    references,
  };
}

export function sanitizePdfDownloadFilename(title: string): {
  utf8Filename: string;
  asciiFilename: string;
  rfc5987Encoded: string;
} {
  const cleanUtf8 = title
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 96);

  const safeBase = cleanUtf8 || "documento-vertex";
  const asciiBase =
    safeBase
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9 _.-]/g, "")
      .replace(/\s+/g, "-")
      .toLowerCase()
      .slice(0, 80) || "documento-vertex";

  const utf8Filename = `${safeBase}.pdf`;
  const rfc5987Encoded = encodeURIComponent(utf8Filename).replace(
    /['()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return {
    utf8Filename,
    asciiFilename: `${asciiBase}.pdf`,
    rfc5987Encoded,
  };
}
