import { Billboard, Text } from '@react-three/drei';
import { VIZ_COLORS } from '../types/visualization.types';

export interface Label3DProps {
  position: [number, number, number];
  text: string;
  fontSize?: number;
  color?: string;
}

/**
 * Camera-facing text label preventing perspective skew and unreadable angles.
 */
export function Label3D({
  position,
  text,
  fontSize = 0.24,
  color = VIZ_COLORS.secondaryText,
}: Label3DProps) {
  return (
    <Billboard position={position} follow>
      <Text
        fontSize={fontSize}
        color={color}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.015}
        outlineColor="#0B1120"
      >
        {text}
      </Text>
    </Billboard>
  );
}
