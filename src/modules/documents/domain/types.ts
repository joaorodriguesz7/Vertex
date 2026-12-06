import { z } from "zod";
import {
  initialCitationInputSchema,
  type OutlineHeading,
  type TiptapDoc,
} from "@/modules/content-studio/domain/prosemirror";
import type {
  ContentCitationDTO,
  ContentVersionDTO,
} from "@/modules/content-studio/application/content-sync";

export const documentIdSchema = z.string().uuid("Identificador de documento inválido.");

export const createDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Informe um título para o documento.")
    .max(200, "O título deve ter no máximo 200 caracteres."),
  subtitle: z.string().trim().max(280).nullable().optional(),
  contentJson: z.record(z.string(), z.unknown()).optional(),
  initialText: z.string().trim().max(6000).optional(),
  initialCitation: initialCitationInputSchema.optional(),
});

export const updateDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Informe um título para o documento.")
    .max(200, "O título deve ter no máximo 200 caracteres.")
    .optional(),
  subtitle: z.string().trim().max(280).nullable().optional(),
  contentJson: z.record(z.string(), z.unknown()).optional(),
  expectedRevision: z.number().int().min(1, "Revisão esperada inválida."),
});

export const documentVersionActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("checkpoint"),
    label: z.string().trim().max(120).optional(),
  }),
  z.object({
    action: z.literal("restore"),
    versionId: z.string().uuid("Identificador de versão inválido."),
    expectedRevision: z.number().int().min(1),
  }),
]);

export const documentAiSuggestSchema = z.object({
  selectedText: z
    .string()
    .trim()
    .min(6, "Selecione pelo menos 6 caracteres para solicitar uma sugestão.")
    .max(3500, "Selecione no máximo 3.500 caracteres por sugestão."),
  instruction: z
    .enum(["clarify", "summarize", "editorial_tone", "grammar"])
    .default("clarify"),
  contextExcerpt: z.string().trim().max(1000).optional(),
});

export interface DocumentListItemDTO {
  id: string;
  workspaceId: string;
  title: string;
  subtitle: string | null;
  excerpt: string;
  revision: number;
  citationCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetailDTO {
  id: string;
  workspaceId: string;
  title: string;
  subtitle: string | null;
  contentJson: TiptapDoc;
  plainText: string;
  outline: OutlineHeading[];
  revision: number;
  citations: ContentCitationDTO[];
  versions: ContentVersionDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface DocumentAiSuggestionDTO {
  originalText: string;
  suggestedText: string;
  instruction: z.infer<typeof documentAiSuggestSchema>["instruction"];
  modelId: string;
}

export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>;
export type DocumentVersionActionInput = z.infer<typeof documentVersionActionSchema>;
export type DocumentAiSuggestInput = z.infer<typeof documentAiSuggestSchema>;
