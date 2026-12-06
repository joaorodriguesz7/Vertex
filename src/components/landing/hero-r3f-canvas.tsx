"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";

export type HeroStageFocus = "converge" | "source" | "connection" | "creation";

interface HeroR3FCanvasProps {
  focus: HeroStageFocus;
  onReady: () => void;
  onFallback: () => void;
}

const APEX_PRISM_VERTEX = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;
  varying float vHeight;

  void main() {
    vHeight = clamp((position.y + 1.4) / 2.8, 0.0, 1.0);
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPosition.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const APEX_PRISM_FRAGMENT = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vWorldPos;
  varying float vHeight;

  uniform float uTime;
  uniform float uHighlight;
  uniform vec3 uBaseSteel;
  uniform vec3 uAuroraPink;
  uniform vec3 uAuroraLavender;
  uniform vec3 uAuroraBlue;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(vViewDir);
    vec3 L1 = normalize(vec3(0.45, 0.65, 0.92));
    vec3 L2 = normalize(vec3(-0.68, 0.32, 0.45));

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float ndotl1 = clamp(dot(N, L1), 0.0, 1.0);
    float ndotl2 = clamp(dot(N, L2), 0.0, 1.0);

    // Sculpted anodized titanium-sapphire sheen + optical glass clearcoat
    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);
    float specSharp = pow(clamp(dot(N, H1), 0.0, 1.0), 64.0) * 0.78;
    float specBroad = pow(clamp(dot(N, H2), 0.0, 1.0), 14.0) * 0.34;

    // Iridescent Fresnel rim blending Steel Sky -> Aurora Blend
    float fresnel = pow(1.0 - ndotv, 2.0);
    float iridescence = 0.5 + 0.5 * sin(vHeight * 3.4 - uTime * 0.6 + dot(N, vec3(0.35, 0.8, 0.45)) * 2.0);
    vec3 auroraRim = mix(uAuroraBlue, uAuroraLavender, iridescence);
    auroraRim = mix(auroraRim, uAuroraPink, smoothstep(0.55, 1.0, vHeight) * 0.62);

    // Subtle internal luminous gradient rising toward the open apex
    float apexGlow = smoothstep(0.38, 1.0, vHeight) * (0.52 + 0.16 * sin(uTime * 1.4));
    vec3 faceGradient = mix(uBaseSteel * 0.78, mix(uBaseSteel, uAuroraBlue, 0.48), vHeight);

    vec3 body = faceGradient * (0.52 + 0.62 * ndotl1 + 0.32 * ndotl2);
    vec3 color = body
      + auroraRim * fresnel * (0.85 + uHighlight * 0.35)
      + auroraRim * apexGlow * 0.44
      + mix(uAuroraBlue, vec3(1.0), 0.65) * specSharp
      + uAuroraLavender * specBroad;

    gl_FragColor = vec4(color, 0.94);
  }
