import * as THREE from "three";

export const FRESNEL_NODE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aColor;
  attribute vec4 aState; // x: highlight/focus (0..1), y: hover (0..1), z: dim (0..1), w: seed

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vBaseColor;
  varying vec4 vState;
  varying float vDepthFactor;
  varying vec3 vLocalNormal;

  uniform float uTime;
  uniform float uMotionScale;

  void main() {
    vBaseColor = aColor;
    vState = aState;
    vLocalNormal = normalize(normal);

    // Micro-respiração controlada apenas em nós destacados/caminho (desligada em reduced-motion)
    float breath = 1.0 + sin(uTime * 1.65 + aState.w * 6.2831) * 0.028 * aState.x * uMotionScale;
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
    vDepthFactor = clamp((-mvPosition.z - 8.0) / 118.0, 0.0, 1.0);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const FRESNEL_NODE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vBaseColor;
  varying vec4 vState;
  varying float vDepthFactor;
  varying vec3 vLocalNormal;

  uniform float uTime;
  uniform float uMotionScale;
  uniform vec3 uKeyLightDir;
  uniform vec3 uAuroraCool;
  uniform vec3 uAuroraMid;
  uniform vec3 uAuroraWarm;
  uniform vec3 uFogColor;
  uniform float uRefractionStrength;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(vViewDir);
    vec3 L = normalize(uKeyLightDir);
    vec3 L2 = normalize(vec3(-0.68, -0.28, -0.62));

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float ndotl = clamp(dot(N, L), 0.0, 1.0);
    float ndotl2 = clamp(dot(N, L2), 0.0, 1.0);

    // Optical glass Fresnel + subtle chromatic Aurora Blend dispersion along silhouette
    float fresnel = pow(1.0 - ndotv, 2.35);
    float innerCore = pow(ndotv, 2.15) * uRefractionStrength;
    float dispersion = clamp(0.5 + 0.5 * dot(N, vec3(0.42, 0.82, 0.38)), 0.0, 1.0);

    // Dual-lobe specular: crisp glass glint + broad satin highlight
    vec3 H1 = normalize(L + V);
    vec3 H2 = normalize(L2 + V);
    float specSharp = pow(clamp(dot(N, H1), 0.0, 1.0), 76.0) * 0.72;
    float specSatin = pow(clamp(dot(N, H2), 0.0, 1.0), 18.0) * 0.24;

    vec3 rimTint = mix(uAuroraCool, uAuroraMid, dispersion);
    rimTint = mix(rimTint, uAuroraWarm, smoothstep(0.62, 1.0, dispersion) * 0.58);

    // Deep sculpted optical body (keeps resting luminance < 0.92 so selective bloom stays surgical)
    vec3 deepTint = mix(uFogColor * 1.15, vBaseColor, 0.58);
    vec3 diffuse = deepTint * (0.30 + 0.52 * ndotl + 0.18 * ndotl2);
    vec3 coreColor = mix(vBaseColor, uAuroraCool, 0.35) * innerCore * (0.42 + 0.72 * vState.x);

    float focusBoost = vState.x;
    float hoverBoost = vState.y;
    float dimFactor = vState.z;

    // Only focused / hovered / verified path nodes exceed HDR luminance 1.0 for selective bloom
    float shimmer = 1.0 + sin(uTime * 2.2 + vState.w * 6.2831) * 0.06 * focusBoost * uMotionScale;
    float rimStrength = (0.58 + focusBoost * 1.25 + hoverBoost * 0.72) * shimmer;

    vec3 color = diffuse
      + coreColor
      + rimTint * fresnel * rimStrength
      + mix(vec3(1.0), uAuroraWarm, 0.3) * specSharp * (0.75 + focusBoost * 0.5)
      + uAuroraMid * specSatin;

    // Elegant contextual attenuation of non-focused nodes
    color = mix(color, mix(uFogColor, vBaseColor * 0.28, 0.28), dimFactor * 0.82);

    // Atmospheric perspective into Midnight #0F172A
    color = mix(color, uFogColor, vDepthFactor * (0.36 + dimFactor * 0.32));

    float alpha = mix(0.95, 0.24, dimFactor * 0.88);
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
      uKeyLightDir: { value: new THREE.Vector3(0.58, 0.78, 0.44).normalize() },
      uAuroraCool: { value: new THREE.Color("#8EB7FF") },
      uAuroraMid: { value: new THREE.Color("#C7C3F7") },
      uAuroraWarm: { value: new THREE.Color("#F3E4EC") },
      uFogColor: { value: new THREE.Color("#0F172A") },
      uRefractionStrength: { value: options?.refractionStrength ?? 0.76 },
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
