import { describe, expect, it } from "vitest";
import { assertSameOrigin } from "@/server/security/origin-guard";
import { AppError, createRequestId, toErrorResponse } from "@/server/security/errors";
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
});
