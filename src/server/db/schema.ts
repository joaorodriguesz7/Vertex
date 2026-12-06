import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

export const workspaceRoleEnum = pgEnum("workspace_role", ["owner", "editor", "viewer"]);

export const sourceTypeEnum = pgEnum("source_type", ["pdf", "txt", "md", "pasted_text"]);

export const sourceStatusEnum = pgEnum("source_status", [
  "pending_upload",
  "uploaded_unverified",
  "queued",
  "extracting",
  "chunking",
  "indexing",
  "ready",
  "needs_ocr",
  "failed",
  "cancelled",
]);

export const jobStageEnum = pgEnum("job_stage", [
  "validate",
  "extract",
  "chunk",
  "index_fts",
  "index_embeddings",
]);

export const jobStatusEnum = pgEnum("job_status", [
  "queued",
  "running",
  "completed",
  "failed",
  "needs_ocr",
  "cancelled",
]);

export const messageRoleEnum = pgEnum("message_role", ["user", "assistant"]);

export const messageStatusEnum = pgEnum("message_status", [
  "streaming",
  "completed",
  "aborted",
  "error",
  "insufficient_evidence",
]);

export const usageMetricEnum = pgEnum("usage_metric", [
  "ai_questions",
  "ai_embedding_chunks",
  "storage_bytes",
]);

export const knowledgeNodeKindEnum = pgEnum("knowledge_node_kind", [
  "source",
  "concept",
  "note",
  "document",
  "canvas",
]);

export const knowledgeEdgeStatusEnum = pgEnum("knowledge_edge_status", [
  "proposed",
  "confirmed",
  "rejected",
]);

export const contentTargetKindEnum = pgEnum("content_target_kind", ["note", "document"]);

export const citationStatusEnum = pgEnum("citation_status", [
  "valid",
  "outdated",
  "source_deleted",
]);

export const canvasElementTypeEnum = pgEnum("canvas_element_type", [
  "resource_card",
  "group",
  "text_card",
]);

export const canvasResourceKindEnum = pgEnum("canvas_resource_kind", [
  "source",
  "note",
  "document",
  "concept",
]);

// ---------------------------------------------------------------------------
// Better Auth core tables (PostgreSQL)
// ---------------------------------------------------------------------------
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

// ---------------------------------------------------------------------------
// VERTEX Core Domain — Workspaces & Authorization Boundary
// ---------------------------------------------------------------------------
export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("workspaces_owner_updated_idx").on(table.ownerId, table.updatedAt),
    uniqueIndex("workspaces_owner_slug_active_idx")
      .on(table.ownerId, table.slug)
      .where(sql`${table.deletedAt} IS NULL`),
  ],
);

export const workspaceMembers = pgTable(
  "workspace_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: workspaceRoleEnum("role").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("workspace_members_workspace_user_uidx").on(table.workspaceId, table.userId),
    index("workspace_members_user_workspace_idx").on(table.userId, table.workspaceId),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id").references(() => workspaces.id, { onDelete: "set null" }),
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id"),
    requestId: text("request_id").notNull(),
    metadata: jsonb("metadata").$type<Record<string, string | number | boolean | null>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("audit_logs_workspace_created_idx").on(table.workspaceId, table.createdAt)],
);

// ---------------------------------------------------------------------------
// Phase 2 — Vertex Sources (Private Storage, Versions, Chunks, Jobs)
// ---------------------------------------------------------------------------
export const sources = pgTable(
  "sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    type: sourceTypeEnum("type").notNull(),
    title: text("title").notNull(),
    originalFilename: text("original_filename"),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull().default(0),
    sha256: text("sha256"),
    status: sourceStatusEnum("status").notNull().default("pending_upload"),
    activeVersionId: uuid("active_version_id"),
    pageCount: integer("page_count"),
    sanitizedError: text("sanitized_error"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    unique("sources_workspace_id_id_uniq").on(table.workspaceId, table.id),
    index("sources_workspace_updated_idx").on(table.workspaceId, table.updatedAt),
    index("sources_workspace_status_idx").on(table.workspaceId, table.status),
  ],
);

export const sourceVersions = pgTable(
  "source_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id").notNull(),
    versionNumber: integer("version_number").notNull().default(1),
    blobKey: text("blob_key"),
    rawText: text("raw_text"),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull().default(0),
    sha256: text("sha256"),
    parserVersion: text("parser_version").notNull().default("v1"),
    pageCount: integer("page_count"),
    status: sourceStatusEnum("status").notNull().default("pending_upload"),
    sanitizedError: text("sanitized_error"),
    metadata: jsonb("metadata").$type<Record<string, string | number | boolean | null>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("source_versions_workspace_id_id_uniq").on(table.workspaceId, table.id),
    uniqueIndex("source_versions_source_version_uidx").on(table.sourceId, table.versionNumber),
    foreignKey({
      columns: [table.workspaceId, table.sourceId],
      foreignColumns: [sources.workspaceId, sources.id],
      name: "source_versions_workspace_source_fk",
    }).onDelete("cascade"),
  ],
);

