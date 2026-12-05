import { extractText } from "unpdf";
import { AppError } from "@/server/security/errors";
import { SOURCE_LIMITS } from "../domain/limits";
import type { ExtractedPage } from "../domain/chunker";

export interface PdfExtractionResult {
  status: "extracted" | "needs_ocr";
  totalPages: number;
  pages: ExtractedPage[];
}

export async function extractPdfPages(bytes: Uint8Array): Promise<PdfExtractionResult> {
  let extracted: { totalPages: number; text: string[] };
  try {
    // Passa cópia limpa de Uint8Array para evitar detached ArrayBuffer
    extracted = await extractText(new Uint8Array(bytes), { mergePages: false });
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message.toLowerCase() : "";
    if (rawMsg.includes("password") || rawMsg.includes("encrypted")) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "PDF protegido por senha ou criptografado não é suportado.",
      );
    }
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Não foi possível ler a estrutura deste PDF. Verifique se o arquivo não está corrompido.",
    );
  }

  if (extracted.totalPages <= 0) {
    throw new AppError(400, "BAD_REQUEST", "O PDF não possui páginas legíveis.");
  }

  if (extracted.totalPages > SOURCE_LIMITS.maxPdfPages) {
    throw new AppError(
      413,
      "PAYLOAD_TOO_LARGE",
      `O PDF possui ${extracted.totalPages} páginas, acima do limite inicial de ${SOURCE_LIMITS.maxPdfPages} páginas por fonte.`,
    );
  }

  let nonWhitespaceChars = 0;
  const pages: ExtractedPage[] = extracted.text.map((pageText, index) => {
    const normalized = pageText.normalize("NFC");
    nonWhitespaceChars += normalized.replace(/\s+/g, "").length;
    return {
      pageNumber: index + 1,
      text: normalized,
    };
  });

  if (nonWhitespaceChars < SOURCE_LIMITS.minPdfTextCharsForNonOcr) {
    return {
      status: "needs_ocr",
      totalPages: extracted.totalPages,
      pages: [],
    };
  }

  return {
    status: "extracted",
    totalPages: extracted.totalPages,
    pages,
  };
}
