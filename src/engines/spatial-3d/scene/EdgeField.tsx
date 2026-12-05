"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { GraphEdgeDTO } from "@/modules/graph/domain/types";
import type { GraphLayoutResult } from "../types";
import { createEdgeFlowMaterial } from "../shaders/edge-flow.glsl";

interface EdgeFieldProps {
  edges: GraphEdgeDTO[];
  layout: GraphLayoutResult;
  visibleNodeIds: Set<string>;
  showProposed: boolean;
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  highlightedEdgeIds: Set<string>;
  pathEdgeIds: Set<string>;
  reducedMotion: boolean;
}

/**
 * Renderiza TODAS as arestas em um único draw call (LineSegments + BufferGeometry)
 * com shader GLSL autoral: sólidas (confirmadas), tracejadas (sugeridas),
 * indicador manual e pulso animado restrito às conexões relevantes.
 */
export function EdgeField({
  edges,
  layout,
  visibleNodeIds,
  showProposed,
  selectedNodeId,
  hoveredNodeId,
  highlightedEdgeIds,
  pathEdgeIds,
  reducedMotion,
}: EdgeFieldProps) {
  const material = React.useMemo(() => createEdgeFlowMaterial(), []);
  const lineSegmentsRef = React.useRef<THREE.LineSegments | null>(null);

  const geometry = React.useMemo(() => {
    const filtered = edges.filter((edge) => {
      if (edge.status === "rejected") return false;
      if (!showProposed && edge.status === "proposed") return false;
      if (!visibleNodeIds.has(edge.fromNodeId) || !visibleNodeIds.has(edge.toNodeId)) return false;
      return layout.indexById.has(edge.fromNodeId) && layout.indexById.has(edge.toNodeId);
    });

    const vertexCount = filtered.length * 2;
    const positions = new Float32Array(vertexCount * 3);
    const progress = new Float32Array(vertexCount);
    const styles = new Float32Array(vertexCount);
    const active = new Float32Array(vertexCount);
    const dim = new Float32Array(vertexCount);

    const hasFocusContext =
      Boolean(selectedNodeId) || highlightedEdgeIds.size > 0 || pathEdgeIds.size > 0;

    for (let i = 0; i < filtered.length; i += 1) {
      const edge = filtered[i]!;
      const fromIdx = layout.indexById.get(edge.fromNodeId)!;
      const toIdx = layout.indexById.get(edge.toNodeId)!;

      const v0 = i * 2;
      const v1 = v0 + 1;

      positions[v0 * 3] = layout.positions[fromIdx * 3]!;
      positions[v0 * 3 + 1] = layout.positions[fromIdx * 3 + 1]!;
      positions[v0 * 3 + 2] = layout.positions[fromIdx * 3 + 2]!;

      positions[v1 * 3] = layout.positions[toIdx * 3]!;
      positions[v1 * 3 + 1] = layout.positions[toIdx * 3 + 1]!;
      positions[v1 * 3 + 2] = layout.positions[toIdx * 3 + 2]!;

      progress[v0] = 0;
      progress[v1] = 1;

      const styleVal =
        edge.status === "proposed" ? 1 : edge.origin === "manual" ? 2 : 0;
      styles[v0] = styleVal;
      styles[v1] = styleVal;

      const isPath = pathEdgeIds.has(edge.id);
      const touchesFocus =
        edge.fromNodeId === selectedNodeId ||
        edge.toNodeId === selectedNodeId ||
        edge.fromNodeId === hoveredNodeId ||
        edge.toNodeId === hoveredNodeId ||
        highlightedEdgeIds.has(edge.id);

      const activeVal = isPath ? 2 : touchesFocus ? 1 : 0;
      active[v0] = activeVal;
      active[v1] = activeVal;

      const dimVal = hasFocusContext && activeVal === 0 ? 1 : 0;
      dim[v0] = dimVal;
      dim[v1] = dimVal;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("aProgress", new THREE.BufferAttribute(progress, 1));
    geom.setAttribute("aStyle", new THREE.BufferAttribute(styles, 1));
    geom.setAttribute("aActive", new THREE.BufferAttribute(active, 1));
    geom.setAttribute("aDim", new THREE.BufferAttribute(dim, 1));
    geom.computeBoundingSphere();
    return geom;
  }, [
    edges,
    layout,
    visibleNodeIds,
    showProposed,
    selectedNodeId,
    hoveredNodeId,
    highlightedEdgeIds,
    pathEdgeIds,
  ]);

  React.useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  React.useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame((state) => {
    const mat = lineSegmentsRef.current?.material as THREE.ShaderMaterial | undefined;
    if (!mat) return;
    mat.uniforms.uTime!.value = state.clock.getElapsedTime();
    mat.uniforms.uMotionScale!.value = reducedMotion ? 0 : 1;
  });

  if ((geometry.attributes.position?.count ?? 0) === 0) {
    return null;
  }

  return (
    <lineSegments
      ref={lineSegmentsRef}
      geometry={geometry}
      material={material}
      frustumCulled={false}
      renderOrder={-1}
    />
  );
}
