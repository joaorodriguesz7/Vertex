"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, FolderKanban, RefreshCw } from "lucide-react";
import { Button } from "@/design-system/primitives/button";

export default function WorkspaceErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl py-10">
      <div
        role="alert"
        className="space-y-4 rounded-[var(--radius-panel)] border border-danger/35 bg-surface p-6 shadow-[var(--shadow-subtle)]"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-fg">
              Erro temporário ao carregar este módulo
            </h1>
            <p className="text-sm leading-relaxed text-fg-secondary">
              Tente recarregar o módulo. Caso esteja sem conexão, aguarde a rede retornar —
              rascunhos locais permanecem salvos no navegador.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size="sm" onClick={reset}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Tentar novamente
          </Button>
          <Button variant="secondary" size="sm" asChild>
            <Link href="/workspaces">
              <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
              Ir para Workspaces
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
