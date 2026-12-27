import type { CollectionViewItem } from '@codelens/visualization-core';
import type { PlaybackSpeed } from '../types/execution.types';
import { useVisualizationStore } from '../store/visualizationStore';
import { Block3D } from '../primitives/Block3D';
import { Label3D } from '../primitives/Label3D';
import { VIZ_COLORS } from '../types/visualization.types';

/**
 * 3D Vertical Stack Visualizer displaying push/pop elements and TOP indicator.
 */
export function StackVisualizer({
  collection,
  speed,
}: {
  collection: CollectionViewItem;
  speed: PlaybackSpeed;
}) {
  const reducedMotion = useVisualizationStore((s) => s.reducedMotion);
  return (
    <group>
      <Label3D
        position={[0, -0.9, 0]}
        text={`Stack: ${collection.name}`}
        fontSize={0.24}
        color={VIZ_COLORS.primaryText}
      />
      {collection.items.slice(0, 20).map((item, idx) => {
        const isTop = idx === collection.items.length - 1;
        return (
          <Block3D
            key={`${collection.name}-${idx}`}
            id={`${collection.name}-${idx}`}
            position={[0, idx * 1.05, 0]}
            label={String(item)}
            subLabel={isTop ? 'TOP' : undefined}
            state={isTop ? 'active' : 'completed'}
            speed={speed}
            reducedMotion={reducedMotion}
          />
        );
      })}
    </group>
  );
}
