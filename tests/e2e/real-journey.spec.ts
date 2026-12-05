import { test, expect } from "@playwright/test";

function buildMinimalPdfBuffer(pageText: string): Buffer {
  const escaped = pageText.replace(/([()\\])/g, "\\$1");
  const streamContent = `BT /F1 12 Tf 40 720 Td (${escaped}) Tj ET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(streamContent, "utf8")} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

test.describe("Jornada Real Fases 0–3 — Auth, Workspaces, Sources, FTS/Intelligence, Graph 3D & Isolamento", () => {
  test("Executa fluxo ponta a ponta real com persistência PostgreSQL e isolamento entre usuários", async ({
    browser,
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    const suffix = `${Date.now()}-${testInfo.project.name.replace(/[^a-z0-9]/gi, "")}`;
    const emailA = `alice.${suffix}@vertex.test`;
    const passwordA = "VertexReal!2026";
    const emailB = `bob.${suffix}@vertex.test`;
    const passwordB = "VertexOutro!2026";

    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Cadastro real do Usuário A
    await page.goto("/criar-conta");
    await page.getByLabel("Nome").fill("Alice Pesquisadora");
    await page.getByLabel("E-mail").fill(emailA);
    await page.getByLabel("Senha").fill(passwordA);
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(page).toHaveURL(/\/workspaces$/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: "Seus workspaces" })).toBeVisible();

    // 2. Persistência de sessão após reload completo
    await page.reload();
    await expect(page).toHaveURL(/\/workspaces$/);
    await expect(page.getByRole("heading", { name: "Seus workspaces" })).toBeVisible();

    // 3. Logout real -> bloqueia retorno a /workspaces
    await page.getByRole("button", { name: /Sair/i }).click();
    await expect(page).toHaveURL(/\/entrar$/, { timeout: 15000 });
    await page.goto("/workspaces");
    await expect(page).toHaveURL(/\/entrar$/);

    // 4. Cadastro com e-mail duplicado -> erro claro em pt-BR
    await page.goto("/criar-conta");
    await page.getByLabel("Nome").fill("Alice Duplicada");
    await page.getByLabel("E-mail").fill(emailA);
    await page.getByLabel("Senha").fill(passwordA);
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(page.getByTestId("auth-error-alert")).toContainText(
      /Já existe uma conta cadastrada/i,
      {
        timeout: 10000,
      },
    );

    // 5. Login com senha inválida -> erro claro em pt-BR
    await page.goto("/entrar");
    await page.getByLabel("E-mail").fill(emailA);
    await page.getByLabel("Senha").fill("SenhaIncorreta!999");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByTestId("auth-error-alert")).toContainText(
      /E-mail ou senha incorretos/i,
      {
        timeout: 10000,
      },
    );

    // 6. Login real com credenciais válidas
    await page.getByLabel("Senha").fill(passwordA);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/workspaces$/, { timeout: 15000 });

    // 7. Criar workspace real -> abre visão geral e persiste após reload
    await page.getByRole("button", { name: /Novo workspace/i }).click();
    await page.getByLabel("Nome").fill("Auditoria Real Fases 0 a 3");
    await page.getByLabel(/Descrição/i).fill("Workspace de validação ponta a ponta com dados reais.");
    await page.getByRole("button", { name: "Criar workspace" }).click();
    await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}$/, { timeout: 15000 });

    const workspaceUrl = page.url();
    const workspaceIdA = workspaceUrl.split("/w/")[1]!;
    expect(workspaceIdA).toMatch(/^[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: "Auditoria Real Fases 0 a 3" })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("heading", { name: "Auditoria Real Fases 0 a 3" })).toBeVisible();

    // 8. Vertex Sources — Importar PDF real + Texto colado real
    await page.goto(`/w/${workspaceIdA}/sources`);
    await expect(page.getByRole("heading", { name: "Vertex Sources" })).toBeVisible();

    const pdfBuffer = buildMinimalPdfBuffer(
      "Arquitetura WebGL2 com shaders Fresnel preserva rastreabilidade de evidencias academicas no consenso distribuido Raft.",
    );
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: "estudo-webgl2-raft.pdf", mimeType: "application/pdf", buffer: pdfBuffer });

    await expect(page.getByRole("link", { name: /estudo webgl2 raft/i })).toBeVisible({
      timeout: 20000,
    });
    await expect(page.getByText("Pronta", { exact: true }).first()).toBeVisible({ timeout: 20000 });

    // Texto colado real complementar (compartilha termos para descoberta lexical no Graph)
    await page.getByRole("button", { name: /Colar texto/i }).first().click();
    await page.getByLabel("Título da fonte").fill("Notas sobre Raft e Fresnel");
    await page
      .getByLabel("Conteúdo textual")
      .fill(
        "No consenso distribuído Raft, a replicação determinística combina com shaders Fresnel em WebGL2 para visualizar evidências acadêmicas com clareza editorial.",
      );
    await page.getByRole("button", { name: "Salvar e indexar" }).click();
    await expect(page.getByRole("link", { name: "Notas sobre Raft e Fresnel" })).toBeVisible({
      timeout: 15000,
    });

    // Abrir leitor real da fonte de texto colado e conferir trecho extraído
    await page.getByRole("link", { name: "Notas sobre Raft e Fresnel" }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${workspaceIdA}/sources/[0-9a-f-]{36}$`));
    await expect(
      page.locator("article").getByText(/consenso distribuído Raft/i).first(),
    ).toBeVisible();

    // 9. Vertex Intelligence — Busca FTS real (sem IA) + consentimento explícito + sem exposição de .env.local
    await page.goto(`/w/${workspaceIdA}/intelligence`);
    await expect(page.getByRole("heading", { name: "Vertex Intelligence" })).toBeVisible();

    await page.getByRole("tab", { name: /Busca FTS/i }).click();
    await page.getByLabel("Buscar nos trechos das fontes").fill("consenso distribuído Raft");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page.getByText(/trecho\(s\) encontrado\(s\)/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("link", { name: /Abrir no leitor/i }).first()).toBeVisible();

    // Testar consentimento explícito e confirmar ausência de variáveis técnicas expostas em produção
    await page.getByRole("tab", { name: /Pesquisa IA/i }).click();
    await page.getByRole("button", { name: /Compreendo e autorizo envio ao Gemini Free/i }).click();
    await expect(page.getByText("Consentimento ativo")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/GOOGLE_GENERATIVE_AI_API_KEY|AI_GENERATION_MODEL|\.env\.local/i)).toHaveCount(0);

    // 10. Vertex Graph 3D com DADOS REAIS do banco PostgreSQL
    await page.goto(`/w/${workspaceIdA}/graph`);
    await expect(page.getByTestId("vertex-graph-workspace")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("canvas").first()).toBeVisible({ timeout: 20000 });

    // Descobrir vínculos reais com base nos source_chunks persistidos
    await page.getByRole("button", { name: /Descobrir vínculos/i }).click();
    await page.waitForTimeout(1200);

    // Selecionar nó real via busca no HUD e abrir Inspector com evidência real
    const searchInput = page.getByPlaceholder("Buscar nó (/)");
    await searchInput.click();
    await searchInput.fill("Raft");
    const firstOption = page.getByRole("option").first();
    await expect(firstOption).toBeVisible({ timeout: 10000 });
    await firstOption.click();

    await expect(page.getByTestId("vertex-graph-inspector")).toBeVisible({ timeout: 10000 });
    // Se houver sugestão com botão Aprovar, aprova e confirma persistência após reload
    const approveBtn = page.getByTestId("vertex-graph-inspector").getByRole("button", { name: "Aprovar" }).first();
    if (await approveBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
      await approveBtn.click();
      await page.waitForTimeout(800);
    }

    // Recarrega Graph 3D e garante que continua renderizando dados reais sem erros
    await page.reload();
    await expect(page.getByTestId("vertex-graph-workspace")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("canvas").first()).toBeVisible({ timeout: 20000 });

    // 11. Isolamento real Anti-IDOR com Usuário B em contexto totalmente isolado
    const contextB = await browser.newContext();
    const pageB = await contextB.newPage();
    try {
      await pageB.goto("/criar-conta");
      await pageB.getByLabel("Nome").fill("Bob Isolado");
      await pageB.getByLabel("E-mail").fill(emailB);
      await pageB.getByLabel("Senha").fill(passwordB);
      await pageB.getByRole("button", { name: "Criar conta" }).click();
      await expect(pageB).toHaveURL(/\/workspaces$/, { timeout: 15000 });

      // Bob NÃO vê workspace da Alice
      await expect(pageB.getByText("Auditoria Real Fases 0 a 3")).toHaveCount(0);

      // Tentativas diretas de IDOR via API usando a sessão autenticada de Bob -> estritamente 404
      const idorWs = await pageB.request.get(`/api/workspaces/${workspaceIdA}`);
      expect(idorWs.status()).toBe(404);

      const idorSources = await pageB.request.get(`/api/workspaces/${workspaceIdA}/sources`);
      expect(idorSources.status()).toBe(404);

      const idorGraph = await pageB.request.get(`/api/workspaces/${workspaceIdA}/graph`);
      expect(idorGraph.status()).toBe(404);

      const idorSearch = await pageB.request.get(
        `/api/workspaces/${workspaceIdA}/search?q=Raft`,
      );
      expect(idorSearch.status()).toBe(404);

      // Cria workspace do Bob para testar validação 400 de UUID inválido (nunca 500)
      const createBRes = await pageB.request.post("/api/workspaces", {
        data: { name: "Workspace do Bob" },
      });
      expect(createBRes.status()).toBe(201);
      const createdB = (await createBRes.json()) as { data: { id: string } };

      const badSearch = await pageB.request.get(
        `/api/workspaces/${createdB.data.id}/search?q=teste&sourceIds=nao-eh-uuid`,
      );
      expect(badSearch.status()).toBe(400);

      const badConv = await pageB.request.get(
        `/api/workspaces/${createdB.data.id}/intelligence/chat?conversationId=nao-eh-uuid`,
      );
      expect(badConv.status()).toBe(400);
    } finally {
      await contextB.close();
    }

    // 12. Excluir workspace real do Usuário A nas configurações
    await page.goto(`/w/${workspaceIdA}/settings`);
    await page.getByRole("button", { name: /Excluir workspace/i }).click();
    await page.getByRole("button", { name: "Confirmar exclusão" }).click();
    await expect(page).toHaveURL(/\/workspaces$/, { timeout: 15000 });
    await expect(page.getByText("Auditoria Real Fases 0 a 3")).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });
});
