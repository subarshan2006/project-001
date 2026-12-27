import { useEffect, useRef } from 'react';
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { computePatternCameraTarget, getCameraAdjustmentDuration } from '../core/CameraController';
import { tweenObject3D } from '../core/AnimationEngine';
import { useVisualizationStore } from '../store/visualizationStore';
import type { PlaybackSpeed } from '../types/execution.types';

export interface SceneCameraProps {
  rows: number;
  cols: number;
  speed: PlaybackSpeed;
}

/**
 * Provides default Orthographic elevated angle with optional Perspective projection,
 * orbit/pan/zoom/touch gestures, per-view camera retention, and explicit Fit/Reset framing.
 */
export function SceneCamera({ rows, cols, speed }: SceneCameraProps) {
  const { camera, invalidate } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);

  const cameraMode = useVisualizationStore((s) => s.cameraMode);
  const autoCamera = useVisualizationStore((s) => s.autoCamera);
  const reducedMotion = useVisualizationStore((s) => s.reducedMotion);
  const resetCameraCounter = useVisualizationStore((s) => s.resetCameraCounter);
  const fitViewCounter = useVisualizationStore((s) => s.fitViewCounter);
  const zoomRequestDelta = useVisualizationStore((s) => s.zoomRequestDelta);
  const zoomRequestCounter = useVisualizationStore((s) => s.zoomRequestCounter);
  const savedCamera3D = useVisualizationStore((s) => s.camera3D);
  const setCamera3D = useVisualizationStore((s) => s.setCamera3D);

  const lastAutoRowsColsRef = useRef<string>('');
  const lastResetRef = useRef<number>(resetCameraCounter);
  const lastFitRef = useRef<number>(fitViewCounter);
  const lastZoomRef = useRef<number>(zoomRequestCounter);
  const restoredPoseRef = useRef(false);

  // Restore saved 3D camera pose when switching back from 2D -> 3D (Rule 6)
  useEffect(() => {
    if (restoredPoseRef.current || !savedCamera3D) return;
    restoredPoseRef.current = true;
    camera.position.set(...savedCamera3D.position);
    if (camera instanceof THREE.OrthographicCamera) {
      camera.zoom = savedCamera3D.zoom;
      camera.updateProjectionMatrix();
    }
    if (controlsRef.current) {
      controlsRef.current.target.set(...savedCamera3D.target);
      controlsRef.current.update();
    }
    invalidate();
  }, [camera, invalidate, savedCamera3D]);

  useEffect(() => {
    const dimKey = `${Math.max(4, rows)}x${Math.max(4, cols)}:${cameraMode}`;
    const shouldReset = resetCameraCounter !== lastResetRef.current;
    const shouldFit = fitViewCounter !== lastFitRef.current;
    const shouldAutoFit = autoCamera && !savedCamera3D && dimKey !== lastAutoRowsColsRef.current;

    if (!shouldReset && !shouldFit && !shouldAutoFit) return;
    lastResetRef.current = resetCameraCounter;
    lastFitRef.current = fitViewCounter;
    lastAutoRowsColsRef.current = dimKey;

    const framing = computePatternCameraTarget(rows, cols, cameraMode);
    const dur = getCameraAdjustmentDuration(speed, reducedMotion);

    tweenObject3D(
      camera.position,
      {
        x: framing.position[0],
        y: framing.position[1],
        z: framing.position[2],
        onUpdate: () => invalidate(),
      },
      dur,
    );

    if (camera instanceof THREE.OrthographicCamera) {
      tweenObject3D(
        camera,
        {
          zoom: framing.orthoZoom,
          onUpdate: () => {
            camera.updateProjectionMatrix();
            invalidate();
          },
        },
        dur,
      );
    }

    if (controlsRef.current) {
      tweenObject3D(
        controlsRef.current.target,
        {
          x: framing.target[0],
          y: framing.target[1],
          z: framing.target[2],
          onUpdate: () => {
            controlsRef.current?.update();
            invalidate();
          },
        },
        dur,
      );
    }
  }, [
    autoCamera,
    camera,
    cameraMode,
    cols,
    fitViewCounter,
    invalidate,
    reducedMotion,
    resetCameraCounter,
    rows,
    savedCamera3D,
    speed,
  ]);

  useEffect(() => {
    if (zoomRequestCounter === lastZoomRef.current) return;
    lastZoomRef.current = zoomRequestCounter;
    const dur = getCameraAdjustmentDuration(speed, reducedMotion);

    if (camera instanceof THREE.OrthographicCamera) {
      const nextZoom = Math.max(18, Math.min(140, camera.zoom * (1 + zoomRequestDelta * 0.2)));
      tweenObject3D(
        camera,
        {
          zoom: nextZoom,
          onUpdate: () => {
            camera.updateProjectionMatrix();
            invalidate();
          },
        },
        dur,
      );
    } else {
      const factor = 1 - zoomRequestDelta * 0.18;
      tweenObject3D(
        camera.position,
        {
          x: camera.position.x * factor,
          y: camera.position.y * factor,
          z: Math.max(3, Math.min(28, camera.position.z * factor)),
          onUpdate: () => invalidate(),
        },
        dur,
      );
    }
  }, [camera, invalidate, reducedMotion, speed, zoomRequestCounter, zoomRequestDelta]);

  const initialFraming = computePatternCameraTarget(rows, cols, cameraMode);

  return (
    <>
      {cameraMode === 'orthographic' ? (
        <OrthographicCamera
          makeDefault
          position={savedCamera3D?.position ?? initialFraming.position}
          zoom={savedCamera3D?.zoom ?? initialFraming.orthoZoom}
          near={0.1}
          far={120}
        />
      ) : (
        <PerspectiveCamera
          makeDefault
          position={savedCamera3D?.position ?? initialFraming.position}
          fov={42}
          near={0.1}
          far={120}
        />
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enablePan
        enableZoom
        enableRotate
        minPolarAngle={0.25}
        maxPolarAngle={Math.PI * 0.58}
        target={savedCamera3D?.target ?? initialFraming.target}
        onChange={() => {
          invalidate();
        }}
        onEnd={() => {
          if (!controlsRef.current) return;
          setCamera3D({
            position: [camera.position.x, camera.position.y, camera.position.z],
            target: [
              controlsRef.current.target.x,
              controlsRef.current.target.y,
              controlsRef.current.target.z,
            ],
            zoom: camera instanceof THREE.OrthographicCamera ? camera.zoom : 55,
          });
        }}
      />
    </>
  );
}
