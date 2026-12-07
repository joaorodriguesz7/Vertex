import { drizzle as drizzleNodePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { Pool } from "pg";
import { formatUserSafeMessage } from "@/server/security/diagnostics";
import * as schema from "./schema";

export type VertexDatabase = NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema>;

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      formatUserSafeMessage(
        "Serviço de dados temporariamente indisponível.",
        "configure DATABASE_URL com PostgreSQL real (ex.: Neon Free) em .env.local",
      ),
    );
    this.name = "DatabaseNotConfiguredError";
  }
}

let cachedDb: VertexDatabase | null = null;
let cachedPool: Pool | null = null;
let cachedConnectionString: string | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

function isNeonUrl(url: string): boolean {
  return url.includes("neon.tech") || url.includes("neon.build");
}

function normalizeConnectionString(rawUrl: string): string {
  if (!isNeonUrl(rawUrl)) {
    return rawUrl;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.searchParams.get("sslmode") === "require") {
      parsed.searchParams.set("sslmode", "verify-full");
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function getDb(): VertexDatabase {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new DatabaseNotConfiguredError();
  }

  const normalizedUrl = normalizeConnectionString(databaseUrl);
  if (cachedDb && cachedConnectionString === normalizedUrl) {
    return cachedDb;
  }

  if (cachedPool) {
    void cachedPool.end().catch(() => {});
    cachedPool = null;
  }

  // Usa pg.Pool via TLS para Neon e Postgres padrão: suporta transações interativas
  // (db.transaction), FOR UPDATE SKIP LOCKED, pgvector e Better Auth sem limitações do neon-http.
  const maxConnectionsRaw = Number.parseInt(process.env.VERTEX_DB_POOL_MAX ?? "8", 10);
  const maxConnections =
    Number.isFinite(maxConnectionsRaw) && maxConnectionsRaw >= 1 && maxConnectionsRaw <= 20
      ? maxConnectionsRaw
      : 8;

  const isVercelRuntime = process.env.VERCEL === "1" || process.env.VERCEL === "true";

  cachedPool = new Pool({
    connectionString: normalizedUrl,
    ssl: isNeonUrl(normalizedUrl) ? { rejectUnauthorized: true } : undefined,
    max: maxConnections,
    idleTimeoutMillis: isVercelRuntime ? 15_000 : 30_000,
    connectionTimeoutMillis: 15_000,
    statement_timeout: 25_000,
    keepAlive: !isVercelRuntime,
    keepAliveInitialDelayMillis: 10_000,
  });
  cachedPool.on("error", () => {
    // Evita uncaughtException se o Neon reciclar conexão ociosa sob keepAlive; o Pool reconecta na próxima query
  });
  cachedConnectionString = normalizedUrl;
  cachedDb = drizzleNodePg(cachedPool, { schema });
  return cachedDb;
}

export async function checkDatabaseConnectivity(): Promise<boolean> {
  if (!isDatabaseConfigured()) {
    return false;
  }
  try {
    getDb();
    if (!cachedPool) return false;
    await cachedPool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

export async function closeDb(): Promise<void> {
  if (cachedPool) {
    await cachedPool.end();
    cachedPool = null;
  }
  cachedConnectionString = null;
  cachedDb = null;
}

export { schema };
