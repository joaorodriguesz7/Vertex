import Link from "next/link";
import { VertexWordmark } from "@/design-system/primitives/wordmark";
import { Button } from "@/design-system/primitives/button";
import { ThemeToggle } from "@/design-system/patterns/theme-toggle";
import { LandingStorytelling } from "@/components/landing/landing-storytelling";
import { VERTEX_BRAND } from "@/design-system/tokens";

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-bg text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-action focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-action-fg focus:shadow-[var(--shadow-panel)]"
      >
        Pular para o conteúdo principal
      </a>

      {/* Header editorial translúcido */}
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-bg/84 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-4 sm:px-6 lg:px-10">
          <Link href="/" className="flex min-w-0 items-center gap-3">
            <VertexWordmark />
            <span className="hidden border-l border-border-subtle pl-3 font-mono text-[11px] text-fg-muted md:inline">
              {VERTEX_BRAND.slogan}
            </span>
          </Link>

          <nav aria-label="Acesso principal" className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle compact />
            <Button variant="ghost" size="sm" asChild className="px-2.5 sm:px-3">
              <Link href="/entrar">Entrar</Link>
            </Button>
            <Button variant="primary" size="sm" asChild className="px-3.5">
              <Link href="/criar-conta">Começar</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <LandingStorytelling />
      </main>

      <footer className="border-t border-border-subtle bg-surface/50">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-3 px-4 py-8 text-xs text-fg-muted sm:flex-row sm:items-center sm:px-6 lg:px-10">
          <VertexWordmark compact showSlogan />
          <p className="font-mono text-[11px] text-fg-muted">
            Editorial Precision · Workspace pessoal de pesquisa e produção intelectual
          </p>
        </div>
      </footer>
    </div>
  );
}
