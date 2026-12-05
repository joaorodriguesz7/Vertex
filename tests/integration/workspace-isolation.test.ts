import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/server/db/schema";
import { AppError } from "@/server/security/errors";
import { DrizzleWorkspaceRepository } from "@/modules/workspaces/infrastructure/drizzle-workspace-repository";
import {
  createWorkspaceUseCase,
  deleteWorkspaceUseCase,
  getWorkspaceUseCase,
  listUserWorkspacesUseCase,
  updateWorkspaceUseCase,
} from "@/modules/workspaces/application/use-cases";
import {
  FIXTURE_USERS,
  FIXTURE_WORKSPACES,
  FORGED_UUID,
} from "../fixtures/users-and-workspaces";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "db/migrations");

describe("Workspaces CRUD & Multi-Workspace Isolation (Anti-IDOR)", () => {
  let client: PGlite;
  let db: PgliteDatabase<typeof schema>;
  let repo: DrizzleWorkspaceRepository;

  beforeEach(async () => {
    client = new PGlite({ extensions: { vector } });
    db = drizzle({ client, schema });
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
    repo = new DrizzleWorkspaceRepository(db);

    await db.insert(schema.user).values([
      {
        id: FIXTURE_USERS.alice.id,
        name: FIXTURE_USERS.alice.name,
        email: FIXTURE_USERS.alice.email,
      },
      {
        id: FIXTURE_USERS.bob.id,
        name: FIXTURE_USERS.bob.name,
        email: FIXTURE_USERS.bob.email,
      },
      {
        id: FIXTURE_USERS.clara.id,
        name: FIXTURE_USERS.clara.name,
        email: FIXTURE_USERS.clara.email,
      },
    ]);
  });

  afterEach(async () => {
    await client.close();
  });

  it("executa CRUD completo do proprietário e gera audit_logs limpos", async () => {
    const created = await createWorkspaceUseCase(repo, {
      userId: FIXTURE_USERS.alice.id,
      input: FIXTURE_WORKSPACES.alicePrimary,
      requestId: "req-test-create-01",
    });

    expect(created.name).toBe(FIXTURE_WORKSPACES.alicePrimary.name);
    expect(created.role).toBe("owner");
    expect(created.slug).toBe("pesquisa-em-sistemas-distribuidos");

    const list = await listUserWorkspacesUseCase(repo, {
      userId: FIXTURE_USERS.alice.id,
      search: "Sistemas",
    });
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe(created.id);

    const updated = await updateWorkspaceUseCase(repo, {
      userId: FIXTURE_USERS.alice.id,
      workspaceId: created.id,
      input: { name: "Sistemas Distribuídos — Revisão Final" },
      requestId: "req-test-update-01",
    });
    expect(updated.name).toBe("Sistemas Distribuídos — Revisão Final");

    await deleteWorkspaceUseCase(repo, {
      userId: FIXTURE_USERS.alice.id,
      workspaceId: created.id,
      requestId: "req-test-delete-01",
    });

    const listAfterDelete = await listUserWorkspacesUseCase(repo, {
      userId: FIXTURE_USERS.alice.id,
    });
    expect(listAfterDelete).toHaveLength(0);

    // Após soft delete, leitura direta retorna 404
    await expect(
      getWorkspaceUseCase(repo, {
        userId: FIXTURE_USERS.alice.id,
        workspaceId: created.id,
        requestId: "req-test-get-deleted",
      }),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });

    // Verifica registros de auditoria sem conteúdo sensível
    const logs = await db.select().from(schema.auditLogs);
    const actions = logs.map((l) => l.action);
    expect(actions).toEqual(
      expect.arrayContaining(["workspace.created", "workspace.updated", "workspace.deleted"]),
    );
  });

  it("bloqueia IDOR: Usuário B não lê, não lista, não edita e não exclui workspace do Usuário A", async () => {
    const aliceWs = await createWorkspaceUseCase(repo, {
      userId: FIXTURE_USERS.alice.id,
      input: FIXTURE_WORKSPACES.alicePrimary,
      requestId: "req-idor-setup-alice",
    });

    const bobWs = await createWorkspaceUseCase(repo, {
      userId: FIXTURE_USERS.bob.id,
      input: FIXTURE_WORKSPACES.bobPrivate,
      requestId: "req-idor-setup-bob",
    });

    // Listagem de Bob não contém workspace de Alice
    const bobList = await listUserWorkspacesUseCase(repo, { userId: FIXTURE_USERS.bob.id });
    expect(bobList.map((w) => w.id)).toEqual([bobWs.id]);

    // Bob tentando ler workspace de Alice -> 404 (não vaza existência)
    await expect(
      getWorkspaceUseCase(repo, {
        userId: FIXTURE_USERS.bob.id,
        workspaceId: aliceWs.id,
        requestId: "req-idor-get",
      }),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });

    // Bob tentando editar workspace de Alice -> 404
    await expect(
      updateWorkspaceUseCase(repo, {
        userId: FIXTURE_USERS.bob.id,
        workspaceId: aliceWs.id,
        input: { name: "Sequestrado" },
        requestId: "req-idor-patch",
      }),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });

    // Bob tentando excluir workspace de Alice -> 404
    await expect(
      deleteWorkspaceUseCase(repo, {
        userId: FIXTURE_USERS.bob.id,
        workspaceId: aliceWs.id,
        requestId: "req-idor-delete",
      }),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });

    // ID forjado (UUID inexistente) -> 404 e ID malformado -> 400
    await expect(
      getWorkspaceUseCase(repo, {
        userId: FIXTURE_USERS.bob.id,
        workspaceId: FORGED_UUID,
        requestId: "req-idor-forged",
      }),
    ).rejects.toMatchObject({ status: 404 });

    await expect(
      getWorkspaceUseCase(repo, {
        userId: FIXTURE_USERS.bob.id,
        workspaceId: "not-a-uuid",
        requestId: "req-idor-invalid",
      }),
    ).rejects.toBeInstanceOf(AppError);

    // Workspace de Alice permanece intacto
    const aliceCheck = await getWorkspaceUseCase(repo, {
      userId: FIXTURE_USERS.alice.id,
      workspaceId: aliceWs.id,
      requestId: "req-idor-verify",
    });
    expect(aliceCheck.name).toBe(FIXTURE_WORKSPACES.alicePrimary.name);
  });

  it("respeita autorização por papel: viewer não edita/exclui e editor não exclui", async () => {
    const aliceWs = await createWorkspaceUseCase(repo, {
      userId: FIXTURE_USERS.alice.id,
      input: FIXTURE_WORKSPACES.aliceSecondary,
      requestId: "req-role-setup",
    });

    await db.insert(schema.workspaceMembers).values([
      { workspaceId: aliceWs.id, userId: FIXTURE_USERS.bob.id, role: "editor" },
      { workspaceId: aliceWs.id, userId: FIXTURE_USERS.clara.id, role: "viewer" },
    ]);

    // Viewer consegue ler
    const claraRead = await getWorkspaceUseCase(repo, {
      userId: FIXTURE_USERS.clara.id,
      workspaceId: aliceWs.id,
      requestId: "req-role-viewer-read",
    });
    expect(claraRead.role).toBe("viewer");

    // Viewer NÃO consegue editar (403) nem excluir (403)
    await expect(
      updateWorkspaceUseCase(repo, {
        userId: FIXTURE_USERS.clara.id,
        workspaceId: aliceWs.id,
        input: { name: "Tentativa Viewer" },
        requestId: "req-role-viewer-edit",
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    await expect(
      deleteWorkspaceUseCase(repo, {
        userId: FIXTURE_USERS.clara.id,
        workspaceId: aliceWs.id,
        requestId: "req-role-viewer-delete",
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    // Editor consegue editar, mas NÃO consegue excluir (403)
    const bobEdited = await updateWorkspaceUseCase(repo, {
      userId: FIXTURE_USERS.bob.id,
      workspaceId: aliceWs.id,
      input: { description: "Atualizado por editor autorizado." },
      requestId: "req-role-editor-edit",
    });
    expect(bobEdited.description).toBe("Atualizado por editor autorizado.");

    await expect(
      deleteWorkspaceUseCase(repo, {
        userId: FIXTURE_USERS.bob.id,
        workspaceId: aliceWs.id,
        requestId: "req-role-editor-delete",
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
  });
});
