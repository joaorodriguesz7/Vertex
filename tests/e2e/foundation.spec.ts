import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("VERTEX Foundation — Landing, Health, Auth UI & Proteção de Rotas", () => {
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

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(hasHorizontalOverflow).toBe(false);

    const themeBtn = page.getByRole("button", { name: /Alternar para tema escuro/i });
    await themeBtn.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    // Aguarda conclusão da transição CSS de tema antes de medir contraste WCAG
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(17, 19, 24)");
    await page.waitForTimeout(250);

    const axeResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axeResults.violations).toEqual([]);
  });

  test("Endpoint /api/health confirma banco acessível e autenticação pronta sem expor segredos", async ({
    request,
  }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const json = (await res.json()) as {
      status: string;
      service: string;
      phase: string;
      capabilities: {
        databaseConfigured: boolean;
        databaseReachable: boolean;
        authConfigured: boolean;
        authReady: boolean;
      };
    };
    expect(json.status).toBe("ok");
    expect(json.service).toBe("vertex");
    expect(json.phase).toBe("spatial-intelligence");
    expect(json.capabilities.databaseConfigured).toBe(true);
    expect(json.capabilities.databaseReachable).toBe(true);
    expect(json.capabilities.authConfigured).toBe(true);
    expect(json.capabilities.authReady).toBe(true);
  });

  test("Páginas /entrar e /criar-conta estão operacionais, acessíveis e sem avisos técnicos internos", async ({
    page,
  }) => {
    for (const route of ["/entrar", "/criar-conta"]) {
      await page.goto(route);
      await expect(page.getByText(/DATABASE_URL|BETTER_AUTH_SECRET|\.env\.local/i)).toHaveCount(0);
      await expect(page.getByText(/sem banco de dados configurado/i)).toHaveCount(0);

      const submitBtn = page.locator('button[type="submit"]');
      await expect(submitBtn).toBeEnabled();

      const axeResults = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(axeResults.violations).toEqual([]);
    }
  });

  test("Rotas privadas bloqueiam acesso sem sessão com 401 estrito (nunca 503) e redirecionam UI para /entrar", async ({
    page,
    request,
  }) => {
    // UI privada redireciona para /entrar
    await page.goto("/workspaces");
    await expect(page).toHaveURL(/\/entrar$/);

    await page.goto("/w/00000000-0000-4000-8000-000000000001/sources");
    await expect(page).toHaveURL(/\/entrar$/);

    // APIs retornam estritamente 401 Unauthorized quando o banco está operacional
    const res = await request.get("/api/workspaces");
    expect(res.status()).toBe(401);

    const sourcesRes = await request.get(
      "/api/workspaces/00000000-0000-4000-8000-000000000001/sources",
    );
    expect(sourcesRes.status()).toBe(401);

    const searchRes = await request.get(
      "/api/workspaces/00000000-0000-4000-8000-000000000001/search?q=teste",
    );
    expect(searchRes.status()).toBe(401);

    const chatRes = await request.post(
      "/api/workspaces/00000000-0000-4000-8000-000000000001/intelligence/chat",
      { data: { question: "teste" } },
    );
    expect(chatRes.status()).toBe(401);

    const graphRes = await request.get(
      "/api/workspaces/00000000-0000-4000-8000-000000000001/graph",
    );
    expect(graphRes.status()).toBe(401);

    // Harness de benchmark nunca fica exposto sem flag
    const benchRes = await request.get("/internal/graph-benchmark");
    expect(benchRes.status()).toBe(404);
  });
});
