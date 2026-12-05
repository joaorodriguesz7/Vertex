import type { QualityPreference, QualityProfileConfig, QualityProfileId } from "../types";

export const QUALITY_PROFILE_ORDER: readonly QualityProfileId[] = [
  "performance",
  "balanced",
  "high",
  "ultra",
];

export const QUALITY_PROFILES: Record<QualityProfileId, QualityProfileConfig> = {
  ultra: {
    id: "ultra",
    label: "Ultra",
    dprCap: 1.75,
    bloomMode: "selective",
    bloomIntensity: 0.72,
    bloomThreshold: 1.02,
    dofOnFocus: true,
    dofBokehScale: 2.2,
    volumetricMode: "raymarch_reduced",
    particleMultiplier: 1.0,
    antialias: true,
    maxLabels: 26,
  },
  high: {
    id: "high",
    label: "High",
    dprCap: 1.5,
    bloomMode: "selective",
    bloomIntensity: 0.56,
    bloomThreshold: 1.06,
    dofOnFocus: true,
    dofBokehScale: 1.45,
    volumetricMode: "approx_cone",
    particleMultiplier: 0.65,
    antialias: true,
    maxLabels: 22,
  },
  balanced: {
    id: "balanced",
    label: "Balanced",
    dprCap: 1.25,
    bloomMode: "light",
    bloomIntensity: 0.36,
    bloomThreshold: 1.12,
    dofOnFocus: false,
    dofBokehScale: 0,
    volumetricMode: "halo",
    particleMultiplier: 0.35,
    antialias: true,
    maxLabels: 18,
  },
  performance: {
    id: "performance",
    label: "Performance",
    dprCap: 1.0,
    bloomMode: "off",
    bloomIntensity: 0,
    bloomThreshold: 1.5,
    dofOnFocus: false,
    dofBokehScale: 0,
    volumetricMode: "off",
    particleMultiplier: 0,
    antialias: false,
    maxLabels: 14,
  },
};

export const INITIAL_AUTO_PROFILE: QualityProfileId = "balanced";

export const GRAPH_QUALITY_STORAGE_KEY = "vertex:graph-quality-preference";

export function resolveEffectiveProfileConfig(
  profileId: QualityProfileId,
  reducedMotion: boolean,
): QualityProfileConfig {
  const base = QUALITY_PROFILES[profileId];
  if (!reducedMotion) return base;

  // prefers-reduced-motion tem precedência absoluta sobre presets
  return {
    ...base,
    dofOnFocus: false,
    dofBokehScale: 0,
    particleMultiplier: 0,
    volumetricMode: base.volumetricMode === "off" ? "off" : "halo",
  };
}

export function stepQualityProfile(
  current: QualityProfileId,
  direction: "up" | "down",
): QualityProfileId {
  const idx = QUALITY_PROFILE_ORDER.indexOf(current);
  if (idx === -1) return "balanced";
  if (direction === "down") {
    return QUALITY_PROFILE_ORDER[Math.max(0, idx - 1)]!;
  }
  return QUALITY_PROFILE_ORDER[Math.min(QUALITY_PROFILE_ORDER.length - 1, idx + 1)]!;
}

export function readStoredQualityPreference(): QualityPreference {
  if (typeof window === "undefined") return "auto";
  try {
    const raw = window.localStorage.getItem(GRAPH_QUALITY_STORAGE_KEY);
    if (
      raw === "auto" ||
      raw === "ultra" ||
      raw === "high" ||
      raw === "balanced" ||
      raw === "performance"
    ) {
      return raw;
    }
  } catch {
    // storage indisponível
  }
  return "auto";
}

export function writeStoredQualityPreference(pref: QualityPreference): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GRAPH_QUALITY_STORAGE_KEY, pref);
  } catch {
    // storage indisponível
  }
}
