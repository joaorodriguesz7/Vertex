"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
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
  showDevDiagnostics?: boolean;
}

const BASIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function localizeAuthError(
  error: { code?: string; message?: string } | null | undefined,
  mode: "sign-in" | "sign-up",
): string {
  const code = (error?.code ?? "").toUpperCase();
  const rawMessage = (error?.message ?? "").toLowerCase();

  if (
    code.includes("USER_ALREADY_EXISTS") ||
    rawMessage.includes("already exists") ||
    rawMessage.includes("duplicate")
  ) {
    return "Já existe uma conta cadastrada com este e-mail. Tente entrar ou utilize outro endereço.";
  }

  if (
    code.includes("INVALID_EMAIL_OR_PASSWORD") ||
    code.includes("INVALID_CREDENTIALS") ||
    rawMessage.includes("invalid email or password") ||
    rawMessage.includes("invalid password")
  ) {
    return "E-mail ou senha incorretos. Verifique seus dados e tente novamente.";
  }

  if (code.includes("INVALID_EMAIL") || rawMessage.includes("invalid email")) {
    return "Informe um endereço de e-mail válido.";
  }

  if (code.includes("PASSWORD_TOO_SHORT") || rawMessage.includes("password is too short")) {
    return "A senha deve ter pelo menos 8 caracteres.";
  }

  if (code.includes("PASSWORD_TOO_LONG") || rawMessage.includes("password is too long")) {
    return "A senha excede o limite máximo de 128 caracteres.";
  }

  if (code.includes("TOO_MANY_REQUESTS") || rawMessage.includes("too many requests")) {
    return "Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.";
  }

  if (
    code.includes("SERVICE_UNAVAILABLE") ||
    rawMessage.includes("failed to initialize") ||
    rawMessage.includes("database")
  ) {
    return "Não foi possível conectar ao serviço de autenticação no momento. Tente novamente em instantes.";
  }

  return mode === "sign-up"
    ? "Não foi possível criar sua conta. Verifique os dados informados e tente novamente."
    : "Não foi possível entrar na sua conta. Verifique suas credenciais e tente novamente.";
}

export function AuthForm({
  mode,
  authConfigured,
  showDevDiagnostics = false,
}: AuthFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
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
        showDevDiagnostics
          ? "Autenticação indisponível neste ambiente de desenvolvimento: configure DATABASE_URL e BETTER_AUTH_SECRET em .env.local."
          : "O serviço de autenticação está temporariamente indisponível. Tente novamente em instantes.",
      );
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (isSignUp && trimmedName.length < 2) {
      setErrorMessage("Informe seu nome com pelo menos 2 caracteres.");
      return;
    }

    if (!BASIC_EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMessage("Informe um endereço de e-mail válido.");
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
          name: trimmedName,
          email: trimmedEmail,
          password,
        });
        if (result.error) {
          setErrorMessage(localizeAuthError(result.error, "sign-up"));
          return;
        }
      } else {
        const result = await signIn.email({
          email: trimmedEmail,
          password,
        });
        if (result.error) {
          setErrorMessage(localizeAuthError(result.error, "sign-in"));
          return;
        }
      }

      queryClient.clear();
      router.push("/workspaces");
      router.refresh();
    } catch {
      setErrorMessage("Falha de comunicação com o servidor de autenticação. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-action focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-action-fg focus:shadow-[var(--shadow-panel)]"
      >
        Pular para o conteúdo principal
      </a>
      <header className="flex h-16 items-center justify-between border-b border-border-subtle px-4 sm:px-6">
        <Link href="/">
          <VertexWordmark />
        </Link>
        <ThemeToggle compact />
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12 focus:outline-none"
      >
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
              title={
                showDevDiagnostics
                  ? "Ambiente de desenvolvimento sem banco configurado"
                  : "Autenticação temporariamente indisponível"
              }
              message={
                showDevDiagnostics
                  ? "Defina DATABASE_URL e BETTER_AUTH_SECRET em .env.local e execute pnpm db:migrate para habilitar cadastro e login reais."
                  : "Não foi possível acessar o serviço de contas neste momento. Tente novamente em instantes."
              }
            />
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              data-testid="auth-error-alert"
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
