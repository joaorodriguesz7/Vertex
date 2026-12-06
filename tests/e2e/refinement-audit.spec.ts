import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const VIEWPORTS = [
  { name: "320px-mini", width: 320, height: 568 },
  { name: "390px-mobile", width: 390, height: 844 },
  { name: "768px-tablet", width: 768, height: 1024 },
  { name: "1024px-compact", width: 1024, height: 768 },
  { name: "1440px-desktop", width: 1440, height: 900 },
  { name: "1920px-wide", width: 1920, height: 1080 },
  // Reflow equivalente a zoom 200% em 1440×900 (CSS viewport 720×450)
  { name: "zoom-200pct-reflow", width: 720, height: 450 },
] as const;

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Overflow horizontal em ${label}: scrollWidth=${metrics.scrollWidth} > clientWidth=${metrics.clientWidth}`,
  ).toBeLessThanOrEqual(metrics.clientWidth + 1);
}

async function assertZeroWcagViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    results.violations,
    `Violações WCAG 2.2 AA em ${label}: ${JSON.stringify(results.violations.map((v) => ({ id: v.id, nodes: v.nodes.length })))}`,
  ).toEqual([]);
}

test.describe("Fase 5 — Refinement Audit (Responsividade 320–1920 + 200%, WCAG 2.2 AA, Teclado, Offline e Hero 3D Lazy)", () => {
  test("Landing: Hero 3D lazy sem bloqueio + respeito a prefers-reduced-motion + Light/Dark WCAG 2.2 AA + matriz completa de breakpoints", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name.includes("mobile"), "Matriz de 7 viewports executada no desktop-chromium");
    test.setTimeout(90_000);

    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Modo normal: conteúdo editorial imediato + palco 3D lazy ativa sem bloquear render
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1, name: "Onde tudo converge." })).toBeVisible();
    await expect(page.getByTestId("landing-spatial-stage")).toBeVisible();

    // Aguarda ativação lazy da escultura WebGL2 (em Metal GPU)
    await expect(page.getByTestId("landing-spatial-stage")).toHaveAttribute(
      "data-3d-active",
      "true",
      { timeout: 12_000 },
    );

    // Testa Skip Link via teclado
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "Pular para o conteúdo principal" });
    await expect(skipLink).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();

    // WCAG 2.2 AA em Light e Dark mode (aguarda transição de 150ms estabilizar antes da medição de contraste)
    await assertZeroWcagViolations(page, "Landing Light");
    await page.getByRole("button", { name: /Alternar para tema/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(260);
    await assertZeroWcagViolations(page, "Landing Dark");
    await page.getByRole("button", { name: /Alternar para tema/i }).click();
    await page.waitForTimeout(260);

    // 2. Matriz responsiva real: 320, 390, 768, 1024, 1440, 1920 + zoom 200%
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(80);
      await assertNoHorizontalOverflow(page, `Landing @ ${vp.name}`);
    }

    // 3. prefers-reduced-motion: mantém fallback estático honesto sem montar animação 3D contínua
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    await expect(page.getByTestId("landing-spatial-stage")).toHaveAttribute(
      "data-3d-active",
      "false",
    );
    await expect(page.getByText("ESTÁTICO · MOVIMENTO REDUZIDO")).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("Workspace autenticado: Command Palette real por teclado (⌘K), Offline banner, WCAG 2.2 AA e zero overflow em 320px/768px/1440px/zoom 200%", async ({
    page,
    context,
  }, testInfo) => {
    test.skip(testInfo.project.name.includes("mobile"), "Auditoria multi-viewport executada no desktop-chromium");
    test.setTimeout(120_000);

    const suffix = `${Date.now()}`;
    const email = `refine.${suffix}@vertex.test`;
    const password = "VertexRefine!2026";
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // Cadastro + Workspace + Fonte + Nota reais
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/criar-conta");
    await assertZeroWcagViolations(page, "Criar Conta");
    await page.getByLabel("Nome").fill("Clara Refinamento");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill(password);
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(page).toHaveURL(/\/workspaces$/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Seus workspaces" })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page).toHaveTitle(/Workspaces.*VERTEX/i, { timeout: 10_000 });
    await assertZeroWcagViolations(page, "Workspaces");

    await page.getByRole("button", { name: /Novo workspace|Criar workspace/i }).first().click();
    await page.getByLabel("Nome").fill("Auditoria Fase 5");
    await page.getByRole("button", { name: "Criar workspace" }).click();
    await expect(page).toHaveURL(/\/w\/[0-9a-f-]+$/, { timeout: 15_000 });
    const workspaceId = /\/w\/([0-9a-f-]+)/.exec(page.url())![1]!;

    // Cria uma nota real via API autenticada do contexto para testar busca real no Command Palette e Overview
    const createNoteRes = await page.request.post(`/api/workspaces/${workspaceId}/notes`, {
      data: { title: "Nota Alvo Busca Global" },
    });
    expect(createNoteRes.status()).toBe(201);

    // 1. Recarrega Overview -> verifica seção "Retomar produção" com a nota real + zero violações axe
    await page.reload();
    await expect(page.getByText("Retomar produção")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Nota Alvo Busca Global")).toBeVisible();
    await assertZeroWcagViolations(page, "Overview");

    // 2. Command Palette (⌘K / Ctrl+K): busca recurso real no workspace e navega por teclado (ArrowDown + Enter)
    await page.keyboard.press("ControlOrMeta+k");
    const cmdInput = page.getByLabel("Buscar comando ou recurso do workspace");
    await expect(cmdInput).toBeVisible();
    await cmdInput.fill("Nota Alvo Busca Global");
    await expect(page.getByRole("option", { name: /Nota Alvo Busca Global/i })).toBeVisible({
      timeout: 10_000,
    });
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/notes\?noteId=[0-9a-f-]+/, { timeout: 15_000 });

    // 3. Estado Offline real -> exibe banner acessível e remove ao reconectar
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(page.getByTestId("vertex-offline-banner")).toBeVisible({ timeout: 5_000 });
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(page.getByTestId("vertex-offline-banner")).not.toBeVisible({ timeout: 5_000 });

    // 4. Auditoria WCAG 2.2 AA e zero overflow horizontal (320px, 768px, 1440px, zoom 200%) nas telas do workspace
    const routesToAudit = [
      { label: "Overview", url: `/w/${workspaceId}` },
      { label: "Sources", url: `/w/${workspaceId}/sources` },
      { label: "Intelligence", url: `/w/${workspaceId}/intelligence` },
      { label: "Notes", url: `/w/${workspaceId}/notes` },
      { label: "Documents", url: `/w/${workspaceId}/documents` },
      { label: "Canvas", url: `/w/${workspaceId}/canvas` },
      { label: "Settings", url: `/w/${workspaceId}/settings` },
    ];

    const checkViewports = [
      { name: "1440px", width: 1440, height: 900 },
      { name: "768px", width: 768, height: 1024 },
      { name: "zoom-200pct", width: 720, height: 450 },
      { name: "320px", width: 320, height: 568 },
    ];

    for (const r of routesToAudit) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(r.url, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(250);
      await assertZeroWcagViolations(page, r.label);

      for (const vp of checkViewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(60);
        await assertNoHorizontalOverflow(page, `${r.label} @ ${vp.name}`);
      }
    }

    expect(pageErrors).toEqual([]);
  });
});
