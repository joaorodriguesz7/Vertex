import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import type { TelemetrySnapshot } from "@/engines/spatial-3d/types";

const BENCHMARK_ENABLED = process.env.VERTEX_ENABLE_BENCHMARK_HARNESS === "1";
const SCREENSHOT_DIR = process.env.VERTEX_BENCH_SCREENSHOT_DIR ?? "";

async function readTelemetry(page: Page): Promise<TelemetrySnapshot | null> {
  return page.evaluate(() => {
    const fn = (window as Window & { __VERTEX_GRAPH_TELEMETRY__?: () => TelemetrySnapshot })
      .__VERTEX_GRAPH_TELEMETRY__;
    return typeof fn === "function" ? fn() : null;
  });
}

async function waitForReadyTelemetry(page: Page, expectedNodes: number): Promise<TelemetrySnapshot> {
  await expect(page.locator("canvas")).toBeVisible({ timeout: 20000 });
  let latest: TelemetrySnapshot | null = null;
  for (let i = 0; i < 40; i += 1) {
    latest = await readTelemetry(page);
    if (latest && latest.nodeCount === expectedNodes && latest.sampleCount >= 5) {
      return latest;
    }
    await page.waitForTimeout(250);
  }
  if (!latest) {
    throw new Error("Telemetria WebGL2 não inicializou dentro do tempo limite.");
  }
  return latest;
}

async function exerciseOrbitAndMeasure(page: Page): Promise<TelemetrySnapshot> {
  const canvas = page.locator("canvas").first();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Canvas sem boundingBox.");

  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.5;

  // Movimento real de órbita + zoom para medir frame time real durante navegação 3D
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let step = 1; step <= 18; step += 1) {
    await page.mouse.move(cx + Math.sin(step * 0.35) * 140, cy + Math.cos(step * 0.25) * 65);
    await page.waitForTimeout(35);
  }
  await page.mouse.up();
  await page.mouse.wheel(0, -180);
  await page.waitForTimeout(550);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(550);

  const snap = await readTelemetry(page);
  if (!snap) throw new Error("Telemetria indisponível após navegação.");
  return snap;
}

