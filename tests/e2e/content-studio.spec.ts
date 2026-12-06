import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { extractText, getDocumentProxy } from "unpdf";

test.describe("Fase 4 — Content Studio E2E (Notes, Documents + PDF real, Canvas, Graph 3D & Auth 401)", () => {
  test("executa jornadas reais de Notes, Documents com exportação PDF verificada, Canvas com Undo/Redo e sincronização no Graph 3D", async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(120_000);
    const suffix = `${Date.now()}-${testInfo.project.name.replace(/[^a-z0-9]/gi, "")}`;
    const email = `studio.${suffix}@vertex.test`;
    const password = "VertexStudio!2026";

    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 0. Rotas de API da Fase 4 exigem sessão real (401 estrito sem sessão)
    const fakeWs = "11111111-1111-4111-8111-111111111111";
    for (const endpoint of [
      `/api/workspaces/${fakeWs}/notes`,
      `/api/workspaces/${fakeWs}/documents`,
      `/api/workspaces/${fakeWs}/canvases`,
      `/api/workspaces/${fakeWs}/resources`,
    ]) {
      const res = await request.get(endpoint);
      expect(res.status()).toBe(401);
    }

    // 1. Cadastro real + criação de workspace
    await page.goto("/criar-conta");
    await page.getByLabel("Nome").fill("Helena Editora");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill(password);
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(page).toHaveURL(/\/workspaces$/, { timeout: 15000 });

    await page.getByRole("button", { name: /Novo workspace|Criar workspace/i }).first().click();
    await page.getByLabel("Nome").fill("Studio Editorial Fase 4");
    await page.getByRole("button", { name: "Criar workspace" }).click();
    await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/, { timeout: 15000 });

    const wsMatch = /\/w\/([0-9a-f-]+)/.exec(page.url());
    expect(wsMatch).not.toBeNull();
    const workspaceId = wsMatch![1]!;

    // 2. Importa uma fonte real (texto colado) e aguarda ficar Pronta
    await page.goto(`/w/${workspaceId}/sources`);
    await page.getByRole("button", { name: /Colar texto/i }).first().click();
    await page.getByLabel("Título da fonte").fill("Artigo de Síntese Científica");
    await page
      .getByLabel("Conteúdo textual")
      .fill(
        "A pesquisa editorial exige citações verificáveis, acentuação correta em português (ação, coração, órgão, conclusão) e rastreabilidade contínua no grafo.",
      );
    await page.getByRole("button", { name: "Salvar e indexar" }).click();
    await expect(page.getByRole("link", { name: "Artigo de Síntese Científica" })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText("Pronta", { exact: true }).first()).toBeVisible({ timeout: 20000 });

    // 3. Abre leitor da fonte e clica em "Criar nota" vinculada ao trecho
    await page.getByRole("link", { name: "Artigo de Síntese Científica" }).click();
    await expect(page).toHaveURL(/\/sources\/[0-9a-f-]+/, { timeout: 15000 });
    await page.getByRole("button", { name: /Criar nota/i }).first().click();
    await expect(page).toHaveURL(/\/notes\?noteId=[0-9a-f-]+/, { timeout: 15000 });

    // Verifica que a nota abriu com citação válida vinculada à fonte real
    await expect(page.getByText("Válida")).toBeVisible({ timeout: 15000 });
    const noteTitleInput = page.getByLabel("Título da nota");
    await noteTitleInput.fill("Nota de Síntese Persistida");
    await page.getByRole("button", { name: "Salvar agora" }).click();
    await expect(page.getByText(/Salvo · rev\. 2/i)).toBeVisible({ timeout: 10000 });

    // Salva checkpoint manual
    await page.getByLabel("Rótulo do checkpoint da nota").fill("Marco editorial");
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(page.getByText(/Marco editorial/i)).toBeVisible({ timeout: 10000 });

    // Recarrega e confirma persistência real no PostgreSQL
    await page.reload();
    await expect(page.getByLabel("Título da nota")).toHaveValue("Nota de Síntese Persistida", {
      timeout: 15000,
    });
    await expect(page.getByText("Válida")).toBeVisible();
    await expect(page.getByText(/Marco editorial/i)).toBeVisible();

    // Auditoria WCAG 2.2 AA em Vertex Notes (apenas desktop para manter tempo estável)
    if (!testInfo.project.name.includes("mobile")) {
      const notesAxe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(notesAxe.violations).toEqual([]);
    }

    // 4. Vertex Documents: cria documento, escreve texto pt-BR + cita fonte + salva + exporta PDF real
    await page.goto(`/w/${workspaceId}/documents`);
    await page.getByRole("button", { name: /Criar documento|Novo documento/i }).first().click();
    await expect(page.getByLabel("Título do documento", { exact: true })).toBeVisible({
      timeout: 15000,
    });

    await page
      .getByLabel("Título do documento", { exact: true })
      .fill("Relatório Final: Ação & Síntese");
    const docEditor = page.locator(".ProseMirror").first();
    await docEditor.click();
    await page.keyboard.type(
      "Este documento comprova exportação PDF real com acentuação: ação, coração, órgão e conclusão.",
    );

    // Insere citação real via modal "Citar fonte"
    await page.getByRole("button", { name: /Citar fonte/i }).click();
    await expect(page.getByText("Inserir citação verificável")).toBeVisible();
    await page.getByRole("button", { name: /Artigo de Síntese Científica/i }).first().click();

    await page.getByRole("button", { name: "Salvar agora" }).click();
    await expect(page.getByText(/Salvo · rev\./i)).toBeVisible({ timeout: 10000 });

    // Recarrega e confirma persistência real
    await page.reload();
    await expect(page.getByLabel("Título do documento", { exact: true })).toHaveValue(
      "Relatório Final: Ação & Síntese",
      { timeout: 15000 },
    );

    // Extrai documentId da URL e verifica a resposta real de exportação PDF via sessão autenticada do browser
    const docMatch = /documentId=([0-9a-f-]+)/.exec(page.url());
    expect(docMatch).not.toBeNull();
    const documentId = docMatch![1]!;

    const pdfResponse = await page.request.get(
      `/api/workspaces/${workspaceId}/documents/${documentId}/export?format=pdf`,
    );
    expect(pdfResponse.status()).toBe(200);
    expect(pdfResponse.headers()["content-type"]).toContain("application/pdf");
    const pdfBytes = await pdfResponse.body();
    expect(pdfBytes.subarray(0, 5).toString("utf8")).toBe("%PDF-");

    const pdfDoc = await getDocumentProxy(new Uint8Array(pdfBytes));
    const { text: pdfText } = await extractText(pdfDoc, { mergePages: true });
    expect(pdfText).toContain("Relatório Final: Ação & Síntese");
    expect(pdfText).toContain("coração");
    expect(pdfText).toContain("Referências");
    expect(pdfText).toContain("Artigo de Síntese Científica");

    // 5. Vertex Canvas: cria quadro, adiciona recurso real + card + agrupamento + testa Undo/Redo + recarrega
    await page.goto(`/w/${workspaceId}/canvas`);
    await page.getByRole("button", { name: /Criar canvas|Novo/i }).first().click();
    await expect(page.getByTestId("vertex-canvas-surface")).toBeVisible({ timeout: 15000 });

    // Adiciona fonte real como card
    await page.getByRole("button", { name: /^Recurso$/i }).click();
    await expect(page.getByText("Adicionar recurso real ao Canvas")).toBeVisible();
    await page.getByRole("button", { name: /Artigo de Síntese Científica/i }).first().click();
    await expect(
      page.getByTestId("vertex-canvas-surface").getByText("Artigo de Síntese Científica"),
    ).toBeVisible();

    // Adiciona nota real como card
    await page.getByRole("button", { name: /^Recurso$/i }).click();
    await page.getByRole("button", { name: /Nota de Síntese Persistida/i }).first().click();
    await expect(
      page.getByTestId("vertex-canvas-surface").getByText("Nota de Síntese Persistida"),
    ).toBeVisible();

    // Testa Undo e Redo reais
    await page.getByRole("button", { name: /Desfazer/i }).click();
    await expect(
      page.getByTestId("vertex-canvas-surface").getByText("Nota de Síntese Persistida"),
    ).not.toBeVisible();
    await page.getByRole("button", { name: /Refazer/i }).click();
    await expect(
      page.getByTestId("vertex-canvas-surface").getByText("Nota de Síntese Persistida"),
    ).toBeVisible();

    // Salva em lote no PostgreSQL e valida persistência após reload
    await page.getByRole("button", { name: /^Salvar$/i }).click();
    await expect(page.getByText(/Salvo · rev\. 2/i)).toBeVisible({ timeout: 10000 });

    await page.reload();
    await expect(
      page.getByTestId("vertex-canvas-surface").getByText("Artigo de Síntese Científica"),
    ).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByTestId("vertex-canvas-surface").getByText("Nota de Síntese Persistida"),
    ).toBeVisible();

    // 6. Confirma que o Graph 3D snapshot API já reflete Fonte + Nota + Documento + Canvas reais
    const graphRes = await page.request.get(`/api/workspaces/${workspaceId}/graph`);
    expect(graphRes.status()).toBe(200);
    const graphJson = (await graphRes.json()) as {
      data: { nodes: Array<{ kind: string; label: string; href: string | null }> };
    };
    const kinds = new Set(graphJson.data.nodes.map((n) => n.kind));
    expect(kinds.has("source")).toBe(true);
    expect(kinds.has("note")).toBe(true);
    expect(kinds.has("document")).toBe(true);
    expect(kinds.has("canvas")).toBe(true);

    expect(pageErrors).toEqual([]);
  });
});
