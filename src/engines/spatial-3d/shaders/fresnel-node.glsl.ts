import * as THREE from "three";

export const FRESNEL_NODE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aColor;
  attribute vec4 aState; // x: highlight/focus (0..1), y: hover (0..1), z: dim (0..1), w: seed

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vBaseColor;
  varying vec4 vState;
  varying float vDepthFactor;

  uniform float uTime;
  uniform float uMotionScale;

  void main() {
    vBaseColor = aColor;
    vState = aState;

    // Micro-respiração sutil apenas em nós destacados (desligada em reduced-motion)
    float breath = 1.0 + sin(uTime * 1.6 + aState.w * 6.2831) * 0.025 * aState.x * uMotionScale;
    vec3 localPos = position * breath;

    #ifdef USE_INSTANCING
      mat4 instMat = instanceMatrix;
      vec4 worldPosition = modelMatrix * instMat * vec4(localPos, 1.0);
      mat3 normalMat = mat3(modelMatrix) * mat3(instMat);
      vNormalWorld = normalize(normalMat * normal);
    #else
      vec4 worldPosition = modelMatrix * vec4(localPos, 1.0);
      vNormalWorld = normalize(mat3(modelMatrix) * normal);
    #endif

    vec4 mvPosition = viewMatrix * worldPosition;
    vViewDir = normalize(cameraPosition - worldPosition.xyz);
    vDepthFactor = clamp((-mvPosition.z - 8.0) / 110.0, 0.0, 1.0);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const FRESNEL_NODE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vBaseColor;
  varying vec4 vState;
  varying float vDepthFactor;

  uniform float uTime;
  uniform float uMotionScale;
  uniform vec3 uKeyLightDir;
  uniform vec3 uAuroraCool;
  uniform vec3 uAuroraWarm;
  uniform vec3 uFogColor;
  uniform float uRefractionStrength;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(uKeyLightDir);
    vec3 L2 = normalize(vec3(-0.65, -0.35, -0.65));

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float ndotl = clamp(dot(N, L), 0.0, 1.0);
    float ndotl2 = clamp(dot(N, L2), 0.0, 1.0);

    // Fresnel edge rim autoral + refração aproximada de núcleo translúcido
    float fresnel = pow(1.0 - ndotv, 2.65);
    float innerCore = pow(ndotv, 2.35) * uRefractionStrength;

    // Reflexo especular editorial limpo (Blinn-Phong refinado)
    vec3 H = normalize(L + V);
    float spec = pow(clamp(dot(N, H), 0.0, 1.0), 42.0) * 0.42;

    // Mistura Aurora sutil no ângulo rasante
    float auroraMix = clamp(0.5 + 0.5 * dot(N, vec3(0.45, 0.78, 0.42)), 0.0, 1.0);
    vec3 rimTint = mix(uAuroraCool, uAuroraWarm, auroraMix * 0.65);

    // Corpo base com sombreamento editorial (mantém luminância < 0.92 no repouso para não disparar bloom)
    vec3 diffuse = vBaseColor * (0.28 + 0.56 * ndotl + 0.16 * ndotl2);
    vec3 coreColor = mix(vBaseColor, uAuroraCool, 0.48) * innerCore * (0.48 + 0.65 * vState.x);

    float focusBoost = vState.x;
    float hoverBoost = vState.y;
    float dimFactor = vState.z;

    // Apenas nós focados/hovered/caminho ultrapassam luminância 1.0 para acionar selective bloom
    float shimmer = 1.0 + sin(uTime * 2.1 + vState.w * 6.2831) * 0.06 * focusBoost * uMotionScale;
    float rimStrength = (0.34 + focusBoost * 1.15 + hoverBoost * 0.65) * shimmer;
    vec3 color = diffuse + coreColor + rimTint * fresnel * rimStrength + vec3(spec);

    // Atenuação elegante de nós fora do contexto focado (preserva legibilidade espacial sem apagar)
    color = mix(color, mix(uFogColor, vBaseColor * 0.34, 0.35), dimFactor * 0.78);

    // Perspectiva atmosférica suave rumo ao Midnight #0F172A
    color = mix(color, uFogColor, vDepthFactor * (0.42 + dimFactor * 0.28));

    float alpha = mix(0.92, 0.28, dimFactor * 0.85);
    gl_FragColor = vec4(color, alpha);
  }
`;

export function createFresnelNodeMaterial(options?: {
  refractionStrength?: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: FRESNEL_NODE_VERTEX_SHADER,
    fragmentShader: FRESNEL_NODE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: true,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uMotionScale: { value: 1 },
      uKeyLightDir: { value: new THREE.Vector3(0.58, 0.76, 0.44).normalize() },
      uAuroraCool: { value: new THREE.Color("#8EB7FF") },
      uAuroraWarm: { value: new THREE.Color("#F3E4EC") },
      uFogColor: { value: new THREE.Color("#0F172A") },
      uRefractionStrength: { value: options?.refractionStrength ?? 0.72 },
    },
  });
}

export function updateFresnelNodeUniforms(
  material: THREE.ShaderMaterial | undefined,
  elapsedSec: number,
  motionScale: number,
): void {
  if (!material?.uniforms) return;
  if (material.uniforms.uTime) material.uniforms.uTime.value = elapsedSec;
  if (material.uniforms.uMotionScale) material.uniforms.uMotionScale.value = motionScale;
}
