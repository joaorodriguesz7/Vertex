import * as THREE from "three";

export const AMBIENT_PARTICLES_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;

  varying float vAlpha;
  varying float vTint;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMotionScale;

  void main() {
    float drift = uTime * 0.08 * uMotionScale;
    vec3 pos = position;
    pos.x += sin(drift + aPhase * 6.2831) * 0.85;
    pos.y += cos(drift * 0.8 + aPhase * 4.7123) * 0.65;
    pos.z += sin(drift * 0.6 + aPhase * 3.1415) * 0.75;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(12.0, -mvPosition.z);

    gl_PointSize = clamp((aSize * uPixelRatio * 68.0) / dist, 1.0, 5.5);
    vAlpha = smoothstep(145.0, 26.0, dist) * (0.14 + 0.14 * sin(uTime * 0.4 * uMotionScale + aPhase * 6.2831));
    vTint = aPhase;

    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const AMBIENT_PARTICLES_FRAGMENT_SHADER = /* glsl */ `
  varying float vAlpha;
  varying float vTint;

  uniform vec3 uColorA;
  uniform vec3 uColorB;

  void main() {
    vec2 center = gl_PointCoord - vec2(0.5);
    float d = length(center);
    if (d > 0.5) discard;

    float soft = pow(1.0 - d * 2.0, 2.0);
    vec3 color = mix(uColorA, uColorB, vTint);
    gl_FragColor = vec4(color, soft * vAlpha);
  }
`;

export function createAmbientParticlesMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: AMBIENT_PARTICLES_VERTEX_SHADER,
    fragmentShader: AMBIENT_PARTICLES_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: true,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uMotionScale: { value: 1 },
      uColorA: { value: new THREE.Color("#8EA6C7") },
      uColorB: { value: new THREE.Color("#C7C3F7") },
    },
  });
}
