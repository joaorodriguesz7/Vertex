import { drizzle as drizzleNodePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { Pool } from "pg";
import * as schema from "./schema";

export type VertexDatabase = NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema>;

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      "DATABASE_URL não configurada. Configure um banco PostgreSQL real (ex.: Neon Free) em .env.local.",
    );
    this.name = "DatabaseNotConfiguredError";
  }
}

let cachedDb: VertexDatabase | null = null;
let cachedPool: Pool | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

function isNeonUrl(url: string): boolean {
  return url.includes("neon.tech") || url.includes("neon.build");
}

export function getDb(): VertexDatabase {
  if (cachedDb) {
    return cachedDb;
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new DatabaseNotConfiguredError();
  }

  // Usa pg.Pool via TLS para Neon e Postgres padrão: suporta transações interativas
  // (db.transaction), FOR UPDATE SKIP LOCKED, pgvector e Better Auth sem limitações do neon-http.
  cachedPool = new Pool({
    connectionString: databaseUrl,
    ssl: isNeonUrl(databaseUrl) ? { rejectUnauthorized: true } : undefined,
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000,
  });
  cachedDb = drizzleNodePg(cachedPool, { schema });
  return cachedDb;
}

export async function closeDb(): Promise<void> {
  if (cachedPool) {
    await cachedPool.end();
    cachedPool = null;
  }
  cachedDb = null;
}

export { schema };
