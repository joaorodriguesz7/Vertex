import { z } from "zod";
import type { JobStage, JobStatus, SourceStatus, SourceType } from "@/server/db/schema";
import { SOURCE_LIMITS } from "./limits";

export const sourceIdSchema = z.string().uuid("Identificador de fonte inválido.");

export const createPastedSourceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Informe um título com pelo menos 2 caracteres.")
    .max(160, "O título deve ter no máximo 160 caracteres."),
  content: z
    .string()
    .trim()
    .min(10, "Cole pelo menos 10 caracteres de texto.")
    .max(
      SOURCE_LIMITS.maxPastedTextChars,
      `O texto colado excede o limite de ${SOURCE_LIMITS.maxPastedTextChars.toLocaleString("pt-BR")} caracteres.`,
    ),
});

export const reserveUploadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Informe um título com pelo menos 2 caracteres.")
    .max(160, "O título deve ter no máximo 160 caracteres.")
    .optional(),
  filename: z.string().trim().min(1, "Nome do arquivo obrigatório.").max(200),
  mimeType: z.string().trim().min(1),
  sizeBytes: z
    .number()
    .int()
    .positive("O tamanho do arquivo deve ser maior que zero.")
    .max(
      SOURCE_LIMITS.maxFileSizeBytes,
      `Arquivo excede o limite de ${Math.round(SOURCE_LIMITS.maxFileSizeBytes / (1024 * 1024))} MB.`,
    ),
});

export interface SourceJobDTO {
  id: string;
  stage: JobStage;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  progressPct: number;
  sanitizedError: string | null;
  updatedAt: string;
}

export interface SourceDTO {
  id: string;
  workspaceId: string;
  type: SourceType;
  title: string;
  originalFilename: string | null;
  mimeType: string;
  sizeBytes: number;
  status: SourceStatus;
  activeVersionId: string | null;
  pageCount: number | null;
  sanitizedError: string | null;
  createdAt: string;
  updatedAt: string;
  latestJob: SourceJobDTO | null;
}

export interface SourceChunkDTO {
  id: string;
  sourceId: string;
  sourceVersionId: string;
  ordinal: number;
  pageStart: number;
  pageEnd: number;
  charStart: number;
  charEnd: number;
  sectionPath: string | null;
  text: string;
  tokenEstimate: number;
}
