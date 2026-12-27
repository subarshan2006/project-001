import type { CollectionViewItem } from '@codelens/visualization-core';
import type { PlaybackSpeed } from '../types/execution.types';
import { useVisualizationStore } from '../store/visualizationStore';
import { Block3D } from '../primitives/Block3D';
import { Label3D } from '../primitives/Label3D';
import { VIZ_COLORS } from '../types/visualization.types';

/**
 * 3D Horizontal Queue Visualizer with FRONT / REAR indicators.
 */
export function QueueVisualizer({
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
        position={[-1.2, 0, 0]}
        text={collection.name}
        fontSize={0.25}
        color={VIZ_COLORS.primaryText}
      />
      {collection.items.slice(0, 24).map((item, idx) => {
        const sub =
          idx === 0 && idx === collection.items.length - 1
            ? 'FRONT/REAR'
            : idx === 0
              ? 'FRONT'
              : idx === collection.items.length - 1
                ? 'REAR'
                : undefined;
        return (
          <Block3D
            key={`${collection.name}-${idx}`}
            id={`${collection.name}-${idx}`}
            position={[idx * 1.15, 0, 0]}
            label={String(item)}
            subLabel={sub}
            state={
              idx === 0 ? 'pointer' : idx === collection.items.length - 1 ? 'active' : 'completed'
            }
            speed={speed}
            reducedMotion={reducedMotion}
          />
        );
      })}
    </group>
  );
}
