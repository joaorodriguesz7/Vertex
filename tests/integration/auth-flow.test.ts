import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import * as schema from "@/server/db/schema";
import { createAuthForDatabase } from "@/server/auth/auth";
import { MemoryPrivateBlobStorage } from "@/server/storage/private-blob";
import { DrizzleWorkspaceRepository } from "@/modules/workspaces/infrastructure/drizzle-workspace-repository";
import {
  createWorkspaceUseCase,
  deleteWorkspaceUseCase,
  getWorkspaceUseCase,
  listUserWorkspacesUseCase,
} from "@/modules/workspaces/application/use-cases";
import {
  confirmUploadedFileSource,
  reserveFileSourceUpload,
  runAllSourceStepsUntilPause,
  runSourceProcessingStep,
} from "@/modules/sources/application/sources-service";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "db/migrations");
const TEST_SECRET = "vertex-test-secret-key-with-at-least-64-chars-1234567890abcdef";
const TEST_BASE_URL = "http://127.0.0.1:3100";

function extractCookieHeader(response: Response): string {
  const getSetCookie = (response.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  const rawCookies = typeof getSetCookie === "function"
    ? getSetCookie.call(response.headers)
    : response.headers.get("set-cookie")
      ? [response.headers.get("set-cookie")!]
      : [];

  return rawCookies
    .map((cookie) => cookie.split(";")[0]?.trim())
    .filter((pair): pair is string => Boolean(pair && !pair.endsWith("=")))
    .join("; ");
}

describe("Better Auth Real Integration (Sign-Up, Sign-In, Sessions, Sign-Out, Isolation & Workspace Cleanup)", () => {
  let client: PGlite;
  let db: PgliteDatabase<typeof schema>;
  let auth: ReturnType<typeof createAuthForDatabase>;

  beforeEach(async () => {
    client = new PGlite({ extensions: { vector } });
    db = drizzle({ client, schema });
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
    auth = createAuthForDatabase({
      db,
      secret: TEST_SECRET,
      baseURL: TEST_BASE_URL,
      enableNextCookiesPlugin: false,
    });
  });

  afterEach(async () => {
    await client.close();
  });

  async function authPost(endpoint: string, body: unknown, cookie?: string): Promise<Response> {
    const headers = new Headers({
      "content-type": "application/json",
      origin: TEST_BASE_URL,
    });
    if (cookie) headers.set("cookie", cookie);
    return auth.handler(
      new Request(`${TEST_BASE_URL}/api/auth${endpoint}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      }),
    );
  }

  async function authGet(endpoint: string, cookie?: string): Promise<Response> {
    const headers = new Headers();
    if (cookie) headers.set("cookie", cookie);
    return auth.handler(
      new Request(`${TEST_BASE_URL}/api/auth${endpoint}`, {
        method: "GET",
        headers,
      }),
    );
  }

  it("valida cadastro real, persistência de sessão, rejeição de e-mail duplicado, credenciais inválidas, login e logout", async () => {
    // 1. Cadastro real (usuário + conta com senha hasheada + sessão no PostgreSQL)
    const signUpRes = await authPost("/sign-up/email", {
      name: "Alice Pesquisadora",
      email: "alice.real@vertex.test",
      password: "SenhaForte!2026",
    });
    expect(signUpRes.status).toBe(200);
    const signUpCookie = extractCookieHeader(signUpRes);
    expect(signUpCookie).toContain("better-auth.session_token=");

    const users = await db.select().from(schema.user);
    expect(users).toHaveLength(1);
    expect(users[0]?.email).toBe("alice.real@vertex.test");

    const accounts = await db.select().from(schema.account);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]?.password).toBeTruthy();
    expect(accounts[0]?.password).not.toBe("SenhaForte!2026");

    // 2. Persistência da sessão via cookie HttpOnly
    const sessionRes = await authGet("/get-session", signUpCookie);
    expect(sessionRes.status).toBe(200);
    const sessionBody = (await sessionRes.json()) as {
      user?: { id: string; email: string; name: string };
      session?: { id: string };
    } | null;
    expect(sessionBody?.user?.email).toBe("alice.real@vertex.test");
    expect(sessionBody?.session?.id).toBeTruthy();

    // 3. Rejeição de e-mail duplicado
    const dupRes = await authPost("/sign-up/email", {
      name: "Alice Duplicada",
      email: "alice.real@vertex.test",
      password: "OutraSenha!2026",
    });
    expect(dupRes.status).toBeGreaterThanOrEqual(400);
    expect(dupRes.status).toBeLessThan(500);
    const usersAfterDup = await db.select().from(schema.user);
    expect(usersAfterDup).toHaveLength(1);

    // 4. Logout real revoga a sessão no PostgreSQL
    const signOutRes = await authPost("/sign-out", {}, signUpCookie);
    expect(signOutRes.status).toBe(200);

    const sessionAfterLogoutRes = await authGet("/get-session", signUpCookie);
    const sessionAfterLogout = await sessionAfterLogoutRes.json();
    expect(sessionAfterLogout).toBeNull();

    // 5. Credenciais inválidas (senha errada e e-mail inexistente) são rejeitadas sem sessão
    const wrongPassRes = await authPost("/sign-in/email", {
      email: "alice.real@vertex.test",
      password: "SenhaErrada!9999",
    });
    expect(wrongPassRes.status).toBe(401);
    expect(extractCookieHeader(wrongPassRes)).toBe("");

    const unknownUserRes = await authPost("/sign-in/email", {
      email: "inexistente@vertex.test",
      password: "SenhaForte!2026",
    });
    expect(unknownUserRes.status).toBe(401);

    // 6. Login real com credenciais válidas gera nova sessão persistente
    const signInRes = await authPost("/sign-in/email", {
      email: "alice.real@vertex.test",
      password: "SenhaForte!2026",
    });
    expect(signInRes.status).toBe(200);
    const signInCookie = extractCookieHeader(signInRes);
    expect(signInCookie).toContain("better-auth.session_token=");

    const restoredSessionRes = await authGet("/get-session", signInCookie);
    const restoredSession = (await restoredSessionRes.json()) as {
      user?: { email: string };
    } | null;
    expect(restoredSession?.user?.email).toBe("alice.real@vertex.test");
  });

  it("isola dados entre dois usuários cadastrados via Better Auth e limpa blobs/chunks/jobs/grafo ao excluir workspace", async () => {
    const signUpA = await authPost("/sign-up/email", {
      name: "Usuária A",
      email: "user.a@vertex.test",
      password: "SenhaForteA!2026",
    });
    const signUpB = await authPost("/sign-up/email", {
      name: "Usuário B",
      email: "user.b@vertex.test",
      password: "SenhaForteB!2026",
    });
    expect(signUpA.status).toBe(200);
    expect(signUpB.status).toBe(200);

    const userA = ((await signUpA.json()) as { user: { id: string } }).user;
    const userB = ((await signUpB.json()) as { user: { id: string } }).user;

    const storage = new MemoryPrivateBlobStorage();
    const repo = new DrizzleWorkspaceRepository(db, storage);

    const wsA = await createWorkspaceUseCase(repo, {
      userId: userA.id,
      input: { name: "Pesquisa Privada A" },
      requestId: "req-auth-iso-1",
    });

    // Usuário B não lista nem acessa workspace de A
    expect(await listUserWorkspacesUseCase(repo, { userId: userB.id })).toHaveLength(0);
    await expect(
      getWorkspaceUseCase(repo, {
        userId: userB.id,
        workspaceId: wsA.id,
        requestId: "req-auth-iso-2",
      }),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });

    // Importa arquivo de texto real no workspace A
    const txtBytes = new TextEncoder().encode(
      "Evidência real sobre arquitetura distribuída e isolamento multi-workspace no VERTEX.",
    );
    const reserved = await reserveFileSourceUpload(db, {
      workspaceId: wsA.id,
      userId: userA.id,
      input: {
        filename: "arquitetura.txt",
        mimeType: "text/plain",
        sizeBytes: txtBytes.byteLength,
      },
      requestId: "req-auth-iso-3",
    });
    await storage.putPrivate(reserved.blobKey, txtBytes, "text/plain");
    await confirmUploadedFileSource(db, storage, {
      workspaceId: wsA.id,
      sourceId: reserved.source.id,
      userId: userA.id,
      requestId: "req-auth-iso-4",
    });
    const processed = await runAllSourceStepsUntilPause(db, storage, null, {
      workspaceId: wsA.id,
      sourceId: reserved.source.id,
      requestId: "req-auth-iso-5",
    });
    expect(processed.status).toBe("ready");
    expect(await storage.headPrivate(reserved.blobKey)).not.toBeNull();

    // Excluir workspace limpa blob, chunks, rawText, conversas, jobs e knowledge_nodes (docs/SECURITY.md)
    const [conv] = await db
      .insert(schema.conversations)
      .values({
        workspaceId: wsA.id,
        userId: userA.id,
        title: "Conversa privada A",
        selectedSourceIds: [reserved.source.id],
      })
      .returning();
    await db.insert(schema.messages).values({
      workspaceId: wsA.id,
      conversationId: conv!.id,
      role: "user",
      content: "Pergunta confidencial",
      status: "completed",
      citations: [],
    });

    // sourceId inválido em runSourceProcessingStep deve retornar 400 (não 500 SQL)
    await expect(
      runSourceProcessingStep(db, storage, null, {
        workspaceId: wsA.id,
        sourceId: "nao-eh-uuid",
        requestId: "req-bad-source-id",
      }),
    ).rejects.toMatchObject({ status: 400, code: "BAD_REQUEST" });

    await deleteWorkspaceUseCase(repo, {
      userId: userA.id,
      workspaceId: wsA.id,
      requestId: "req-auth-iso-6",
    });

    expect(await storage.headPrivate(reserved.blobKey)).toBeNull();
    expect(
      await db.select().from(schema.sourceChunks).where(eq(schema.sourceChunks.workspaceId, wsA.id)),
    ).toHaveLength(0);
    expect(
      await db.select().from(schema.conversations).where(eq(schema.conversations.workspaceId, wsA.id)),
    ).toHaveLength(0);
    const cleanedVersions = await db
      .select()
      .from(schema.sourceVersions)
      .where(eq(schema.sourceVersions.workspaceId, wsA.id));
    expect(cleanedVersions.every((v) => v.rawText === null && v.blobKey === null)).toBe(true);
    expect(
      await db.select().from(schema.processingJobs).where(eq(schema.processingJobs.workspaceId, wsA.id)),
    ).toHaveLength(0);
    expect(
      await db.select().from(schema.knowledgeNodes).where(eq(schema.knowledgeNodes.workspaceId, wsA.id)),
    ).toHaveLength(0);
  });
});
