CREATE TYPE "public"."canvas_element_type" AS ENUM('resource_card', 'group', 'text_card');--> statement-breakpoint
CREATE TYPE "public"."canvas_resource_kind" AS ENUM('source', 'note', 'document', 'concept');--> statement-breakpoint
CREATE TYPE "public"."citation_status" AS ENUM('valid', 'outdated', 'source_deleted');--> statement-breakpoint
CREATE TYPE "public"."content_target_kind" AS ENUM('note', 'document');--> statement-breakpoint
CREATE TABLE "canvas_edges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"canvas_id" uuid NOT NULL,
	"edge_key" text NOT NULL,
	"source_element_key" text NOT NULL,
	"target_element_key" text NOT NULL,
	"label" text,
	"relation_kind" text DEFAULT 'related_to' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "canvas_elements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"canvas_id" uuid NOT NULL,
	"element_key" text NOT NULL,
	"type" "canvas_element_type" NOT NULL,
	"resource_kind" "canvas_resource_kind",
	"resource_id" uuid,
	"parent_element_key" text,
	"label" text NOT NULL,
	"body" text,
	"position_x" double precision DEFAULT 0 NOT NULL,
	"position_y" double precision DEFAULT 0 NOT NULL,
	"width" double precision,
	"height" double precision,
	"z_index" integer DEFAULT 0 NOT NULL,
	"style_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "canvases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"viewport_json" jsonb DEFAULT '{"x":0,"y":0,"zoom":1}'::jsonb NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "canvases_workspace_id_id_uniq" UNIQUE("workspace_id","id")
);
--> statement-breakpoint
CREATE TABLE "citations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"target_kind" "content_target_kind" NOT NULL,
	"target_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"source_version_id" uuid,
	"chunk_id" uuid,
	"source_title_snapshot" text NOT NULL,
	"page_start" integer DEFAULT 1 NOT NULL,
	"page_end" integer DEFAULT 1 NOT NULL,
	"excerpt" text NOT NULL,
	"quote_hash" text NOT NULL,
	"status" "citation_status" DEFAULT 'valid' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"target_kind" "content_target_kind" NOT NULL,
	"target_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"label" text,
	"title_snapshot" text NOT NULL,
	"content_json_snapshot" jsonb NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text NOT NULL,
	"subtitle" text,
	"content_json" jsonb NOT NULL,
	"plain_text" text DEFAULT '' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "documents_workspace_id_id_uniq" UNIQUE("workspace_id","id")
);
--> statement-breakpoint
CREATE TABLE "notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text NOT NULL,
	"content_json" jsonb NOT NULL,
	"plain_text" text DEFAULT '' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "notes_workspace_id_id_uniq" UNIQUE("workspace_id","id")
);
--> statement-breakpoint
ALTER TABLE "canvas_edges" ADD CONSTRAINT "canvas_edges_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_edges" ADD CONSTRAINT "canvas_edges_workspace_canvas_fk" FOREIGN KEY ("workspace_id","canvas_id") REFERENCES "public"."canvases"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_elements" ADD CONSTRAINT "canvas_elements_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_elements" ADD CONSTRAINT "canvas_elements_workspace_canvas_fk" FOREIGN KEY ("workspace_id","canvas_id") REFERENCES "public"."canvases"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvases" ADD CONSTRAINT "canvases_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvases" ADD CONSTRAINT "canvases_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvases" ADD CONSTRAINT "canvases_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citations" ADD CONSTRAINT "citations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_versions" ADD CONSTRAINT "content_versions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_versions" ADD CONSTRAINT "content_versions_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "canvas_edges_canvas_key_uidx" ON "canvas_edges" USING btree ("canvas_id","edge_key");--> statement-breakpoint
CREATE INDEX "canvas_edges_workspace_canvas_idx" ON "canvas_edges" USING btree ("workspace_id","canvas_id");--> statement-breakpoint
CREATE UNIQUE INDEX "canvas_elements_canvas_key_uidx" ON "canvas_elements" USING btree ("canvas_id","element_key");--> statement-breakpoint
CREATE INDEX "canvas_elements_workspace_canvas_idx" ON "canvas_elements" USING btree ("workspace_id","canvas_id");--> statement-breakpoint
CREATE INDEX "canvases_workspace_updated_idx" ON "canvases" USING btree ("workspace_id","updated_at");--> statement-breakpoint
CREATE INDEX "citations_workspace_target_idx" ON "citations" USING btree ("workspace_id","target_kind","target_id");--> statement-breakpoint
CREATE INDEX "citations_workspace_source_idx" ON "citations" USING btree ("workspace_id","source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "content_versions_target_version_uidx" ON "content_versions" USING btree ("workspace_id","target_kind","target_id","version_number");--> statement-breakpoint
CREATE INDEX "content_versions_target_created_idx" ON "content_versions" USING btree ("workspace_id","target_kind","target_id","created_at");--> statement-breakpoint
CREATE INDEX "documents_workspace_updated_idx" ON "documents" USING btree ("workspace_id","updated_at");--> statement-breakpoint
CREATE INDEX "notes_workspace_updated_idx" ON "notes" USING btree ("workspace_id","updated_at");