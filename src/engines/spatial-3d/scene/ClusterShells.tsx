"use client";

import * as React from "react";
import * as THREE from "three";
import type { GraphExplorationMode } from "@/modules/graph/domain/types";
import type { GraphClusterLayout, SemanticZoomTier } from "../types";

interface ClusterShellsProps {
  clusters: Record<string, GraphClusterLayout>;
  mode: GraphExplorationMode;
  zoomTier: SemanticZoomTier;
  activeClusterId: string | null;
  onSelectCluster: (clusterId: string) => void;
}

/**
 * Envelopes espaciais discretos dos agrupamentos (visíveis no modo Cluster
 * ou em zoom distante Universe) para leitura estrutural imediata.
 */
export function ClusterShells({
  clusters,
  mode,
  zoomTier,
  activeClusterId,
  onSelectCluster,
}: ClusterShellsProps) {
  // Envelopes sutis exibidos exclusivamente no modo Cluster para não competir com arestas no Universo
  const showShells = mode === "cluster";
  void zoomTier;
  const clusterList = React.useMemo(() => Object.values(clusters), [clusters]);

  const shellGeometry = React.useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const wireMaterial = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#6F89AF"),
        wireframe: true,
        transparent: true,
        opacity: 0.09,
        depthWrite: false,
      }),
    [],
  );
  const activeWireMaterial = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#8EB7FF"),
        wireframe: true,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    [],
  );

  React.useEffect(() => {
    return () => {
      shellGeometry.dispose();
      wireMaterial.dispose();
      activeWireMaterial.dispose();
    };
  }, [shellGeometry, wireMaterial, activeWireMaterial]);

  if (!showShells || clusterList.length <= 1) return null;

  return (
    <group name="vertex-cluster-shells">
      {clusterList.map((cluster) => {
        const isActive = activeClusterId === cluster.clusterId;
        return (
          <mesh
            key={cluster.clusterId}
            position={cluster.centroid}
            scale={[cluster.radius, cluster.radius, cluster.radius]}
            geometry={shellGeometry}
            material={isActive ? activeWireMaterial : wireMaterial}
            renderOrder={-2}
            onClick={(e) => {
              if (mode !== "cluster") return;
              e.stopPropagation();
              onSelectCluster(cluster.clusterId);
            }}
          />
        );
      })}
    </group>
  );
}