export const sourceChunks = pgTable(
  "source_chunks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id").notNull(),
    sourceVersionId: uuid("source_version_id").notNull(),
    ordinal: integer("ordinal").notNull(),
    pageStart: integer("page_start").notNull().default(1),
    pageEnd: integer("page_end").notNull().default(1),
    charStart: integer("char_start").notNull().default(0),
    charEnd: integer("char_end").notNull().default(0),
    sectionPath: text("section_path"),
    text: text("text").notNull(),
    contentHash: text("content_hash").notNull(),
    tokenEstimate: integer("token_estimate").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("source_chunks_workspace_id_id_uniq").on(table.workspaceId, table.id),
    uniqueIndex("source_chunks_version_ordinal_uidx").on(table.sourceVersionId, table.ordinal),
    index("source_chunks_workspace_source_idx").on(table.workspaceId, table.sourceId),
    index("source_chunks_fts_pt_idx").using(
      "gin",
      sql`to_tsvector('portuguese', ${table.text})`,
    ),
    foreignKey({
      columns: [table.workspaceId, table.sourceVersionId],
      foreignColumns: [sourceVersions.workspaceId, sourceVersions.id],
      name: "source_chunks_workspace_version_fk",
    }).onDelete("cascade"),
  ],
);

export const chunkEmbeddings = pgTable(
  "chunk_embeddings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    chunkId: uuid("chunk_id").notNull(),
    sourceVersionId: uuid("source_version_id").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    modelVersion: text("model_version").notNull().default("v1"),
    dimension: integer("dimension").notNull().default(768),
    embedding: vector("embedding", { dimensions: 768 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("chunk_embeddings_chunk_model_uidx").on(
      table.chunkId,
      table.provider,
      table.model,
      table.modelVersion,
      table.dimension,
    ),
    index("chunk_embeddings_workspace_model_idx").on(table.workspaceId, table.model),
    foreignKey({
      columns: [table.workspaceId, table.chunkId],
      foreignColumns: [sourceChunks.workspaceId, sourceChunks.id],
      name: "chunk_embeddings_workspace_chunk_fk",
    }).onDelete("cascade"),
  ],
);

export const processingJobs = pgTable(
  "processing_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id").notNull(),
    sourceVersionId: uuid("source_version_id").notNull(),
    stage: jobStageEnum("stage").notNull().default("validate"),
    status: jobStatusEnum("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }).notNull().defaultNow(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    progressPct: integer("progress_pct").notNull().default(0),
    sanitizedError: text("sanitized_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("processing_jobs_workspace_status_idx").on(
      table.workspaceId,
      table.status,
      table.nextRunAt,
    ),
    foreignKey({
      columns: [table.workspaceId, table.sourceVersionId],
      foreignColumns: [sourceVersions.workspaceId, sourceVersions.id],
      name: "processing_jobs_workspace_version_fk",
    }).onDelete("cascade"),
  ],
);

// ---------------------------------------------------------------------------
// Phase 2 — Vertex Intelligence (Consent, Conversations, Quotas, Cache)
// ---------------------------------------------------------------------------
export const workspaceAiSettings = pgTable("workspace_ai_settings", {
  workspaceId: uuid("workspace_id")
    .primaryKey()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  consentGranted: boolean("consent_granted").notNull().default(false),
  consentGrantedAt: timestamp("consent_granted_at", { withTimezone: true }),
  consentVersion: text("consent_version"),
  embeddingsEnabled: boolean("embeddings_enabled").notNull().default(false),
  updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export interface VerifiedCitationRecord {
  chunkId: string;
  sourceId: string;
  sourceVersionId: string;
  sourceTitle: string;
  pageStart: number;
  pageEnd: number;
  excerpt: string;
  quoteHash: string;
}

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    selectedSourceIds: jsonb("selected_source_ids").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("conversations_workspace_id_id_uniq").on(table.workspaceId, table.id),
    index("conversations_workspace_updated_idx").on(table.workspaceId, table.updatedAt),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id").notNull(),
    role: messageRoleEnum("role").notNull(),
    content: text("content").notNull(),
    status: messageStatusEnum("status").notNull().default("completed"),
    citations: jsonb("citations").$type<VerifiedCitationRecord[]>().notNull().default([]),
    modelMetadata: jsonb("model_metadata").$type<Record<string, string | number | boolean | null>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("messages_conversation_created_idx").on(table.conversationId, table.createdAt),
    foreignKey({
      columns: [table.workspaceId, table.conversationId],
      foreignColumns: [conversations.workspaceId, conversations.id],
      name: "messages_workspace_conversation_fk",
    }).onDelete("cascade"),
  ],
);

