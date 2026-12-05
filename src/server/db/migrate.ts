import fs from "node:fs";
import path from "node:path";
import { migrate as migrateNodePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

function loadLocalEnvIfNeeded(): void {
  if (process.env.DATABASE_URL?.trim()) return;
  const envLocalPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envLocalPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envLocalPath);
  }
}

async function runMigrations() {
  loadLocalEnvIfNeeded();

  // Prefere conexão direta (unpooled) para DDL/migrations no Neon quando disponível
  const rawDatabaseUrl =
    process.env.DATABASE_URL_UNPOOLED?.trim() || process.env.DATABASE_URL?.trim();
  if (!rawDatabaseUrl) {
    console.error("[vertex:migrate] DATABASE_URL não está definida (verifique .env.local).");
    process.exit(1);
  }

  const migrationsFolder = path.resolve(process.cwd(), "db/migrations");
  const isNeon = rawDatabaseUrl.includes("neon.tech") || rawDatabaseUrl.includes("neon.build");
  let databaseUrl = rawDatabaseUrl;
  if (isNeon) {
    try {
      const parsed = new URL(rawDatabaseUrl);
      if (parsed.searchParams.get("sslmode") === "require") {
        parsed.searchParams.set("sslmode", "verify-full");
      }
      databaseUrl = parsed.toString();
    } catch {
      // mantém original
    }
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: isNeon ? { rejectUnauthorized: true } : undefined,
    max: 1,
    connectionTimeoutMillis: 20000,
  });

  try {
    const db = drizzleNodePg(pool, { schema });
    await migrateNodePg(db, { migrationsFolder });
    console.log(
      `[vertex:migrate] Migrations aplicadas com sucesso (${isNeon ? "Neon PostgreSQL" : "PostgreSQL"}).`,
    );
  } finally {
    await pool.end();
  }
}

runMigrations().catch((err: unknown) => {
  console.error(
    "[vertex:migrate] Falha ao aplicar migrations:",
    err instanceof Error ? err.message : "erro desconhecido",
  );
  process.exit(1);
});
