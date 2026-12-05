import { z } from "zod";
import type { KnowledgeEdgeStatus, KnowledgeNodeKind } from "@/server/db/schema";

export type GraphNodeKind = KnowledgeNodeKind;
export type GraphEdgeStatus = KnowledgeEdgeStatus;
export type GraphEdgeOrigin = "manual" | "lexical_cooccurrence" | "ai_suggested" | "citation";
export type GraphExplorationMode = "universe" | "cluster" | "focus" | "path";

export const RELATION_KINDS = [
  "mentions",
  "shares_concept",
  "supports",
  "contrasts",
  "references",
  "manual_link",
] as const;

export type GraphRelationKind = (typeof RELATION_KINDS)[number] | (string & {});

export const NODE_KIND_LABELS: Record<GraphNodeKind, string> = {
  source: "Fonte",
  concept: "Conceito",
  note: "Nota",
  document: "Documento",
  canvas: "Canvas",
};

export const RELATION_KIND_LABELS: Record<string, string> = {
  mentions: "Menciona conceito",
  shares_concept: "Compartilha conceito",
  supports: "Fundamenta",
  contrasts: "Contrasta",
  references: "Referencia",
  manual_link: "Vínculo manual",
};

export const EDGE_STATUS_LABELS: Record<GraphEdgeStatus, string> = {
  confirmed: "Confirmada",
  proposed: "Sugerida",
  rejected: "Rejeitada",
};

export interface GraphNodeMetadata {
  sourceType?: string;
  pageCount?: number | null;
  status?: string;
  chunkCount?: number;
  provenance?: string;
}

export interface GraphNodeDTO {
  id: string;
  kind: GraphNodeKind;
  label: string;
  resourceId: string;
  clusterId: string;
  clusterLabel: string;
  degree: number;
  /**
   * Conectividade estrutural normalizada (0..1) no workspace atual.
   * Representa apenas densidade de vínculos registrados, não relevância científica.
   */
  centrality: number;
  summary: string | null;
  metadata: GraphNodeMetadata;
  href: string | null;
  updatedAt: string;
}

export interface GraphEdgeDTO {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  relationKind: string;
  origin: GraphEdgeOrigin;
  status: GraphEdgeStatus;
  evidenceIds: string[];
  createdAt: string;
}

export interface GraphEvidenceDTO {
  chunkId: string;
  sourceId: string;
  sourceTitle: string;
  pageStart: number;
  pageEnd: number;
  excerpt: string;
  sectionPath: string | null;
}

export interface GraphClusterDTO {
  id: string;
  label: string;
  nodeIds: string[];
  count: number;
}

export interface GraphSnapshot {
  workspaceId: string;
  revision: string;
  nodes: GraphNodeDTO[];
  edges: GraphEdgeDTO[];
  clusters: GraphClusterDTO[];
  evidenceById: Record<string, GraphEvidenceDTO>;
  stats: {
    totalNodes: number;
    totalEdges: number;
    confirmedEdges: number;
    proposedEdges: number;
    clusterCount: number;
  };
}

export const graphNodeIdSchema = z.string().uuid("Identificador de nó inválido.");
export const graphEdgeIdSchema = z.string().uuid("Identificador de relação inválido.");

export const createConceptSchema = z.object({
  label: z
    .string()
    .trim()
    .min(2, "O conceito deve ter pelo menos 2 caracteres.")
    .max(80, "O conceito deve ter no máximo 80 caracteres."),
  description: z.string().trim().max(400).optional().nullable(),
  clusterKey: z.string().trim().min(1).max(60).optional().nullable(),
  linkedNodeIds: z.array(graphNodeIdSchema).max(20).optional().default([]),
  evidenceChunkIds: z.array(z.string().uuid()).max(20).optional().default([]),
});

export const createEdgeSchema = z
  .object({
    fromNodeId: graphNodeIdSchema,
    toNodeId: graphNodeIdSchema,
    relationKind: z.enum(RELATION_KINDS).default("manual_link"),
    evidenceChunkIds: z.array(z.string().uuid()).max(20).optional().default([]),
  })
  .refine((data) => data.fromNodeId !== data.toNodeId, {
    message: "Não é possível conectar um nó a si mesmo.",
    path: ["toNodeId"],
  });

export const updateEdgeStatusSchema = z.object({
  status: z.enum(["confirmed", "rejected", "proposed"]),
});

export type CreateConceptInput = z.infer<typeof createConceptSchema>;
export type CreateEdgeInput = z.infer<typeof createEdgeSchema>;
export type UpdateEdgeStatusInput = z.infer<typeof updateEdgeStatusSchema>;
