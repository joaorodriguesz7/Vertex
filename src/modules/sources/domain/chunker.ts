import { createHash } from "node:crypto";

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface ChunkRecord {
  ordinal: number;
  pageStart: number;
  pageEnd: number;
  charStart: number;
  charEnd: number;
  sectionPath: string | null;
  text: string;
  contentHash: string;
  tokenEstimate: number;
}

export interface ChunkerOptions {
  targetChars?: number;
  maxChars?: number;
  overlapChars?: number;
}

const DEFAULT_TARGET_CHARS = 2200; // ~550 tokens
const DEFAULT_MAX_CHARS = 3200; // ~800 tokens
const DEFAULT_OVERLAP_CHARS = 360; // ~90 tokens

function normalizeText(input: string): string {
  return input
    .normalize("NFC")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function hashChunkText(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

interface TextSegment {
  pageNumber: number;
  sectionPath: string | null;
  text: string;
  charStart: number;
  charEnd: number;
}

function splitIntoParagraphSegments(pages: ExtractedPage[]): TextSegment[] {
  const segments: TextSegment[] = [];
  let activeSection: string | null = null;
  let globalOffset = 0;

  for (const page of pages) {
    const normalized = normalizeText(page.text);
    if (!normalized) continue;

    const rawParagraphs = normalized.split(/\n{2,}/);
    for (const rawParagraph of rawParagraphs) {
      const trimmed = rawParagraph.trim();
      if (!trimmed) continue;

      const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed.split("\n")[0] ?? "");
      if (headingMatch?.[2]) {
        activeSection = headingMatch[2].trim().slice(0, 140);
      }

      const start = globalOffset;
      const end = start + trimmed.length;
      globalOffset = end + 2;

      segments.push({
        pageNumber: page.pageNumber,
        sectionPath: activeSection,
        text: trimmed,
        charStart: start,
        charEnd: end,
      });
    }
  }

  return segments;
}

function splitLongText(text: string, maxChars: number, overlapChars: number): string[] {
  if (text.length <= maxChars) return [text];

  const pieces: string[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    let end = Math.min(text.length, cursor + maxChars);
    if (end < text.length) {
      const sentenceBreak = Math.max(
        text.lastIndexOf(". ", end),
        text.lastIndexOf("! ", end),
        text.lastIndexOf("? ", end),
        text.lastIndexOf("\n", end),
      );
      if (sentenceBreak > cursor + Math.floor(maxChars * 0.5)) {
        end = sentenceBreak + 1;
      } else {
        const spaceBreak = text.lastIndexOf(" ", end);
        if (spaceBreak > cursor + Math.floor(maxChars * 0.6)) {
          end = spaceBreak;
        }
      }
    }

    const slice = text.slice(cursor, end).trim();
    if (slice.length > 0) {
      pieces.push(slice);
    }

    if (end >= text.length) break;
    cursor = Math.max(cursor + 1, end - overlapChars);
  }

  return pieces;
}

/**
 * Chunking determinístico por parágrafos/seções respeitando limites de página e janela 500–800 tokens.
 */
export function chunkExtractedPages(
  pages: ExtractedPage[],
  options?: ChunkerOptions,
): ChunkRecord[] {
  const targetChars = options?.targetChars ?? DEFAULT_TARGET_CHARS;
  const maxChars = options?.maxChars ?? DEFAULT_MAX_CHARS;
  const overlapChars = options?.overlapChars ?? DEFAULT_OVERLAP_CHARS;

  const segments = splitIntoParagraphSegments(pages);
  if (segments.length === 0) return [];

  const chunks: ChunkRecord[] = [];
  let buffer: TextSegment[] = [];
  let bufferLen = 0;

  const flushBuffer = () => {
    if (buffer.length === 0) return;
    const combinedText = buffer.map((s) => s.text).join("\n\n").trim();
    if (!combinedText) {
      buffer = [];
      bufferLen = 0;
      return;
    }

    const first = buffer[0]!;
    const last = buffer[buffer.length - 1]!;
    const subPieces = splitLongText(combinedText, maxChars, overlapChars);

    let localOffset = first.charStart;
    for (const piece of subPieces) {
      chunks.push({
        ordinal: chunks.length,
        pageStart: first.pageNumber,
        pageEnd: last.pageNumber,
        charStart: localOffset,
        charEnd: localOffset + piece.length,
        sectionPath: last.sectionPath ?? first.sectionPath,
        text: piece,
        contentHash: hashChunkText(piece),
        tokenEstimate: estimateTokens(piece),
      });
      localOffset += Math.max(1, piece.length - overlapChars);
    }

    // Mantém overlap do final do buffer para o próximo chunk quando possível
    const tailText = last.text;
    if (tailText.length <= overlapChars * 1.5 && buffer.length > 1) {
      buffer = [last];
      bufferLen = last.text.length;
    } else if (tailText.length > overlapChars) {
      const overlapSlice = tailText.slice(-overlapChars).trim();
      buffer = overlapSlice
        ? [
            {
              pageNumber: last.pageNumber,
              sectionPath: last.sectionPath,
              text: overlapSlice,
              charStart: Math.max(last.charStart, last.charEnd - overlapSlice.length),
              charEnd: last.charEnd,
            },
          ]
        : [];
      bufferLen = overlapSlice.length;
    } else {
      buffer = [];
      bufferLen = 0;
    }
  };

  for (const seg of segments) {
    if (bufferLen > 0 && bufferLen + seg.text.length + 2 > targetChars) {
      flushBuffer();
    }
    buffer.push(seg);
    bufferLen += seg.text.length + 2;

    if (bufferLen >= maxChars) {
      flushBuffer();
    }
  }

  flushBuffer();
  return chunks;
}
