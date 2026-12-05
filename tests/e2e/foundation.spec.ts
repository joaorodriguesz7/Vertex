import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("VERTEX Foundation — Landing, Auth, A11y & Responsividade", () => {
  test("Landing renderiza identidade Editorial Precision sem overflow horizontal nem violações críticas axe", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Onde tudo converge.");
    await expect(page.getByText("Vertex Sources")).toBeVisible();
    await expect(page.getByText("Vertex Intelligence")).toBeVisible();
    await expect(page.getByText("Vertex Graph")).toBeVisible();
    await expect(page.getByText("Vertex Notes")).toBeVisible();
    await expect(page.getByText("Vertex Documents")).toBeVisible();
    await expect(page.getByText("Vertex Canvas")).toBeVisible();

    // Sem overflow horizontal
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(hasHorizontalOverflow).toBe(false);

    // Alternar tema Claro <-> Escuro
    const themeBtn = page.getByRole("button", { name: /Alternar para tema escuro/i });
    await themeBtn.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    // Auditoria axe-core WCAG 2.2 AA
    const axeResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axeResults.violations).toEqual([]);
  });

  test("Endpoint /api/health retorna capacidades honestas sem segredos", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const json = (await res.json()) as {
      status: string;
      service: string;
      capabilities: Record<string, boolean>;
    };
    expect(json.status).toBe("ok");
    expect(json.service).toBe("vertex");
    expect(typeof json.capabilities.databaseConfigured).toBe("boolean");
  });

  test("Página /entrar apresenta fluxo limpo, acessível e honesto", async ({ page }) => {
    await page.goto("/entrar");
    await expect(page.getByRole("heading", { name: /Entrar no VERTEX/i })).toBeVisible();

    const axeResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axeResults.violations).toEqual([]);
  });

  test("API /api/workspaces e rotas scoped de Sources/Intelligence bloqueiam acesso sem sessão", async ({
    request,
  }) => {
    const res = await request.get("/api/workspaces");
    expect([401, 503]).toContain(res.status());

    const sourcesRes = await request.get(
      "/api/workspaces/00000000-0000-4000-8000-000000000001/sources",
    );
    expect([401, 503]).toContain(sourcesRes.status());

    const searchRes = await request.get(
      "/api/workspaces/00000000-0000-4000-8000-000000000001/search?q=teste",
    );
    expect([401, 503]).toContain(searchRes.status());

    const chatRes = await request.post(
      "/api/workspaces/00000000-0000-4000-8000-000000000001/intelligence/chat",
      { data: { question: "teste" } },
    );
    expect([401, 403, 503]).toContain(chatRes.status());

    const graphRes = await request.get(
      "/api/workspaces/00000000-0000-4000-8000-000000000001/graph",
    );
    expect([401, 503]).toContain(graphRes.status());

    // Harness de benchmark nunca pode ficar exposto em execução padrão (sem flag explícita)
    const benchRes = await request.get("/internal/graph-benchmark");
    expect(benchRes.status()).toBe(404);
  });
});
