import type { ArraySequenceViewItem } from '@codelens/visualization-core';
import type { PlaybackSpeed } from '../types/execution.types';
import { useVisualizationStore } from '../store/visualizationStore';
import { Block3D } from '../primitives/Block3D';
import { Label3D } from '../primitives/Label3D';
import { Pointer3D } from '../primitives/Pointer3D';
import { VIZ_COLORS } from '../types/visualization.types';

/**
 * 3D Array Visualizer adapter supporting horizontal blocks, index labels, and pointer markers.
 */
export function ArrayVisualizer({
  arrays,
  speed,
}: {
  arrays: ArraySequenceViewItem[];
  speed: PlaybackSpeed;
}) {
  const reducedMotion = useVisualizationStore((s) => s.reducedMotion);
  const setHoveredElement = useVisualizationStore((s) => s.setHoveredElement);
  const setSelectedElement = useVisualizationStore((s) => s.setSelectedElement);

  return (
    <group>
      {arrays.map((arr, arrIdx) => {
        const y = -arrIdx * 2.2;
        return (
          <group key={arr.name}>
            <Label3D
              position={[-1.2, y, 0]}
              text={`${arr.name}[]`}
              fontSize={0.26}
              color={VIZ_COLORS.primaryText}
            />
            {arr.elements.slice(0, 40).map((val, i) => {
              const state = arr.changedIndices.includes(i)
                ? 'modified'
                : arr.accessedIndices.includes(i)
                  ? 'comparing'
                  : 'normal';
              return (
                <Block3D
                  key={`${arr.name}-${i}`}
                  id={`${arr.name}-${i}`}
                  position={[i * 1.15, y, 0]}
                  label={String(val)}
                  subLabel={`[${i}]`}
                  state={state}
                  speed={speed}
                  reducedMotion={reducedMotion}
                  details={{ variable: arr.name, index: i, value: val }}
                  onHover={setHoveredElement}
                  onSelect={setSelectedElement}
                />
              );
            })}
            {arr.indexMarkers.map((m) => (
              <Pointer3D
                key={`${arr.name}-ptr-${m.name}`}
                position={[m.index * 1.15, y, 0.1]}
                label={`${m.name}=${m.index}`}
                speed={speed}
                reducedMotion={reducedMotion}
              />
            ))}
          </group>
        );
      })}
    </group>
  );
}
