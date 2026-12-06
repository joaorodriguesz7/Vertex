"use client";

import * as React from "react";
import * as THREE from "three";

interface HeroCanvas3DProps {
  onReady: () => void;
  onFallback: () => void;
}

/**
 * Escultura espacial WebGL2 autoral e ultraleve para o hero da Landing do VERTEX.
 * - Usa Three.js puro (sem R3F/postprocessing) em chunk dinâmico carregado após idle.
 * - Pausa automaticamente quando fora do viewport (IntersectionObserver) ou aba oculta.
 * - Respeita dispose() integral e fallback silencioso em context loss.
 */
export function HeroCanvas3D({ onReady, onFallback }: HeroCanvas3DProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
      });
    } catch {
      onFallback();
      return;
    }

    if (!renderer.capabilities.isWebGL2) {
      renderer.dispose();
      onFallback();
      return;
    }

    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.setAttribute("aria-hidden", "true");
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    camera.position.set(0, 0.35, 8.6);

    const root = new THREE.Group();
    scene.add(root);

    // Iluminação editorial Steel Sky + Aurora
    const ambient = new THREE.AmbientLight(0xc8d6eb, 0.85);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0x8eb7ff, 1.55);
    keyLight.position.set(4, 5, 6);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0xc7c3f7, 2.2, 22);
    rimLight.position.set(-4.5, -2.5, 4);
    scene.add(rimLight);
    const warmAccent = new THREE.PointLight(0xf3e4ec, 1.2, 16);
    warmAccent.position.set(3.5, -3, -2);
    scene.add(warmAccent);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    // 1. Ápice geométrico convergente (homenagem abstrata à direção VERTEX — sem substituir Logo 02)
    const apexPoints = [
      new THREE.Vector3(-2.3, 1.55, -0.3),
      new THREE.Vector3(0, -1.65, 0.2),
      new THREE.Vector3(2.3, 1.55, -0.3),
      new THREE.Vector3(-1.35, 1.55, 0.65),
      new THREE.Vector3(0, -0.55, 0.85),
      new THREE.Vector3(1.35, 1.55, 0.65),
    ];
    const apexLineGeo = new THREE.BufferGeometry().setFromPoints([
      apexPoints[0]!,
      apexPoints[1]!,
      apexPoints[1]!,
      apexPoints[2]!,
      apexPoints[3]!,
      apexPoints[4]!,
      apexPoints[4]!,
      apexPoints[5]!,
    ]);
    const apexLineMat = new THREE.LineBasicMaterial({
      color: 0x8eb7ff,
      transparent: true,
      opacity: 0.55,
    });
    geometries.push(apexLineGeo);
    materials.push(apexLineMat);
    root.add(new THREE.LineSegments(apexLineGeo, apexLineMat));

    // 2. Nós tipados no espaço (Fonte central, Conceitos, Notas, Documentos, Canvas)
    const nodeSpecs: Array<{
      pos: [number, number, number];
      kind: "source" | "concept" | "note" | "document" | "canvas";
      color: number;
      scale: number;
    }> = [
      { pos: [0, 0.15, 0.35], kind: "source", color: 0x8eb7ff, scale: 0.44 },
      { pos: [-2.15, 1.2, -0.35], kind: "concept", color: 0xc7c3f7, scale: 0.28 },
      { pos: [2.1, 1.15, -0.25], kind: "note", color: 0xf3e4ec, scale: 0.3 },
      { pos: [1.55, -1.25, 0.45], kind: "document", color: 0xa8b9d3, scale: 0.28 },
      { pos: [-1.6, -1.1, 0.55], kind: "canvas", color: 0x6f89af, scale: 0.26 },
      { pos: [0.1, 1.85, -0.8], kind: "concept", color: 0x8ea6c7, scale: 0.2 },
      { pos: [-0.8, 0.45, -1.35], kind: "note", color: 0xc7c3f7, scale: 0.19 },
      { pos: [0.95, 0.3, -1.2], kind: "source", color: 0x8eb7ff, scale: 0.21 },
    ];

    const octaGeo = new THREE.OctahedronGeometry(1, 0);
    const sphereGeo = new THREE.IcosahedronGeometry(1, 2);
    const boxGeo = new THREE.BoxGeometry(1.45, 1.0, 0.42);
    const docGeo = new THREE.BoxGeometry(1.05, 1.4, 0.26);
    const torusGeo = new THREE.TorusGeometry(0.85, 0.22, 10, 24);
    geometries.push(octaGeo, sphereGeo, boxGeo, docGeo, torusGeo);

    const nodeMeshes: THREE.Mesh[] = [];
    for (const spec of nodeSpecs) {
      const geo =
        spec.kind === "source"
          ? octaGeo
          : spec.kind === "concept"
            ? sphereGeo
            : spec.kind === "note"
              ? boxGeo
              : spec.kind === "document"
                ? docGeo
                : torusGeo;
      const mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: spec.kind === "source" ? 0.35 : 0.22,
        roughness: 0.28,
        metalness: 0.45,
      });
      materials.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      mesh.scale.setScalar(spec.scale);
      root.add(mesh);
      nodeMeshes.push(mesh);
    }

    // 3. Filamentos de convergência Aurora (conexões entre nós)
    const pairs: Array<[number, number]> = [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [1, 5],
      [2, 5],
      [1, 6],
      [2, 7],
      [3, 7],
      [4, 6],
      [6, 7],
    ];
    const linePositions = new Float32Array(pairs.length * 6);
    const lineColors = new Float32Array(pairs.length * 6);
    const colorA = new THREE.Color(0xf3e4ec);
    const colorB = new THREE.Color(0x8eb7ff);
    pairs.forEach(([a, b], i) => {
      const pa = nodeSpecs[a]!.pos;
      const pb = nodeSpecs[b]!.pos;
      linePositions.set([pa[0], pa[1], pa[2], pb[0], pb[1], pb[2]], i * 6);
      lineColors.set([colorA.r, colorA.g, colorA.b, colorB.r, colorB.g, colorB.b], i * 6);
    });
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
    edgeGeo.setAttribute("color", new THREE.BufferAttribute(lineColors, 3));
    const edgeMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
    });
    geometries.push(edgeGeo);
    materials.push(edgeMat);
    root.add(new THREE.LineSegments(edgeGeo, edgeMat));

    // 4. Anel orbital fino Steel Sky
    const ringGeo = new THREE.RingGeometry(2.85, 2.88, 72);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x526b8d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.28,
    });
    geometries.push(ringGeo);
    materials.push(ringMat);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI * 0.42;
    ring.rotation.y = 0.22;
    root.add(ring);

    // 5. Partículas atmosféricas discretas (64 pontos fixos determinísticos)
    const particleCount = 64;
    const particlePos = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / particleCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = 3.2 + (i % 5) * 0.42;
      particlePos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      particlePos[i * 3 + 1] = r * Math.cos(phi) * 0.72;
      particlePos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(particlePos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xa8b9d3,
      size: 0.045,
      transparent: true,
      opacity: 0.55,
    });
    geometries.push(pGeo);
    materials.push(pMat);
    root.add(new THREE.Points(pGeo, pMat));

    const updateSize = () => {
      if (!renderer || !container) return;
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    updateSize();

    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    let pointerTargetX = 0;
    let pointerTargetY = 0;
    const onPointerMove = (ev: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointerTargetX = ((ev.clientX - rect.left) / rect.width - 0.5) * 0.24;
      pointerTargetY = ((ev.clientY - rect.top) / rect.height - 0.5) * 0.16;
    };
    const onPointerLeave = () => {
      pointerTargetX = 0;
      pointerTargetY = 0;
    };
    container.addEventListener("pointermove", onPointerMove, { passive: true });
    container.addEventListener("pointerleave", onPointerLeave, { passive: true });

    let isVisible = true;
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.05 },
    );
    intersectionObserver.observe(container);

    let contextLost = false;
    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      contextLost = true;
      onFallback();
    };
    canvas.addEventListener("webglcontextlost", onContextLost);

    let rafId = 0;
    let firstFrameNotified = false;
    let elapsed = 0;
    let lastTs = performance.now();

    const animate = (ts: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (contextLost || !renderer || !isVisible || document.hidden) {
        lastTs = ts;
        return;
      }

      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      elapsed += dt;

      // Deriva orbital contida + parallax suave amortecido
      const targetRotY = elapsed * 0.12 + pointerTargetX;
      const targetRotX = Math.sin(elapsed * 0.22) * 0.06 + pointerTargetY;
      root.rotation.y += (targetRotY - root.rotation.y) * Math.min(1, dt * 4);
      root.rotation.x += (targetRotX - root.rotation.x) * Math.min(1, dt * 4);

      if (nodeMeshes[0]) {
        nodeMeshes[0].rotation.y = elapsed * 0.35;
        nodeMeshes[0].rotation.x = elapsed * 0.18;
      }

      renderer.render(scene, camera);

      if (!firstFrameNotified) {
        firstFrameNotified = true;
        onReady();
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      renderer?.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, [onReady, onFallback]);

  return <div ref={containerRef} className="h-full w-full" />;
}
