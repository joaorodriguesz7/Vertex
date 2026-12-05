"use client";

import * as React from "react";
import { Bloom, DepthOfField, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import type { InteractionState, QualityProfileConfig } from "../types";

interface PostProcessingRigProps {
  profile: QualityProfileConfig;
  cameraState: InteractionState;
  reducedMotion: boolean;
}

/**
 * Pós-processamento seletivo editorial:
 * - Selective HDR Bloom via luminanceThreshold > 1.0 (apenas nós/arestas focados emitem > 1.0)
 * - DepthOfField suave apenas no estado focused/inspecting em perfis Ultra/High
 * - ACES Filmic ToneMapping consistente
 * - Labels ficam no DOM overlay FORA deste pipeline para legibilidade 100% nítida
 */
export function PostProcessingRig({
  profile,
  cameraState,
  reducedMotion,
}: PostProcessingRigProps) {
  if (profile.bloomMode === "off") {
    return null;
  }

  const enableDof =
    !reducedMotion &&
    profile.dofOnFocus &&
    (cameraState === "focused" || cameraState === "inspecting");

  if (enableDof) {
    return (
      <EffectComposer multisampling={profile.id === "ultra" ? 4 : 0}>
        <Bloom
          mipmapBlur
          luminanceThreshold={profile.bloomThreshold}
          luminanceSmoothing={0.22}
          intensity={profile.bloomIntensity}
          radius={profile.bloomMode === "selective" ? 0.62 : 0.45}
        />
        <DepthOfField
          focusDistance={0.015}
          focalLength={0.045}
          bokehScale={profile.dofBokehScale}
        />
        <Vignette offset={0.24} darkness={0.44} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    );
  }

  return (
    <EffectComposer multisampling={profile.id === "ultra" ? 4 : 0}>
      <Bloom
        mipmapBlur
        luminanceThreshold={profile.bloomThreshold}
        luminanceSmoothing={0.22}
        intensity={profile.bloomIntensity}
        radius={profile.bloomMode === "selective" ? 0.62 : 0.45}
      />
      <Vignette offset={0.24} darkness={0.44} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