test.describe("Phase 3 — Vertex Graph 3D Real WebGL2 Acceptance & Hardware Benchmarks", () => {
  test.skip(!BENCHMARK_ENABLED, "Executado somente quando VERTEX_ENABLE_BENCHMARK_HARNESS=1");

  test("Benchmark determinístico 100 / 500 / 1000 nós em hardware real (WebGL2 + Worker)", async ({
    page,
    browserName,
  }, testInfo) => {
    test.setTimeout(90_000);
    const isMobile = testInfo.project.name.includes("mobile");
    const nodeCounts = isMobile ? [100, 500] : [100, 500, 1000];
    const results: Array<{ nodes: number; telemetry: TelemetrySnapshot }> = [];
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    for (const count of nodeCounts) {
      await page.goto(`/internal/graph-benchmark?nodes=${count}&seed=20261205`, {
        waitUntil: "domcontentloaded",
      });
      await waitForReadyTelemetry(page, count);
      const measured = await exerciseOrbitAndMeasure(page);

      expect(measured.nodeCount).toBe(count);
      expect(measured.usedWorker).toBe(true);
      expect(measured.sampleCount).toBeGreaterThan(0);
      expect(measured.p50FrameMs).toBeGreaterThan(0);

      results.push({ nodes: count, telemetry: measured });

      if (SCREENSHOT_DIR && count === 100) {
        fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, `graph-100-universe-${testInfo.project.name}.png`),
        });
      }
    }

    expect(pageErrors).toEqual([]);
    if (consoleErrors.length > 0) {
      console.log("[VERTEX_CONSOLE_ERRORS]", JSON.stringify(consoleErrors));
    }
    console.log(
      `[VERTEX_GRAPH_BENCHMARK:${testInfo.project.name}:${browserName}]`,
      JSON.stringify(results),
    );
  });

  test("Aceitação 3D completa: voo cinematográfico real, inspector com evidência, cancelamento de voo, retorno de pose, modos, reduced-motion, context loss e axe", async ({
    page,
  }, testInfo) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/internal/graph-benchmark?nodes=100&seed=20261205", {
      waitUntil: "domcontentloaded",
    });

    const initial = await waitForReadyTelemetry(page, 100);
    const initialPos = initial.cameraPosition;

    // 1. Seleciona nó via busca e verifica deslocamento real da câmera no espaço 3D + abertura do Inspector
    const searchInput = page.getByPlaceholder("Buscar nó (/)");
    await searchInput.click();
    const firstOption = page.getByRole("option").first();
    await expect(firstOption).toBeVisible();
    await firstOption.click();

    // Aguarda voo cinematográfico (780ms) concluir e inspector abrir
    await expect(page.getByTestId("vertex-graph-inspector")).toBeVisible({ timeout: 8000 });
    await page.waitForTimeout(950);

    const focused = await readTelemetry(page);
    expect(focused).not.toBeNull();
    expect(focused!.selectedNodeId).not.toBeNull();

    const movedDist = Math.hypot(
      focused!.cameraPosition[0] - initialPos[0],
      focused!.cameraPosition[1] - initialPos[1],
      focused!.cameraPosition[2] - initialPos[2],
    );
    expect(movedDist).toBeGreaterThan(2.0);

    // Captura screenshot do foco + inspector
    if (SCREENSHOT_DIR) {
      fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `graph-100-focused-${testInfo.project.name}.png`),
      });
    }

    // Auditoria axe-core WCAG 2.2 AA no Graph com HUD + Inspector aberto
    const axeResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axeResults.violations).toEqual([]);

    // 2. Retorno à pose anterior via botão Voltar
    await page.getByRole("button", { name: "Voltar à pose anterior" }).click();
    await page.waitForTimeout(1050);

    const returned = await readTelemetry(page);
    expect(returned!.selectedNodeId).toBeNull();
    const returnDelta = Math.hypot(
      returned!.cameraPosition[0] - initialPos[0],
      returned!.cameraPosition[1] - initialPos[1],
      returned!.cameraPosition[2] - initialPos[2],
    );
    expect(returnDelta).toBeLessThan(3.0);

    // 3. Cancelamento de voo mid-flight ao interagir com o canvas
    await searchInput.click();
    await page.getByRole("option").nth(2).click();
    await page.waitForTimeout(140);
    const canvasBox = await page.locator("canvas").first().boundingBox();
    expect(canvasBox).not.toBeNull();
    await page.mouse.move(canvasBox!.x + canvasBox!.width * 0.4, canvasBox!.y + canvasBox!.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(canvasBox!.x + canvasBox!.width * 0.48, canvasBox!.y + canvasBox!.height * 0.52);
    await page.mouse.up();
    await page.waitForTimeout(200);
    const afterCancelState = await page.getByTestId("vertex-graph-workspace").getAttribute("data-camera-state");
    expect(afterCancelState).not.toBe("flying");

    // 4. Modo Clusters & Modo Caminho (BFS)
    await page.getByRole("tab", { name: /Clusters/i }).click();
    await page.waitForTimeout(450);
    if (SCREENSHOT_DIR && !testInfo.project.name.includes("mobile")) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `graph-100-clusters-${testInfo.project.name}.png`),
      });
    }

    await page.getByRole("tab", { name: /Caminho/i }).click();
    await expect(page.getByText(/Caminho verificável \(BFS\)/i)).toBeVisible();

    // 5. Simulação de WEBGL_lose_context -> fallback honesto com lista acessível + restauração
    await page.evaluate(() => {
      const canvas = document.querySelector("canvas") as
        | (HTMLCanvasElement & { __vertexSimulateContextLoss?: () => boolean })
        | null;
      canvas?.__vertexSimulateContextLoss?.();
    });
    await expect(page.getByTestId("vertex-graph-accessible-list")).toBeVisible({ timeout: 5000 });
    await expect(
      page.getByText(/Renderização 3D WebGL2 temporariamente indisponível/i),
    ).toBeVisible();

    // Restaurar cena 3D
    await page.getByRole("button", { name: /Tentar restaurar cena 3D/i }).click();
    await expect(page.locator("canvas")).toBeVisible({ timeout: 10000 });

    // 6. Reduced Motion respeitado com precedência absoluta
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForTimeout(600);
    const reducedTelemetry = await readTelemetry(page);
    expect(reducedTelemetry?.reducedMotion).toBe(true);

    expect(pageErrors).toEqual([]);
  });

  test("Estresse de ciclo de vida: montar/desmontar Graph 3D 10x seguidas sem vazamento perceptível", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name.includes("mobile"), "Estresse 10x executado no projeto desktop");

    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/internal/graph-benchmark?nodes=100&seed=20261205", {
      waitUntil: "domcontentloaded",
    });

    const first = await waitForReadyTelemetry(page, 100);
    const initialGeometries = first.geometries;
    const initialTextures = first.textures;

    for (let cycle = 1; cycle <= 10; cycle += 1) {
      await page.evaluate(() => {
        (window as Window & { __VERTEX_BENCH_UNMOUNT__?: () => void }).__VERTEX_BENCH_UNMOUNT__?.();
      });
      await expect(page.getByTestId("bench-unmounted")).toBeVisible();

      await page.evaluate(() => {
        (window as Window & { __VERTEX_BENCH_MOUNT__?: () => void }).__VERTEX_BENCH_MOUNT__?.();
      });
      await waitForReadyTelemetry(page, 100);
    }

    const after10 = await readTelemetry(page);
    expect(after10).not.toBeNull();
    // Geometrias/texturas do contexto recriado devem permanecer estáveis (zero acúmulo progressivo)
    expect(after10!.geometries).toBeLessThanOrEqual(initialGeometries + 2);
    expect(after10!.textures).toBeLessThanOrEqual(initialTextures + 2);
    expect(pageErrors).toEqual([]);

    console.log(
      "[VERTEX_GRAPH_STRESS_10X]",
      JSON.stringify({
        initialGeometries,
        after10Geometries: after10!.geometries,
        initialTextures,
        after10Textures: after10!.textures,
        pageErrorsCount: pageErrors.length,
      }),
    );
  });
});
