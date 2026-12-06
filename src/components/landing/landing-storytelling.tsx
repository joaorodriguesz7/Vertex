"use client";

import * as React from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  BookOpen,
  Check,
  FileDown,
  FileText,
  GitBranch,
  LayoutGrid,
  Orbit,
  ShieldCheck,
  Sparkles,
  StickyNote,
  X,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Badge } from "@/design-system/primitives/states";
import { VERTEX_BRAND } from "@/design-system/tokens";
import { VERTEX_EASE } from "@/design-system/patterns/motion";
import { HeroSpatialStage } from "./hero-spatial-stage";

type ModuleKey = "sources" | "intelligence" | "graph" | "notes" | "documents" | "canvas";

interface ModuleSpec {
  key: ModuleKey;
  name: string;
  tag: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
  capability: string;
}

const MODULES: readonly ModuleSpec[] = [
  {
    key: "sources",
    name: "Vertex Sources",
    tag: "Biblioteca privada",
    icon: BookOpen,
    summary:
      "Importação privada de PDFs textuais, Markdown e textos com leitor ancorado, extração rastreável e controle real de progresso.",
    capability: "Âncoras por página, hash de trecho e criação imediata de notas.",
  },
  {
    key: "intelligence",
    name: "Vertex Intelligence",
    tag: "Evidências verificáveis",
    icon: Sparkles,
    summary:
      "Pesquisa híbrida com streaming, citações clicáveis na página exata, consentimento explícito para IA e recusa honesta sem evidência.",
    capability: "Busca textual local sempre ativa mesmo sem API externa.",
  },
  {
    key: "graph",
    name: "Vertex Graph",
    tag: "Universo 3D nativo",
    icon: Orbit,
    summary:
      "Espaço tridimensional em WebGL2 com raycasting, câmera cinematográfica, zoom semântico e conexões ancoradas em dados reais.",
    capability: "Modos Universo, Clusters, Foco e Caminho BFS com lista acessível.",
  },
  {
    key: "notes",
    name: "Vertex Notes",
    tag: "Escrita em blocos",
    icon: StickyNote,
    summary:
      "Editor estruturado com menu '/', links internos, citações verificáveis, autosave com detecção de conflitos e checkpoints restauráveis.",
    capability: "Cada vínculo criado na nota sincroniza automaticamente com o Graph 3D.",
  },
  {
    key: "documents",
    name: "Vertex Documents",
    tag: "Produção editorial",
    icon: FileText,
    summary:
      "Superfície contínua de escrita longa com tabelas, sumário automático, sugestões de IA revisáveis em diff e exportação PDF real.",
    capability: "Referências vivas com status de integridade da fonte.",
  },
  {
    key: "canvas",
    name: "Vertex Canvas",
    tag: "Espaço infinito",
    icon: LayoutGrid,
    summary:
      "Organize fontes, notas, documentos e conceitos reais em quadros espaciais com conectores, agrupamentos, persistência e undo/redo.",
    capability: "Pan, zoom e vínculo direto para abrir cada recurso no contexto.",
  },
];

const FLOW_CHAPTERS = [
  {
    step: "01",
    eyebrow: "Ingestão & Ancoragem",
    title: "Fonte",
    description:
      "Centralize artigos, PDFs e notas primárias em workspaces isolados. Cada trecho preserva página exata, offset e versão da fonte para auditoria contínua.",
    detail: "PDF textual · Markdown · TXT · Leitor ancorado",
  },
  {
    step: "02",
    eyebrow: "Síntese & Espacialidade",
    title: "Conexão",
    description:
      "Investigue perguntas com citações verificáveis e explore como ideias, fontes e produções convergem em um universo tridimensional nativo.",
    detail: "Busca híbrida · Citações clicáveis · WebGL2 3D",
  },
  {
    step: "03",
    eyebrow: "Escrita & Publicação",
    title: "Criação",
    description:
      "Transforme evidências em notas atômicas, quadros no canvas e documentos editoriais completos com referências automáticas e exportação em PDF.",
    detail: "Autosave seguro · Diff revisável · Exportação PDF",
  },
] as const;

