import { afterEach, describe, expect, it } from "vitest";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { AppError, createRequestId, toErrorResponse } from "@/server/security/errors";
import {
  hasVercelBlobOidcStore,
  hasVercelBlobReadWriteToken,
  isPrivateFileUploadAvailable,
  isVercelBlobConfigured,
} from "@/server/storage/private-blob";
import {
  createWorkspaceSchema,
  slugifyWorkspaceName,
  updateWorkspaceSchema,
} from "@/modules/workspaces/domain/types";

describe("Security Guards & Domain Validation", () => {
  it("permite mutações com mesmo Origin e bloqueia Origin cross-site", () => {
    const validReq = new Request("http://localhost:3000/api/workspaces", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
      },
    });
    expect(() => assertSameOrigin(validReq)).not.toThrow();

    const evilReq = new Request("http://localhost:3000/api/workspaces", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://attacker.example",
      },
    });
    expect(() => assertSameOrigin(evilReq)).toThrow(AppError);

    // Bloqueia downgrade HTTP quando o proxy anuncia HTTPS (L-03)
    const downgradeReq = new Request("https://vertex.example.com/api/workspaces", {
      method: "POST",
      headers: {
        "x-forwarded-host": "vertex.example.com",
        "x-forwarded-proto": "https",
        origin: "http://vertex.example.com",
      },
    });
    expect(() => assertSameOrigin(downgradeReq)).toThrow(AppError);
  });

  it("permite métodos seguros GET mesmo sem cabeçalho Origin", () => {
    const getReq = new Request("http://localhost:3000/api/workspaces", { method: "GET" });
    expect(() => assertSameOrigin(getReq)).not.toThrow();
  });

  it("nunca vaza stack trace ou detalhes internos em respostas de erro 500", async () => {
    const reqId = createRequestId();
    const res = toErrorResponse(new Error("SENSITIVE_DB_PASSWORD_LEAK"), reqId);
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: { message: string; requestId: string } };
    expect(body.error.requestId).toBe(reqId);
    expect(body.error.message).not.toContain("SENSITIVE_DB_PASSWORD_LEAK");
  });

  it("normaliza slugs em português e valida payloads de workspace", () => {
    expect(slugifyWorkspaceName("Pesquisa de Revisão Bibliográfica!")).toBe(
      "pesquisa-de-revisao-bibliografica",
    );
    expect(slugifyWorkspaceName("   ")).toBe("workspace");

    expect(() => createWorkspaceSchema.parse({ name: "A" })).toThrow();
    expect(createWorkspaceSchema.parse({ name: "  Estudos IA  " })).toEqual({
      name: "Estudos IA",
      description: null,
    });
    expect(() => updateWorkspaceSchema.parse({})).toThrow();
  });

  describe("Private Blob Storage availability guards", () => {
    const originalEnv = {
      NODE_ENV: process.env.NODE_ENV,
      VERCEL: process.env.VERCEL,
      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
      BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN,
      BLOB_STORE_ID: process.env.BLOB_STORE_ID,
      VERCEL_OIDC_TOKEN: process.env.VERCEL_OIDC_TOKEN,
    };

    afterEach(() => {
      const env = process.env as Record<string, string | undefined>;
      for (const [k, v] of Object.entries(originalEnv)) {
        if (v === undefined) delete env[k];
        else env[k] = v;
      }
    });

    it("bloqueia upload local na Vercel sem Blob, aceita OIDC BLOB_STORE_ID ou BLOB_READ_WRITE_TOKEN e libera localhost em next start", () => {
      const env = process.env as Record<string, string | undefined>;

      // 1. Vercel sem nenhuma credencial Blob -> indisponível
      env.NODE_ENV = "production";
      env.VERCEL = "1";
      env.BETTER_AUTH_URL = "https://vertex.example.com";
      delete env.BLOB_READ_WRITE_TOKEN;
      delete env.BLOB_STORE_ID;
      delete env.VERCEL_OIDC_TOKEN;
      expect(isVercelBlobConfigured()).toBe(false);
      expect(isPrivateFileUploadAvailable()).toBe(false);

      // 2. Vercel com OIDC BLOB_STORE_ID (store conectado sem token estático) -> disponível
      env.BLOB_STORE_ID = "store_abc123";
      expect(hasVercelBlobReadWriteToken()).toBe(false);
      expect(hasVercelBlobOidcStore()).toBe(true);
      expect(isVercelBlobConfigured()).toBe(true);
      expect(isPrivateFileUploadAvailable()).toBe(true);

      // 3. Vercel com BLOB_READ_WRITE_TOKEN -> disponível para client upload direto
      delete env.BLOB_STORE_ID;
      env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test_token";
      expect(hasVercelBlobReadWriteToken()).toBe(true);
      expect(isVercelBlobConfigured()).toBe(true);
      expect(isPrivateFileUploadAvailable()).toBe(true);

      // 4. Local next start (NODE_ENV=production em localhost fora da Vercel) -> disponível via .local-blobs
      delete env.BLOB_READ_WRITE_TOKEN;
      delete env.VERCEL;
      env.BETTER_AUTH_URL = "http://localhost:3000";
      expect(isVercelBlobConfigured()).toBe(false);
      expect(isPrivateFileUploadAvailable()).toBe(true);
    });
  });
});
