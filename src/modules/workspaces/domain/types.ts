import { z } from "zod";
import type { WorkspaceRole } from "@/server/db/schema";

export type { WorkspaceRole };

export interface WorkspaceDTO {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  role: WorkspaceRole;
  createdAt: string;
  updatedAt: string;
}

export const workspaceIdSchema = z.string().uuid("Identificador de workspace inválido.");

export const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome do workspace deve ter ao menos 2 caracteres.")
    .max(80, "O nome do workspace deve ter no máximo 80 caracteres."),
  description: z
    .string()
    .trim()
    .max(280, "A descrição deve ter no máximo 280 caracteres.")
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
});

export const updateWorkspaceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "O nome do workspace deve ter ao menos 2 caracteres.")
      .max(80, "O nome do workspace deve ter no máximo 80 caracteres.")
      .optional(),
    description: z
      .string()
      .trim()
      .max(280, "A descrição deve ter no máximo 280 caracteres.")
      .nullable()
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.description !== undefined, {
    message: "Informe ao menos um campo para atualizar.",
  });

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;

export function slugifyWorkspaceName(name: string): string {
  const normalized = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  return normalized.length >= 2 ? normalized : "workspace";
}

export function canEditWorkspace(role: WorkspaceRole): boolean {
  return role === "owner" || role === "editor";
}

export function canDeleteWorkspace(role: WorkspaceRole): boolean {
  return role === "owner";
}