function InteractiveModuleDemo({ activeKey }: { activeKey: ModuleKey }) {
  const [selectedAnchor, setSelectedAnchor] = React.useState<1 | 2>(1);
  const [selectedCitation, setSelectedCitation] = React.useState<1 | 2>(1);
  const [selectedGraphKind, setSelectedGraphKind] = React.useState<"fonte" | "conceito" | "nota">("fonte");
  const [diffDecision, setDiffDecision] = React.useState<"pending" | "accepted" | "rejected">("pending");

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={activeKey}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.24, ease: VERTEX_EASE }}
        className="flex h-full flex-col justify-between gap-5"
      >
        {activeKey === "sources" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
              <div className="flex items-center gap-2">
                <Badge tone="action">PDF · 18 pág.</Badge>
                <span className="text-xs font-medium text-fg">
                  Arquitetura Cognitiva de Pesquisa.pdf
                </span>
              </div>
              <Badge tone="success" dot>
                Indexada
              </Badge>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {([1, 2] as const).map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedAnchor(idx)}
                  className={`rounded-[var(--radius-control)] border p-3.5 text-left transition-all duration-[var(--duration-quick)] ${
                    selectedAnchor === idx
                      ? "border-action bg-action/[0.05] shadow-[var(--shadow-control)]"
                      : "border-border-subtle bg-surface-muted/45 hover:border-border-control/60"
                  }`}
                >
                  <span className="block font-mono text-[10.5px] text-action">
                    Trecho #{idx} · p. {idx === 1 ? "4" : "11"}
                  </span>
                  <p className="mt-1.5 text-xs leading-relaxed text-fg-secondary">
                    {idx === 1
                      ? "“Âncoras versionadas eliminam citações órfãs ao longo de revisões prolongadas.”"
                      : "“A separação por workspace assegura privacidade rigorosa dos acervos pessoais.”"}
                  </p>
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-border-subtle bg-surface-recessed/70 px-3.5 py-2.5 text-xs">
              <span className="text-fg-secondary">
                Âncora ativa:{" "}
                <strong className="font-mono text-fg">
                  #trecho-{selectedAnchor} (p. {selectedAnchor === 1 ? "4" : "11"})
                </strong>
              </span>
              <span className="font-mono text-[11px] text-action">Pronto para citar →</span>
            </div>
          </div>
        ) : activeKey === "intelligence" ? (
          <div className="space-y-4">
            <div className="rounded-[var(--radius-control)] border border-border-subtle bg-surface-muted/50 px-3.5 py-2.5 text-xs text-fg">
              <span className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
                Pergunta investigativa
              </span>
              <p className="mt-1 font-medium">
                Como o modelo evita respostas sem respaldo nas fontes?
              </p>
            </div>
            <div className="space-y-3 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-4 text-xs leading-relaxed text-fg-secondary shadow-[var(--shadow-subtle)]">
              <p>
                Cada afirmação é validada no servidor contra os trechos recuperados do workspace
                <button
                  type="button"
                  onClick={() => setSelectedCitation(1)}
                  className={`mx-1 inline-flex rounded px-1.5 py-0.5 font-mono text-[10.5px] font-medium transition-colors ${
                    selectedCitation === 1
                      ? "bg-action text-action-fg"
                      : "border border-action/40 bg-action/10 text-action"
                  }`}
                >
                  [1]
                </button>
                . Quando não há evidência suficiente, o sistema explicita a lacuna sem fabricar
                referências
                <button
                  type="button"
                  onClick={() => setSelectedCitation(2)}
                  className={`mx-1 inline-flex rounded px-1.5 py-0.5 font-mono text-[10.5px] font-medium transition-colors ${
                    selectedCitation === 2
                      ? "bg-action text-action-fg"
                      : "border border-action/40 bg-action/10 text-action"
                  }`}
                >
                  [2]
                </button>
                .
              </p>
              <div className="rounded-[var(--radius-control)] border border-action/30 bg-action/[0.05] p-3">
                <span className="font-mono text-[10px] uppercase tracking-wider text-action">
                  Evidência [{selectedCitation}] verificada
                </span>
                <p className="mt-1 text-xs text-fg">
                  {selectedCitation === 1
                    ? "Fonte: Protocolo de Recuperação Híbrida · p. 7 — Validação server-side de allowedChunkIds."
                    : "Fonte: Diretrizes de Privacidade IA · p. 3 — Recusa explícita na ausência de evidência."}
                </p>
              </div>
            </div>
          </div>
        ) : activeKey === "graph" ? (
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-[var(--radius-control)] border border-[#26364D] bg-[#0B1222] p-4 text-[#F5F5F7]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] tracking-[0.12em] uppercase text-[#8EB7FF]">
                  Spatial Intelligence · Midnight
                </span>
                <div className="flex gap-1">
                  {(["fonte", "conceito", "nota"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setSelectedGraphKind(k)}
                      className={`rounded px-2 py-0.5 font-mono text-[10px] capitalize transition-colors ${
                        selectedGraphKind === k
                          ? "bg-[#1C304E] text-white"
                          : "text-[#A8B9D3] hover:text-white"
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div
                  className={`rounded-md border p-3 transition-all ${
                    selectedGraphKind === "fonte"
                      ? "border-[#8EB7FF] bg-[#14233A]"
                      : "border-[#1F2F49] bg-[#0F172A]/80 opacity-65"
                  }`}
                >
                  <span className="mx-auto block h-4 w-4 rotate-45 border border-[#8EB7FF] bg-[#8EB7FF]/30" />
                  <span className="mt-2 block font-mono text-[10px] text-[#DCE8FF]">Fonte</span>
                  <span className="block text-[10px] text-[#8EA6C7]">Poliedro Fresnel</span>
                </div>
                <div
                  className={`rounded-md border p-3 transition-all ${
                    selectedGraphKind === "conceito"
                      ? "border-[#C7C3F7] bg-[#14233A]"
                      : "border-[#1F2F49] bg-[#0F172A]/80 opacity-65"
                  }`}
                >
                  <span className="mx-auto block h-4 w-4 rounded-full border border-[#C7C3F7] bg-[#C7C3F7]/30" />
                  <span className="mt-2 block font-mono text-[10px] text-[#DCE8FF]">Conceito</span>
                  <span className="block text-[10px] text-[#8EA6C7]">Esfera geodésica</span>
                </div>
                <div
                  className={`rounded-md border p-3 transition-all ${
                    selectedGraphKind === "nota"
                      ? "border-[#80D6AA] bg-[#14233A]"
                      : "border-[#1F2F49] bg-[#0F172A]/80 opacity-65"
                  }`}
                >
                  <span className="mx-auto block h-3.5 w-6 rounded-full border border-[#80D6AA] bg-[#80D6AA]/30" />
                  <span className="mt-2 block font-mono text-[10px] text-[#DCE8FF]">Nota</span>
                  <span className="block text-[10px] text-[#8EA6C7]">Cápsula editorial</span>
                </div>
              </div>
              <p className="mt-3 font-mono text-[10.5px] text-[#A8B9D3]">
                {selectedGraphKind === "fonte"
                  ? "Clique na fonte → voo GSAP 780ms cancelável → abre trecho exato no leitor."
                  : selectedGraphKind === "conceito"
                    ? "Agrupamentos semânticos com modo Caminho BFS em arestas confirmadas."
                    : "Notas e documentos entram no universo 3D assim que citam ou conectam fontes."}
              </p>
            </div>
          </div>
        ) : activeKey === "notes" ? (
          <div className="space-y-3">
            <div className="rounded-[var(--radius-control)] border border-border-subtle bg-surface p-4 shadow-[var(--shadow-subtle)]">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-semibold text-fg">
                  Síntese — Arquitetura de Evidências
                </span>
                <Badge tone="success" dot>
                  Salvo · rev. 4
                </Badge>
              </div>
              <p className="text-xs leading-relaxed text-fg-secondary">
                A estrutura em blocos preserva a rastreabilidade de cada argumento. Ao inserir{" "}
                <span className="inline-flex items-center rounded border border-action/40 bg-action/10 px-1.5 py-0.5 font-mono text-[10.5px] text-action">
                  [Recuperação Híbrida · p. 4]
                </span>{" "}
                a conexão é gravada no banco e refletida no Graph 3D.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border-subtle pt-2.5 font-mono text-[10.5px] text-fg-muted">
                <span className="rounded bg-surface-muted px-2 py-0.5">/título</span>
                <span className="rounded bg-surface-muted px-2 py-0.5">/citação</span>
                <span className="rounded bg-surface-muted px-2 py-0.5">/link</span>
                <span className="rounded bg-surface-muted px-2 py-0.5">/tarefa</span>
              </div>
            </div>
          </div>
        ) : activeKey === "documents" ? (
          <div className="space-y-3">
            <div className="rounded-[var(--radius-control)] border border-border-subtle bg-surface p-4 shadow-[var(--shadow-subtle)]">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-fg">
                  Sugestão editorial revisável em diff
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-fg-muted">
                  <FileDown className="h-3.5 w-3.5 text-action" aria-hidden="true" />
                  Exportação PDF real
                </span>
              </div>
              <div className="space-y-2 text-xs">
                <p className="rounded bg-danger/[0.07] px-2.5 py-1.5 text-fg-secondary line-through">
                  Os resultados mostram que o método funcionou bem nos testes.
                </p>
                <p className="rounded bg-success/[0.08] px-2.5 py-1.5 text-fg">
                  {diffDecision === "rejected"
                    ? "Revisão descartada — trecho original preservado integralmente."
                    : "Os resultados empíricos confirmam maior precisão de recuperação com citações verificáveis."}
                </p>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <Button
                  size="sm"
                  variant={diffDecision === "accepted" ? "primary" : "secondary"}
                  success={diffDecision === "accepted"}
                  onClick={() => setDiffDecision("accepted")}
                  className="h-7 text-xs"
                >
                  {diffDecision === "accepted" ? "Aplicado" : "Aceitar revisão"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDiffDecision("rejected")}
                  className="h-7 text-xs"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                  Rejeitar
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="vertex-dot-grid relative rounded-[var(--radius-control)] border border-border-subtle bg-surface-recessed/55 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-[var(--radius-control)] border border-action/40 bg-surface p-3 shadow-[var(--shadow-control)]">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-action">
                    Fonte
                  </span>
                  <p className="mt-1 text-xs font-semibold text-fg">
                    Recuperação Híbrida &amp; Evidências
                  </p>
                </div>
                <div className="rounded-[var(--radius-control)] border border-success/40 bg-surface p-3 shadow-[var(--shadow-control)]">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-success">
                    Nota vinculada
                  </span>
                  <p className="mt-1 text-xs font-semibold text-fg">
                    Mapa de Argumentação Central
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between font-mono text-[10.5px] text-fg-muted">
                <span className="inline-flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-action" aria-hidden="true" />
                  Conector persistido · Undo/Redo ⌘Z
                </span>
                <span>Zoom 100%</span>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-[11px] text-fg-muted">
          <span className="font-mono uppercase tracking-[0.08em]">
            Demonstração interativa · dados ilustrativos
          </span>
          <Link
            href="/criar-conta"
            className="inline-flex items-center gap-1 font-medium text-action hover:underline"
          >
            Usar com suas fontes
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

export function LandingStorytelling() {
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const [activeModuleKey, setActiveModuleKey] = React.useState<ModuleKey>("sources");

  React.useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        gsap.from("[data-hero-reveal]", {
          y: 14,
          duration: 0.65,
          stagger: 0.06,
          ease: "power3.out",
          clearProps: "transform",
        });

        // Subtle scroll-driven vertical settle without ever hiding content at opacity: 0
        gsap.utils.toArray<HTMLElement>("[data-scroll-reveal]").forEach((el) => {
          gsap.from(el, {
            y: 18,
            duration: 0.62,
            ease: "power3.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: el,
              start: "top 92%",
              once: true,
            },
          });
        });

        const progressLine = root.querySelector<HTMLElement>("[data-flow-progress]");
        if (progressLine) {
          gsap.fromTo(
            progressLine,
            { scaleX: 0.25 },
            {
              scaleX: 1,
              ease: "none",
              scrollTrigger: {
                trigger: "[data-flow-section]",
                start: "top 85%",
                end: "bottom 55%",
                scrub: 0.6,
              },
            },
          );
        }
      }, root);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  const activeModule = MODULES.find((m) => m.key === activeModuleKey) ?? MODULES[0]!;

  return (
    <div ref={rootRef}>
      {/* ACT I — HERO ARCHITECTURAL + R3F 3D SCULPTURE */}
      <section className="relative overflow-hidden border-b border-border-subtle">
        {/* Luz ambiente Aurora Blend sutil no plano de fundo superior */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 right-[-8%] h-[420px] w-[540px] rounded-full opacity-30 blur-3xl dark:opacity-18"
          style={{ background: "var(--aurora-gradient)" }}
        />
        <div
          aria-hidden="true"
          className="vertex-dot-grid pointer-events-none absolute inset-0 opacity-35 [mask-image:radial-gradient(ellipse_at_top,black_0%,transparent_70%)]"
        />

        <div className="relative mx-auto grid max-w-[1440px] grid-cols-1 gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-10 lg:py-22">
          <div className="space-y-7 lg:col-span-6">
            <div
              data-hero-reveal
              className="inline-flex max-w-full items-center gap-2 rounded-full border border-border-subtle bg-surface/90 px-3 py-1 shadow-[var(--shadow-subtle)]"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-action"
              />
              <span className="truncate font-mono text-[10px] font-medium uppercase tracking-[0.11em] text-fg-secondary sm:text-[11px] sm:tracking-[0.14em]">
                Editorial Precision · Spatial Intelligence
              </span>
            </div>

            <h1
              data-hero-reveal
              className="text-[clamp(2.65rem,5.8vw,5.15rem)] font-semibold leading-[1.01] tracking-[-0.038em] text-fg"
            >
              {VERTEX_BRAND.slogan}
            </h1>

            <p
              data-hero-reveal
              className="max-w-xl text-base leading-[1.7] text-fg-secondary sm:text-[17.5px]"
            >
              Um workspace pessoal de pesquisa e produção intelectual. Integre fontes privadas,
              investigue evidências verificáveis, navegue relações em um universo 3D nativo e
              produza notas, mapas e documentos sem perder o fio do pensamento.
            </p>

            <div data-hero-reveal className="flex flex-wrap items-center gap-3 pt-1">
              <Button variant="primary" size="lg" asChild className="px-6">
                <Link href="/workspaces">
                  Abrir workspaces
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button variant="secondary" size="lg" asChild className="px-5">
                <Link href="/entrar">Entrar na conta</Link>
              </Button>
            </div>

            <div
              data-hero-reveal
              className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border-subtle pt-5 font-mono text-[11px] text-fg-muted"
            >
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                6 módulos unificados
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                Privado por workspace
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Orbit className="h-3.5 w-3.5 text-action" aria-hidden="true" />
                Graph 3D WebGL2 nativo
              </span>
            </div>
          </div>

          <div data-hero-reveal className="lg:col-span-6">
            <HeroSpatialStage />
          </div>
        </div>
      </section>

      {/* ACT II — SCROLL-DRIVEN STORYTELLING: FONTE -> CONEXÃO -> CRIAÇÃO */}
      <section data-flow-section className="relative border-b border-border-subtle bg-surface/45">
        <div className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-24">
          <div data-scroll-reveal className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2.5">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.15em] text-action">
                Arquitetura do pensamento
              </p>
              <h2 className="text-3xl font-semibold tracking-[-0.028em] text-fg sm:text-4xl">
                Fonte → Conexão → Criação
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-fg-secondary">
              Cada etapa mantém vínculos rastreáveis no banco de dados — da leitura da página
              original até o documento exportado em PDF.
            </p>
          </div>

          {/* Trilho de progresso sincronizado com scroll (GSAP ScrollTrigger) */}
          <div
            aria-hidden="true"
            className="mb-8 hidden h-[2px] w-full overflow-hidden rounded-full bg-border-subtle md:block"
          >
            <div
              data-flow-progress
              className="h-full origin-left rounded-full"
              style={{
                background:
                  "linear-gradient(90deg, var(--action) 0%, #C7C3F7 55%, #F3E4EC 100%)",
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {FLOW_CHAPTERS.map((chapter) => (
              <article
                key={chapter.step}
                data-scroll-reveal
                className="vertex-card flex flex-col justify-between gap-6 rounded-[var(--radius-panel)] p-6 sm:p-7"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-border-subtle bg-surface-muted font-mono text-xs font-semibold text-action shadow-[var(--shadow-subtle)]">
                      {chapter.step}
                    </span>
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-muted">
                      {chapter.eyebrow}
                    </span>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xl font-semibold tracking-[-0.02em] text-fg">
                      {chapter.title}
                    </h3>
                    <p className="text-sm leading-[1.68] text-fg-secondary">
                      {chapter.description}
                    </p>
                  </div>
                </div>
                <div className="border-t border-border-subtle pt-4 font-mono text-[11px] text-fg-muted">
                  {chapter.detail}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ACT III — INTERACTIVE SIX-MODULE STUDIO SHOWCASE */}
      <section className="relative border-b border-border-subtle">
        <div className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-10 lg:py-24">
          <div
            data-scroll-reveal
            className="mb-12 flex flex-col justify-between gap-4 lg:flex-row lg:items-end"
          >
            <div className="max-w-2xl space-y-2.5">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.15em] text-action">
                Escopo unificado por workspace
              </p>
              <h2 className="text-3xl font-semibold tracking-[-0.028em] text-fg sm:text-4xl">
                Seis módulos conectados por referências rastreáveis
              </h2>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface px-3.5 py-1.5 text-xs text-fg-secondary shadow-[var(--shadow-subtle)]">
              <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
              <span>Isolamento rigoroso · Privacidade por padrão</span>
            </div>
          </div>

          <div data-scroll-reveal className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Lista interativa dos 6 módulos (todos sempre visíveis e acessíveis) */}
            <div
              role="tablist"
              aria-label="Explorar os seis módulos do VERTEX"
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1"
            >
              {MODULES.map((mod) => {
                const Icon = mod.icon;
                const selected = mod.key === activeModuleKey;
                return (
                  <button
                    key={mod.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveModuleKey(mod.key)}
                    className={`group relative flex items-start gap-3.5 rounded-[var(--radius-panel)] border p-4 text-left transition-all duration-[var(--duration-quick)] ${
                      selected
                        ? "border-action/45 bg-surface shadow-[var(--shadow-card)]"
                        : "border-border-subtle bg-surface/55 hover:border-border-control/55 hover:bg-surface"
                    }`}
                  >
                    {selected ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-3 bottom-3 left-0 w-[3px] rounded-r-full bg-action"
                      />
                    ) : null}
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] border transition-colors ${
                        selected
                          ? "border-action/30 bg-action/10 text-action"
                          : "border-border-subtle bg-surface-muted/70 text-fg-muted group-hover:text-fg"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-fg">{mod.name}</span>
                        <span className="font-mono text-[10.5px] text-fg-muted">{mod.tag}</span>
                      </span>
                      <span className="block text-xs leading-relaxed text-fg-secondary">
                        {mod.summary}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Palco de demonstração interativa sincronizado */}
            <div className="lg:col-span-7">
              <div className="vertex-card flex h-full flex-col justify-between rounded-[var(--radius-dialog)] p-6 sm:p-8">
                <div className="mb-6 space-y-2 border-b border-border-subtle pb-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-action">
                      Módulo em foco
                    </span>
                    <Badge tone="neutral">Demonstração interativa</Badge>
                  </div>
                  <h3 className="text-2xl font-semibold tracking-[-0.02em] text-fg">
                    {activeModule.tag}
                  </h3>
                  <p className="text-sm leading-relaxed text-fg-secondary">
                    {activeModule.capability}
                  </p>
                </div>

                <div className="flex-1">
                  <InteractiveModuleDemo activeKey={activeModuleKey} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ACT IV — ARCHITECTURAL CLOSING CTA */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-80"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, rgba(199,195,247,0.7) 35%, rgba(142,183,255,0.8) 65%, transparent 100%)",
          }}
        />
        <div
          data-scroll-reveal
          className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-8 px-4 py-16 sm:px-6 lg:flex-row lg:items-center lg:px-10 lg:py-20"
        >
          <div className="max-w-xl space-y-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-fg-muted">
              Pronto para começar
            </p>
            <h2 className="text-2xl font-semibold tracking-[-0.025em] text-fg sm:text-3xl">
              Concentre sua pesquisa e escrita em um único espaço preciso.
            </h2>
            <p className="text-sm leading-relaxed text-fg-secondary">
              Crie sua conta gratuita, organize seu primeiro workspace e comece a conectar fontes
              reais com rigor editorial.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" size="lg" asChild className="px-6">
              <Link href="/criar-conta">
                Criar conta gratuita
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button variant="secondary" size="lg" asChild>
              <Link href="/entrar">Entrar</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
