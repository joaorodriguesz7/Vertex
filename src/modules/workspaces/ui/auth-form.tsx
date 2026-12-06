"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Orbit,
  ShieldCheck,
  User,
} from "lucide-react";
import { signIn, signUp } from "@/lib/auth-client";
import { Button } from "@/design-system/primitives/button";
import { Input } from "@/design-system/primitives/input";
import { VertexWordmark } from "@/design-system/primitives/wordmark";
import { ErrorBanner } from "@/design-system/primitives/states";
import { ThemeToggle } from "@/design-system/patterns/theme-toggle";
import { EditorialReveal } from "@/design-system/patterns/motion";
import { VERTEX_BRAND } from "@/design-system/tokens";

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
  const [showPassword, setShowPassword] = React.useState(false);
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
    <div className="grid min-h-dvh grid-cols-1 bg-bg text-fg lg:grid-cols-12">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-action focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-action-fg focus:shadow-[var(--shadow-panel)]"
      >
        Pular para o conteúdo principal
      </a>

      {/* Painel Arquitetural Editorial (Desktop) */}
      <aside
        aria-label="Identidade VERTEX"
        className="vertex-midnight-grid relative hidden flex-col justify-between overflow-hidden border-r border-[#24344D] bg-[#0B1222] p-10 text-[#F5F5F7] lg:col-span-5 lg:flex xl:p-12"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-24 h-80 w-80 rounded-full opacity-25 blur-3xl"
          style={{ background: "var(--aurora-gradient)" }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <Link href="/">
            <VertexWordmark inverted />
          </Link>
          <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#8EA6C7]">
            Editorial Precision
          </span>
        </div>

        {/* Composição espacial geométrica autoral */}
        <div className="relative z-10 my-auto space-y-7 py-10">
          <div className="relative overflow-hidden rounded-[var(--radius-panel)] border border-[#243652] bg-[#0E182D]/90 p-5 shadow-[0_20px_48px_rgba(2,6,23,0.55),inset_0_1px_0_rgba(255,255,255,0.08)]">
            <svg
              viewBox="0 0 360 150"
              className="h-32 w-full"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="auth-apex-line" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#8EB7FF" stopOpacity="0.85" />
                  <stop offset="55%" stopColor="#C7C3F7" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#F3E4EC" stopOpacity="0.95" />
                </linearGradient>
              </defs>
              <ellipse
                cx="180"
                cy="84"
                rx="132"
                ry="38"
                fill="none"
                stroke="#4B6B9B"
                strokeOpacity="0.32"
                strokeWidth="1"
              />
              <path
                d="M118 128 L168 34 L178 38 L132 128 Z"
                fill="#1D2F4C"
                stroke="#8EB7FF"
                strokeOpacity="0.6"
                strokeWidth="1"
              />
              <path
                d="M242 128 L192 34 L182 38 L228 128 Z"
                fill="#1D2F4C"
                stroke="#C7C3F7"
                strokeOpacity="0.6"
                strokeWidth="1"
              />
              <polygon
                points="180,22 191,36 180,50 169,36"
                fill="#DCE8FF"
                fillOpacity="0.3"
                stroke="#F3E4EC"
                strokeWidth="1.2"
              />
              <path
                d="M58 76 Q116 48 180 36"
                stroke="url(#auth-apex-line)"
                strokeWidth="1.2"
                fill="none"
                opacity="0.7"
              />
              <path
                d="M302 76 Q244 48 180 36"
                stroke="url(#auth-apex-line)"
                strokeWidth="1.2"
                fill="none"
                opacity="0.7"
              />
              <circle cx="58" cy="76" r="5" fill="#8EB7FF" fillOpacity="0.85" />
              <circle cx="302" cy="76" r="5" fill="#80D6AA" fillOpacity="0.85" />
            </svg>
          </div>

          <div className="space-y-2.5">
            <h2 className="text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#F5F5F7]">
              {VERTEX_BRAND.slogan}
            </h2>
            <p className="max-w-sm text-sm leading-relaxed text-[#A8B9D3]">
              Seu ambiente privado para concentrar fontes, evidências verificáveis, conexões
              tridimensionais e produção editorial de longo fôlego.
            </p>
          </div>

          <ul className="space-y-3 border-t border-[#22324B] pt-6 text-xs text-[#C8D0DB]">
            <li className="flex items-center gap-3">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#80D6AA]" aria-hidden="true" />
              <span>Isolamento completo por workspace e dados privados por padrão</span>
            </li>
            <li className="flex items-center gap-3">
              <BookOpen className="h-4 w-4 shrink-0 text-[#8EB7FF]" aria-hidden="true" />
              <span>Citações ancoradas na página exata com rastreabilidade contínua</span>
            </li>
            <li className="flex items-center gap-3">
              <Orbit className="h-4 w-4 shrink-0 text-[#C7C3F7]" aria-hidden="true" />
              <span>Universo 3D WebGL2 integrado a notas, documentos e canvas</span>
            </li>
          </ul>
        </div>

        <p className="relative z-10 font-mono text-[11px] text-[#8EA6C7]">
          VERTEX · Pesquisa e produção intelectual
        </p>
      </aside>

      {/* Coluna do Formulário */}
      <div className="flex min-h-dvh flex-col lg:col-span-7">
        <header className="flex h-16 items-center justify-between border-b border-border-subtle px-4 sm:px-8 lg:border-b-0">
          <Link href="/" className="lg:hidden">
            <VertexWordmark />
          </Link>
          <div className="hidden lg:block">
            <Link
              href="/"
              className="font-mono text-xs text-fg-muted transition-colors hover:text-fg"
            >
              ← Voltar à página inicial
            </Link>
          </div>
          <ThemeToggle compact />
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-4 py-10 focus:outline-none sm:px-6"
        >
          <EditorialReveal>
            <div className="vertex-card relative overflow-hidden rounded-[var(--radius-dialog)] p-6 sm:p-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 top-0 h-px"
                style={{
                  background:
                    "linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--action) 45%, transparent) 50%, transparent 100%)",
                }}
              />

              <div className="space-y-6">
                <div className="space-y-1.5">
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-action">
                    {isSignUp ? "Nova conta" : "Acesso seguro"}
                  </p>
                  <h1 className="text-2xl font-semibold tracking-[-0.025em] text-fg">
                    {isSignUp ? "Criar conta no VERTEX" : "Entrar no VERTEX"}
                  </h1>
                  <p className="text-sm leading-relaxed text-fg-secondary">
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
                    className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-danger/35 bg-danger/[0.06] p-3 text-xs leading-relaxed text-fg"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                ) : null}

                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  {isSignUp ? (
                    <div className="space-y-1.5">
                      <label htmlFor="auth-name" className="block text-xs font-semibold text-fg">
                        Nome
                      </label>
                      <div className="relative">
                        <User
                          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted"
                          aria-hidden="true"
                        />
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
                          className="pl-9"
                        />
                      </div>
                    </div>
                  ) : null}

                  <div className="space-y-1.5">
                    <label htmlFor="auth-email" className="block text-xs font-semibold text-fg">
                      E-mail
                    </label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted"
                        aria-hidden="true"
                      />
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
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="auth-password" className="block text-xs font-semibold text-fg">
                      Senha
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted"
                        aria-hidden="true"
                      />
                      <Input
                        id="auth-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete={isSignUp ? "new-password" : "current-password"}
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={isSignUp ? "Mínimo de 8 caracteres" : "Sua senha"}
                        disabled={submitting}
                        className="pr-10 pl-9"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Ocultar caracteres" : "Exibir caracteres"}
                        aria-pressed={showPassword}
                        className="absolute top-1/2 right-2.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
                      >
                        {showPassword ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    loading={submitting}
                    disabled={!authConfigured}
                    className="mt-2 w-full"
                  >
                    {submitting
                      ? isSignUp
                        ? "Criando conta..."
                        : "Entrando..."
                      : isSignUp
                        ? "Criar conta"
                        : "Entrar"}
                    {!submitting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
                  </Button>
                </form>

                <p className="border-t border-border-subtle pt-5 text-center text-sm text-fg-secondary">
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
            </div>
          </EditorialReveal>
        </main>
      </div>
    </div>
  );
}
