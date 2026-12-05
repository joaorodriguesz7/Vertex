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
  dispose: () => void;
}

/**
 * Cria o conjunto de geometrias compartilhadas por tipo de nó.
 * Chamado uma vez por montagem de cena e liberado integralmente no unmount.
 */
export function createSharedNodeGeometries(): SharedNodeGeometries {
  // Fontes: poliedro facetado icosaédrico (leitura cristalina com shader Fresnel)
  const source = new THREE.IcosahedronGeometry(0.92, 0);
  // Conceitos: esferas menores
  const concept = new THREE.SphereGeometry(0.66, 20, 16);
  // Notas: cápsula suave
  const note = new THREE.CapsuleGeometry(0.38, 0.56, 8, 16);
  // Documentos: sólido retangular editorial
  const document = new THREE.BoxGeometry(0.86, 1.14, 0.28);
  // Canvas: marcador espacial distinto (torus facetado limpo)
  const canvas = new THREE.TorusGeometry(0.64, 0.16, 12, 24);
  // Anel orbital sutil para o nó em foco
  const focusHalo = new THREE.RingGeometry(1.38, 1.48, 48);

  return {
    source,
    concept,
    note,
    document,
    canvas,
    focusHalo,
    dispose: () => {
      source.dispose();
      concept.dispose();
      note.dispose();
      document.dispose();
      canvas.dispose();
      focusHalo.dispose();
    },
  };
}

export function createHeroFocusMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#DCE8FF"),
    emissive: new THREE.Color("#8EB7FF"),
    emissiveIntensity: 0.42,
    roughness: 0.18,
    metalness: 0.14,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    transparent: true,
    opacity: 0.96,
    toneMapped: false,
  });
}

export function computeNodeRadiusScale(kind: GraphNodeKind, centrality: number): number {
  const clamped = Math.max(0, Math.min(1, centrality));
  const baseByKind: Record<GraphNodeKind, number> = {
    source: 1.05,
    concept: 0.92,
    note: 0.94,
    document: 0.98,
    canvas: 1.0,
  };
  // Limite estrito de escala (1.0x a 1.68x) conforme Creative Engineering Blueprint
  return baseByKind[kind] * (0.95 + clamped * 0.68);
}
