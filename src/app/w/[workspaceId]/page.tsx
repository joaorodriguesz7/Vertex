import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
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
import { getOptionalSession } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createRequestId } from "@/server/security/errors";
import { DrizzleWorkspaceRepository } from "@/modules/workspaces/infrastructure/drizzle-workspace-repository";
import { getWorkspaceUseCase } from "@/modules/workspaces/application/use-cases";
import { Badge } from "@/design-system/primitives/states";
import { Button } from "@/design-system/primitives/button";

export default async function WorkspaceOverviewPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await getOptionalSession(await headers());
  if (!user) {
    redirect("/entrar");
  }

  const { workspaceId } = await params;
  const repo = new DrizzleWorkspaceRepository(getDb());

  let workspace;
  try {
    workspace = await getWorkspaceUseCase(repo, {
      userId: user.id,
      workspaceId,
      requestId: createRequestId(),
    });
  } catch {
    notFound();
  }

  const modules = [
    {
      href: `/w/${workspace.id}/sources`,
      name: "Fontes",
      phase: "Fase 2",
      description: "Importação privada de PDF, TXT e Markdown, leitor ancorado e extração.",
      icon: BookOpen,
    },
    {
      href: `/w/${workspace.id}/intelligence`,
      name: "Intelligence",
      phase: "Fase 2",
      description: "Pesquisa híbrida com streaming, citações verificáveis e consentimento IA.",
      icon: Sparkles,
    },
    {
      href: `/w/${workspace.id}/graph`,
      name: "Graph 3D",
      phase: "Fase 3",
      description: "Universo de conhecimento nativamente 3D em WebGL2 com voo cinematográfico.",
      icon: Orbit,
    },
    {
      href: `/w/${workspace.id}/notes`,
      name: "Notas",
      phase: "Fase 4",
      description: "Editor em blocos com links internos, citações, autosave e versões.",
      icon: StickyNote,
    },
    {
      href: `/w/${workspace.id}/documents`,
      name: "Documentos",
      phase: "Fase 4",
      description: "Produção editorial contínua com referências e exportação PDF real.",
      icon: FileText,
    },
    {
      href: `/w/${workspace.id}/canvas`,
      name: "Canvas",
      phase: "Fase 4",
      description: "Espaço infinito com cards de recursos reais, conectores e agrupamentos.",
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
        <Button variant="secondary" size="sm" asChild>
          <Link href={`/w/${workspace.id}/settings`}>
            <Settings className="h-4 w-4" aria-hidden="true" />
            Configurações
          </Link>
        </Button>
      </section>

      <section aria-labelledby="modules-heading" className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 id="modules-heading" className="text-sm font-semibold text-fg">
            Módulos do workspace
          </h2>
          <span className="font-mono text-[11px] text-fg-muted">
            Fundação ativa · entregas incrementais por fase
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
                    <Badge>{mod.phase}</Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-fg-secondary">{mod.description}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-action group-hover:underline">
                  Ver contrato do módulo
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
