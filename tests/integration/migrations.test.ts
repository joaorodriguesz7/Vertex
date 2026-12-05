import path from "node:path";
import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import * as schema from "@/server/db/schema";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "db/migrations");

describe("PostgreSQL Migrations — Empty DB & Idempotent Upgrade", () => {
  it("aplica migrations SQL em banco PostgreSQL vazio e aceita re-execução idempotente", async () => {
    const client = new PGlite();
    try {
      const db = drizzle({ client, schema });

      // 1. Banco vazio -> aplica todas as migrations
      await migrate(db, { migrationsFolder: MIGRATIONS_DIR });

      // 2. Re-execução (upgrade/idempotência) -> não deve falhar
      await migrate(db, { migrationsFolder: MIGRATIONS_DIR });

      // 3. Verifica tabelas essenciais criadas no schema public
      const result = await db.execute<{ tablename: string }>(sql`
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
        ORDER BY tablename
      `);

      const tables = result.rows.map((r) => r.tablename);
      expect(tables).toEqual(
        expect.arrayContaining([
          "account",
          "audit_logs",
          "session",
          "user",
          "verification",
          "workspace_members",
          "workspaces",
        ]),
      );
    } finally {
      await client.close();
    }
  });
});
