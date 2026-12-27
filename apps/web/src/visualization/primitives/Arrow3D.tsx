import { useMemo } from 'react';
import * as THREE from 'three';
import { VIZ_COLORS } from '../types/visualization.types';

export interface Arrow3DProps {
  from: [number, number, number];
  to: [number, number, number];
  color?: string;
}

/**
 * Reusable directional 3D connector for pointers, tree edges, linked lists, and graphs.
 */
export function Arrow3D({ from, to, color = VIZ_COLORS.pointer }: Arrow3DProps) {
  const { midpoint, length, quaternion } = useMemo(() => {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = Math.max(0.05, dir.length());
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize(),
    );
    return { midpoint: mid, length: len, quaternion: quat };
  }, [from, to]);

  return (
    <group position={midpoint} quaternion={quaternion}>
      <mesh>
        <cylinderGeometry args={[0.025, 0.025, Math.max(0.05, length - 0.18), 8]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      <mesh position={[0, Math.max(0.05, length / 2 - 0.09), 0]}>
        <coneGeometry args={[0.08, 0.18, 10]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
    </group>
  );
}
