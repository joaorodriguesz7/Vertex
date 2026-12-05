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
    phase: "Fase 4",
    icon: StickyNote,
    summary:
      "Editor em blocos com links internos, citações vinculadas, autosave com controle de concorrência e histórico.",
  },
  {
    name: "Vertex Documents",
    phase: "Fase 4",
    icon: FileText,
    summary:
      "Produção editorial contínua com referências rastreáveis, sugestões revisáveis em diff e exportação PDF real.",
  },
  {
    name: "Vertex Canvas",
    phase: "Fase 4",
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
      {/* Header editorial */}
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-bg/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-10">
          <Link href="/" className="flex items-center gap-3">
            <VertexWordmark />
            <span className="hidden font-mono text-[11px] text-fg-muted md:inline">
              {VERTEX_BRAND.slogan}
            </span>
          </Link>

          <nav aria-label="Acesso principal" className="flex items-center gap-2">
            <ThemeToggle compact />
            <Button variant="ghost" size="sm" asChild>
              <Link href="/entrar">Entrar</Link>
            </Button>
            <Button variant="primary" size="sm" asChild>
              <Link href="/criar-conta">Começar</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main>
        {/* Hero editorial com composição geométrica leve */}
        <section className="relative overflow-hidden border-b border-border-subtle">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-32 right-0 h-80 w-80 rounded-full opacity-30 blur-3xl"
            style={{ background: "var(--aurora-gradient)" }}
          />
          <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-10 lg:py-24">
            <div className="space-y-6 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="action">EDITORIAL PRECISION</Badge>
                <Badge>SPATIAL INTELLIGENCE · WEBGL2</Badge>
              </div>

              <h1 className="text-[clamp(2.5rem,5.5vw,5rem)] font-semibold leading-[1.04] tracking-[-0.03em] text-fg">
                {VERTEX_BRAND.slogan}
              </h1>

              <p className="max-w-2xl text-base leading-[1.65] text-fg-secondary sm:text-lg">
                Um workspace pessoal de pesquisa e produção intelectual. Integre fontes privadas,
                investigue evidências verificáveis, navegue relações em um universo 3D nativo e
                produza notas e documentos sem sair do contexto.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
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

            {/* Composição vetorial geométrica leve (fallback estático de marca / arte espacial leve) */}
            <div className="lg:col-span-5">
              <div className="relative overflow-hidden rounded-[var(--radius-panel)] border border-border-subtle bg-graph-bg p-6 text-[#F5F5F7] shadow-[var(--shadow-panel)]">
                <div className="mb-4 flex items-center justify-between font-mono text-[11px] text-[#A8B9D3]">
                  <span>SPATIAL INTELLIGENCE</span>
                  <span>WEBGL2 · KNOWLEDGE UNIVERSE</span>
                </div>
                <svg
                  viewBox="0 0 420 260"
                  className="h-auto w-full"
                  role="img"
                  aria-label="Diagrama geométrico minimalista representando conexões entre fontes, conceitos, notas e documentos no espaço"
                >
                  <defs>
                    <linearGradient id="vertex-aurora-line" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#F3E4EC" stopOpacity="0.85" />
                      <stop offset="50%" stopColor="#C7C3F7" stopOpacity="0.85" />
                      <stop offset="100%" stopColor="#8EB7FF" stopOpacity="0.95" />
                    </linearGradient>
                  </defs>
                  {/* Grade sutil */}
                  <g stroke="#26364D" strokeWidth="1" opacity="0.55">
                    <line x1="20" y1="65" x2="400" y2="65" />
                    <line x1="20" y1="130" x2="400" y2="130" />
                    <line x1="20" y1="195" x2="400" y2="195" />
                    <line x1="105" y1="20" x2="105" y2="240" />
                    <line x1="210" y1="20" x2="210" y2="240" />
                    <line x1="315" y1="20" x2="315" y2="240" />
                  </g>
                  {/* Arestas confirmadas e sugeridas */}
                  <g stroke="url(#vertex-aurora-line)" strokeWidth="1.5" fill="none">
                    <line x1="92" y1="84" x2="210" y2="128" />
                    <line x1="210" y1="128" x2="328" y2="76" />
                    <line x1="210" y1="128" x2="292" y2="196" />
                    <line x1="118" y1="188" x2="210" y2="128" strokeDasharray="4 4" opacity="0.7" />
                  </g>
                  {/* Nós tipados (formas distintas além da cor) */}
                  <polygon points="210,104 232,128 210,152 188,128" fill="#8EB7FF" fillOpacity="0.22" stroke="#8EB7FF" strokeWidth="1.75" />
                  <circle cx="92" cy="84" r="10" fill="#C7C3F7" fillOpacity="0.2" stroke="#C7C3F7" strokeWidth="1.5" />
                  <rect x="314" y="66" width="28" height="20" rx="4" fill="#F3E4EC" fillOpacity="0.16" stroke="#F3E4EC" strokeWidth="1.5" />
                  <rect x="278" y="184" width="28" height="24" rx="2" fill="#8EA6C7" fillOpacity="0.2" stroke="#A8B9D3" strokeWidth="1.5" />
                  <circle cx="118" cy="188" r="8" fill="#526B8D" fillOpacity="0.35" stroke="#A8B9D3" strokeWidth="1.25" />
                  {/* Rótulos técnicos */}
                  <g fill="#C8D0DB" fontSize="10" fontFamily="monospace">
                    <text x="238" y="132">FONTE [XYZ]</text>
                    <text x="58" y="64">CONCEITO</text>
                    <text x="304" y="56">NOTA</text>
                    <text x="264" y="224">DOCUMENTO</text>
                  </g>
                </svg>
                <p className="mt-4 text-xs leading-relaxed text-[#A8B9D3]">
                  Arquitetura orientada a evidências: toda conexão no grafo deriva de fontes,
                  trechos e vínculos reais do seu workspace.
                </p>
              </div>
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
