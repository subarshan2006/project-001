import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Billboard, Text } from '@react-three/drei';
import { VIZ_COLORS } from '../types/visualization.types';
import { scaleDurationSeconds, tweenObject3D } from '../core/AnimationEngine';
import type { PlaybackSpeed } from '../types/execution.types';

export interface Pointer3DProps {
  position: [number, number, number];
  label: string;
  speed: PlaybackSpeed;
  reducedMotion: boolean;
  isRowTransition?: boolean;
}

const CURSOR_FRAME_GEO = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 0.24));

/**
 * Smoothly animated 3D pointer/cursor frame highlighting the next output or index slot.
 */
export function Pointer3D({
  position,
  label,
  speed,
  reducedMotion,
  isRowTransition = false,
}: Pointer3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    const grp = groupRef.current;
    if (!grp) return;
    if (!initializedRef.current) {
      initializedRef.current = true;
      grp.position.set(position[0], position[1], position[2]);
      return;
    }
    const dur = scaleDurationSeconds(
      isRowTransition ? 'rowTransition' : 'pointerMovement',
      speed,
      reducedMotion,
    );
    tweenObject3D(grp.position, { x: position[0], y: position[1], z: position[2] }, dur);
  }, [isRowTransition, position, reducedMotion, speed]);

  return (
    <group ref={groupRef}>
      <lineSegments geometry={CURSOR_FRAME_GEO}>
        <lineBasicMaterial color={VIZ_COLORS.pointer} transparent opacity={0.95} />
      </lineSegments>

      <mesh position={[0, 0.68, 0.12]} rotation={[Math.PI, 0, 0]} castShadow>
        <coneGeometry args={[0.14, 0.24, 12]} />
        <meshStandardMaterial color={VIZ_COLORS.pointer} roughness={0.3} metalness={0.15} />
      </mesh>

      <Billboard position={[0, 0.94, 0.12]} follow>
        <Text
          fontSize={0.2}
          color={VIZ_COLORS.pointer}
          anchorX="center"
          anchorY="middle"
          fontWeight={700}
          outlineWidth={0.015}
          outlineColor="#0B1120"
        >
          {label}
        </Text>
      </Billboard>
    </group>
  );
}
