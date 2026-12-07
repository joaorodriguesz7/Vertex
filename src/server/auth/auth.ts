import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb, isDatabaseConfigured, schema, type VertexDatabase } from "@/server/db/client";
import {
  formatUserSafeMessage,
  isLocalTestModeAllowed,
} from "@/server/security/diagnostics";
import { AppError } from "@/server/security/errors";

export function isAuthConfigured(): boolean {
  return (
    isDatabaseConfigured() &&
    Boolean(process.env.BETTER_AUTH_SECRET && process.env.BETTER_AUTH_SECRET.trim().length >= 32)
  );
}

export function resolveAuthBaseUrl(): string {
  const explicit = process.env.BETTER_AUTH_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, "");
  }
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return vercelProd.startsWith("http") ? vercelProd.replace(/\/+$/, "") : `https://${vercelProd}`;
  }
  const vercelPreview = process.env.VERCEL_URL?.trim();
  if (vercelPreview) {
    return vercelPreview.startsWith("http")
      ? vercelPreview.replace(/\/+$/, "")
      : `https://${vercelPreview}`;
  }
  return "http://localhost:3000";
}

function buildTrustedOrigins(baseURL: string): string[] {
  const origins = new Set<string>();
  const candidates = [
    baseURL,
    process.env.BETTER_AUTH_URL?.trim(),
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim().replace(/^https?:\/\//, "")}`
      : undefined,
    process.env.VERCEL_URL?.trim()
      ? `https://${process.env.VERCEL_URL.trim().replace(/^https?:\/\//, "")}`
      : undefined,
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      origins.add(new URL(candidate).origin);
    } catch {
      // ignora URL malformada
    }
  }

  // Permite alternância localhost <-> 127.0.0.1 apenas quando a baseURL configurada é local
  try {
    const parsed = new URL(baseURL);
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
      const portSegment = parsed.port ? `:${parsed.port}` : "";
      origins.add(`${parsed.protocol}//localhost${portSegment}`);
      origins.add(`${parsed.protocol}//127.0.0.1${portSegment}`);
    }
  } catch {
    // ignora
  }

  return Array.from(origins);
}

function shouldUseSecureCookies(baseURL: string): boolean {
  // Piso de segurança inegociável na Vercel: cookies sempre Secure
  if (process.env.VERCEL === "1" || process.env.VERCEL === "true") {
    return true;
  }
  try {
    const parsed = new URL(baseURL);
    if (parsed.protocol === "https:") {
      return true;
    }
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
      return false;
    }
  } catch {
    // fallback seguro abaixo
  }
  return process.env.NODE_ENV === "production";
}

export function createAuthForDatabase(options: {
  db: VertexDatabase;
  secret: string;
  baseURL?: string;
  enableNextCookiesPlugin?: boolean;
}) {
  const baseURL = (options.baseURL ?? resolveAuthBaseUrl()).replace(/\/+$/, "");
  const useSecureCookies = shouldUseSecureCookies(baseURL);

  return betterAuth({
    appName: "VERTEX",
    baseURL,
    trustedOrigins: buildTrustedOrigins(baseURL),
    secret: options.secret,
    database: drizzleAdapter(options.db, {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: process.env.VERTEX_SIGNUP_ENABLED === "false",
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 dias
      updateAge: 60 * 60 * 24, // renova a cada 24h
    },
    ...(process.env.VERTEX_E2E_RELAX_RATE_LIMIT === "1" && isLocalTestModeAllowed()
      ? {
          rateLimit: {
            enabled: false,
          },
        }
      : {}),
    advanced: {
      useSecureCookies,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: useSecureCookies,
      },
    },
    plugins: options.enableNextCookiesPlugin === false ? [] : [nextCookies()],
  });
}

type BetterAuthInstance = ReturnType<typeof createAuthForDatabase>;

function createAuthInstance(): BetterAuthInstance {
  const db = getDb();
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  const baseURL = resolveAuthBaseUrl();

  if (!secret || secret.length < 32) {
    throw new AppError(
      503,
      "SERVICE_UNAVAILABLE",
      formatUserSafeMessage(
        "Serviço de autenticação temporariamente indisponível.",
        "BETTER_AUTH_SECRET ausente ou menor que 32 caracteres",
      ),
    );
  }

  return createAuthForDatabase({ db, secret, baseURL });
}

let cachedAuth: BetterAuthInstance | null = null;
let cachedAuthKey: string | null = null;

export function getAuth(): BetterAuthInstance {
  const currentKey = `${process.env.DATABASE_URL ?? ""}|${resolveAuthBaseUrl()}`;
  if (cachedAuth && cachedAuthKey === currentKey) {
    return cachedAuth;
  }
  cachedAuth = createAuthInstance();
  cachedAuthKey = currentKey;
  return cachedAuth;
}

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
}

export async function getOptionalSession(requestHeaders: Headers): Promise<AuthenticatedUser | null> {
  if (!isAuthConfigured()) {
    return null;
  }

  try {
    const auth = getAuth();
    const result = await auth.api.getSession({ headers: requestHeaders });
    if (!result?.user) {
      return null;
    }

    return {
      id: result.user.id,
      name: result.user.name,
      email: result.user.email,
    };
  } catch {
    return null;
  }
}

export async function requireSession(requestHeaders: Headers): Promise<AuthenticatedUser> {
  if (!isAuthConfigured()) {
    throw new AppError(
      503,
      "SERVICE_UNAVAILABLE",
      formatUserSafeMessage(
        "Serviço de autenticação temporariamente indisponível.",
        "configure DATABASE_URL e BETTER_AUTH_SECRET em .env.local",
      ),
    );
  }

  const sessionUser = await getOptionalSession(requestHeaders);
  if (!sessionUser) {
    throw new AppError(401, "UNAUTHORIZED", "Sessão expirada ou ausente. Faça login para continuar.");
  }

  return sessionUser;
}
