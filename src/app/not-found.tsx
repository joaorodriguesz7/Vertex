import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { VertexWordmark } from "@/design-system/primitives/wordmark";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      <header className="flex h-16 items-center border-b border-border-subtle px-4 sm:px-6">
        <Link href="/">
          <VertexWordmark />
        </Link>
      </header>
      <main className="mx-auto flex max-w-md flex-1 flex-col justify-center gap-4 px-4 py-16">
        <p className="font-mono text-xs text-fg-muted">404</p>
        <h1 className="text-2xl font-semibold tracking-tight text-fg">Recurso não encontrado</h1>
        <p className="text-sm leading-relaxed text-fg-secondary">
          O endereço solicitado não existe ou você não possui permissão para acessar este workspace.
        </p>
        <div className="pt-2">
          <Button variant="secondary" asChild>
            <Link href="/workspaces">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Voltar para workspaces
            </Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
