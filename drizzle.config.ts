import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "drizzle-kit";

const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (!process.env.DATABASE_URL && fs.existsSync(envLocalPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envLocalPath);
}

export default defineConfig({
  out: "./db/migrations",
  schema: "./src/server/db/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://localhost:5432/vertex_dev",
  },
  strict: true,
  verbose: true,
});
