"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, Home, RefreshCw } from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { VertexWordmark } from "@/design-system/primitives/wordmark";

export default function GlobalErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      <header className="flex h-16 items-center border-b border-border-subtle px-4 sm:px-6">
        <Link href="/">
          <VertexWordmark />
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-12">
        <div
          role="alert"
          className="space-y-4 rounded-[var(--radius-panel)] border border-danger/35 bg-surface p-6 shadow-[var(--shadow-subtle)]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="text-lg font-semibold text-fg">
                Não foi possível concluir esta ação
              </h1>
              <p className="text-sm leading-relaxed text-fg-secondary">
                Ocorreu uma falha inesperada ao renderizar esta tela. Seus dados salvos no servidor
                permanecem preservados.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="primary" size="sm" onClick={reset}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Tentar novamente
            </Button>
            <Button variant="secondary" size="sm" asChild>
              <Link href="/">
                <Home className="h-3.5 w-3.5" aria-hidden="true" />
                Página inicial
              </Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
