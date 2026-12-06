import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  FileText,
  LayoutGrid,
  Orbit,
  ShieldCheck,
  Sparkles,
  StickyNote,
} from "lucide-react";
import { VertexWordmark } from "@/design-system/primitives/wordmark";
import { Button } from "@/design-system/primitives/button";
import { Badge } from "@/design-system/primitives/states";
import { ThemeToggle } from "@/design-system/patterns/theme-toggle";
import { HeroSpatialStage } from "@/components/landing/hero-spatial-stage";
import { VERTEX_BRAND } from "@/design-system/tokens";

const MODULES = [
  {
    name: "Vertex Sources",
    phase: "Ativo",
    icon: BookOpen,
    summary:
      "Biblioteca privada de PDFs, Markdown e textos com leitor ancorado, extração rastreável e controle de progresso.",
  },
  {
    name: "Vertex Intelligence",
    phase: "Ativo",
    icon: Sparkles,
    summary:
      "Pesquisa híbrida com streaming, citações verificáveis na página exata, consentimento explícito e recusa sem evidência.",
  },
  {
    name: "Vertex Graph",
    phase: "Ativo",
    icon: Orbit,
    summary:
      "Universo de conhecimento nativamente 3D em WebGL2 com câmera espacial, zoom semântico e vínculos reais.",
  },
  {
    name: "Vertex Notes",
    phase: "Ativo",
    icon: StickyNote,
    summary:
      "Editor em blocos com links internos, citações vinculadas, autosave com controle de concorrência e histórico.",
  },
  {
    name: "Vertex Documents",
    phase: "Ativo",
    icon: FileText,
    summary:
      "Produção editorial contínua com referências rastreáveis, sugestões revisáveis em diff e exportação PDF real.",
  },
  {
    name: "Vertex Canvas",
    phase: "Ativo",
    icon: LayoutGrid,
    summary:
      "Espaço virtual infinito para organizar recursos reais, conectores e agrupamentos com persistência e undo/redo.",
  },
] as const;

const FLOW_STEPS = [
  {
    step: "01",
    title: "Fonte",
    description:
      "Centralize materiais privados em um workspace isolado. Cada trecho preserva página, offset e versão da fonte.",
  },
  {
    step: "02",
    title: "Conexão",
    description:
      "Investigue evidências com citações verificáveis e explore relações em um espaço tridimensional orientado por dados reais.",
  },
  {
    step: "03",
    title: "Criação",
    description:
      "Transforme pesquisa em notas estruturadas, mapas no canvas e documentos finais prontos para exportação em PDF.",
  },
] as const;

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-bg text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-action focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-action-fg focus:shadow-[var(--shadow-panel)]"
      >
        Pular para o conteúdo principal
      </a>

      {/* Header editorial */}
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-bg/92 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-6 lg:px-10">
          <Link href="/" className="flex min-w-0 items-center gap-3">
            <VertexWordmark />
            <span className="hidden font-mono text-[11px] text-fg-muted md:inline">
              {VERTEX_BRAND.slogan}
            </span>
          </Link>

          <nav aria-label="Acesso principal" className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle compact />
            <Button variant="ghost" size="sm" asChild className="px-2.5 sm:px-3">
              <Link href="/entrar">Entrar</Link>
            </Button>
            <Button variant="primary" size="sm" asChild className="px-3 sm:px-3.5">
              <Link href="/criar-conta">Começar</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        {/* Hero editorial com arte 3D autoral lazy (zero bloqueio LCP/FCP) */}
        <section className="relative overflow-hidden border-b border-border-subtle">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-32 right-0 h-80 w-80 rounded-full opacity-28 blur-3xl"
            style={{ background: "var(--aurora-gradient)" }}
          />
          <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-10 lg:py-22">
            <div className="space-y-6 lg:col-span-7">
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-fg-muted">
                Editorial Precision · Spatial Intelligence
              </p>

              <h1 className="text-[clamp(2.35rem,5.4vw,4.85rem)] font-semibold leading-[1.04] tracking-[-0.03em] text-fg">
                {VERTEX_BRAND.slogan}
              </h1>

              <p className="max-w-2xl text-base leading-[1.68] text-fg-secondary sm:text-lg">
                Um workspace pessoal de pesquisa e produção intelectual. Integre fontes privadas,
                investigue evidências verificáveis, navegue relações em um universo 3D nativo e
                produza notas, mapas e documentos sem sair do contexto.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button variant="primary" size="lg" asChild>
                  <Link href="/workspaces">
                    Abrir workspaces
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button variant="secondary" size="lg" asChild>
                  <Link href="/entrar">Entrar na conta</Link>
                </Button>
              </div>
            </div>

            {/* Palco 3D autoral lazy + fallback SVG imediato */}
            <div className="lg:col-span-5">
              <HeroSpatialStage />
            </div>
          </div>
        </section>

        {/* Narrativa do fluxo: Fonte -> Conexão -> Criação */}
        <section className="border-b border-border-subtle">
          <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10">
            <div className="mb-10 max-w-2xl space-y-2">
              <p className="font-mono text-xs uppercase tracking-[0.12em] text-fg-muted">
                Fluxo intelectual integrado
              </p>
              <h2 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
                Fonte → Conexão → Criação
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {FLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-6"
                >
                  <span className="font-mono text-xs text-action">{item.step}</span>
                  <h3 className="mt-2 text-lg font-medium text-fg">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-fg-secondary">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Os 6 módulos fechados do escopo */}
        <section className="border-b border-border-subtle">
          <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-10">
            <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="max-w-2xl space-y-2">
                <p className="font-mono text-xs uppercase tracking-[0.12em] text-fg-muted">
                  Escopo unificado por workspace
                </p>
                <h2 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
                  Seis módulos conectados por referências rastreáveis
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs text-fg-secondary">
                <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
                <span>Isolamento por workspace · Privacidade por padrão</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {MODULES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <article
                    key={mod.name}
                    className="flex flex-col justify-between rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 text-action" aria-hidden="true" />
                          <h3 className="text-sm font-semibold text-fg">{mod.name}</h3>
                        </div>
                        <Badge>{mod.phase}</Badge>
                      </div>
                      <p className="text-sm leading-relaxed text-fg-secondary">{mod.summary}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-3 px-4 py-8 text-xs text-fg-muted sm:flex-row sm:items-center sm:px-6 lg:px-10">
        <div className="flex items-center gap-3">
          <VertexWordmark compact showSlogan />
        </div>
        <p className="font-mono text-[11px]">
          Wordmark provisório (asset oficial Logo 02 pendente) · Projeto pessoal de pesquisa
        </p>
      </footer>
    </div>
  );
}
