import type { QualityProfileId } from "../types";
import { INITIAL_AUTO_PROFILE, stepQualityProfile } from "./profiles";

export interface GovernorThresholds {
  warmupMs: number;
  downgradeFrameMs: number;
  downgradeSustainMs: number;
  upgradeFrameMs: number;
  upgradeSustainMs: number;
  cooldownMs: number;
  windowSize: number;
}

export const DEFAULT_GOVERNOR_THRESHOLDS: GovernorThresholds = {
  warmupMs: 2000,
  downgradeFrameMs: 22,
  downgradeSustainMs: 3000,
  upgradeFrameMs: 14,
  upgradeSustainMs: 10000,
  cooldownMs: 10000,
  windowSize: 45,
};

export interface GovernorStepResult {
  profile: QualityProfileId;
  changed: boolean;
  reason?: "downgrade_sustained_high_frametime" | "upgrade_sustained_headroom";
  rollingAvgMs: number;
}

/**
 * Governador adaptativo de qualidade gráfica (ADR-0004):
 * - Inicia em Balanced
 * - Aguarda warmup (~2s)
 * - Se média móvel > 22ms sustentada por ~3s -> reduz um nível
 * - Se média móvel < 14ms sustentada por ~10s -> testa subir um nível
 * - Cooldown de 10s entre transições para evitar oscilação
 */
export class AdaptiveQualityGovernor {
  private profile: QualityProfileId;
  private readonly thresholds: GovernorThresholds;
  private samples: number[] = [];
  private elapsedMs = 0;
  private highDurationMs = 0;
  private lowDurationMs = 0;
  private cooldownRemainingMs = 0;

  constructor(
    initialProfile: QualityProfileId = INITIAL_AUTO_PROFILE,
    thresholds: Partial<GovernorThresholds> = {},
  ) {
    this.profile = initialProfile;
    this.thresholds = { ...DEFAULT_GOVERNOR_THRESHOLDS, ...thresholds };
  }

  getProfile(): QualityProfileId {
    return this.profile;
  }

  reset(profile: QualityProfileId = INITIAL_AUTO_PROFILE): void {
    this.profile = profile;
    this.samples = [];
    this.elapsedMs = 0;
    this.highDurationMs = 0;
    this.lowDurationMs = 0;
    this.cooldownRemainingMs = 0;
  }

  recordFrame(deltaMs: number): GovernorStepResult {
    // Clamp para descartar saltos artificiais de tab oculta / breakpoint
    const clampedMs = Math.max(1, Math.min(deltaMs, 120));
    this.elapsedMs += clampedMs;

    this.samples.push(clampedMs);
    if (this.samples.length > this.thresholds.windowSize) {
      this.samples.shift();
    }

    const rollingAvgMs =
      this.samples.reduce((sum, v) => sum + v, 0) / Math.max(1, this.samples.length);

    if (this.elapsedMs < this.thresholds.warmupMs) {
      return { profile: this.profile, changed: false, rollingAvgMs };
    }

    if (this.cooldownRemainingMs > 0) {
      this.cooldownRemainingMs = Math.max(0, this.cooldownRemainingMs - clampedMs);
      this.highDurationMs = 0;
      this.lowDurationMs = 0;
      return { profile: this.profile, changed: false, rollingAvgMs };
    }

    if (rollingAvgMs > this.thresholds.downgradeFrameMs) {
      this.highDurationMs += clampedMs;
      this.lowDurationMs = 0;

      if (this.highDurationMs >= this.thresholds.downgradeSustainMs) {
        const next = stepQualityProfile(this.profile, "down");
        this.highDurationMs = 0;
        if (next !== this.profile) {
          this.profile = next;
          this.cooldownRemainingMs = this.thresholds.cooldownMs;
          this.samples = [];
          return {
            profile: this.profile,
            changed: true,
            reason: "downgrade_sustained_high_frametime",
            rollingAvgMs,
          };
        }
      }
    } else if (rollingAvgMs < this.thresholds.upgradeFrameMs) {
      this.lowDurationMs += clampedMs;
      this.highDurationMs = 0;

      if (this.lowDurationMs >= this.thresholds.upgradeSustainMs) {
        const next = stepQualityProfile(this.profile, "up");
        this.lowDurationMs = 0;
        if (next !== this.profile) {
          this.profile = next;
          this.cooldownRemainingMs = this.thresholds.cooldownMs;
          this.samples = [];
          return {
            profile: this.profile,
            changed: true,
            reason: "upgrade_sustained_headroom",
            rollingAvgMs,
          };
        }
      }
    } else {
      // Zona neutra: decai contadores gradualmente sem zerar abruptamente
      this.highDurationMs = Math.max(0, this.highDurationMs - clampedMs * 0.5);
      this.lowDurationMs = Math.max(0, this.lowDurationMs - clampedMs * 0.5);
    }

    return { profile: this.profile, changed: false, rollingAvgMs };
  }
}
