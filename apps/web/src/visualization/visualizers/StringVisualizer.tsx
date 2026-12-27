import type { StringTileViewItem } from '@codelens/visualization-core';
import type { PlaybackSpeed } from '../types/execution.types';
import { useVisualizationStore } from '../store/visualizationStore';
import { Block3D } from '../primitives/Block3D';
import { Label3D } from '../primitives/Label3D';
import { Pointer3D } from '../primitives/Pointer3D';
import { VIZ_COLORS } from '../types/visualization.types';

/**
 * 3D String Character Block Visualizer with substring and pointer indicators.
 */
export function StringVisualizer({
  strings,
  speed,
}: {
  strings: StringTileViewItem[];
  speed: PlaybackSpeed;
}) {
  const reducedMotion = useVisualizationStore((s) => s.reducedMotion);

  return (
    <group>
      {strings.map((str, sIdx) => {
        const y = -sIdx * 2.1;
        return (
          <group key={str.name}>
            <Label3D
              position={[-1.2, y, 0]}
              text={str.name}
              fontSize={0.25}
              color={VIZ_COLORS.primaryText}
            />
            {str.chars.slice(0, 32).map((ch, i) => {
              const inSub =
                str.substringRange !== null &&
                i >= str.substringRange[0] &&
                i <= str.substringRange[1];
              const state = str.activeIndices.includes(i)
                ? 'active'
                : inSub
                  ? 'comparing'
                  : str.changed
                    ? 'modified'
                    : 'normal';
              return (
                <Block3D
                  key={`${str.name}-${i}`}
                  id={`${str.name}-${i}`}
                  position={[i * 1.1, y, 0]}
                  label={ch}
                  subLabel={`[${i}]`}
                  state={state}
                  speed={speed}
                  reducedMotion={reducedMotion}
                />
              );
            })}
            {str.indexMarkers.map((m) => (
              <Pointer3D
                key={`${str.name}-ptr-${m.name}`}
                position={[m.index * 1.1, y, 0.1]}
                label={m.name}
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
