import { ContactShadows, Grid } from '@react-three/drei';
import { VIZ_COLORS } from '../types/visualization.types';

export function SceneEnvironment({ isDark = true }: { isDark?: boolean }) {
  const bg = isDark ? VIZ_COLORS.background : VIZ_COLORS.backgroundLight;
  return (
    <>
      <color attach="background" args={[bg]} />
      <Grid
        position={[1.7, -1.7, -0.32]}
        rotation={[Math.PI / 2, 0, 0]}
        args={[24, 24]}
        cellSize={1.15}
        cellThickness={0.5}
        cellColor={isDark ? '#1E293B' : '#CBD5E1'}
        sectionSize={4.6}
        sectionThickness={0.9}
        sectionColor={isDark ? '#334155' : '#94A3B8'}
        fadeDistance={26}
        fadeStrength={1.2}
      />
      <ContactShadows
        position={[1.7, -1.7, -0.31]}
        rotation={[Math.PI / 2, 0, 0]}
        opacity={isDark ? 0.42 : 0.28}
        scale={16}
        blur={2.1}
        far={5}
        color="#020617"
      />
    </>
  );
}