export const usageMetrics = pgTable(
  "usage_metrics",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    bucketDate: text("bucket_date").notNull(), // YYYY-MM-DD (UTC)
    metric: usageMetricEnum("metric").notNull(),
    count: bigint("count", { mode: "number" }).notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("usage_metrics_bucket_uidx").on(
      table.workspaceId,
      table.userId,
      table.bucketDate,
      table.metric,
    ),
  ],
);

export const aiResponseCache = pgTable(
  "ai_response_cache",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    cacheKey: text("cache_key").notNull(),
    answer: text("answer").notNull(),
    citations: jsonb("citations").$type<VerifiedCitationRecord[]>().notNull().default([]),
    status: messageStatusEnum("status").notNull().default("completed"),
    modelId: text("model_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ai_response_cache_workspace_key_uidx").on(table.workspaceId, table.cacheKey),
  ],
);

// ---------------------------------------------------------------------------
// Knowledge Graph Foundation (populated by real workspace resources)
// ---------------------------------------------------------------------------
export const concepts = pgTable(
  "concepts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    normalizedLabel: text("normalized_label").notNull(),
    description: text("description"),
    clusterKey: text("cluster_key"),
    provenance: text("provenance").notNull().default("manual"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("concepts_workspace_id_id_uniq").on(table.workspaceId, table.id),
    uniqueIndex("concepts_workspace_normalized_uidx").on(table.workspaceId, table.normalizedLabel),
    index("concepts_workspace_updated_idx").on(table.workspaceId, table.updatedAt),
  ],
);

export const knowledgeNodes = pgTable(
  "knowledge_nodes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    kind: knowledgeNodeKindEnum("kind").notNull(),
    resourceId: uuid("resource_id").notNull(),
    label: text("label").notNull(),
    clusterKey: text("cluster_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("knowledge_nodes_workspace_id_id_uniq").on(table.workspaceId, table.id),
    uniqueIndex("knowledge_nodes_workspace_kind_resource_uidx").on(
      table.workspaceId,
      table.kind,
      table.resourceId,
    ),
  ],
);

export const knowledgeEdges = pgTable(
  "knowledge_edges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    fromNodeId: uuid("from_node_id").notNull(),
    toNodeId: uuid("to_node_id").notNull(),
    relationKind: text("relation_kind").notNull(),
    origin: text("origin").notNull().default("manual"),
    status: knowledgeEdgeStatusEnum("status").notNull().default("confirmed"),
    evidenceChunkIds: jsonb("evidence_chunk_ids").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("knowledge_edges_workspace_idx").on(table.workspaceId),
    uniqueIndex("knowledge_edges_workspace_pair_kind_uidx").on(
      table.workspaceId,
      table.fromNodeId,
      table.toNodeId,
      table.relationKind,
    ),
    foreignKey({
      columns: [table.workspaceId, table.fromNodeId],
      foreignColumns: [knowledgeNodes.workspaceId, knowledgeNodes.id],
      name: "knowledge_edges_from_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.workspaceId, table.toNodeId],
      foreignColumns: [knowledgeNodes.workspaceId, knowledgeNodes.id],
      name: "knowledge_edges_to_fk",
    }).onDelete("cascade"),
  ],
);

// ---------------------------------------------------------------------------
// Phase 4 — Content Studio (Notes, Documents, Versions, Citations, Canvas)
// ---------------------------------------------------------------------------
export const notes = pgTable(
  "notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    contentJson: jsonb("content_json").$type<Record<string, unknown>>().notNull(),
    plainText: text("plain_text").notNull().default(""),
    revision: integer("revision").notNull().default(1),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    unique("notes_workspace_id_id_uniq").on(table.workspaceId, table.id),
    index("notes_workspace_updated_idx").on(table.workspaceId, table.updatedAt),
  ],
);

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    subtitle: text("subtitle"),
    contentJson: jsonb("content_json").$type<Record<string, unknown>>().notNull(),
    plainText: text("plain_text").notNull().default(""),
    revision: integer("revision").notNull().default(1),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    unique("documents_workspace_id_id_uniq").on(table.workspaceId, table.id),
    index("documents_workspace_updated_idx").on(table.workspaceId, table.updatedAt),
  ],
);

export const contentVersions = pgTable(
  "content_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    targetKind: contentTargetKindEnum("target_kind").notNull(),
    targetId: uuid("target_id").notNull(),
    versionNumber: integer("version_number").notNull(),
    label: text("label"),
    titleSnapshot: text("title_snapshot").notNull(),
    contentJsonSnapshot: jsonb("content_json_snapshot").$type<Record<string, unknown>>().notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("content_versions_target_version_uidx").on(
      table.workspaceId,
      table.targetKind,
      table.targetId,
      table.versionNumber,
    ),
    index("content_versions_target_created_idx").on(
      table.workspaceId,
      table.targetKind,
      table.targetId,
      table.createdAt,
    ),
  ],
);

