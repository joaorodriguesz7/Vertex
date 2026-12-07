/**
 * Limites conservadores de produto (configuráveis, distintos das quotas oficiais dos provedores).
 * Referência: docs/ARCHITECTURE.md, ADR-0001, ADR-0002, ADR-0003.
 */
export const SOURCE_LIMITS = {
  maxFileSizeBytes: 25 * 1024 * 1024, // 25 MB por fonte
  maxPastedTextChars: 400_000, // ~400 KB texto colado
  maxUserStorageBytes: 100 * 1024 * 1024, // 100 MB por usuário
  maxPdfPages: 200,
  minPdfTextCharsForNonOcr: 20,
  maxConcurrentJobsPerWorkspace: 3,
  jobLeaseDurationMs: 90_000,
  maxJobAttempts: 3,
  maxEmbeddingChunksPerWorkspacePerDay: 500,
  parserVersion: "v1-unpdf",
} as const;

export const ALLOWED_SOURCE_MIME_TYPES = [
  "application/pdf",
  "text/plain",
  "text/markdown",
] as const;

export type AllowedSourceMimeType = (typeof ALLOWED_SOURCE_MIME_TYPES)[number];
