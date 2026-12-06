"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { QualityProfileConfig, Vec3 } from "../types";
import {
  createFocusConeMaterial,
  createVolumetricDomeMaterial,
} from "../shaders/volumetric-cone.glsl";
import { createAmbientParticlesMaterial } from "../shaders/ambient-particles.glsl";

interface AtmosphereRigProps {
  profile: QualityProfileConfig;
  reducedMotion: boolean;
  focusPosition: Vec3 | null;
  boundingRadius: number;
}

const BASE_PARTICLE_COUNT = 520;

function seededRand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function AtmosphereRig({
  profile,
  reducedMotion,
  focusPosition,
  boundingRadius,
}: AtmosphereRigProps) {
  const { gl } = useThree();
  const focusLightRef = React.useRef<THREE.PointLight | null>(null);
  const coneMeshRef = React.useRef<THREE.Mesh | null>(null);
  const smoothFocusRef = React.useRef(new THREE.Vector3(0, 0, 0));
  const smoothStrengthRef = React.useRef(0);

  const domeGeometry = React.useMemo(() => new THREE.SphereGeometry(240, 32, 24), []);
  const domeMaterial = React.useMemo(() => createVolumetricDomeMaterial(), []);
  const domeMeshRef = React.useRef<THREE.Mesh | null>(null);

  const coneGeometry = React.useMemo(() => new THREE.ConeGeometry(5.2, 16, 28, 1, true), []);
  const coneMaterial = React.useMemo(() => createFocusConeMaterial(), []);

  // Subtle architectural equatorial compass rings grounding 3D depth perception
  const compassGeometry = React.useMemo(() => {
    const outerRadius = Math.max(22, boundingRadius * 1.15);
    const ringRadii = [outerRadius * 0.42, outerRadius * 0.72, outerRadius];
    const segments = 96;
    const pts: number[] = [];

    for (const r of ringRadii) {
      for (let i = 0; i < segments; i += 1) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        pts.push(
          Math.cos(a0) * r,
          0,
          Math.sin(a0) * r,
          Math.cos(a1) * r,
          0,
          Math.sin(a1) * r,
        );
      }
    }

    // 4 cardinal hairline axes
    pts.push(
      -outerRadius,
      0,
      0,
      outerRadius,
      0,
      0,
      0,
      0,
      -outerRadius,
      0,
      0,
      outerRadius,
    );

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [boundingRadius]);

  const compassMaterial = React.useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: new THREE.Color("#6F89AF"),
        transparent: true,
        opacity: 0.11,
        depthWrite: false,
      }),
    [],
  );

  const particlesPointsRef = React.useRef<THREE.Points | null>(null);

  const particleCount = reducedMotion
    ? 0
    : Math.round(BASE_PARTICLE_COUNT * profile.particleMultiplier);

  const particlesGeometry = React.useMemo(() => {
    if (particleCount <= 0) return null;
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);
    const phases = new Float32Array(particleCount);
    const rng = seededRand(20261205);
    const spread = Math.max(48, boundingRadius * 2.6);

    for (let i = 0; i < particleCount; i += 1) {
      const u = rng() * 2 - 1;
      const theta = rng() * Math.PI * 2;
      const rad = (0.35 + 0.65 * Math.cbrt(rng())) * spread;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      positions[i * 3] = Math.cos(theta) * s * rad;
      positions[i * 3 + 1] = u * rad * 0.78;
      positions[i * 3 + 2] = Math.sin(theta) * s * rad;
      sizes[i] = 0.75 + rng() * 1.45;
      phases[i] = rng();
    }

    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    return geom;
  }, [particleCount, boundingRadius]);

  const particlesMaterial = React.useMemo(() => createAmbientParticlesMaterial(), []);

  React.useEffect(() => {
    return () => {
      domeGeometry.dispose();
      domeMaterial.dispose();
      coneGeometry.dispose();
      coneMaterial.dispose();
      compassMaterial.dispose();
      particlesMaterial.dispose();
    };
  }, [domeGeometry, domeMaterial, coneGeometry, coneMaterial, compassMaterial, particlesMaterial]);

  React.useEffect(() => {
    return () => {
      compassGeometry.dispose();
    };
  }, [compassGeometry]);

  React.useEffect(() => {
    return () => {
      particlesGeometry?.dispose();
    };
  }, [particlesGeometry]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const motionScale = reducedMotion ? 0 : 1;

    // Atualiza nível volumétrico conforme perfil
    const volLevel =
      profile.volumetricMode === "raymarch_reduced"
        ? 3
        : profile.volumetricMode === "approx_cone"
          ? 2
          : profile.volumetricMode === "halo"
            ? 1
            : 0;

    const domeMat = domeMeshRef.current?.material as THREE.ShaderMaterial | undefined;
    if (domeMat) {
      domeMat.uniforms.uTime!.value = elapsed;
      domeMat.uniforms.uMotionScale!.value = motionScale;
      domeMat.uniforms.uVolumeQuality!.value = volLevel;
    }

    const targetStrength = focusPosition ? 1 : 0;
    const lerpRate = reducedMotion ? 1 : Math.min(1, dt * 5.5);
    smoothStrengthRef.current += (targetStrength - smoothStrengthRef.current) * lerpRate;

    if (focusPosition) {
      smoothFocusRef.current.lerp(
        new THREE.Vector3(focusPosition[0], focusPosition[1], focusPosition[2]),
        lerpRate,
      );
      const dir = smoothFocusRef.current.clone();
      if (dir.lengthSq() > 0.001 && domeMat) {
        dir.normalize();
        (domeMat.uniforms.uFocusDir!.value as THREE.Vector3).copy(dir);
      }
    }
    if (domeMat) {
      domeMat.uniforms.uFocusStrength!.value = smoothStrengthRef.current;
    }

    if (focusLightRef.current) {
      focusLightRef.current.position.copy(smoothFocusRef.current);
      focusLightRef.current.intensity = smoothStrengthRef.current * 4.2;
    }

    if (coneMeshRef.current) {
      const showCone = volLevel >= 1 && smoothStrengthRef.current > 0.02;
      coneMeshRef.current.visible = showCone;
      if (showCone) {
        coneMeshRef.current.position.set(
          smoothFocusRef.current.x,
          smoothFocusRef.current.y + 6.5,
          smoothFocusRef.current.z,
        );
        const coneMat = coneMeshRef.current.material as THREE.ShaderMaterial;
        coneMat.uniforms.uIntensity!.value =
          smoothStrengthRef.current * (volLevel >= 2 ? 1.0 : 0.6);
      }
    }

    const pMat = particlesPointsRef.current?.material as THREE.ShaderMaterial | undefined;
    if (particlesGeometry && pMat) {
      pMat.uniforms.uTime!.value = elapsed;
      pMat.uniforms.uPixelRatio!.value = gl.getPixelRatio();
      pMat.uniforms.uMotionScale!.value = motionScale;
    }
  });

  return (
    <group name="vertex-atmosphere">
      <color attach="background" args={["#0F172A"]} />
      <fogExp2 attach="fog" args={["#0F172A", 0.0068]} />

      {/* Domo atmosférico procedural Midnight / Steel / Aurora */}
      <mesh
        ref={domeMeshRef}
        geometry={domeGeometry}
        material={domeMaterial}
        frustumCulled={false}
        renderOrder={-10}
      />

      {/* Iluminação editorial Steel + Aurora (sem sombras dinâmicas por nó) */}
      <ambientLight intensity={0.48} color="#94A3B8" />
      <directionalLight position={[28, 42, 24]} intensity={1.15} color="#E6EEFA" />
      <directionalLight position={[-32, -18, -26]} intensity={0.55} color="#C7C3F7" />

      {/* Luz dinâmica suave acompanhando o nó em foco */}
      <pointLight
        ref={focusLightRef}
        color="#8EB7FF"
        intensity={0}
        distance={26}
        decay={2}
      />

      {/* Cone volumétrico suave sobre o nó focado */}
      <mesh
        ref={coneMeshRef}
        geometry={coneGeometry}
        material={coneMaterial}
        visible={false}
        renderOrder={2}
      />

      {/* Bússola espacial arquitetural no plano inferior (ancora profundidade 3D sem poluir) */}
      <lineSegments
        geometry={compassGeometry}
        material={compassMaterial}
        position={[0, -Math.max(10, boundingRadius * 0.56), 0]}
        renderOrder={-5}
      />

      {/* Partículas GPU com baixa densidade e parallax sutil */}
      {particlesGeometry ? (
        <points
          ref={particlesPointsRef}
          geometry={particlesGeometry}
          material={particlesMaterial}
          frustumCulled={false}
          renderOrder={-4}
        />
      ) : null}
    </group>
  );
}
