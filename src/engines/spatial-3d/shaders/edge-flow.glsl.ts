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
    vDepth = clamp((-mvPosition.z - 6.0) / 118.0, 0.0, 1.0);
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
      float dash = fract(vProgress * 16.0);
      if (dash > 0.56) discard;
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

    // Gradiente sutil iluminando a ancoragem próxima aos nós
    float anchorLift = 1.0 + (1.0 - sin(vProgress * 3.14159)) * 0.24;

    // Pacotes luminosos Aurora restritos a conexões em foco ou caminho BFS verificado
    float pulse = 0.0;
    if (vActive > 0.5 && uMotionScale > 0.01) {
      float speed = vActive >= 1.5 ? 0.58 : 0.36;
      float headA = fract(uTime * speed);
      float distA = abs(vProgress - headA);
      distA = min(distA, 1.0 - distA);
      float packetA = smoothstep(0.15, 0.0, distA);

      float headB = fract(uTime * speed + 0.5);
      float distB = abs(vProgress - headB);
      distB = min(distB, 1.0 - distB);
      float packetB = smoothstep(0.11, 0.0, distB) * 0.55;

      pulse = clamp(packetA + packetB, 0.0, 1.25);
    }

    float activeGain = vActive >= 1.5 ? 1.55 : (vActive > 0.5 ? 1.22 : 0.78);
    vec3 finalColor = baseColor * activeGain * anchorLift + uPulseColor * pulse * 1.05;

    float baseAlpha = vActive >= 1.5
      ? 0.94
      : (vActive > 0.5 ? 0.82 : (vStyle > 0.5 && vStyle < 1.5 ? 0.44 : 0.38));
    float alpha = mix(baseAlpha, 0.04, vDim);
    alpha *= (1.0 - vDepth * 0.42);
    alpha = clamp(alpha + pulse * 0.36, 0.02, 0.97);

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
      uConfirmedColor: { value: new THREE.Color("#7B98C2") },
      uProposedColor: { value: new THREE.Color("#C7C3F7") },
      uManualColor: { value: new THREE.Color("#80D6AA") },
      uPathColor: { value: new THREE.Color("#8EB7FF") },
      uPulseColor: { value: new THREE.Color("#F3E4EC") },
    },
  });
}