`;

const FILAMENT_VERTEX = /* glsl */ `
  attribute float aProgress;
  attribute float aSeed;

  varying float vProgress;
  varying float vSeed;

  void main() {
    vProgress = aProgress;
    vSeed = aSeed;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FILAMENT_FRAGMENT = /* glsl */ `
  varying float vProgress;
  varying float vSeed;

  uniform float uTime;
  uniform float uBoost;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;

  void main() {
    vec3 baseCol = mix(uColorA, uColorB, vProgress);
    baseCol = mix(baseCol, uColorC, smoothstep(0.65, 1.0, vProgress));

    float head = fract(uTime * (0.28 + vSeed * 0.1) + vSeed);
    float dist = abs(vProgress - head);
    dist = min(dist, 1.0 - dist);
    float packet = smoothstep(0.16, 0.0, dist);

    float edgeFade = smoothstep(0.0, 0.08, vProgress) * smoothstep(1.0, 0.92, vProgress);
    vec3 col = baseCol * (0.62 + uBoost * 0.25) + vec3(0.97, 0.93, 1.0) * packet * 1.15;
    float alpha = (0.26 + packet * 0.72) * edgeFade;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
  }
`;

const HORIZON_DOME_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vDir = normalize(wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const HORIZON_DOME_FRAGMENT = /* glsl */ `
  varying vec3 vDir;
  uniform float uTime;
  uniform vec3 uTint;

  void main() {
    vec3 d = normalize(vDir);
    vec3 midnight = vec3(0.039, 0.067, 0.133); // #0A1122
    vec3 steelDeep = vec3(0.082, 0.137, 0.235); // #15233C
    vec3 auroraBlue = vec3(0.557, 0.718, 1.0);
    vec3 auroraLav = vec3(0.780, 0.765, 0.969);
    vec3 auroraPink = vec3(0.953, 0.894, 0.925);

    float grad = smoothstep(-0.55, 0.65, d.y);
    vec3 col = mix(midnight, steelDeep, grad * 0.72);

    float band = exp(-abs(d.y - 0.12) * 3.8);
    float wave = 0.5 + 0.5 * sin(d.x * 2.8 + d.z * 2.1 + uTime * 0.18);
    vec3 aurora = mix(auroraBlue, auroraLav, wave);
    aurora = mix(aurora, auroraPink, smoothstep(0.6, 1.0, wave) * 0.45);
    aurora = mix(aurora, uTint, 0.22);

    col += aurora * band * 0.19;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const DUST_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  varying float vAlpha;
  varying float vPhase;
  uniform float uTime;
  uniform float uPixelRatio;

  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.28 + aPhase * 6.2831) * 0.14;
    p.x += cos(uTime * 0.22 + aPhase * 4.5) * 0.12;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = clamp((aSize * uPixelRatio * 26.0) / max(3.5, -mv.z), 1.2, 4.5);
    vAlpha = 0.22 + 0.22 * sin(uTime * 0.7 + aPhase * 6.2831);
    vPhase = aPhase;
    gl_Position = projectionMatrix * mv;
  }
`;

const DUST_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying float vPhase;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = length(c);
    if (d > 0.5) discard;
    float soft = pow(1.0 - d * 2.0, 2.2);
    vec3 col = mix(vec3(0.557, 0.718, 1.0), vec3(0.953, 0.894, 0.925), vPhase);
    gl_FragColor = vec4(col, soft * vAlpha);
  }
`;

interface SatelliteSpec {
  id: string;
  kind: "source" | "concept" | "note" | "document" | "canvas";
  position: [number, number, number];
  color: string;
  emissive: string;
  focusGroup: HeroStageFocus;
}

const SATELLITES: readonly SatelliteSpec[] = [
  {
    id: "sat-source",
    kind: "source",
    position: [-2.15, 0.52, 0.48],
    color: "#93C5FD",
    emissive: "#2563EB",
    focusGroup: "source",
  },
  {
    id: "sat-concept",
    kind: "concept",
    position: [-1.18, -0.95, 1.15],
    color: "#C7C3F7",
    emissive: "#6366F1",
    focusGroup: "connection",
  },
  {
    id: "sat-note",
    kind: "note",
    position: [2.05, 0.68, 0.35],
    color: "#80D6AA",
    emissive: "#059669",
    focusGroup: "creation",
  },
  {
    id: "sat-doc",
    kind: "document",
    position: [1.38, -0.88, 0.96],
    color: "#F3E4EC",
    emissive: "#94A3B8",
    focusGroup: "creation",
  },
  {
    id: "sat-canvas",
    kind: "canvas",
    position: [0.05, -1.25, -1.12],
    color: "#F1C27A",
    emissive: "#B45309",
    focusGroup: "connection",
  },
];

const FOCUS_CAMERA: Record<HeroStageFocus, { pos: [number, number, number]; look: [number, number, number]; tint: string }> = {
  converge: { pos: [0, 0.35, 6.2], look: [0, 0.05, 0], tint: "#8EB7FF" },
  source: { pos: [-2.35, 0.72, 5.1], look: [-0.72, 0.18, 0.2], tint: "#8EB7FF" },
  connection: { pos: [0.45, -0.58, 5.35], look: [-0.12, -0.25, 0.1], tint: "#C7C3F7" },
  creation: { pos: [2.3, 0.65, 5.15], look: [0.7, 0.05, 0.25], tint: "#F3E4EC" },
};

function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function HeroSpatialSculpture({
  focus,
  pointerRef,
  activeRef,
  onReady,
}: {
  focus: HeroStageFocus;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  activeRef: React.MutableRefObject<boolean>;
  onReady: () => void;
}) {
  const { gl } = useThree();
  const rootGroupRef = React.useRef<THREE.Group | null>(null);
  const bladeLeftRef = React.useRef<THREE.Mesh | null>(null);
  const coreRef = React.useRef<THREE.Mesh | null>(null);
  const ringOuterRef = React.useRef<THREE.Mesh | null>(null);
  const ringInnerRef = React.useRef<THREE.Mesh | null>(null);
  const filamentRef = React.useRef<THREE.LineSegments | null>(null);
  const domeRef = React.useRef<THREE.Mesh | null>(null);
  const dustRef = React.useRef<THREE.Points | null>(null);
  const satRefs = React.useRef<Array<THREE.Mesh | null>>([]);
  const readySignaledRef = React.useRef(false);

  const desiredCamPos = React.useRef(new THREE.Vector3(...FOCUS_CAMERA.converge.pos));
  const currentLookAt = React.useRef(new THREE.Vector3(...FOCUS_CAMERA.converge.look));
  const desiredLookAt = React.useRef(new THREE.Vector3(...FOCUS_CAMERA.converge.look));
  const targetTint = React.useRef(new THREE.Color(FOCUS_CAMERA.converge.tint));

  React.useEffect(() => {
    const preset = FOCUS_CAMERA[focus];
    desiredCamPos.current.set(...preset.pos);
    desiredLookAt.current.set(...preset.look);
    targetTint.current.set(preset.tint);
  }, [focus]);

  const resources = React.useMemo(() => {
    // Slender architectural brushed-steel & Aurora prisms forming the open VERTEX apex
    const bladeGeom = new THREE.BoxGeometry(0.18, 2.55, 0.24, 4, 16, 4);
    const apexShaderMat = new THREE.ShaderMaterial({
      vertexShader: APEX_PRISM_VERTEX,
      fragmentShader: APEX_PRISM_FRAGMENT,
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uHighlight: { value: 0 },
        uBaseSteel: { value: new THREE.Color("#5674A3") },
        uAuroraPink: { value: new THREE.Color("#F3E4EC") },
        uAuroraLavender: { value: new THREE.Color("#C7C3F7") },
        uAuroraBlue: { value: new THREE.Color("#8EB7FF") },
      },
    });

    const coreGeom = new THREE.OctahedronGeometry(0.24, 0);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#EEF5FF"),
      emissive: new THREE.Color("#8EB7FF"),
      emissiveIntensity: 0.72,
      roughness: 0.06,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.95,
    });

    const ringOuterGeom = new THREE.TorusGeometry(2.35, 0.011, 12, 128);
    const ringInnerGeom = new THREE.TorusGeometry(1.68, 0.0085, 12, 96);
    const ringMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#A8B9D3"),
      emissive: new THREE.Color("#4B6B9B"),
      emissiveIntensity: 0.42,
      metalness: 0.85,
      roughness: 0.22,
      transparent: true,
      opacity: 0.56,
    });
    const ringInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#C7C3F7"),
      emissive: new THREE.Color("#7B74D6"),
      emissiveIntensity: 0.35,
      metalness: 0.78,
      roughness: 0.26,
      transparent: true,
      opacity: 0.44,
    });

    // Curved 3D Bezier energy filaments linking each satellite to the open apex
    const filamentPositions: number[] = [];
    const filamentProgress: number[] = [];
    const filamentSeed: number[] = [];
    const apexPoint = new THREE.Vector3(0, 0.92, 0);
    const segments = 28;

    SATELLITES.forEach((sat, idx) => {
      const start = new THREE.Vector3(...sat.position);
      const mid = start
        .clone()
        .lerp(apexPoint, 0.5)
        .add(new THREE.Vector3(0, 0.38, idx % 2 === 0 ? 0.45 : -0.35));
      const curve = new THREE.QuadraticBezierCurve3(start, mid, apexPoint);
      const pts = curve.getPoints(segments);
      const seed = (idx + 1) * 0.19;
      for (let s = 0; s < segments; s += 1) {
        const a = pts[s]!;
        const b = pts[s + 1]!;
        filamentPositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        filamentProgress.push(s / segments, (s + 1) / segments);
        filamentSeed.push(seed, seed);
      }
    });

    // Cross-links between satellites
    const pairs: Array<[number, number]> = [
      [0, 1],
      [1, 3],
      [2, 3],
      [0, 4],
      [2, 4],
    ];
    pairs.forEach(([i, j], idx) => {
      const a = new THREE.Vector3(...SATELLITES[i]!.position);
      const b = new THREE.Vector3(...SATELLITES[j]!.position);
      const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, -0.22, 0.22));
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const pts = curve.getPoints(18);
      const seed = 0.55 + idx * 0.13;
      for (let s = 0; s < 18; s += 1) {
        const p0 = pts[s]!;
        const p1 = pts[s + 1]!;
        filamentPositions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
        filamentProgress.push(s / 18, (s + 1) / 18);
        filamentSeed.push(seed, seed);
      }
    });

    const filamentGeom = new THREE.BufferGeometry();
    filamentGeom.setAttribute("position", new THREE.Float32BufferAttribute(filamentPositions, 3));
    filamentGeom.setAttribute("aProgress", new THREE.Float32BufferAttribute(filamentProgress, 1));
    filamentGeom.setAttribute("aSeed", new THREE.Float32BufferAttribute(filamentSeed, 1));

    const filamentMat = new THREE.ShaderMaterial({
      vertexShader: FILAMENT_VERTEX,
      fragmentShader: FILAMENT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uBoost: { value: 0.4 },
        uColorA: { value: new THREE.Color("#8EB7FF") },
        uColorB: { value: new THREE.Color("#C7C3F7") },
        uColorC: { value: new THREE.Color("#F3E4EC") },
      },
    });

    // Delicate optical-gem satellite geometries & physical materials
    const satGeoms = {
      source: new THREE.IcosahedronGeometry(0.21, 0),
      concept: new THREE.SphereGeometry(0.15, 24, 20),
      note: new THREE.CapsuleGeometry(0.1, 0.16, 8, 16),
      document: new THREE.BoxGeometry(0.22, 0.29, 0.075),
      canvas: new THREE.TorusGeometry(0.17, 0.04, 14, 32),
    };

    const satMats = SATELLITES.map(
      (s) =>
        new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(s.color),
          emissive: new THREE.Color(s.emissive),
          emissiveIntensity: 0.34,
          roughness: 0.14,
          metalness: 0.3,
          clearcoat: 0.95,
          clearcoatRoughness: 0.08,
          transparent: true,
          opacity: 0.92,
        }),
    );

    // Atmospheric horizon dome
    const domeGeom = new THREE.SphereGeometry(24, 28, 20);
    const domeMat = new THREE.ShaderMaterial({
      vertexShader: HORIZON_DOME_VERTEX,
      fragmentShader: HORIZON_DOME_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uTint: { value: new THREE.Color("#8EB7FF") },
      },
    });

    // Ambient floating dust particles
    const rng = seededRandom(20261206);
    const dustCount = 130;
    const dustPos = new Float32Array(dustCount * 3);
    const dustSize = new Float32Array(dustCount);
    const dustPhase = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i += 1) {
      dustPos[i * 3] = (rng() - 0.5) * 11;
      dustPos[i * 3 + 1] = (rng() - 0.5) * 6.5;
      dustPos[i * 3 + 2] = (rng() - 0.5) * 6.5 - 0.8;
      dustSize[i] = 0.7 + rng() * 1.4;
      dustPhase[i] = rng();
    }
    const dustGeom = new THREE.BufferGeometry();
    dustGeom.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    dustGeom.setAttribute("aSize", new THREE.BufferAttribute(dustSize, 1));
    dustGeom.setAttribute("aPhase", new THREE.BufferAttribute(dustPhase, 1));
    const dustMat = new THREE.ShaderMaterial({
      vertexShader: DUST_VERTEX,
      fragmentShader: DUST_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
      },
    });

    return {
      bladeGeom,
      apexShaderMat,
      coreGeom,
      coreMat,
      ringOuterGeom,
      ringInnerGeom,
      ringMat,
      ringInnerMat,
      filamentGeom,
      filamentMat,
      satGeoms,
      satMats,
      domeGeom,
      domeMat,
      dustGeom,
      dustMat,
    };
  }, []);

  React.useEffect(() => {
    return () => {
      resources.bladeGeom.dispose();
      resources.apexShaderMat.dispose();
      resources.coreGeom.dispose();
      resources.coreMat.dispose();
      resources.ringOuterGeom.dispose();
      resources.ringInnerGeom.dispose();
      resources.ringMat.dispose();
      resources.ringInnerMat.dispose();
      resources.filamentGeom.dispose();
      resources.filamentMat.dispose();
      Object.values(resources.satGeoms).forEach((g) => g.dispose());
      resources.satMats.forEach((m) => m.dispose());
      resources.domeGeom.dispose();
      resources.domeMat.dispose();
      resources.dustGeom.dispose();
      resources.dustMat.dispose();
    };
  }, [resources]);

  useFrame((state, delta) => {
    if (!readySignaledRef.current) {
      readySignaledRef.current = true;
      onReady();
    }
    if (!activeRef.current || (typeof document !== "undefined" && document.hidden)) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();

    const apexMat = bladeLeftRef.current?.material as THREE.ShaderMaterial | undefined;
    if (apexMat?.uniforms) {
      apexMat.uniforms.uTime!.value = t;
      apexMat.uniforms.uHighlight!.value = focus === "converge" ? 0.8 : 0.35;
    }

    const filMat = filamentRef.current?.material as THREE.ShaderMaterial | undefined;
    if (filMat?.uniforms) {
      filMat.uniforms.uTime!.value = t;
      filMat.uniforms.uBoost!.value = focus === "connection" ? 1.0 : 0.42;
    }

    const dMat = domeRef.current?.material as THREE.ShaderMaterial | undefined;
    if (dMat?.uniforms) {
      dMat.uniforms.uTime!.value = t;
      (dMat.uniforms.uTint!.value as THREE.Color).lerp(targetTint.current, dt * 3.0);
    }

    const pMat = dustRef.current?.material as THREE.ShaderMaterial | undefined;
    if (pMat?.uniforms) {
      pMat.uniforms.uTime!.value = t;
      pMat.uniforms.uPixelRatio!.value = gl.getPixelRatio();
    }

    // Gentle cursor parallax + damped camera focus transition
    const px = pointerRef.current.x;
    const py = pointerRef.current.y;

    const cam = state.camera;
    const targetX = desiredCamPos.current.x + px * 0.55;
    const targetY = desiredCamPos.current.y + py * 0.35;
    const targetZ = desiredCamPos.current.z;

    const lerpStep = Math.min(1, dt * 3.8);
    cam.position.set(
      cam.position.x + (targetX - cam.position.x) * lerpStep,
      cam.position.y + (targetY - cam.position.y) * lerpStep,
      cam.position.z + (targetZ - cam.position.z) * lerpStep,
    );
    currentLookAt.current.lerp(desiredLookAt.current, Math.min(1, dt * 4.2));
    cam.lookAt(currentLookAt.current);

    if (rootGroupRef.current) {
      rootGroupRef.current.rotation.y = Math.sin(t * 0.24) * 0.18 + px * 0.16;
      rootGroupRef.current.rotation.x = Math.cos(t * 0.18) * 0.05 - py * 0.1;
    }

    if (coreRef.current) {
      coreRef.current.rotation.y = t * 0.55;
      coreRef.current.rotation.x = Math.sin(t * 0.7) * 0.35;
      coreRef.current.position.y = 1.08 + Math.sin(t * 1.4) * 0.05;
    }

    if (ringOuterRef.current) {
      ringOuterRef.current.rotation.z = t * 0.1;
    }
    if (ringInnerRef.current) {
      ringInnerRef.current.rotation.z = -t * 0.16;
    }

    SATELLITES.forEach((sat, idx) => {
      const mesh = satRefs.current[idx];
      if (!mesh) return;
      const isEmphasized = focus === "converge" || sat.focusGroup === focus;
      const targetScale = isEmphasized ? 1.12 : 0.84;
      const nextScale = mesh.scale.x + (targetScale - mesh.scale.x) * Math.min(1, dt * 5);
      mesh.scale.setScalar(nextScale);
      mesh.position.y = sat.position[1] + Math.sin(t * 0.85 + idx * 1.3) * 0.08;
      mesh.rotation.y = t * (0.28 + idx * 0.06);
      mesh.rotation.x = t * 0.16 + idx * 0.5;
      const satMat = mesh.material as THREE.MeshPhysicalMaterial | undefined;
      if (satMat) {
        satMat.emissiveIntensity = isEmphasized ? 0.42 : 0.14;
      }
    });
  });

  return (
    <>
      <mesh
        ref={domeRef}
        geometry={resources.domeGeom}
        material={resources.domeMat}
        renderOrder={-10}
      />

      <ambientLight intensity={0.55} color="#A8B9D3" />
      <directionalLight position={[4.5, 6.2, 5.5]} intensity={1.75} color="#EEF4FF" />
      <directionalLight position={[-5.2, -2.0, -3.5]} intensity={0.95} color="#C7C3F7" />
      <pointLight position={[0, 1.0, 0.8]} intensity={3.2} distance={9} color="#8EB7FF" />
      <pointLight position={[2.2, -1.2, 1.5]} intensity={1.8} distance={7} color="#F3E4EC" />

      <points
        ref={dustRef}
        geometry={resources.dustGeom}
        material={resources.dustMat}
        renderOrder={-3}
      />

      <group ref={rootGroupRef}>
        {/* Twin converging brushed-titanium & Aurora Fresnel prisms forming the open VERTEX apex */}
        <mesh
          ref={bladeLeftRef}
          geometry={resources.bladeGeom}
          material={resources.apexShaderMat}
          position={[-0.84, -0.22, 0]}
          rotation={[0, 0.18, -0.41]}
        />
        <mesh
          geometry={resources.bladeGeom}
          material={resources.apexShaderMat}
          position={[0.84, -0.22, 0]}
          rotation={[0, -0.18, 0.41]}
        />

        {/* Suspended luminous crystalline core floating inside the open apex gap */}
        <mesh
          ref={coreRef}
          geometry={resources.coreGeom}
          material={resources.coreMat}
          position={[0, 1.08, 0]}
        />

        {/* Precision gyroscopic orbital rings */}
        <mesh
          ref={ringOuterRef}
          geometry={resources.ringOuterGeom}
          material={resources.ringMat}
          rotation={[Math.PI * 0.42, 0.22, 0]}
        />
        <mesh
          ref={ringInnerRef}
          geometry={resources.ringInnerGeom}
          material={resources.ringInnerMat}
          rotation={[Math.PI * 0.56, -0.34, 0.15]}
        />

        {/* Curved GLSL Aurora light filaments */}
        <lineSegments
          ref={filamentRef}
          geometry={resources.filamentGeom}
          material={resources.filamentMat}
        />

        {/* 5 typed knowledge artifact morphologies */}
        {SATELLITES.map((sat, idx) => (
          <mesh
            key={sat.id}
            ref={(el) => {
              satRefs.current[idx] = el;
            }}
            geometry={resources.satGeoms[sat.kind]}
            material={resources.satMats[idx]}
            position={sat.position}
          />
        ))}
      </group>
    </>
  );
}

export function HeroR3FCanvas({ focus, onReady, onFallback }: HeroR3FCanvasProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const pointerRef = React.useRef({ x: 0, y: 0 });
  const activeRef = React.useRef(true);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        activeRef.current = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        pointerRef.current.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        pointerRef.current.y = -((e.clientY - rect.top) / rect.height - 0.5) * 2;
      }}
      onPointerLeave={() => {
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
      }}
      className="h-full w-full"
    >
      <Canvas
        dpr={[1, 1.5]}
        camera={{ fov: 36, near: 0.1, far: 60, position: [0, 0.35, 6.2] }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          const onLost = (event: Event) => {
            event.preventDefault();
            onFallback();
          };
          canvas.addEventListener("webglcontextlost", onLost, false);
        }}
      >
        <HeroSpatialSculpture
          focus={focus}
          pointerRef={pointerRef}
          activeRef={activeRef}
          onReady={onReady}
        />
      </Canvas>
    </div>
  );
}
