import * as THREE from "three";

export const EDGE_FLOW_VERTEX_SHADER = /* glsl */ `
  attribute float aProgress;  // 0 no início, 1 no fim da aresta
  attribute float aStyle;     // 0 = confirmada sólida, 1 = sugerida tracejada, 2 = manual
  attribute float aActive;    // 0 = repouso, 1 = vizinhança/seleção, 2 = caminho BFS verificado
  attribute float aDim;       // 0..1 atenuação

  varying float vProgress;
  varying float vStyle;
  varying float vActive;
  varying float vDim;
  varying float vDepth;

  void main() {
    vProgress = aProgress;
    vStyle = aStyle;
    vActive = aActive;
    vDim = aDim;

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vDepth = clamp((-mvPosition.z - 6.0) / 115.0, 0.0, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const EDGE_FLOW_FRAGMENT_SHADER = /* glsl */ `
  varying float vProgress;
  varying float vStyle;
  varying float vActive;
  varying float vDim;
  varying float vDepth;

  uniform float uTime;
  uniform float uMotionScale;
  uniform vec3 uConfirmedColor;
  uniform vec3 uProposedColor;
  uniform vec3 uManualColor;
  uniform vec3 uPathColor;
  uniform vec3 uPulseColor;

  void main() {
    // Tracejado limpo e estável para arestas sugeridas (nunca confundir sugestão com fato confirmado)
    if (vStyle > 0.5 && vStyle < 1.5) {
      float dash = fract(vProgress * 14.0);
      if (dash > 0.52) discard;
    }

    vec3 baseColor = uConfirmedColor;
    if (vStyle > 0.5 && vStyle < 1.5) {
      baseColor = uProposedColor;
    } else if (vStyle >= 1.5) {
      baseColor = uManualColor;
    }

    if (vActive >= 1.5) {
      baseColor = uPathColor;
    }

    // Edge flow animado SOMENTE em arestas relevantes (foco ou caminho verificado)
    float pulse = 0.0;
    if (vActive > 0.5 && uMotionScale > 0.01) {
      float speed = vActive >= 1.5 ? 0.55 : 0.36;
      float head = fract(uTime * speed);
      float dist = abs(vProgress - head);
      dist = min(dist, 1.0 - dist);
      pulse = smoothstep(0.14, 0.0, dist);
    }

    // Intensidade denota seleção/foco, não certeza científica
    float activeGain = vActive >= 1.5 ? 1.48 : (vActive > 0.5 ? 1.18 : 0.62);
    vec3 finalColor = baseColor * activeGain + uPulseColor * pulse * 0.95;

    float baseAlpha = vActive >= 1.5 ? 0.92 : (vActive > 0.5 ? 0.78 : (vStyle > 0.5 && vStyle < 1.5 ? 0.34 : 0.28));
    float alpha = mix(baseAlpha, 0.045, vDim);
    alpha *= (1.0 - vDepth * 0.45);
    alpha = clamp(alpha + pulse * 0.32, 0.02, 0.96);

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

export function createEdgeFlowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: EDGE_FLOW_VERTEX_SHADER,
    fragmentShader: EDGE_FLOW_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uMotionScale: { value: 1 },
      uConfirmedColor: { value: new THREE.Color("#6F89AF") },
      uProposedColor: { value: new THREE.Color("#C7C3F7") },
      uManualColor: { value: new THREE.Color("#80D6AA") },
      uPathColor: { value: new THREE.Color("#8EB7FF") },
      uPulseColor: { value: new THREE.Color("#F3E4EC") },
    },
  });
}
