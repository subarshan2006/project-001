import type { CollectionViewItem } from '@codelens/visualization-core';
import type { PlaybackSpeed } from '../types/execution.types';
import { useVisualizationStore } from '../store/visualizationStore';
import { Block3D } from '../primitives/Block3D';
import { Label3D } from '../primitives/Label3D';
import { VIZ_COLORS } from '../types/visualization.types';

/**
 * 3D HashMap / HashSet Key-Value Card Visualizer.
 */
export function HashMapVisualizer({
  collection,
  speed,
}: {
  collection: CollectionViewItem;
  speed: PlaybackSpeed;
}) {
  const reducedMotion = useVisualizationStore((s) => s.reducedMotion);
  const rows =
    collection.entries.length > 0
      ? collection.entries.map((e) => ({ key: String(e.key), val: String(e.value) }))
      : collection.items.map((item, idx) => ({ key: `#${idx}`, val: String(item) }));

  return (
    <group>
      <Label3D
        position={[0, 1.0, 0]}
        text={`${collection.typeName}: ${collection.name}`}
        fontSize={0.25}
        color={VIZ_COLORS.primaryText}
      />
      {rows.slice(0, 20).map((entry, i) => (
        <Block3D
          key={`${collection.name}-${entry.key}-${i}`}
          id={`${collection.name}-${entry.key}`}
          position={[(i % 5) * 1.45, -Math.floor(i / 5) * 1.25, 0]}
          size={[1.25, 0.9, 0.36]}
          label={entry.val}
          subLabel={entry.key}
          state="completed"
          speed={speed}
          reducedMotion={reducedMotion}
        />
      ))}
    </group>
  );
}
