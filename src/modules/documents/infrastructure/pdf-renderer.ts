import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  Document,
  Font,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import type { PdfBlock, PdfDocumentAst, PdfTextRun } from "../domain/tiptap-to-pdf-ast";

let fontsRegistered = false;
let resolvedSansFamily = "Helvetica";
let resolvedMonoFamily = "Courier";

function resolveGeistPackageRoot(): string {
  const direct = path.join(process.cwd(), /* turbopackIgnore: true */ "node_modules", "geist");
  if (fs.existsSync(path.join(direct, "dist", "fonts", "geist-sans", "Geist-Regular.ttf"))) {
    return direct;
  }
  // Em bundles pnpm standalone na Vercel, fallback procura geist@* em node_modules/.pnpm
  const pnpmDir = path.join(process.cwd(), /* turbopackIgnore: true */ "node_modules", ".pnpm");
  try {
    const match = fs.readdirSync(pnpmDir).find((entry) => entry.startsWith("geist@"));
    if (match) {
      return path.join(pnpmDir, match, "node_modules", "geist");
    }
  } catch {
    // usa fallback Helvetica/Courier
  }
  return direct;
}

function ensurePdfFontsRegistered() {
  if (fontsRegistered) return;
  fontsRegistered = true;

  // Desativa hifenização inglesa padrão para preservar integridade de palavras em português
  Font.registerHyphenationCallback((word) => [word]);

  const geistRoot = resolveGeistPackageRoot();
  const sansDir = path.join(geistRoot, "dist", "fonts", "geist-sans");
  const monoDir = path.join(geistRoot, "dist", "fonts", "geist-mono");

  const regularSans = path.join(sansDir, "Geist-Regular.ttf");
  const italicSans = path.join(sansDir, "Geist-Italic.ttf");
  const semiBoldSans = path.join(sansDir, "Geist-SemiBold.ttf");
  const boldSans = path.join(sansDir, "Geist-Bold.ttf");
  const boldItalicSans = path.join(sansDir, "Geist-BoldItalic.ttf");
  const regularMono = path.join(monoDir, "GeistMono-Regular.ttf");

  if (
    fs.existsSync(regularSans) &&
    fs.existsSync(italicSans) &&
    fs.existsSync(semiBoldSans) &&
    fs.existsSync(boldSans) &&
    fs.existsSync(boldItalicSans)
  ) {
    Font.register({
      family: "VertexGeist",
      fonts: [
        { src: regularSans, fontWeight: 400, fontStyle: "normal" },
        { src: italicSans, fontWeight: 400, fontStyle: "italic" },
        { src: semiBoldSans, fontWeight: 600, fontStyle: "normal" },
        { src: boldSans, fontWeight: 700, fontStyle: "normal" },
        { src: boldItalicSans, fontWeight: 700, fontStyle: "italic" },
      ],
    });
    resolvedSansFamily = "VertexGeist";
  }

  if (fs.existsSync(regularMono)) {
    Font.register({
      family: "VertexGeistMono",
      fonts: [{ src: regularMono, fontWeight: 400, fontStyle: "normal" }],
    });
    resolvedMonoFamily = "VertexGeistMono";
  }
}

