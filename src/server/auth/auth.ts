import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb, isDatabaseConfigured, schema } from "@/server/db/client";
import { AppError } from "@/server/security/errors";

export function isAuthConfigured(): boolean {
  return (
    isDatabaseConfigured() &&
    Boolean(process.env.BETTER_AUTH_SECRET && process.env.BETTER_AUTH_SECRET.trim().length >= 32)
  );
}

type BetterAuthInstance = ReturnType<typeof createAuthInstance>;

function createAuthInstance() {
  const db = getDb();
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  const baseURL = process.env.BETTER_AUTH_URL?.trim() || "http://localhost:3000";

  if (!secret || secret.length < 32) {
    throw new AppError(
      503,
      "SERVICE_UNAVAILABLE",
      "BETTER_AUTH_SECRET ausente ou menor que 32 caracteres.",
    );
  }

  return betterAuth({
    appName: "VERTEX",
    baseURL,
    secret,
    database: drizzleAdapter(db, {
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
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 dias
      updateAge: 60 * 60 * 24, // renova a cada 24h
    },
    advanced: {
      useSecureCookies: process.env.NODE_ENV === "production",
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      },
    },
    plugins: [nextCookies()],
  });
}

let cachedAuth: BetterAuthInstance | null = null;

export function getAuth(): BetterAuthInstance {
  if (cachedAuth) {
    return cachedAuth;
  }
  cachedAuth = createAuthInstance();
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
}

export async function requireSession(requestHeaders: Headers): Promise<AuthenticatedUser> {
  if (!isAuthConfigured()) {
    throw new AppError(
      503,
      "SERVICE_UNAVAILABLE",
      "Autenticação e banco de dados não configurados neste ambiente.",
    );
  }

  const sessionUser = await getOptionalSession(requestHeaders);
  if (!sessionUser) {
    throw new AppError(401, "UNAUTHORIZED", "Sessão expirada ou ausente. Faça login para continuar.");
  }

  return sessionUser;
}
