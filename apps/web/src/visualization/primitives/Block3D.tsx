import { useEffect, useMemo, useRef } from 'react';
import { RoundedBox, Text } from '@react-three/drei';
import * as THREE from 'three';
import type { ElementVisualState, InspectedElementInfo } from '../types/visualization.types';
import { VIZ_COLORS } from '../types/visualization.types';
import { scaleDurationSeconds, tweenObject3D } from '../core/AnimationEngine';
import type { PlaybackSpeed } from '../types/execution.types';

export interface Block3DProps {
  id: string;
  position: [number, number, number];
  size?: [number, number, number];
  label: string;
  subLabel?: string;
  state?: ElementVisualState;
  selected?: boolean;
  justCreated?: boolean;
  speed: PlaybackSpeed;
  reducedMotion: boolean;
  details?: Record<string, unknown>;
  onHover?: (info: InspectedElementInfo | null) => void;
  onSelect?: (info: InspectedElementInfo) => void;
}

const STATE_COLOR_MAP: Record<ElementVisualState, string> = {
  normal: VIZ_COLORS.normalElement,
  active: VIZ_COLORS.activeElement,
  completed: VIZ_COLORS.completed,
  comparing: VIZ_COLORS.comparing,
  modified: VIZ_COLORS.modifiedValue,
  error: VIZ_COLORS.error,
  pointer: VIZ_COLORS.pointer,
};

const SHARED_RING_GEO = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 1.06, 1.06));

/**
 * Reusable beveled rounded 3D block representing a single output cell or array element.
 * Combines color, border ring, elevation lift, and centered symbol text for clear non-color cues.
 */
export function Block3D({
  id,
  position,
  size = [0.9, 0.9, 0.42],
  label,
  subLabel,
  state = 'normal',
  selected = false,
  justCreated = false,
  speed,
  reducedMotion,
  details = {},
  onHover,
  onSelect,
}: Block3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const materialRef = useRef<THREE.MeshStandardMaterial>(null);
  const mountedRef = useRef(false);

  const colorHex = STATE_COLOR_MAP[state];
  const targetColor = useMemo(() => new THREE.Color(colorHex), [colorHex]);
  const liftZ = state === 'active' ? 0.16 : state === 'comparing' ? 0.1 : 0;

  useEffect(() => {
    const grp = groupRef.current;
    if (!grp) return;

    const createDur = scaleDurationSeconds('blockCreation', speed, reducedMotion);
    const moveDur = scaleDurationSeconds('blockMovement', speed, reducedMotion);

    if (!mountedRef.current) {
      mountedRef.current = true;
      if (justCreated && !reducedMotion) {
        grp.scale.set(0.35, 0.35, 0.35);
        grp.position.set(position[0], position[1] + 0.35, position[2] + 0.45);
        tweenObject3D(grp.scale, { x: 1, y: 1, z: 1 }, createDur);
        tweenObject3D(
          grp.position,
          { x: position[0], y: position[1], z: position[2] + liftZ },
          moveDur,
        );
        return;
      }
      grp.scale.set(1, 1, 1);
      grp.position.set(position[0], position[1], position[2] + liftZ);
      return;
    }

    tweenObject3D(
      grp.position,
      { x: position[0], y: position[1], z: position[2] + liftZ },
      moveDur,
    );
  }, [justCreated, liftZ, position, reducedMotion, speed]);

  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;
    const dur = scaleDurationSeconds('valueReplacement', speed, reducedMotion);
    tweenObject3D(mat.color, { r: targetColor.r, g: targetColor.g, b: targetColor.b }, dur);
  }, [reducedMotion, speed, targetColor]);

  const inspectPayload: InspectedElementInfo = useMemo(
    () => ({
      id,
      label,
      kind: 'output-block',
      details: {
        token: label,
        state,
        ...details,
      },
    }),
    [details, id, label, state],
  );

  return (
    <group
      ref={groupRef}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover?.(inspectPayload);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        onHover?.(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        // V20: Ignore pointer-up after orbiting/panning drag (> 4px delta)
        if (e.delta > 4) return;
        onSelect?.(inspectPayload);
      }}
    >
      <RoundedBox args={size} radius={0.1} smoothness={4} castShadow receiveShadow>
        <meshStandardMaterial
          ref={materialRef}
          color={colorHex}
          roughness={0.35}
          metalness={0.12}
        />
      </RoundedBox>

      {(selected || state === 'active' || state === 'comparing' || state === 'error') && (
        // V19: Safe scaled offset (1.06) prevents coplanar z-fighting against tile faces
        <lineSegments
          geometry={SHARED_RING_GEO}
          scale={[size[0] * 1.06, size[1] * 1.06, size[2] * 1.08]}
        >
          <lineBasicMaterial
            color={selected ? VIZ_COLORS.pointer : state === 'error' ? VIZ_COLORS.error : '#FFFFFF'}
            transparent
            opacity={0.95}
          />
        </lineSegments>
      )}

      <Text
        position={[0, subLabel ? 0.06 : 0, size[2] / 2 + 0.02]}
        fontSize={label.length > 2 ? 0.24 : 0.42}
        color={VIZ_COLORS.primaryText}
        anchorX="center"
        anchorY="middle"
        fontWeight={700}
      >
        {label}
      </Text>

      {subLabel && (
        <Text
          position={[0, -0.26, size[2] / 2 + 0.02]}
          fontSize={0.14}
          color={VIZ_COLORS.secondaryText}
          anchorX="center"
          anchorY="middle"
        >
          {subLabel}
        </Text>
      )}
    </group>
  );
}
