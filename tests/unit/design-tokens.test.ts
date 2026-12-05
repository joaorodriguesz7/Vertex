import { describe, expect, it } from "vitest";
import { VERTEX_BRAND, VERTEX_TOKENS } from "@/design-system/tokens";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = Number.parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const sRGB = channel / 255;
    return sRGB <= 0.03928 ? sRGB / 12.92 : ((sRGB + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("Design System — Brand & WCAG 2.2 AA Contrast", () => {
  it("preserva marca, slogan exato e sinalização de wordmark provisório", () => {
    expect(VERTEX_BRAND.name).toBe("VERTEX");
    expect(VERTEX_BRAND.slogan).toBe("Onde tudo converge.");
    expect(VERTEX_BRAND.logoStatus).toBe("provisional-wordmark");
  });

  it("atende contraste >= 4.5:1 para todos os pares de texto em Light", () => {
    const t = VERTEX_TOKENS.light;
    const textPairs: Array<[string, string, string]> = [
      ["fg on bg", t.fg, t.bg],
      ["fg on surface", t.fg, t.surface],
      ["fgSecondary on bg", t.fgSecondary, t.bg],
      ["fgSecondary on surface", t.fgSecondary, t.surface],
      ["fgMuted on surface", t.fgMuted, t.surface],
      ["fgMuted on bg", t.fgMuted, t.bg],
      ["actionFg on action", t.actionFg, t.action],
      ["action on surface", t.action, t.surface],
      ["success on surface", t.success, t.surface],
      ["warning on surface", t.warning, t.surface],
      ["danger on surface", t.danger, t.surface],
    ];

    for (const [label, fg, bg] of textPairs) {
      expect(contrastRatio(fg, bg), `Par Light '${label}' abaixo de 4.5:1`).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it("atende contraste >= 4.5:1 para todos os pares de texto em Dark", () => {
    const t = VERTEX_TOKENS.dark;
    const textPairs: Array<[string, string, string]> = [
      ["fg on bg", t.fg, t.bg],
      ["fg on surface", t.fg, t.surface],
      ["fgSecondary on bg", t.fgSecondary, t.bg],
      ["fgSecondary on surface", t.fgSecondary, t.surface],
      ["fgMuted on surface", t.fgMuted, t.surface],
      ["fgMuted on bg", t.fgMuted, t.bg],
      ["actionFg on action", t.actionFg, t.action],
      ["action on surface", t.action, t.surface],
      ["success on surface", t.success, t.surface],
      ["warning on surface", t.warning, t.surface],
      ["danger on surface", t.danger, t.surface],
    ];

    for (const [label, fg, bg] of textPairs) {
      expect(contrastRatio(fg, bg), `Par Dark '${label}' abaixo de 4.5:1`).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it("atende contraste >= 3.0:1 para bordas de controle e preserva Graph Midnight", () => {
    expect(VERTEX_TOKENS.light.graphBg).toBe("#0F172A");
    expect(VERTEX_TOKENS.dark.graphBg).toBe("#0F172A");
    expect(contrastRatio(VERTEX_TOKENS.light.borderControl, VERTEX_TOKENS.light.surface)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(VERTEX_TOKENS.dark.borderControl, VERTEX_TOKENS.dark.surface)).toBeGreaterThanOrEqual(3);
  });
});