export const citations = pgTable(
  "citations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    targetKind: contentTargetKindEnum("target_kind").notNull(),
    targetId: uuid("target_id").notNull(),
    sourceId: uuid("source_id").notNull(),
    sourceVersionId: uuid("source_version_id"),
    chunkId: uuid("chunk_id"),
    sourceTitleSnapshot: text("source_title_snapshot").notNull(),
    pageStart: integer("page_start").notNull().default(1),
    pageEnd: integer("page_end").notNull().default(1),
    excerpt: text("excerpt").notNull(),
    quoteHash: text("quote_hash").notNull(),
    status: citationStatusEnum("status").notNull().default("valid"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("citations_workspace_target_idx").on(table.workspaceId, table.targetKind, table.targetId),
    index("citations_workspace_source_idx").on(table.workspaceId, table.sourceId),
  ],
);

export interface CanvasViewport {
  x: number;
  y: number;
  zoom: number;
}

export const canvases = pgTable(
  "canvases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    viewportJson: jsonb("viewport_json")
      .$type<CanvasViewport>()
      .notNull()
      .default({ x: 0, y: 0, zoom: 1 }),
    revision: integer("revision").notNull().default(1),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    unique("canvases_workspace_id_id_uniq").on(table.workspaceId, table.id),
    index("canvases_workspace_updated_idx").on(table.workspaceId, table.updatedAt),
  ],
);

export const canvasElements = pgTable(
  "canvas_elements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    canvasId: uuid("canvas_id").notNull(),
    elementKey: text("element_key").notNull(),
    type: canvasElementTypeEnum("type").notNull(),
    resourceKind: canvasResourceKindEnum("resource_kind"),
    resourceId: uuid("resource_id"),
    parentElementKey: text("parent_element_key"),
    label: text("label").notNull(),
    body: text("body"),
    positionX: doublePrecision("position_x").notNull().default(0),
    positionY: doublePrecision("position_y").notNull().default(0),
    width: doublePrecision("width"),
    height: doublePrecision("height"),
    zIndex: integer("z_index").notNull().default(0),
    styleJson: jsonb("style_json").$type<Record<string, string | number | boolean | null>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("canvas_elements_canvas_key_uidx").on(table.canvasId, table.elementKey),
    index("canvas_elements_workspace_canvas_idx").on(table.workspaceId, table.canvasId),
    foreignKey({
      columns: [table.workspaceId, table.canvasId],
      foreignColumns: [canvases.workspaceId, canvases.id],
      name: "canvas_elements_workspace_canvas_fk",
    }).onDelete("cascade"),
  ],
);

export const canvasEdges = pgTable(
  "canvas_edges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    canvasId: uuid("canvas_id").notNull(),
    edgeKey: text("edge_key").notNull(),
    sourceElementKey: text("source_element_key").notNull(),
    targetElementKey: text("target_element_key").notNull(),
    label: text("label"),
    relationKind: text("relation_kind").notNull().default("related_to"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("canvas_edges_canvas_key_uidx").on(table.canvasId, table.edgeKey),
    index("canvas_edges_workspace_canvas_idx").on(table.workspaceId, table.canvasId),
    foreignKey({
      columns: [table.workspaceId, table.canvasId],
      foreignColumns: [canvases.workspaceId, canvases.id],
      name: "canvas_edges_workspace_canvas_fk",
    }).onDelete("cascade"),
  ],
);

export type WorkspaceRole = (typeof workspaceRoleEnum.enumValues)[number];
export type SourceType = (typeof sourceTypeEnum.enumValues)[number];
export type SourceStatus = (typeof sourceStatusEnum.enumValues)[number];
export type JobStage = (typeof jobStageEnum.enumValues)[number];
export type JobStatus = (typeof jobStatusEnum.enumValues)[number];
export type KnowledgeNodeKind = (typeof knowledgeNodeKindEnum.enumValues)[number];
export type KnowledgeEdgeStatus = (typeof knowledgeEdgeStatusEnum.enumValues)[number];
export type ContentTargetKind = (typeof contentTargetKindEnum.enumValues)[number];
export type CitationStatus = (typeof citationStatusEnum.enumValues)[number];
export type CanvasElementType = (typeof canvasElementTypeEnum.enumValues)[number];
export type CanvasResourceKind = (typeof canvasResourceKindEnum.enumValues)[number];
export type WorkspaceRow = typeof workspaces.$inferSelect;
export type WorkspaceMemberRow = typeof workspaceMembers.$inferSelect;
