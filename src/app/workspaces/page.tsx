import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isAuthConfigured } from "@/server/auth/auth";
import { getCachedSession } from "@/server/auth/request-context";
import { getDb } from "@/server/db/client";
import { isDevDiagnosticsEnabled } from "@/server/security/diagnostics";
import { DrizzleWorkspaceRepository } from "@/modules/workspaces/infrastructure/drizzle-workspace-repository";
import { listUserWorkspacesUseCase } from "@/modules/workspaces/application/use-cases";
import { WorkspacesView } from "@/modules/workspaces/ui/workspaces-view";
import { VertexWordmark } from "@/design-system/primitives/wordmark";
import { ErrorBanner } from "@/design-system/primitives/states";
import { Button } from "@/design-system/primitives/button";

export const metadata: Metadata = { title: "Workspaces" };
export const dynamic = "force-dynamic";

export default async function WorkspacesPage() {
  if (!isAuthConfigured()) {
    const showDevDiagnostics = isDevDiagnosticsEnabled();
    return (
      <div className="min-h-dvh bg-bg text-fg">
        <header className="flex h-16 items-center justify-between border-b border-border-subtle px-4 sm:px-6">
          <Link href="/">
            <VertexWordmark />
          </Link>
        </header>
        <main className="mx-auto max-w-2xl space-y-4 px-4 py-12">
          <h1 className="text-xl font-semibold text-fg">Workspaces temporariamente indisponíveis</h1>
          <ErrorBanner
            title={
              showDevDiagnostics
                ? "Diagnóstico de desenvolvimento: banco e autenticação pendentes"
                : "Serviço temporariamente indisponível"
            }
            message={
              showDevDiagnostics
                ? "Configure DATABASE_URL e BETTER_AUTH_SECRET em .env.local e execute pnpm db:migrate para usar persistência e autenticação reais."
                : "Não foi possível acessar seus workspaces neste momento. Tente novamente em instantes."
            }
          />
          <Button variant="secondary" asChild>
            <Link href="/">Voltar para a página inicial</Link>
          </Button>
        </main>
      </div>
    );
  }

  const user = await getCachedSession();
  if (!user) {
    redirect("/entrar");
  }

  const repo = new DrizzleWorkspaceRepository(getDb());
  const initialWorkspaces = await listUserWorkspacesUseCase(repo, { userId: user.id });

  return (
    <WorkspacesView
      userId={user.id}
      userName={user.name}
      initialWorkspaces={initialWorkspaces}
    />
  );
}
