"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import type { GraphNodeDTO, GraphNodeKind } from "@/modules/graph/domain/types";
import type { GraphLayoutResult } from "../types";
import {
  createFresnelNodeMaterial,
  updateFresnelNodeUniforms,
} from "../shaders/fresnel-node.glsl";
import {
  computeNodeRadiusScale,
  createHeroFocusMaterial,
  createSharedNodeGeometries,
  NODE_KIND_COLORS,
} from "../materials/node-materials";

interface NodeFieldProps {
  nodes: GraphNodeDTO[];
  layout: GraphLayoutResult;
  visibleNodeIds: Set<string>;
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  highlightedNodeIds: Set<string>;
  pathNodeIds: Set<string>;
  reducedMotion: boolean;
  onSelectNode: (nodeId: string) => void;
  onHoverNode: (nodeId: string | null) => void;
}

const NODE_KINDS: readonly GraphNodeKind[] = ["source", "concept", "note", "document", "canvas"];
const TAP_MAX_DISTANCE_PX = 7;
const TAP_MAX_DURATION_MS = 320;

interface KindBatch {
  kind: GraphNodeKind;
  nodes: GraphNodeDTO[];
}

export function NodeField({
  nodes,
  layout,
  visibleNodeIds,
  selectedNodeId,
  hoveredNodeId,
  highlightedNodeIds,
  pathNodeIds,
  reducedMotion,
  onSelectNode,
  onHoverNode,
}: NodeFieldProps) {
  const { invalidate } = useThree();
  const geometries = React.useMemo(() => createSharedNodeGeometries(), []);
  const materialsByKind = React.useMemo(
    () => ({
      source: createFresnelNodeMaterial({ refractionStrength: 0.88 }),
      concept: createFresnelNodeMaterial({ refractionStrength: 0.62 }),
      note: createFresnelNodeMaterial({ refractionStrength: 0.52 }),
      document: createFresnelNodeMaterial({ refractionStrength: 0.48 }),
      canvas: createFresnelNodeMaterial({ refractionStrength: 0.7 }),
    }),
    [],
  );
  const heroMaterial = React.useMemo(() => createHeroFocusMaterial(), []);
  const haloMaterial = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#8EB7FF"),
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const secondaryHaloMaterial = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#F3E4EC"),
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const heroCoreMaterial = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#E5EEFF"),
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  // Dispose completo de geometrias e materiais ao desmontar
  React.useEffect(() => {
    return () => {
      geometries.dispose();
      for (const kind of NODE_KINDS) {
        materialsByKind[kind].dispose();
      }
      heroMaterial.dispose();
      haloMaterial.dispose();
      secondaryHaloMaterial.dispose();
      heroCoreMaterial.dispose();
    };
  }, [geometries, materialsByKind, heroMaterial, haloMaterial, secondaryHaloMaterial, heroCoreMaterial]);

  const batches = React.useMemo<KindBatch[]>(() => {
    const grouped: Record<GraphNodeKind, GraphNodeDTO[]> = {
      source: [],
      concept: [],
      note: [],
      document: [],
      canvas: [],
    };
    for (const node of nodes) {
      if (!visibleNodeIds.has(node.id)) continue;
      if (!layout.indexById.has(node.id)) continue;
      grouped[node.kind].push(node);
    }
    return NODE_KINDS.map((kind) => ({ kind, nodes: grouped[kind] }));
  }, [nodes, visibleNodeIds, layout]);

  const meshRefs = React.useRef<Record<GraphNodeKind, THREE.InstancedMesh | null>>({
    source: null,
    concept: null,
    note: null,
    document: null,
    canvas: null,
  });

  const heroGroupRef = React.useRef<THREE.Group | null>(null);
  const heroRingRef = React.useRef<THREE.Mesh | null>(null);
  const heroSecondaryRingRef = React.useRef<THREE.Mesh | null>(null);
  const heroCoreRef = React.useRef<THREE.Mesh | null>(null);

  // Rastreia pointerDown para distinguir tap/clique de drag de órbita
  const pointerDownRef = React.useRef<{ x: number; y: number; t: number; nodeId: string } | null>(
    null,
  );

  const selectedNode = React.useMemo(
    () => (selectedNodeId ? nodes.find((n) => n.id === selectedNodeId) ?? null : null),
    [nodes, selectedNodeId],
  );

  // Atualiza matrizes e atributos de instância quando layout ou seleção discreta mudam (fora do useFrame!)
  React.useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const hasContextFilter = highlightedNodeIds.size > 0 || pathNodeIds.size > 0;

    for (const batch of batches) {
      const mesh = meshRefs.current[batch.kind];
      if (!mesh || batch.nodes.length === 0) continue;

      const count = batch.nodes.length;
      const colorArray = new Float32Array(count * 3);
      const stateArray = new Float32Array(count * 4);
      const baseHex = NODE_KIND_COLORS[batch.kind];

      for (let i = 0; i < count; i += 1) {
        const node = batch.nodes[i]!;
        const layoutIdx = layout.indexById.get(node.id);
        if (layoutIdx === undefined) continue;

        const x = layout.positions[layoutIdx * 3]!;
        const y = layout.positions[layoutIdx * 3 + 1]!;
        const z = layout.positions[layoutIdx * 3 + 2]!;
        const scale = computeNodeRadiusScale(node.kind, node.centrality);

        dummy.position.set(x, y, z);
        // Rotação sutil determinística por índice para variedade geométrica nas facetas
        dummy.rotation.set(
          ((layoutIdx * 0.37) % 1) * Math.PI * 0.5,
          ((layoutIdx * 0.61) % 1) * Math.PI,
          0,
        );
        // Esconde a instância do nó selecionado porque ele ganha o Hero PBR mesh de alta precisão
        const effectiveScale = node.id === selectedNodeId ? 0.0001 : scale;
        dummy.scale.setScalar(effectiveScale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        color.set(baseHex);
        // Leve variação tonal por cluster para riqueza editorial sem virar arco-íris
        const clusterHash =
          node.clusterId.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 7;
        color.offsetHSL((clusterHash - 3) * 0.014, 0, (node.centrality - 0.3) * 0.08);
        colorArray[i * 3] = color.r;
        colorArray[i * 3 + 1] = color.g;
        colorArray[i * 3 + 2] = color.b;

        const isSelected = node.id === selectedNodeId;
        const isHovered = node.id === hoveredNodeId;
        const isPath = pathNodeIds.has(node.id);
        const isHighlighted = isSelected || isPath || highlightedNodeIds.has(node.id);
        const isDimmed = hasContextFilter && !isHighlighted && !isHovered;

        stateArray[i * 4] = isSelected ? 1.0 : isPath ? 0.92 : isHighlighted ? 0.55 : 0;
        stateArray[i * 4 + 1] = isHovered ? 1.0 : 0;
        stateArray[i * 4 + 2] = isDimmed ? 1.0 : 0;
        stateArray[i * 4 + 3] = (layoutIdx * 0.137) % 1;
      }

      mesh.instanceMatrix.needsUpdate = true;
      mesh.geometry.setAttribute("aColor", new THREE.InstancedBufferAttribute(colorArray, 3));
      mesh.geometry.setAttribute("aState", new THREE.InstancedBufferAttribute(stateArray, 4));
      mesh.computeBoundingSphere();
    }
    invalidate();
  }, [batches, layout, selectedNodeId, hoveredNodeId, highlightedNodeIds, pathNodeIds, invalidate]);

  // Atualiza cursor via efeito limpo (sem mutação imperativa dentro de handlers de render)
  React.useEffect(() => {
    document.body.style.cursor = hoveredNodeId ? "pointer" : "auto";
    return () => {
      document.body.style.cursor = "auto";
    };
  }, [hoveredNodeId]);

  // Atualiza apenas uniforms leves por frame via refs (zero setState!)
  useFrame((state) => {
    const elapsed = state.clock.getElapsedTime();
    const motionScale = reducedMotion ? 0 : 1;

    for (const kind of NODE_KINDS) {
      const mat = meshRefs.current[kind]?.material as THREE.ShaderMaterial | undefined;
      updateFresnelNodeUniforms(mat, elapsed, motionScale);
    }

    if (heroGroupRef.current && selectedNode) {
      const idx = layout.indexById.get(selectedNode.id);
      if (idx !== undefined) {
        const x = layout.positions[idx * 3]!;
        const y = layout.positions[idx * 3 + 1]!;
        const z = layout.positions[idx * 3 + 2]!;
        const scale = computeNodeRadiusScale(selectedNode.kind, selectedNode.centrality) * 1.18;
        heroGroupRef.current.position.set(x, y, z);
        heroGroupRef.current.scale.setScalar(scale);
        if (!reducedMotion) {
          heroGroupRef.current.rotation.y = elapsed * 0.35;
          heroGroupRef.current.rotation.x = Math.sin(elapsed * 0.45) * 0.14;
        }
      }
    }

    if (heroRingRef.current && !reducedMotion) {
      heroRingRef.current.rotation.z = -elapsed * 0.42;
      heroRingRef.current.rotation.x = Math.PI * 0.38 + Math.sin(elapsed * 0.6) * 0.08;
    }

    if (heroSecondaryRingRef.current && !reducedMotion) {
      heroSecondaryRingRef.current.rotation.z = elapsed * 0.28;
      heroSecondaryRingRef.current.rotation.y = elapsed * 0.24;
    }

    if (heroCoreRef.current && !reducedMotion) {
      heroCoreRef.current.rotation.y = -elapsed * 0.72;
      heroCoreRef.current.rotation.x = elapsed * 0.45;
    }
  });

  const handlePointerDown = (batch: KindBatch, event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (event.instanceId === undefined) return;
    const node = batch.nodes[event.instanceId];
    if (!node) return;
    pointerDownRef.current = {
      x: event.clientX,
      y: event.clientY,
      t: event.nativeEvent.timeStamp,
      nodeId: node.id,
    };
  };

  const handlePointerUp = (batch: KindBatch, event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    const down = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!down || event.instanceId === undefined) return;

    const node = batch.nodes[event.instanceId];
    if (!node || node.id !== down.nodeId) return;

    const dist = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    const dt = event.nativeEvent.timeStamp - down.t;
    if (dist <= TAP_MAX_DISTANCE_PX && dt <= TAP_MAX_DURATION_MS) {
      onSelectNode(node.id);
    }
  };

  const handlePointerMove = (batch: KindBatch, event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (event.instanceId === undefined) return;
    const node = batch.nodes[event.instanceId];
    if (!node) return;
    if (hoveredNodeId !== node.id) {
      onHoverNode(node.id);
    }
  };

  const handlePointerOut = () => {
    if (hoveredNodeId !== null) {
      onHoverNode(null);
    }
  };

  return (
    <group name="vertex-node-field">
      {batches.map((batch) => {
        if (batch.nodes.length === 0) return null;
        return (
          <instancedMesh
            key={`${batch.kind}-${batch.nodes.length}`}
            ref={(el) => {
              meshRefs.current[batch.kind] = el;
            }}
            args={[geometries[batch.kind], materialsByKind[batch.kind], batch.nodes.length]}
            frustumCulled={false}
            onPointerDown={(e) => handlePointerDown(batch, e)}
            onPointerUp={(e) => handlePointerUp(batch, e)}
            onPointerMove={(e) => handlePointerMove(batch, e)}
            onPointerOut={handlePointerOut}
          />
        );
      })}

      {/* Hero PBR mesh dedicado para o nó atualmente focado */}
      {selectedNode && visibleNodeIds.has(selectedNode.id) ? (
        <group
          ref={heroGroupRef}
          name="vertex-hero-focused-node"
          onClick={(e) => {
            e.stopPropagation();
            onSelectNode(selectedNode.id);
          }}
        >
          <mesh geometry={geometries[selectedNode.kind]} material={heroMaterial} />
          <mesh
            ref={heroCoreRef}
            geometry={geometries.focusCore}
            material={heroCoreMaterial}
          />
          <mesh
            ref={heroRingRef}
            geometry={geometries.focusHalo}
            material={haloMaterial}
            rotation={[Math.PI * 0.38, 0, 0]}
          />
          <mesh
            ref={heroSecondaryRingRef}
            geometry={geometries.focusHaloSecondary}
            material={secondaryHaloMaterial}
            rotation={[Math.PI * 0.64, Math.PI * 0.22, 0]}
          />
        </group>
      ) : null}
    </group>
  );
}
