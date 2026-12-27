import { Text } from '@react-three/drei';
import type { ElementVisualState } from '../types/visualization.types';
import { VIZ_COLORS } from '../types/visualization.types';

export interface Node3DProps {
  position: [number, number, number];
  label: string;
  state?: ElementVisualState;
  radius?: number;
}

const NODE_COLORS: Record<ElementVisualState, string> = {
  normal: VIZ_COLORS.normalElement,
  active: VIZ_COLORS.activeElement,
  completed: VIZ_COLORS.completed,
  comparing: VIZ_COLORS.comparing,
  modified: VIZ_COLORS.modifiedValue,
  error: VIZ_COLORS.error,
  pointer: VIZ_COLORS.pointer,
};

/**
 * Reusable circular 3D node primitive for Tree, Graph, LinkedList, and Recursion visualizers.
 */
export function Node3D({ position, label, state = 'normal', radius = 0.42 }: Node3DProps) {
  return (
    <group position={position}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[radius, radius, 0.24, 28]} />
        <meshStandardMaterial color={NODE_COLORS[state]} roughness={0.35} metalness={0.15} />
      </mesh>
      <Text
        position={[0, 0, 0.15]}
        fontSize={0.28}
        color={VIZ_COLORS.primaryText}
        anchorX="center"
        anchorY="middle"
        fontWeight={700}
      >
        {label}
      </Text>
    </group>
  );
}
