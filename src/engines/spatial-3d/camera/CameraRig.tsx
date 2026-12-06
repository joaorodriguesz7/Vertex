"use client";

import * as React from "react";
import * as THREE from "three";
import gsap from "gsap";
import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { GraphExplorationMode } from "@/modules/graph/domain/types";

type OrbitControlsImpl = React.ComponentRef<typeof OrbitControls>;
import type { CameraPose, GraphLayoutResult, Vec3 } from "../types";
import { resolveSemanticZoomTier } from "../lod/semantic-zoom";
import { useGraphStore } from "../interaction/graph-store";

export interface ProjectedLabelTarget {
  id: string;
  position: Vec3;
  priority: number;
  widthHint: number;
  heightHint: number;
}

interface CameraRigProps {
  layout: GraphLayoutResult;
  mode: GraphExplorationMode;
  reducedMotion: boolean;
  getPoseRef: React.MutableRefObject<() => CameraPose>;
  labelTargetsRef: React.MutableRefObject<ProjectedLabelTarget[]>;
  labelElementsRef: React.MutableRefObject<Map<string, HTMLButtonElement | HTMLDivElement>>;
  onCameraMotion?: () => void;
}

function applyCameraPoseAndFov(
  cam: THREE.Camera,
  controls: OrbitControlsImpl,
  px: number,
  py: number,
  pz: number,
  tx: number,
  ty: number,
  tz: number,
  fov?: number,
) {
  cam.position.set(px, py, pz);
  controls.target.set(tx, ty, tz);
  if (typeof fov === "number" && "fov" in cam && typeof (cam as THREE.PerspectiveCamera).fov === "number") {
    const persp = cam as THREE.PerspectiveCamera;
    if (Math.abs(persp.fov - fov) > 0.01) {
      persp.fov = fov;
      persp.updateProjectionMatrix();
    }
  }
  controls.update();
}

export function computeOverviewPose(boundingRadius: number): CameraPose {
  const dist = Math.max(26, boundingRadius * 1.95);
  return {
    position: [dist * 0.42, dist * 0.34, dist * 0.92],
    target: [0, 0, 0],
  };
}

