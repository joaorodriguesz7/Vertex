import { createHash } from "node:crypto";
import type { SourceType } from "@/server/db/schema";
import { AppError } from "@/server/security/errors";
import { SOURCE_LIMITS } from "./limits";

export function sanitizeFilename(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() ?? "documento";
  const cleaned = base
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f<>:"|?*]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);

  return cleaned.length > 0 ? cleaned : "fonte";
}

export function inferSourceType(filename: string, mimeType: string): SourceType | null {
  const lowerMime = mimeType.toLowerCase().trim();
  const lowerName = filename.toLowerCase().trim();

  if (lowerMime === "application/pdf" || lowerName.endsWith(".pdf")) {
    return "pdf";
  }
  if (lowerMime === "text/markdown" || lowerName.endsWith(".md") || lowerName.endsWith(".markdown")) {
    return "md";
  }
  if (lowerMime === "text/plain" || lowerName.endsWith(".txt")) {
    return "txt";
  }
  return null;
}

export function computeSha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function startsWithBytes(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.byteLength < signature.length) return false;
  return signature.every((val, idx) => bytes[idx] === val);
}

function isExecutableBinary(bytes: Uint8Array): boolean {
  // Windows PE ("MZ"), Linux ELF, Mach-O (32/64/universal), ZIP/JAR/Office disfarçado
  return (
    startsWithBytes(bytes, [0x4d, 0x5a]) || // MZ
    startsWithBytes(bytes, [0x7f, 0x45, 0x4c, 0x46]) || // ELF
    startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xce]) || // Mach-O
    startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWithBytes(bytes, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(bytes, [0xca, 0xfe, 0xba, 0xbe]) ||
    startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) // PK ZIP
  );
}

export function validateFileMagicAndSafety(type: SourceType, bytes: Uint8Array): void {
  if (bytes.byteLength === 0) {
    throw new AppError(400, "BAD_REQUEST", "O arquivo está vazio.");
  }

  if (bytes.byteLength > SOURCE_LIMITS.maxFileSizeBytes) {
    throw new AppError(
      413,
      "PAYLOAD_TOO_LARGE",
      `O arquivo excede o limite de ${Math.round(SOURCE_LIMITS.maxFileSizeBytes / (1024 * 1024))} MB por fonte.`,
    );
  }

  if (isExecutableBinary(bytes)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Tipo de arquivo não suportado ou conteúdo binário executável bloqueado por segurança.",
    );
  }

  if (type === "pdf") {
    // Alguns PDFs válidos possuem até poucos bytes de BOM/whitespace antes de %PDF-
    const headStr = Buffer.from(bytes.subarray(0, 1024)).toString("latin1");
    if (!headStr.includes("%PDF-")) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Arquivo rejeitado: assinatura binária não corresponde a um PDF válido.",
      );
    }
    return;
  }

  // txt, md, pasted_text -> validar ausência de NUL bytes e UTF-8 decodificável
  const sample = bytes.subarray(0, Math.min(bytes.byteLength, 8192));
  for (let i = 0; i < sample.length; i += 1) {
    if (sample[i] === 0x00) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Arquivo de texto inválido: contém bytes binários nulos.",
      );
    }
  }

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let decoded: string;
  try {
    decoded = decoder.decode(bytes);
  } catch {
    throw new AppError(400, "BAD_REQUEST", "O arquivo de texto não está codificado em UTF-8 válido.");
  }

  if (decoded.trim().length === 0) {
    throw new AppError(400, "BAD_REQUEST", "O conteúdo textual da fonte está vazio.");
  }
}
