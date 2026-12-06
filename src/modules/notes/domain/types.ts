import { z } from "zod";
import {
  initialCitationInputSchema,
  type TiptapDoc,
} from "@/modules/content-studio/domain/prosemirror";
import type {
  ContentCitationDTO,
  ContentVersionDTO,
} from "@/modules/content-studio/application/content-sync";

export const noteIdSchema = z.string().uuid("Identificador de nota inválido.");

export const createNoteSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Informe um título para a nota.")
    .max(180, "O título deve ter no máximo 180 caracteres."),
  contentJson: z.record(z.string(), z.unknown()).optional(),
  initialText: z.string().trim().max(4000).optional(),
  initialCitation: initialCitationInputSchema.optional(),
});

export const updateNoteSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Informe um título para a nota.")
    .max(180, "O título deve ter no máximo 180 caracteres.")
    .optional(),
  contentJson: z.record(z.string(), z.unknown()).optional(),
  expectedRevision: z.number().int().min(1, "Revisão esperada inválida."),
});

export const noteVersionActionSchema = z.discriminatedUnion("action", [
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

export interface NoteListItemDTO {
  id: string;
  workspaceId: string;
  title: string;
  excerpt: string;
  revision: number;
  citationCount: number;
  updatedAt: string;
  createdAt: string;
}

export interface NoteDetailDTO {
  id: string;
  workspaceId: string;
  title: string;
  contentJson: TiptapDoc;
  plainText: string;
  revision: number;
  citations: ContentCitationDTO[];
  versions: ContentVersionDTO[];
  createdAt: string;
  updatedAt: string;
}

export type CreateNoteInput = z.infer<typeof createNoteSchema>;
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;
export type NoteVersionActionInput = z.infer<typeof noteVersionActionSchema>;