function createStyles() {
  return StyleSheet.create({
    page: {
      fontFamily: resolvedSansFamily,
      fontSize: 10.5,
      lineHeight: 1.55,
      color: "#111318",
      paddingTop: 54,
      paddingBottom: 56,
      paddingHorizontal: 52,
      backgroundColor: "#FFFFFF",
    },
    headerMeta: {
      flexDirection: "row",
      justifyContent: "space-between",
      borderBottomWidth: 0.75,
      borderBottomColor: "#D9DEE7",
      paddingBottom: 8,
      marginBottom: 18,
      fontSize: 8.5,
      color: "#526B8D",
      fontFamily: resolvedMonoFamily,
    },
    docTitle: {
      fontSize: 20,
      fontWeight: 700,
      lineHeight: 1.25,
      color: "#111318",
      marginBottom: 6,
    },
    docSubtitle: {
      fontSize: 11.5,
      color: "#3D4E68",
      lineHeight: 1.45,
      marginBottom: 18,
    },
    h1: {
      fontSize: 15,
      fontWeight: 700,
      color: "#111318",
      marginTop: 16,
      marginBottom: 6,
      lineHeight: 1.3,
    },
    h2: {
      fontSize: 12.5,
      fontWeight: 600,
      color: "#111318",
      marginTop: 13,
      marginBottom: 5,
      lineHeight: 1.35,
    },
    h3: {
      fontSize: 11,
      fontWeight: 600,
      color: "#26364D",
      marginTop: 10,
      marginBottom: 4,
      lineHeight: 1.35,
    },
    paragraph: {
      marginBottom: 8,
    },
    blockquote: {
      borderLeftWidth: 2.5,
      borderLeftColor: "#0066CC",
      backgroundColor: "#F5F7FA",
      paddingVertical: 6,
      paddingHorizontal: 10,
      marginVertical: 8,
      color: "#3D4E68",
    },
    codeBlock: {
      fontFamily: resolvedMonoFamily,
      fontSize: 8.8,
      backgroundColor: "#F5F7FA",
      borderWidth: 0.75,
      borderColor: "#D9DEE7",
      borderRadius: 4,
      padding: 8,
      marginVertical: 8,
      color: "#14233A",
    },
    list: {
      marginVertical: 6,
      paddingLeft: 8,
    },
    listItem: {
      flexDirection: "row",
      marginBottom: 4,
    },
    listBullet: {
      width: 18,
      fontFamily: resolvedMonoFamily,
      fontSize: 9.5,
      color: "#526B8D",
    },
    listBody: {
      flex: 1,
    },
    table: {
      borderWidth: 0.75,
      borderColor: "#D9DEE7",
      marginVertical: 10,
    },
    tableRow: {
      flexDirection: "row",
      borderBottomWidth: 0.75,
      borderBottomColor: "#D9DEE7",
    },
    tableHeaderRow: {
      flexDirection: "row",
      backgroundColor: "#EDEFF3",
      borderBottomWidth: 1,
      borderBottomColor: "#76859A",
    },
    tableCell: {
      flex: 1,
      paddingVertical: 5,
      paddingHorizontal: 6,
      borderRightWidth: 0.5,
      borderRightColor: "#D9DEE7",
      fontSize: 9.2,
    },
    divider: {
      borderBottomWidth: 0.75,
      borderBottomColor: "#D9DEE7",
      marginVertical: 12,
    },
    referencesSection: {
      marginTop: 22,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: "#76859A",
    },
    referencesHeading: {
      fontSize: 12.5,
      fontWeight: 700,
      color: "#111318",
      marginBottom: 8,
    },
    referenceItem: {
      marginBottom: 7,
      fontSize: 9.2,
      lineHeight: 1.45,
      color: "#26364D",
    },
    referenceMeta: {
      fontWeight: 600,
      color: "#111318",
    },
    referenceStatusWarn: {
      color: "#8A4B00",
      fontFamily: resolvedMonoFamily,
      fontSize: 8.2,
    },
    referenceExcerpt: {
      color: "#526B8D",
      fontStyle: "italic",
    },
    footer: {
      position: "absolute",
      bottom: 24,
      left: 52,
      right: 52,
      flexDirection: "row",
      justifyContent: "space-between",
      fontSize: 8,
      fontFamily: resolvedMonoFamily,
      color: "#526B8D",
      borderTopWidth: 0.5,
      borderTopColor: "#D9DEE7",
      paddingTop: 6,
    },
  });
}

function renderRuns(runs: PdfTextRun[]) {
  return runs.map((run, idx) => {
    const runStyles = StyleSheet.create({
      run: {
        ...(run.bold ? { fontWeight: 700 as const } : {}),
        ...(run.italic ? { fontStyle: "italic" as const } : {}),
        ...(run.underline ? { textDecoration: "underline" as const } : {}),
        ...(run.code
          ? {
              fontFamily: resolvedMonoFamily,
              fontSize: 9.2,
              backgroundColor: "#EDEFF3",
            }
          : {}),
        ...(run.highlight ? { backgroundColor: "#EAE8FD" } : {}),
        ...(run.isCitationRef
          ? {
              color: "#0066CC",
              fontFamily: resolvedMonoFamily,
              fontSize: 9,
            }
          : {}),
      },
    });
    return React.createElement(Text, { key: idx, style: runStyles.run }, run.text);
  });
}

