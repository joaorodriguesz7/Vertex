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
import { SectionLabel } from "@/design-system/primitives/surface";

export const dynamic = "force-dynamic";

function plural(n: number, singular: string, pluralWord: string): string {
  return `${n} ${n === 1 ? singular : pluralWord}`;
}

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
      metric: plural(recentSources.length, "fonte", "fontes"),
      description: `${plural(readyCount, "pronta", "prontas")} para leitura ancorada e citação verificável.`,
      icon: BookOpen,
      accent: "text-[#0066CC] dark:text-[#8EB7FF] bg-[#0066CC]/10 dark:bg-[#8EB7FF]/12",
    },
    {
      href: `/w/${workspace.id}/intelligence`,
      name: "Intelligence",
      metric: "Híbrido · FTS",
      description: "Pesquisa fundamentada com citações navegáveis e consentimento explícito.",
      icon: Sparkles,
      accent: "text-[#5B4CE0] dark:text-[#C7C3F7] bg-[#5B4CE0]/10 dark:bg-[#C7C3F7]/12",
    },
    {
      href: `/w/${workspace.id}/graph`,
      name: "Graph 3D",
      metric: `${plural(totalGraphNodes, "nó", "nós")} · ${plural(totalGraphEdges, "elo", "elos")}`,
      description: "Universo espacial WebGL2 com voo cinematográfico e zoom semântico.",
      icon: Orbit,
      accent: "text-[#0066CC] dark:text-[#8EB7FF] bg-[#0066CC]/10 dark:bg-[#8EB7FF]/12",
    },
    {
      href: `/w/${workspace.id}/notes`,
      name: "Notas",
      metric: plural(totalNotes, "nota", "notas"),
      description: "Escrita em blocos com citações, links internos e checkpoints restauráveis.",
      icon: StickyNote,
      accent: "text-[#176B46] dark:text-[#80D6AA] bg-[#176B46]/10 dark:bg-[#80D6AA]/12",
    },
    {
      href: `/w/${workspace.id}/documents`,
      name: "Documentos",
      metric: plural(totalDocs, "documento", "documentos"),
      description: "Produção editorial contínua com referências, revisão em diff e PDF real.",
      icon: FileText,
      accent: "text-[#3D4E68] dark:text-[#F3E4EC] bg-[#3D4E68]/10 dark:bg-[#F3E4EC]/12",
    },
    {
      href: `/w/${workspace.id}/canvas`,
      name: "Canvas",
      metric: plural(totalCanvases, "quadro", "quadros"),
      description: "Espaço infinito para articular recursos reais, conectores e grupos.",
      icon: LayoutGrid,
      accent: "text-[#8A4B00] dark:text-[#F1C27A] bg-[#8A4B00]/10 dark:bg-[#F1C27A]/12",
    },
  ];

  const statsStrip = [
    { label: "Fontes prontas", value: readyCount },
    { label: "Nós no Graph", value: totalGraphNodes },
    { label: "Notas", value: totalNotes },
    { label: "Documentos", value: totalDocs },
    { label: "Quadros Canvas", value: totalCanvases },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      {/* Cabeçalho editorial do workspace */}
      <section className="relative flex flex-col justify-between gap-5 border-b border-border-subtle pb-7 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="action" dot>
              {workspace.role}
            </Badge>
            <span className="font-mono text-[11px] text-fg-muted">/{workspace.slug}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.028em] text-fg sm:text-[28px]">
            {workspace.name}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-fg-secondary">
            {workspace.description ?? "Workspace ativo pronto para receber suas fontes e produção."}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" asChild>
            <Link href={`/w/${workspace.id}/sources`}>
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Gerenciar fontes
            </Link>
          </Button>
          <Button variant="secondary" size="sm" asChild>
            <Link href={`/w/${workspace.id}/graph`}>
              <Orbit className="h-3.5 w-3.5" aria-hidden="true" />
              Abrir Graph 3D
            </Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/w/${workspace.id}/settings`}>
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              Configurações
            </Link>
          </Button>
        </div>
      </section>

      {/* Faixa compacta de telemetria real do workspace */}
      <section aria-label="Resumo quantitativo do workspace">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {statsStrip.map((item) => (
            <div
              key={item.label}
              className="rounded-[var(--radius-panel)] border border-border-subtle bg-surface/80 px-4 py-3 shadow-[var(--shadow-subtle)]"
            >
              <span className="block font-mono text-[10.5px] uppercase tracking-[0.1em] text-fg-muted">
                {item.label}
              </span>
              <span className="mt-1 block text-xl font-semibold tracking-tight text-fg tabular-nums">
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Grade editorial dos 6 módulos */}
      <section aria-labelledby="modules-heading" className="space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="modules-heading" className="text-sm font-semibold tracking-[-0.01em] text-fg">
            Módulos do workspace
          </h2>
          <SectionLabel>Acesso direto · 6 módulos</SectionLabel>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className="vertex-card vertex-card-interactive group flex flex-col justify-between gap-5 rounded-[var(--radius-panel)] p-5"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-[8px] ${mod.accent}`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="text-sm font-semibold tracking-[-0.01em] text-fg">
                        {mod.name}
                      </span>
                    </div>
                    <span className="font-mono text-[10.5px] text-fg-muted">{mod.metric}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-fg-secondary">{mod.description}</p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-action">
                  <span>Abrir módulo</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)] group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Atividade recente e retomada de produção */}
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
              <div className="vertex-card divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-panel)]">
                {recentSources.slice(0, 4).map((src) => (
                  <Link
                    key={src.id}
                    href={`/w/${workspace.id}/sources/${src.id}`}
                    className="group flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-surface-muted/55"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <BookOpen
                        className="h-3.5 w-3.5 shrink-0 text-fg-muted transition-colors group-hover:text-action"
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-fg">{src.title}</span>
                    </span>
                    <Badge tone={src.status === "ready" ? "success" : "neutral"} dot>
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
                  Abrir estúdio
                </Link>
              </div>
              <div className="vertex-card divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-panel)]">
                {recentNotes.map((note) => (
                  <Link
                    key={`n-${note.id}`}
                    href={`/w/${workspace.id}/notes?noteId=${note.id}`}
                    className="group flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-surface-muted/55"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <StickyNote
                        className="h-3.5 w-3.5 shrink-0 text-success"
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-fg">{note.title}</span>
                    </span>
                    <Badge>Nota</Badge>
                  </Link>
                ))}
                {recentDocs.map((doc) => (
                  <Link
                    key={`d-${doc.id}`}
                    href={`/w/${workspace.id}/documents?documentId=${doc.id}`}
                    className="group flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-surface-muted/55"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <FileText
                        className="h-3.5 w-3.5 shrink-0 text-action"
                        aria-hidden="true"
                      />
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
