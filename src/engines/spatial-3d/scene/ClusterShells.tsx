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

const CLUSTER_MEMBRANE_VERTEX = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CLUSTER_MEMBRANE_FRAGMENT = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  uniform vec3 uColor;
  uniform float uOpacity;

  void main() {
    float ndotv = abs(dot(normalize(vNormalWorld), normalize(vViewDir)));
    float rim = pow(1.0 - ndotv, 2.6);
    float alpha = rim * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

/**
 * Membranas Fresnel translúcidas com anel equatorial discreto para agrupamentos espaciais
 * no modo Cluster (substitui wireframe bruto por vidro atmosférico editorial).
 */
export function ClusterShells({
  clusters,
  mode,
  zoomTier,
  activeClusterId,
  onSelectCluster,
}: ClusterShellsProps) {
  const showShells = mode === "cluster";
  void zoomTier;
  const clusterList = React.useMemo(() => Object.values(clusters), [clusters]);

  const shellGeometry = React.useMemo(() => new THREE.SphereGeometry(1, 28, 20), []);
  const ringGeometry = React.useMemo(() => new THREE.TorusGeometry(1.0, 0.008, 8, 64), []);

  const membraneMaterial = React.useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CLUSTER_MEMBRANE_VERTEX,
        fragmentShader: CLUSTER_MEMBRANE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color("#6F89AF") },
          uOpacity: { value: 0.24 },
        },
      }),
    [],
  );

  const activeMembraneMaterial = React.useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CLUSTER_MEMBRANE_VERTEX,
        fragmentShader: CLUSTER_MEMBRANE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color("#8EB7FF") },
          uOpacity: { value: 0.44 },
        },
      }),
    [],
  );

  const ringMaterial = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#8EA6C7"),
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    [],
  );

  const activeRingMaterial = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#C7C3F7"),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    [],
  );

  React.useEffect(() => {
    return () => {
      shellGeometry.dispose();
      ringGeometry.dispose();
      membraneMaterial.dispose();
      activeMembraneMaterial.dispose();
      ringMaterial.dispose();
      activeRingMaterial.dispose();
    };
  }, [
    shellGeometry,
    ringGeometry,
    membraneMaterial,
    activeMembraneMaterial,
    ringMaterial,
    activeRingMaterial,
  ]);

  if (!showShells || clusterList.length <= 1) return null;

  return (
    <group name="vertex-cluster-shells">
      {clusterList.map((cluster) => {
        const isActive = activeClusterId === cluster.clusterId;
        return (
          <group
            key={cluster.clusterId}
            position={cluster.centroid}
            scale={[cluster.radius, cluster.radius, cluster.radius]}
          >
            <mesh
              geometry={shellGeometry}
              material={isActive ? activeMembraneMaterial : membraneMaterial}
              renderOrder={-2}
              onClick={(e) => {
                if (mode !== "cluster") return;
                e.stopPropagation();
                onSelectCluster(cluster.clusterId);
              }}
            />
            <mesh
              geometry={ringGeometry}
              material={isActive ? activeRingMaterial : ringMaterial}
              rotation={[Math.PI * 0.5, 0, 0]}
              renderOrder={-2}
            />
          </group>
        );
      })}
    </group>
  );
}
