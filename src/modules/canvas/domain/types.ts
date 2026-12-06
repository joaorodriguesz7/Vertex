import { z } from "zod";
import type {
  CanvasElementType,
  CanvasResourceKind,
  CanvasViewport,
} from "@/server/db/schema";

export const canvasIdSchema = z.string().uuid("Identificador de canvas inválido.");

const elementKeyRegex = /^[a-zA-Z0-9_-]{1,80}$/;

export const canvasViewportSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  zoom: z.number().finite().min(0.1).max(4),
});

export const canvasElementInputSchema = z
  .object({
    elementKey: z.string().regex(elementKeyRegex, "Chave de elemento inválida."),
    type: z.enum(["resource_card", "group", "text_card"]),
    resourceKind: z.enum(["source", "note", "document", "concept"]).nullable().optional(),
    resourceId: z.string().uuid().nullable().optional(),
    parentElementKey: z.string().regex(elementKeyRegex).nullable().optional(),
    label: z.string().trim().min(1).max(180),
    body: z.string().trim().max(1500).nullable().optional(),
    positionX: z.number().finite(),
    positionY: z.number().finite(),
    width: z.number().finite().positive().max(4000).nullable().optional(),
    height: z.number().finite().positive().max(4000).nullable().optional(),
    zIndex: z.number().int().min(-100).max(1000).default(0),
    styleJson: z
      .record(
        z.string().min(1).max(40),
        z.union([z.string().max(120), z.number().finite(), z.boolean(), z.null()]),
      )
      .refine((obj) => Object.keys(obj).length <= 16, {
        message: "styleJson permite no máximo 16 chaves.",
      })
      .nullable()
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.type === "resource_card") {
      if (!val.resourceKind || !val.resourceId) {
        ctx.addIssue({
          code: "custom",
          message: "Cards de recurso exigem resourceKind e resourceId válidos.",
          path: ["resourceId"],
        });
      }
    }
  });

export const canvasEdgeInputSchema = z
  .object({
    edgeKey: z.string().regex(elementKeyRegex, "Chave de conector inválida."),
    sourceElementKey: z.string().regex(elementKeyRegex),
    targetElementKey: z.string().regex(elementKeyRegex),
    label: z.string().trim().max(100).nullable().optional(),
    relationKind: z.string().trim().min(1).max(40).default("related_to"),
  })
  .refine((val) => val.sourceElementKey !== val.targetElementKey, {
    message: "Um conector não pode ligar um elemento a ele mesmo.",
  });

export const createCanvasSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Informe um título para o canvas.")
    .max(180, "O título deve ter no máximo 180 caracteres."),
  description: z.string().trim().max(280).nullable().optional(),
});

export const saveCanvasBatchSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().max(280).nullable().optional(),
  viewport: canvasViewportSchema,
  elements: z.array(canvasElementInputSchema).max(400),
  edges: z.array(canvasEdgeInputSchema).max(800),
  expectedRevision: z.number().int().min(1),
});

export interface CanvasElementDTO {
  elementKey: string;
  type: CanvasElementType;
  resourceKind: CanvasResourceKind | null;
  resourceId: string | null;
  resourceDeleted: boolean;
  resourceHref: string | null;
  parentElementKey: string | null;
  label: string;
  body: string | null;
  positionX: number;
  positionY: number;
  width: number | null;
  height: number | null;
  zIndex: number;
  styleJson: Record<string, string | number | boolean | null> | null;
}

export interface CanvasEdgeDTO {
  edgeKey: string;
  sourceElementKey: string;
  targetElementKey: string;
  label: string | null;
  relationKind: string;
}

export interface CanvasListItemDTO {
  id: string;
  workspaceId: string;
  title: string;
  description: string | null;
  revision: number;
  elementCount: number;
  edgeCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CanvasDetailDTO {
  id: string;
  workspaceId: string;
  title: string;
  description: string | null;
  viewport: CanvasViewport;
  revision: number;
  elements: CanvasElementDTO[];
  edges: CanvasEdgeDTO[];
  createdAt: string;
  updatedAt: string;
}

export type CreateCanvasInput = z.infer<typeof createCanvasSchema>;
export type SaveCanvasBatchInput = z.infer<typeof saveCanvasBatchSchema>;
