import type { SemanticZoomTier } from "../types";

export interface SemanticZoomThresholds {
  /** Distância normalizada (cameraDist / boundingRadius) para entrar em universe */
  enterUniverseRatio: number;
  /** Distância normalizada para sair de universe rumo a mid (histerese) */
  exitUniverseRatio: number;
  /** Distância normalizada para entrar em focus */
  enterFocusRatio: number;
  /** Distância normalizada para sair de focus rumo a mid (histerese) */
  exitFocusRatio: number;
}

export const DEFAULT_ZOOM_THRESHOLDS: SemanticZoomThresholds = {
  enterUniverseRatio: 2.05,
  exitUniverseRatio: 1.75,
  enterFocusRatio: 0.72,
  exitFocusRatio: 0.94,
};

/**
 * Calcula o nível de zoom semântico com histerese explícita para evitar
 * cintilação de labels/clusters quando a câmera orbita próximo ao limiar.
 */
export function resolveSemanticZoomTier(params: {
  cameraDistance: number;
  boundingRadius: number;
  currentTier: SemanticZoomTier;
  hasFocusedNode: boolean;
  thresholds?: SemanticZoomThresholds;
}): SemanticZoomTier {
  const {
    cameraDistance,
    boundingRadius,
    currentTier,
    hasFocusedNode,
    thresholds = DEFAULT_ZOOM_THRESHOLDS,
  } = params;

  const safeRadius = Math.max(10, boundingRadius);
  const ratio = cameraDistance / safeRadius;

  if (hasFocusedNode && ratio <= thresholds.exitFocusRatio) {
    return "focus";
  }

  switch (currentTier) {
    case "universe":
      if (ratio < thresholds.enterFocusRatio) return "focus";
      if (ratio < thresholds.exitUniverseRatio) return "mid";
      return "universe";

    case "mid":
      if (ratio > thresholds.enterUniverseRatio) return "universe";
      if (ratio < thresholds.enterFocusRatio) return "focus";
      return "mid";

    case "focus":
      if (ratio > thresholds.enterUniverseRatio) return "universe";
      if (ratio > thresholds.exitFocusRatio) return "mid";
      return "focus";
  }
}
