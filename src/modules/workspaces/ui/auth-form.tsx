"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight } from "lucide-react";
import { signIn, signUp } from "@/lib/auth-client";
import { Button } from "@/design-system/primitives/button";
import { Input } from "@/design-system/primitives/input";
import { VertexWordmark } from "@/design-system/primitives/wordmark";
import { ErrorBanner } from "@/design-system/primitives/states";
import { ThemeToggle } from "@/design-system/patterns/theme-toggle";

interface AuthFormProps {
  mode: "sign-in" | "sign-up";
  authConfigured: boolean;
}

export function AuthForm({ mode, authConfigured }: AuthFormProps) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const isSignUp = mode === "sign-up";

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!authConfigured) {
      setErrorMessage(
        "Autenticação indisponível neste ambiente: configure DATABASE_URL e BETTER_AUTH_SECRET em .env.local.",
      );
      return;
    }

    if (password.length < 8) {
      setErrorMessage("A senha deve ter pelo menos 8 caracteres.");
      return;
    }

    setSubmitting(true);
    try {
      if (isSignUp) {
        const result = await signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
        });
        if (result.error) {
          setErrorMessage(result.error.message ?? "Não foi possível criar sua conta.");
          return;
        }
      } else {
        const result = await signIn.email({
          email: email.trim(),
          password,
        });
        if (result.error) {
          setErrorMessage(result.error.message ?? "Credenciais inválidas.");
          return;
        }
      }

      router.push("/workspaces");
      router.refresh();
    } catch {
      setErrorMessage("Falha de comunicação com o servidor de autenticação.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      <header className="flex h-16 items-center justify-between border-b border-border-subtle px-4 sm:px-6">
        <Link href="/">
          <VertexWordmark />
        </Link>
        <ThemeToggle compact />
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
        <div className="space-y-6 rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-6 shadow-[var(--shadow-subtle)] sm:p-8">
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-fg">
              {isSignUp ? "Criar conta no VERTEX" : "Entrar no VERTEX"}
            </h1>
            <p className="text-sm text-fg-secondary">
              {isSignUp
                ? "Comece seu espaço privado de pesquisa e produção intelectual."
                : "Acesse seus workspaces e retome sua pesquisa de onde parou."}
            </p>
          </div>

          {!authConfigured ? (
            <ErrorBanner
              title="Ambiente ainda sem banco de dados configurado"
              message="Defina DATABASE_URL e BETTER_AUTH_SECRET em .env.local e execute pnpm db:migrate para habilitar cadastro e login reais."
            />
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-danger/40 bg-surface-muted p-3 text-xs text-fg"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {isSignUp ? (
              <div className="space-y-1.5">
                <label htmlFor="auth-name" className="block text-sm font-medium text-fg">
                  Nome
                </label>
                <Input
                  id="auth-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome"
                  disabled={submitting}
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-sm font-medium text-fg">
                E-mail
              </label>
              <Input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                disabled={submitting}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block text-sm font-medium text-fg">
                Senha
              </label>
              <Input
                id="auth-password"
                name="password"
                type="password"
                autoComplete={isSignUp ? "new-password" : "current-password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignUp ? "Mínimo de 8 caracteres" : "Sua senha"}
                disabled={submitting}
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={submitting || !authConfigured}
              className="w-full"
            >
              {submitting
                ? isSignUp
                  ? "Criando conta..."
                  : "Entrando..."
                : isSignUp
                  ? "Criar conta"
                  : "Entrar"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>

          <p className="text-center text-sm text-fg-secondary">
            {isSignUp ? (
              <>
                Já possui conta?{" "}
                <Link href="/entrar" className="font-medium text-action hover:underline">
                  Entrar
                </Link>
              </>
            ) : (
              <>
                Ainda não possui conta?{" "}
                <Link href="/criar-conta" className="font-medium text-action hover:underline">
                  Criar conta
                </Link>
              </>
            )}
          </p>
        </div>
      </main>
    </div>
  );
}
