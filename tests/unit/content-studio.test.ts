import { describe, expect, it } from "vitest";
import {
  createDocWithInitialCitation,
  extractCitationsFromDoc,
  extractInternalLinksFromDoc,
  extractOutlineFromDoc,
  extractPlainText,
  sanitizeTiptapDocument,
} from "@/modules/content-studio/domain/prosemirror";
import {
  convertTiptapToPdfAst,
  sanitizePdfDownloadFilename,
} from "@/modules/documents/domain/tiptap-to-pdf-ast";
import {
  canRedoCanvas,
  canUndoCanvas,
  createCanvasHistory,
  pushCanvasHistory,
  redoCanvasHistory,
  undoCanvasHistory,
} from "@/modules/canvas/domain/canvas-history";
import { saveCanvasBatchSchema } from "@/modules/canvas/domain/types";

const SRC_UUID = "11111111-1111-4111-8111-111111111111";
const CHUNK_UUID = "22222222-2222-4222-8222-222222222222";
const NOTE_UUID = "33333333-3333-4333-8333-333333333333";

describe("Phase 4 Unit — ProseMirror Sanitization, PDF AST & Canvas Undo/Redo", () => {
  it("sanitiza JSON ProseMirror bloqueando XSS em links (javascript:/data:) e nós desconhecidos", () => {
    const dirty = {
      type: "doc",
      content: [
        { type: "script", content: [{ type: "text", text: "alert(1)" }] },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Link perigoso",
              marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
            },
            {
              type: "text",
              text: " e seguro",
              marks: [{ type: "link", attrs: { href: "https://vertex.example/artigo" } }],
            },
          ],
        },
        {
          type: "vertexInternalLink",
          attrs: { targetKind: "note", targetId: NOTE_UUID, label: "Nota A" },
        },
      ],
    };

    const clean = sanitizeTiptapDocument(dirty);
    expect(clean.content).toHaveLength(2);
    expect(clean.content[0]?.type).toBe("paragraph");
    const firstText = clean.content[0]?.content?.[0];
    const secondText = clean.content[0]?.content?.[1];
    expect(firstText?.marks).toBeUndefined();
    expect(secondText?.marks?.[0]).toEqual({
      type: "link",
      attrs: {
        href: "https://vertex.example/artigo",
        target: "_blank",
        rel: "noopener noreferrer nofollow",
      },
    });
    expect(extractInternalLinksFromDoc(clean)).toEqual([
      { targetKind: "note", targetId: NOTE_UUID, label: "Nota A" },
    ]);
  });

  it("extrai citações, outline e texto plano corretamente", () => {
    const doc = sanitizeTiptapDocument({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Introdução" }] },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Evidência central " },
            {
              type: "vertexCitation",
              attrs: {
                sourceId: SRC_UUID,
                chunkId: CHUNK_UUID,
                sourceTitle: "Artigo Sistemas Distribuídos",
                pageStart: 4,
                pageEnd: 4,
                excerpt: "Consenso determinístico evita divergências silenciosas.",
                quoteHash: "abc123",
              },
            },
          ],
        },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Conclusão" }] },
      ],
    });

    expect(extractOutlineFromDoc(doc)).toEqual([
      { index: 0, level: 1, text: "Introdução" },
      { index: 1, level: 2, text: "Conclusão" },
    ]);
    const cits = extractCitationsFromDoc(doc);
    expect(cits).toHaveLength(1);
    expect(cits[0]?.sourceId).toBe(SRC_UUID);
    expect(extractPlainText(doc)).toContain("Artigo Sistemas Distribuídos, p. 4");
  });

  it("converte Tiptap JSON em PDF AST com referências deduplicadas e sanitiza nome de arquivo PDF", () => {
    const doc = createDocWithInitialCitation({
      introText: "Análise técnica com acentuação: ação, síntese, coração.",
      citation: {
        sourceId: SRC_UUID,
        sourceVersionId: null,
        chunkId: CHUNK_UUID,
        sourceTitle: "Relatório de Arquitetura",
        pageStart: 2,
        pageEnd: 3,
        excerpt: "Isolamento por workspace é invariante central.",
        quoteHash: "hash1",
      },
    });

    const ast = convertTiptapToPdfAst({
      title: "Síntese: Arquitetura / 2026",
      subtitle: "Revisão editorial",
      doc,
      citations: [
        {
          id: "cit-1",
          sourceId: SRC_UUID,
          sourceVersionId: null,
          chunkId: CHUNK_UUID,
          sourceTitle: "Relatório de Arquitetura",
          pageStart: 2,
          pageEnd: 3,
          excerpt: "Isolamento por workspace é invariante central.",
          quoteHash: "hash1",
          status: "valid",
          updatedAt: new Date().toISOString(),
        },
      ],
    });

    expect(ast.blocks.length).toBeGreaterThanOrEqual(2);
    expect(ast.references).toHaveLength(1);
    expect(ast.references[0]?.number).toBe(1);
    expect(ast.references[0]?.pageLabel).toBe("pp. 2–3");

    const file = sanitizePdfDownloadFilename("../../../Síntese: \"Ação\" (2026) '\u0000\r\n");
    expect(file.asciiFilename).not.toContain("/");
    expect(file.asciiFilename).not.toContain('"');
    expect(file.asciiFilename.endsWith(".pdf")).toBe(true);
    expect(file.utf8Filename.endsWith(".pdf")).toBe(true);
    expect(file.rfc5987Encoded).not.toContain("%00");
    expect(file.rfc5987Encoded).not.toContain("(");
    expect(file.rfc5987Encoded).not.toContain("'");
  });

  it("limita colspan/rowspan de tabelas (anti-DoS), deduplica marcas e limita styleJson do Canvas", () => {
    const doc = sanitizeTiptapDocument({
      type: "doc",
      content: [
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                {
                  type: "tableCell",
                  attrs: { colspan: 99_999, rowspan: 88_888 },
                  content: [
                    {
                      type: "paragraph",
                      content: [
                        {
                          type: "text",
                          text: "Célula",
                          marks: [{ type: "bold" }, { type: "bold" }, { type: "italic" }],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });

    const cell = doc.content[0]?.content?.[0]?.content?.[0];
    expect(cell?.attrs).toEqual({ colspan: 50, rowspan: 50 });
    const textNode = cell?.content?.[0]?.content?.[0];
    expect(textNode?.marks).toEqual([{ type: "bold" }, { type: "italic" }]);

    const bloatedStyle: Record<string, string> = {};
    for (let i = 0; i < 20; i += 1) bloatedStyle[`k${i}`] = "v";
    const parsedCanvas = saveCanvasBatchSchema.safeParse({
      expectedRevision: 1,
      viewport: { x: 0, y: 0, zoom: 1 },
      elements: [
        {
          elementKey: "card_1",
          type: "text_card",
          label: "Card",
          positionX: 0,
          positionY: 0,
          styleJson: bloatedStyle,
        },
      ],
      edges: [],
    });
    expect(parsedCanvas.success).toBe(false);
  });

  it("gerencia pilha pura de Undo/Redo do Canvas sem perder estado e limpando future em novo ramo", () => {
    const initial = createCanvasHistory({ elements: [], edges: [] });
    expect(canUndoCanvas(initial)).toBe(false);
    expect(canRedoCanvas(initial)).toBe(false);

    const el1 = {
      elementKey: "card_1",
      type: "text_card" as const,
      resourceKind: null,
      resourceId: null,
      resourceDeleted: false,
      resourceHref: null,
      parentElementKey: null,
      label: "Card 1",
      body: "Texto 1",
      positionX: 10,
      positionY: 20,
      width: null,
      height: null,
      zIndex: 10,
      styleJson: null,
    };

    const s1 = pushCanvasHistory(initial, { elements: [el1], edges: [] });
    expect(canUndoCanvas(s1)).toBe(true);
    expect(s1.present.elements).toHaveLength(1);

    const s2 = pushCanvasHistory(s1, {
      elements: [{ ...el1, positionX: 180 }],
      edges: [],
    });
    expect(s2.present.elements[0]?.positionX).toBe(180);

    const undone = undoCanvasHistory(s2);
    expect(undone.present.elements[0]?.positionX).toBe(10);
    expect(canRedoCanvas(undone)).toBe(true);

    const redone = redoCanvasHistory(undone);
    expect(redone.present.elements[0]?.positionX).toBe(180);

    // Novo ramo após undo limpa a pilha de redo
    const branched = pushCanvasHistory(undone, {
      elements: [{ ...el1, positionX: 320 }],
      edges: [],
    });
    expect(canRedoCanvas(branched)).toBe(false);
    expect(branched.present.elements[0]?.positionX).toBe(320);
  });
});
