import path from "node:path";
import { migrate as migrateNodePg } from "drizzle-orm/node-postgres/migrator";
import { migrate as migrateNeon } from "drizzle-orm/neon-http/migrator";
import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

async function runMigrations() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error("[vertex:migrate] DATABASE_URL não está definida.");
    process.exit(1);
  }

  const migrationsFolder = path.resolve(process.cwd(), "db/migrations");

  if (databaseUrl.includes("neon.tech") || databaseUrl.includes("neon.build")) {
    const db = drizzleNeon({ client: neon(databaseUrl), schema });
    await migrateNeon(db, { migrationsFolder });
    console.log("[vertex:migrate] Migrations aplicadas com sucesso (Neon).");
    return;
  }

  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const db = drizzleNodePg(pool, { schema });
    await migrateNodePg(db, { migrationsFolder });
    console.log("[vertex:migrate] Migrations aplicadas com sucesso (PostgreSQL).");
  } finally {
    await pool.end();
  }
}

runMigrations().catch((err: unknown) => {
  console.error("[vertex:migrate] Falha ao aplicar migrations:", err instanceof Error ? err.message : "erro desconhecido");
  process.exit(1);
});
