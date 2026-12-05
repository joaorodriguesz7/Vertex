import * as THREE from "three";

export const VOLUMETRIC_DOME_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const VOLUMETRIC_DOME_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  varying vec2 vUv;

  uniform float uTime;
  uniform float uMotionScale;
  uniform float uVolumeQuality; // 0 = off/minimal, 1 = halo, 2 = approx cone, 3 = raymarch budgeted
  uniform vec3 uFocusDir;
  uniform float uFocusStrength;
  uniform vec3 uMidnight;
  uniform vec3 uSteelDeep;
  uniform vec3 uAuroraCool;
  uniform vec3 uAuroraMid;
  uniform vec3 uAuroraWarm;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3d(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(
        mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x),
        f.y
      ),
      mix(
        mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x),
        f.y
      ),
      f.z
    );
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float horizon = smoothstep(-0.65, 0.72, dir.y);
    vec3 col = mix(uMidnight, uSteelDeep, horizon * 0.58);

    // Halo atmosférico Steel-Aurora muito discreto no zenite/horizonte editorial
    if (uVolumeQuality >= 1.0) {
      float drift = uTime * 0.025 * uMotionScale;
      float band = exp(-abs(dir.y - 0.14) * 3.6);
      float auroraWave = 0.5 + 0.5 * sin(dir.x * 2.4 + dir.z * 1.9 + drift * 2.0);
      vec3 auroraCol = mix(uAuroraCool, uAuroraMid, auroraWave);
      auroraCol = mix(auroraCol, uAuroraWarm, smoothstep(0.65, 1.0, auroraWave) * 0.32);

      float density = band * 0.075;

      // Em High/Ultra adiciona textura volumétrica procedural com orçamento baixo de amostras
      if (uVolumeQuality >= 2.0) {
        float n1 = noise3d(dir * 2.6 + vec3(drift, -drift * 0.5, drift * 0.4));
        float n2 = noise3d(dir * 5.2 - vec3(drift * 0.7, drift * 0.3, 0.0));
        float fbm = n1 * 0.65 + n2 * 0.35;
        density += band * fbm * 0.065;
      }

      if (uVolumeQuality >= 3.0) {
        // Marcha volumétrica reduzida (5 amostras) para profundidade atmosférica sem estourar GPU
        float accum = 0.0;
        for (int i = 0; i < 5; i++) {
          float fi = float(i) * 0.42 + 1.1;
          accum += noise3d(dir * fi * 2.1 + vec3(drift * 0.8, fi * 0.2, -drift * 0.4));
        }
        density += (accum * 0.2) * band * 0.055;
      }

      col += auroraCol * density;
    }

    // Feixe volumétrico suave direcionado ao nó focado
    if (uFocusStrength > 0.01 && uVolumeQuality >= 1.0) {
      float align = clamp(dot(dir, normalize(uFocusDir)), 0.0, 1.0);
      float cone = pow(align, 8.0) * uFocusStrength * 0.14;
      col += mix(uAuroraCool, uAuroraWarm, 0.35) * cone;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createVolumetricDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VOLUMETRIC_DOME_VERTEX_SHADER,
    fragmentShader: VOLUMETRIC_DOME_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: true,
    uniforms: {
      uTime: { value: 0 },
      uMotionScale: { value: 1 },
      uVolumeQuality: { value: 1 },
      uFocusDir: { value: new THREE.Vector3(0, 0.2, -1).normalize() },
      uFocusStrength: { value: 0 },
      uMidnight: { value: new THREE.Color("#0F172A") },
      uSteelDeep: { value: new THREE.Color("#14233A") },
      uAuroraCool: { value: new THREE.Color("#8EB7FF") },
      uAuroraMid: { value: new THREE.Color("#C7C3F7") },
      uAuroraWarm: { value: new THREE.Color("#F3E4EC") },
    },
  });
}

export const FOCUS_CONE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const FOCUS_CONE_FRAGMENT_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  uniform float uIntensity;
  uniform vec3 uColorTop;
  uniform vec3 uColorBottom;

  void main() {
    float verticalFade = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.62, 1.0, vUv.y));
    float edgeSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.35);
    vec3 col = mix(uColorBottom, uColorTop, vUv.y);
    float alpha = verticalFade * edgeSoft * uIntensity * 0.24;
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createFocusConeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: FOCUS_CONE_VERTEX_SHADER,
    fragmentShader: FOCUS_CONE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uIntensity: { value: 0 },
      uColorTop: { value: new THREE.Color("#8EB7FF") },
      uColorBottom: { value: new THREE.Color("#F3E4EC") },
    },
  });
}