export function CameraRig({
  layout,
  mode,
  reducedMotion,
  getPoseRef,
  labelTargetsRef,
  labelElementsRef,
  onCameraMotion,
}: CameraRigProps) {
  const { camera, size, gl, get } = useThree();
  const controlsRef = React.useRef<OrbitControlsImpl | null>(null);
  const timelineRef = React.useRef<gsap.core.Timeline | null>(null);
  const isFlightUpdatingRef = React.useRef(false);
  const initializedWorkspaceRef = React.useRef<string | null>(null);
  const lastProcessedCommandIdRef = React.useRef<number>(0);

  const cameraCommand = useGraphStore((s) => s.cameraCommand);
  const activeFlightId = useGraphStore((s) => s.activeFlightId);
  const selectedNodeId = useGraphStore((s) => s.selectedNodeId);
  const dispatchInteraction = useGraphStore((s) => s.dispatchInteraction);
  const setZoomTier = useGraphStore((s) => s.setZoomTier);

  // Vetores reutilizáveis fora do loop de render (zero alocação por frame)
  const tempVecRef = React.useRef(new THREE.Vector3());
  const camForwardRef = React.useRef(new THREE.Vector3());

  const cancelActiveFlight = React.useCallback(() => {
    if (timelineRef.current) {
      timelineRef.current.kill();
      timelineRef.current = null;
      isFlightUpdatingRef.current = false;
    }
  }, []);

  // Expõe leitura instantânea da pose real da câmera
  React.useEffect(() => {
    getPoseRef.current = () => {
      const target = controlsRef.current?.target ?? new THREE.Vector3(0, 0, 0);
      return {
        position: [
          Number(camera.position.x.toFixed(3)),
          Number(camera.position.y.toFixed(3)),
          Number(camera.position.z.toFixed(3)),
        ],
        target: [
          Number(target.x.toFixed(3)),
          Number(target.y.toFixed(3)),
          Number(target.z.toFixed(3)),
        ],
      };
    };
  }, [camera, getPoseRef]);

  // Pose inicial da câmera quando o layout carrega pela primeira vez
  React.useEffect(() => {
    if (layout.nodeIds.length === 0) return;
    if (initializedWorkspaceRef.current === layout.revision && initializedWorkspaceRef.current !== null) {
      return;
    }
    if (initializedWorkspaceRef.current === null) {
      initializedWorkspaceRef.current = layout.revision;
      const overview = computeOverviewPose(layout.boundingRadius);
      camera.position.set(...overview.position);
      if (controlsRef.current) {
        controlsRef.current.target.set(...overview.target);
        controlsRef.current.update();
      } else {
        camera.lookAt(...overview.target);
      }
      onCameraMotion?.();
    }
  }, [layout, camera, onCameraMotion]);

  // Cancela voo imediatamente ao primeiro toque/scroll/drag do usuário no canvas
  React.useEffect(() => {
    const dom = gl.domElement;
    const handleUserInput = () => {
      if (timelineRef.current) {
        cancelActiveFlight();
        dispatchInteraction({ type: "USER_CAMERA_INTERACT" });
      }
    };

    dom.addEventListener("pointerdown", handleUserInput, { passive: true });
    dom.addEventListener("wheel", handleUserInput, { passive: true });
    dom.addEventListener("touchstart", handleUserInput, { passive: true });

    return () => {
      dom.removeEventListener("pointerdown", handleUserInput);
      dom.removeEventListener("wheel", handleUserInput);
      dom.removeEventListener("touchstart", handleUserInput);
      cancelActiveFlight();
    };
  }, [gl.domElement, cancelActiveFlight, dispatchInteraction]);

  // Executa comandos discretos de voo (GSAP como único proprietário da transição)
  React.useEffect(() => {
    if (!cameraCommand || cameraCommand.id === lastProcessedCommandIdRef.current) return;
    lastProcessedCommandIdRef.current = cameraCommand.id;

    const controls = controlsRef.current;
    if (!controls) return;

    const runFlight = (
      destinationPos: readonly [number, number, number],
      destinationTarget: readonly [number, number, number],
      durationSec: number,
      onComplete: () => void,
    ) => {
      cancelActiveFlight();
      const flightId = activeFlightId;
      const [dx, dy, dz] = destinationPos;
      const [tx, ty, tz] = destinationTarget;

      const activeCamera = get().camera;
      const startFov =
        "fov" in activeCamera && typeof (activeCamera as THREE.PerspectiveCamera).fov === "number"
          ? (activeCamera as THREE.PerspectiveCamera).fov
          : 50;
      const targetFov =
        cameraCommand?.kind === "fly_to_node"
          ? 44
          : cameraCommand?.kind === "fly_to_cluster"
            ? 47
            : 50;

      if (reducedMotion || durationSec <= 0.02) {
        applyCameraPoseAndFov(activeCamera, controls, dx, dy, dz, tx, ty, tz, targetFov);
        onCameraMotion?.();
        onComplete();
        return;
      }

      isFlightUpdatingRef.current = true;
      dispatchInteraction({ type: "FLIGHT_STARTED", flightId });

      const proxy = {
        px: activeCamera.position.x,
        py: activeCamera.position.y,
        pz: activeCamera.position.z,
        tx: controls.target.x,
        ty: controls.target.y,
        tz: controls.target.z,
        fov: startFov,
      };

      const tl = gsap.timeline({
        onUpdate: () => {
          applyCameraPoseAndFov(
            activeCamera,
            controls,
            proxy.px,
            proxy.py,
            proxy.pz,
            proxy.tx,
            proxy.ty,
            proxy.tz,
            proxy.fov,
          );
          onCameraMotion?.();
        },
        onComplete: () => {
          applyCameraPoseAndFov(activeCamera, controls, dx, dy, dz, tx, ty, tz, targetFov);
          isFlightUpdatingRef.current = false;
          timelineRef.current = null;
          onCameraMotion?.();
          onComplete();
        },
      });

      tl.to(proxy, {
        px: dx,
        py: dy,
        pz: dz,
        tx,
        ty,
        tz,
        fov: targetFov,
        duration: durationSec,
        ease: "power3.inOut",
      });

      timelineRef.current = tl;
    };

    if (cameraCommand.kind === "fly_to_node") {
      const idx = layout.indexById.get(cameraCommand.nodeId);
      if (idx === undefined) return;

      const nx = layout.positions[idx * 3]!;
      const ny = layout.positions[idx * 3 + 1]!;
      const nz = layout.positions[idx * 3 + 2]!;
      const nodePos = new THREE.Vector3(nx, ny, nz);

      // Calcula direção natural a partir da câmera atual para evitar giros bruscos
      const approachDir = camera.position.clone().sub(nodePos);
      if (approachDir.lengthSq() < 0.1) {
        approachDir.set(0.5, 0.35, 0.85);
      }
      approachDir.normalize();

      const focusDistance = Math.max(11.6, Math.min(15.6, layout.boundingRadius * 0.38));
      const destPos = nodePos.clone().addScaledVector(approachDir, focusDistance);
      // Leve elevação editorial
      destPos.y += 1.2;

      // Compensação de enquadramento pelo Inspector lateral (desktop >= 1024px) ou bottom sheet (mobile)
      const destTarget = nodePos.clone();
      const right = new THREE.Vector3()
        .crossVectors(new THREE.Vector3(0, 1, 0), approachDir)
        .normalize();
      if (size.width >= 1024) {
        // Desloca levemente o target para a direita para que o nó fique centralizado na área livre à esquerda do Inspector
        destTarget.addScaledVector(right, focusDistance * 0.16);
      } else if (size.width < 640) {
        destTarget.y -= focusDistance * 0.14;
      }

      const flightId = activeFlightId;
      runFlight(
        [destPos.x, destPos.y, destPos.z],
        [destTarget.x, destTarget.y, destTarget.z],
        0.78, // 780ms — dentro da janela 600–1000ms
        () => {
          dispatchInteraction({
            type: "FLIGHT_COMPLETED",
            flightId,
            openInspector: true,
          });
        },
      );
      return;
    }

    if (cameraCommand.kind === "fly_to_cluster") {
      const cluster = layout.clusters[cameraCommand.clusterId];
      if (!cluster) return;
      const center = new THREE.Vector3(...cluster.centroid);
      const dir = camera.position.clone().sub(center);
      if (dir.lengthSq() < 0.1) dir.set(0.4, 0.3, 0.85);
      dir.normalize();
      const dist = Math.max(14, cluster.radius * 2.5);
      const destPos = center.clone().addScaledVector(dir, dist);
      runFlight([destPos.x, destPos.y, destPos.z], cluster.centroid, 0.82, () => {});
      return;
    }

    if (cameraCommand.kind === "return_pose") {
      const pose = cameraCommand.pose ?? computeOverviewPose(layout.boundingRadius);
      const flightId = activeFlightId;
      runFlight(pose.position, pose.target, 0.72, () => {
        dispatchInteraction({ type: "RETURN_COMPLETED", flightId });
      });
      return;
    }

    if (cameraCommand.kind === "reset_overview") {
      const overview = computeOverviewPose(layout.boundingRadius);
      const flightId = activeFlightId;
      runFlight(overview.position, overview.target, 0.78, () => {
        dispatchInteraction({ type: "RETURN_COMPLETED", flightId });
      });
      return;
    }

    if (cameraCommand.kind === "restore_pose") {
      cancelActiveFlight();
      camera.position.set(...cameraCommand.pose.position);
      controls.target.set(...cameraCommand.pose.target);
      controls.update();
      onCameraMotion?.();
    }
  }, [
    cameraCommand,
    layout,
    camera,
    get,
    size.width,
    reducedMotion,
    activeFlightId,
    cancelActiveFlight,
    dispatchInteraction,
    onCameraMotion,
  ]);

  // Loop de frame leve (zero setState de posição!):
  // 1) atualiza zoom semântico com histerese
  // 2) projeta labels 3D -> DOM com culling de sobreposição 2D
  useFrame(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    const cameraDistance = camera.position.distanceTo(controls.target);
    const currentTier = useGraphStore.getState().zoomTier;
    const nextTier = resolveSemanticZoomTier({
      cameraDistance,
      boundingRadius: layout.boundingRadius,
      currentTier,
      hasFocusedNode: Boolean(selectedNodeId),
    });
    if (nextTier !== currentTier) {
      setZoomTier(nextTier);
    }

    // Projeção 3D -> 2D imperativa dos rótulos no overlay DOM (fora do postprocessing)
    const targets = labelTargetsRef.current;
    const elements = labelElementsRef.current;
    if (targets.length === 0 || elements.size === 0) return;

    camera.getWorldDirection(camForwardRef.current);
    const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const padX = 8;
    const padY = 6;
    const maxRight = size.width - (size.width >= 1024 && useGraphStore.getState().inspectorOpen ? 376 : 16);

    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i]!;
      const el = elements.get(target.id);
      if (!el) continue;

      const v = tempVecRef.current.set(
        target.position[0],
        target.position[1] + 1.15,
        target.position[2],
      );

      // Descarta se estiver atrás da câmera
      const toPointX = v.x - camera.position.x;
      const toPointY = v.y - camera.position.y;
      const toPointZ = v.z - camera.position.z;
      const dotForward =
        toPointX * camForwardRef.current.x +
        toPointY * camForwardRef.current.y +
        toPointZ * camForwardRef.current.z;

      if (dotForward <= 0.5) {
        el.style.opacity = "0";
        el.style.pointerEvents = "none";
        continue;
      }

      v.project(camera);
      if (v.z > 1 || v.x < -1.05 || v.x > 1.05 || v.y < -1.05 || v.y > 1.05) {
        el.style.opacity = "0";
        el.style.pointerEvents = "none";
        continue;
      }

      const sx = (v.x * 0.5 + 0.5) * size.width;
      const sy = (-v.y * 0.5 + 0.5) * size.height;

      const halfW = target.widthHint * 0.5;
      const halfH = target.heightHint * 0.5;

      // Mantém rótulos integralmente dentro da viewport sem cortar bordas (desktop e mobile 390px)
      if (
        sx - halfW < 10 ||
        sx + halfW > maxRight ||
        sy - target.heightHint < 76 ||
        sy > size.height - 64
      ) {
        el.style.opacity = "0";
        el.style.pointerEvents = "none";
        continue;
      }

      const box = {
        x1: sx - halfW - padX,
        y1: sy - halfH - padY,
        x2: sx + halfW + padX,
        y2: sy + halfH + padY,
      };

      // Culling de colisão 2D para impedir sobreposição ilegível
      let overlaps = false;
      for (let j = 0; j < placedBoxes.length; j += 1) {
        const other = placedBoxes[j]!;
        if (box.x1 < other.x2 && box.x2 > other.x1 && box.y1 < other.y2 && box.y2 > other.y1) {
          overlaps = true;
          break;
        }
      }

      if (overlaps && target.priority < 95) {
        el.style.opacity = "0";
        el.style.pointerEvents = "none";
        continue;
      }

      placedBoxes.push(box);
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = target.priority >= 90 ? "1" : mode === "cluster" ? "0.94" : "0.88";
      el.style.pointerEvents = "auto";
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping={!reducedMotion}
      dampingFactor={0.075}
      rotateSpeed={0.68}
      zoomSpeed={0.85}
      panSpeed={0.72}
      minDistance={4.2}
      maxDistance={Math.max(95, layout.boundingRadius * 3.8)}
      touches={{
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      }}
      onStart={() => {
        if (!isFlightUpdatingRef.current && timelineRef.current) {
          cancelActiveFlight();
          dispatchInteraction({ type: "USER_CAMERA_INTERACT" });
        }
        onCameraMotion?.();
      }}
      onChange={() => {
        onCameraMotion?.();
      }}
    />
  );
}
