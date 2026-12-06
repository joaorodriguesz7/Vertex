import * as THREE from "three";
import type { GraphNodeKind } from "@/modules/graph/domain/types";

/**
 * Paleta Steel Sky / Aurora calibrada para Midnight #0F172A.
 * Diferenciação por FORMA + cor + legenda (nunca apenas cor).
 */
export const NODE_KIND_COLORS: Record<GraphNodeKind, string> = {
  source: "#8EB7FF", // Aurora Blue — corpo facetado translúcido
  concept: "#C7C3F7", // Aurora Lavender — esfera geodésica
  note: "#80D6AA", // Editorial Sage — cápsula/placa
  document: "#F3E4EC", // Aurora Pearl — sólido retangular
  canvas: "#F1C27A", // Warm Amber — marcador espacial toroidal
};

export const NODE_KIND_SHAPES_DESCRIPTION: Record<GraphNodeKind, string> = {
  source: "Poliedro facetado com núcleo translúcido",
  concept: "Esfera geodésica",
  note: "Cápsula editorial",
  document: "Sólido retangular",
  canvas: "Anel espacial",
};

export interface SharedNodeGeometries {
  source: THREE.BufferGeometry;
  concept: THREE.BufferGeometry;
  note: THREE.BufferGeometry;
  document: THREE.BufferGeometry;
  canvas: THREE.BufferGeometry;
  focusHalo: THREE.BufferGeometry;
  focusHaloSecondary: THREE.BufferGeometry;
  focusCore: THREE.BufferGeometry;
  dispose: () => void;
}

/**
 * Cria o conjunto de geometrias compartilhadas por tipo de nó.
 * Chamado uma vez por montagem de cena e liberado integralmente no unmount.
 */
export function createSharedNodeGeometries(): SharedNodeGeometries {
  // Fontes: poliedro cristalino refinado (subdivisão 1 para reflexão Fresnel editorial suave)
  const source = new THREE.IcosahedronGeometry(0.92, 1);
  // Conceitos: esferas geodésicas limpas
  const concept = new THREE.SphereGeometry(0.68, 24, 18);
  // Notas: cápsula editorial elegante
  const note = new THREE.CapsuleGeometry(0.38, 0.58, 10, 18);
  // Documentos: sólido retangular arquitetural
  const document = new THREE.BoxGeometry(0.86, 1.16, 0.24);
  // Canvas: marcador espacial toroidal facetado
  const canvas = new THREE.TorusGeometry(0.64, 0.15, 16, 32);
  // Anéis giroscópicos de precisão para o nó focado
  const focusHalo = new THREE.TorusGeometry(1.46, 0.022, 12, 64);
  const focusHaloSecondary = new THREE.TorusGeometry(1.74, 0.014, 10, 64);
  const focusCore = new THREE.OctahedronGeometry(0.42, 0);

  return {
    source,
    concept,
    note,
    document,
    canvas,
    focusHalo,
    focusHaloSecondary,
    focusCore,
    dispose: () => {
      source.dispose();
      concept.dispose();
      note.dispose();
      document.dispose();
      canvas.dispose();
      focusHalo.dispose();
      focusHaloSecondary.dispose();
      focusCore.dispose();
    },
  };
}

export function createHeroFocusMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#DCE8FF"),
    emissive: new THREE.Color("#8EB7FF"),
    emissiveIntensity: 0.48,
    roughness: 0.12,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.92,
    toneMapped: false,
  });
}

export function computeNodeRadiusScale(kind: GraphNodeKind, centrality: number): number {
  const clamped = Math.max(0, Math.min(1, centrality));
  const baseByKind: Record<GraphNodeKind, number> = {
    source: 1.06,
    concept: 0.92,
    note: 0.94,
    document: 0.98,
    canvas: 1.0,
  };
  // Limite estrito de escala (1.0x a 1.68x) conforme Creative Engineering Blueprint
  return baseByKind[kind] * (0.95 + clamped * 0.68);
}