function renderBlock(block: PdfBlock, idx: number, styles: ReturnType<typeof createStyles>) {
  switch (block.kind) {
    case "heading": {
      const style =
        block.level === 1 ? styles.h1 : block.level === 2 ? styles.h2 : styles.h3;
      return React.createElement(Text, { key: idx, style }, ...renderRuns(block.runs));
    }
    case "paragraph":
      return React.createElement(Text, { key: idx, style: styles.paragraph }, ...renderRuns(block.runs));
    case "blockquote":
      return React.createElement(
        View,
        { key: idx, style: styles.blockquote },
        React.createElement(Text, null, ...renderRuns(block.runs)),
      );
    case "codeBlock":
      return React.createElement(
        View,
        { key: idx, style: styles.codeBlock },
        React.createElement(Text, null, block.code),
      );
    case "list":
      return React.createElement(
        View,
        { key: idx, style: styles.list },
        block.items.map((item, itemIdx) => {
          const prefix =
            item.checked !== undefined
              ? item.checked
                ? "[x]"
                : "[ ]"
              : block.ordered
                ? `${itemIdx + 1}.`
                : "•";
          return React.createElement(
            View,
            { key: itemIdx, style: styles.listItem },
            React.createElement(Text, { style: styles.listBullet }, prefix),
            React.createElement(Text, { style: styles.listBody }, ...renderRuns(item.runs)),
          );
        }),
      );
    case "table":
      return React.createElement(
        View,
        { key: idx, style: styles.table },
        block.rows.map((row, rowIdx) =>
          React.createElement(
            View,
            { key: rowIdx, style: row.isHeader ? styles.tableHeaderRow : styles.tableRow },
            row.cells.map((cellRuns, cellIdx) =>
              React.createElement(
                View,
                { key: cellIdx, style: styles.tableCell },
                React.createElement(
                  Text,
                  { style: row.isHeader ? { fontWeight: 600 } : undefined },
                  ...renderRuns(cellRuns.length > 0 ? cellRuns : [{ text: " " }]),
                ),
              ),
            ),
          ),
        ),
      );
    case "divider":
      return React.createElement(View, { key: idx, style: styles.divider });
  }
}

/**
 * Gera PDF binário real 100% OSS (MIT) via @react-pdf/renderer com texto selecionável em pt-BR
 * e seção de Referências verificadas.
 */
export async function renderDocumentPdfBuffer(ast: PdfDocumentAst): Promise<Buffer> {
  ensurePdfFontsRegistered();
  const styles = createStyles();
  const formattedDate = new Date(ast.exportedAtIso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const bodyElements = ast.blocks.map((block, idx) => renderBlock(block, idx, styles));

  const referencesNode =
    ast.references.length > 0
      ? React.createElement(
          View,
          { style: styles.referencesSection },
          React.createElement(Text, { style: styles.referencesHeading }, "Referências"),
          ...ast.references.map((ref) =>
            React.createElement(
              View,
              { key: ref.number, style: styles.referenceItem },
              React.createElement(
                Text,
                null,
                React.createElement(
                  Text,
                  { style: styles.referenceMeta },
                  `[${ref.number}] ${ref.sourceTitle} (${ref.pageLabel})`,
                ),
                ref.status === "source_deleted"
                  ? React.createElement(
                      Text,
                      { style: styles.referenceStatusWarn },
                      " — [Fonte removida do workspace]",
                    )
                  : ref.status === "outdated"
                    ? React.createElement(
                        Text,
                        { style: styles.referenceStatusWarn },
                        " — [Fonte reprocessada após citação]",
                      )
                    : null,
              ),
              ref.excerpt
                ? React.createElement(
                    Text,
                    { style: styles.referenceExcerpt },
                    `"${ref.excerpt}"`,
                  )
                : null,
            ),
          ),
        )
      : null;

  const pdfElement = React.createElement(
    Document,
    {
      title: ast.title,
      author: "VERTEX",
      subject: ast.subtitle ?? "Documento Editorial VERTEX",
      creator: "VERTEX — Onde tudo converge.",
    },
    React.createElement(
      Page,
      { size: "A4", style: styles.page },
      React.createElement(
        View,
        { style: styles.headerMeta, fixed: true },
        React.createElement(Text, null, "VERTEX · DOCUMENTO EDITORIAL"),
        React.createElement(Text, null, formattedDate),
      ),
      React.createElement(Text, { style: styles.docTitle }, ast.title),
      ast.subtitle
        ? React.createElement(Text, { style: styles.docSubtitle }, ast.subtitle)
        : null,
      ...bodyElements,
      referencesNode,
      React.createElement(
        View,
        { style: styles.footer, fixed: true },
        React.createElement(Text, null, "VERTEX — Onde tudo converge."),
        React.createElement(Text, {
          render: ({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`,
        }),
      ),
    ),
  );

  const output = await renderToBuffer(pdfElement);
  return Buffer.isBuffer(output) ? output : Buffer.from(output);
}
