import { extractText, getDocumentProxy } from "unpdf";
import { AppError } from "@/server/security/errors";
import { SOURCE_LIMITS } from "../domain/limits";
import type { ExtractedPage } from "../domain/chunker";

export interface PdfExtractionResult {
  status: "extracted" | "needs_ocr";
  totalPages: number;
  pages: ExtractedPage[];
}

const PDF_PARSE_TIMEOUT_MS = 25_000;

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new AppError(
              408,
              "SERVICE_UNAVAILABLE",
              "A extração deste PDF excedeu o tempo limite de processamento. Tente um arquivo menor ou dividido.",
            ),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function extractPdfPages(bytes: Uint8Array): Promise<PdfExtractionResult> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  let extracted: { totalPages: number; text: string[] };

  try {
    // 1. Abre apenas o cabeçalho/estrutura do PDF para validar numPages ANTES de extrair texto
    pdf = await withTimeout(getDocumentProxy(new Uint8Array(bytes)), PDF_PARSE_TIMEOUT_MS);

    if (pdf.numPages <= 0) {
      throw new AppError(400, "BAD_REQUEST", "O PDF não possui páginas legíveis.");
    }

    if (pdf.numPages > SOURCE_LIMITS.maxPdfPages) {
      throw new AppError(
        413,
        "PAYLOAD_TOO_LARGE",
        `O PDF possui ${pdf.numPages} páginas, acima do limite de ${SOURCE_LIMITS.maxPdfPages} páginas por fonte.`,
      );
    }

    // 2. Extrai o texto somente após validar o teto de páginas e sob timeout estrito
    extracted = await withTimeout(extractText(pdf, { mergePages: false }), PDF_PARSE_TIMEOUT_MS);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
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
  } finally {
    if (pdf) {
      const cleanupHandle = pdf as unknown as {
        destroy?: () => Promise<void>;
        cleanup?: () => Promise<void>;
      };
      if (typeof cleanupHandle.destroy === "function") {
        await cleanupHandle.destroy().catch(() => {});
      } else if (typeof cleanupHandle.cleanup === "function") {
        await cleanupHandle.cleanup().catch(() => {});
      }
    }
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
