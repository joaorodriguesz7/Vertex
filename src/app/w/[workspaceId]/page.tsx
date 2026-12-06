import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import {
  ArrowRight,
  BookOpen,
  FileText,
  LayoutGrid,
  Orbit,
  Settings,
  Sparkles,
  StickyNote,
} from "lucide-react";
import { getCachedSession, getCachedWorkspace } from "@/server/auth/request-context";
import { getDb, schema } from "@/server/db/client";
import { listWorkspaceSources } from "@/modules/sources/application/sources-service";
import { Badge } from "@/design-system/primitives/states";
import { Button } from "@/design-system/primitives/button";

export const dynamic = "force-dynamic";

export default async function WorkspaceOverviewPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await getCachedSession();
  if (!user) {
    redirect("/entrar");
  }

  const { workspaceId } = await params;
  const ctx = await getCachedWorkspace(workspaceId);
  if (!ctx) {
    notFound();
  }
  const { workspace } = ctx;
  const db = getDb();

  const [
    recentSources,
    nodeCountRows,
    edgeCountRows,
    noteCountRows,
    docCountRows,
    canvasCountRows,
    recentNotes,
    recentDocs,
  ] = await Promise.all([
    listWorkspaceSources(db, { workspaceId: workspace.id }),
    db
      .select({ total: count() })
      .from(schema.knowledgeNodes)
      .where(eq(schema.knowledgeNodes.workspaceId, workspace.id)),
    db
      .select({ total: count() })
      .from(schema.knowledgeEdges)
      .where(
        and(
          eq(schema.knowledgeEdges.workspaceId, workspace.id),
          eq(schema.knowledgeEdges.status, "confirmed"),
        ),
      ),
    db
      .select({ total: count() })
      .from(schema.notes)
      .where(and(eq(schema.notes.workspaceId, workspace.id), isNull(schema.notes.deletedAt))),
    db
      .select({ total: count() })
      .from(schema.documents)
      .where(
        and(eq(schema.documents.workspaceId, workspace.id), isNull(schema.documents.deletedAt)),
      ),
    db
      .select({ total: count() })
      .from(schema.canvases)
      .where(
        and(eq(schema.canvases.workspaceId, workspace.id), isNull(schema.canvases.deletedAt)),
      ),
    db
      .select({
        id: schema.notes.id,
        title: schema.notes.title,
        updatedAt: schema.notes.updatedAt,
      })
      .from(schema.notes)
      .where(and(eq(schema.notes.workspaceId, workspace.id), isNull(schema.notes.deletedAt)))
      .orderBy(desc(schema.notes.updatedAt))
      .limit(3),
    db
      .select({
        id: schema.documents.id,
        title: schema.documents.title,
        updatedAt: schema.documents.updatedAt,
      })
      .from(schema.documents)
      .where(
        and(eq(schema.documents.workspaceId, workspace.id), isNull(schema.documents.deletedAt)),
      )
      .orderBy(desc(schema.documents.updatedAt))
      .limit(3),
  ]);
  const readyCount = recentSources.filter((s) => s.status === "ready").length;
  const totalGraphNodes = Number(nodeCountRows[0]?.total ?? 0);
  const totalGraphEdges = Number(edgeCountRows[0]?.total ?? 0);
  const totalNotes = Number(noteCountRows[0]?.total ?? 0);
  const totalDocs = Number(docCountRows[0]?.total ?? 0);
  const totalCanvases = Number(canvasCountRows[0]?.total ?? 0);

  const modules = [
    {
      href: `/w/${workspace.id}/sources`,
      name: "Fontes",
      phase: "Ativo",
      active: true,
      description: `${recentSources.length} fonte(s) no workspace (${readyCount} prontas para consulta).`,
      icon: BookOpen,
    },
    {
      href: `/w/${workspace.id}/intelligence`,
      name: "Intelligence",
      phase: "Ativo",
      active: true,
      description: "Busca FTS/híbrida e pesquisa com citações verificáveis e consentimento IA.",
      icon: Sparkles,
    },
    {
      href: `/w/${workspace.id}/graph`,
      name: "Graph 3D",
      phase: "Ativo",
      active: true,
      description: `${totalGraphNodes} nó(s) e ${totalGraphEdges} relação(ões) confirmadas no universo WebGL2.`,
      icon: Orbit,
    },
    {
      href: `/w/${workspace.id}/notes`,
      name: "Notas",
      phase: "Ativo",
      active: true,
      description: `${totalNotes} nota(s) em blocos com citações verificáveis, links internos e versões.`,
      icon: StickyNote,
    },
    {
      href: `/w/${workspace.id}/documents`,
      name: "Documentos",
      phase: "Ativo",
      active: true,
      description: `${totalDocs} documento(s) editorial(is) com referências, diff IA e exportação PDF real.`,
      icon: FileText,
    },
    {
      href: `/w/${workspace.id}/canvas`,
      name: "Canvas",
      phase: "Ativo",
      active: true,
      description: `${totalCanvases} quadro(s) infinito(s) com cards reais, conectores e undo/redo.`,
      icon: LayoutGrid,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <section className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-6 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Badge tone="action">{workspace.role}</Badge>
            <span className="font-mono text-[11px] text-fg-muted">/{workspace.slug}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-fg">{workspace.name}</h1>
          <p className="max-w-2xl text-sm text-fg-secondary">
            {workspace.description ?? "Workspace ativo pronto para receber suas fontes e produção."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size="sm" asChild>
            <Link href={`/w/${workspace.id}/sources`}>
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Gerenciar fontes
            </Link>
          </Button>
          <Button variant="secondary" size="sm" asChild>
            <Link href={`/w/${workspace.id}/settings`}>
              <Settings className="h-4 w-4" aria-hidden="true" />
              Configurações
            </Link>
          </Button>
        </div>
      </section>

      <section aria-labelledby="modules-heading" className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 id="modules-heading" className="text-sm font-semibold text-fg">
            Módulos do workspace
          </h2>
          <span className="font-mono text-[11px] text-fg-muted">
            Fase 4 — Content Studio &amp; Spatial Intelligence ativos
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className="group flex flex-col justify-between gap-4 rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-5 transition-colors hover:border-border-control"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-action" aria-hidden="true" />
                      <span className="text-sm font-semibold text-fg">{mod.name}</span>
                    </div>
                    <Badge tone={mod.active ? "success" : "neutral"}>{mod.phase}</Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-fg-secondary">{mod.description}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-action group-hover:underline">
                  {mod.active ? "Abrir módulo" : "Ver contrato do módulo"}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {recentSources.length > 0 || recentNotes.length > 0 || recentDocs.length > 0 ? (
        <section aria-labelledby="resume-heading" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {recentSources.length > 0 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 id="resume-heading" className="text-sm font-semibold text-fg">
                  Fontes recentes
                </h2>
                <Link
                  href={`/w/${workspace.id}/sources`}
                  className="text-xs font-medium text-action hover:underline"
                >
                  Ver todas
                </Link>
              </div>
              <div className="divide-y divide-border-subtle rounded-[var(--radius-panel)] border border-border-subtle bg-surface">
                {recentSources.slice(0, 4).map((src) => (
                  <Link
                    key={src.id}
                    href={`/w/${workspace.id}/sources/${src.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-surface-muted/60"
                  >
                    <span className="truncate font-medium text-fg">{src.title}</span>
                    <Badge tone={src.status === "ready" ? "success" : "neutral"}>
                      {src.status === "ready" ? "Pronta" : src.status}
                    </Badge>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          {recentNotes.length > 0 || recentDocs.length > 0 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-fg">Retomar produção</h2>
                <Link
                  href={`/w/${workspace.id}/notes`}
                  className="text-xs font-medium text-action hover:underline"
                >
                  Abrir Content Studio
                </Link>
              </div>
              <div className="divide-y divide-border-subtle rounded-[var(--radius-panel)] border border-border-subtle bg-surface">
                {recentNotes.map((note) => (
                  <Link
                    key={`n-${note.id}`}
                    href={`/w/${workspace.id}/notes?noteId=${note.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-surface-muted/60"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <StickyNote className="h-3.5 w-3.5 shrink-0 text-action" aria-hidden="true" />
                      <span className="truncate font-medium text-fg">{note.title}</span>
                    </span>
                    <Badge>Nota</Badge>
                  </Link>
                ))}
                {recentDocs.map((doc) => (
                  <Link
                    key={`d-${doc.id}`}
                    href={`/w/${workspace.id}/documents?documentId=${doc.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-surface-muted/60"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-action" aria-hidden="true" />
                      <span className="truncate font-medium text-fg">{doc.title}</span>
                    </span>
                    <Badge tone="action">Documento</Badge>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
