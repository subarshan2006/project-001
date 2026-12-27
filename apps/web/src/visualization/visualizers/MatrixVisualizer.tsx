import type { MatrixGridViewItem } from '@codelens/visualization-core';
import type { PlaybackSpeed } from '../types/execution.types';
import { useVisualizationStore } from '../store/visualizationStore';
import { Block3D } from '../primitives/Block3D';
import { Label3D } from '../primitives/Label3D';
import { VIZ_COLORS } from '../types/visualization.types';

/**
 * 3D Matrix Visualizer rendering row/column coordinates and highlighted cells.
 */
export function MatrixVisualizer({
  matrices,
  speed,
}: {
  matrices: MatrixGridViewItem[];
  speed: PlaybackSpeed;
}) {
  const reducedMotion = useVisualizationStore((s) => s.reducedMotion);
  const setHoveredElement = useVisualizationStore((s) => s.setHoveredElement);
  const setSelectedElement = useVisualizationStore((s) => s.setSelectedElement);
  const mat = matrices[0];
  if (!mat) return null;

  return (
    <group>
      <Label3D
        position={[-1.1, 0.9, 0]}
        text={mat.name}
        fontSize={0.26}
        color={VIZ_COLORS.primaryText}
      />
      {mat.rows.slice(0, 14).map((row, r) =>
        (row ?? []).slice(0, 14).map((cell, c) => {
          const isChanged = mat.changedCells.some(([cr, cc]) => cr === r && cc === c);
          const isAccessed = mat.accessedCells.some(([ar, ac]) => ar === r && ac === c);
          const isActiveRC = mat.activeRow === r && mat.activeCol === c;
          const state = isChanged
            ? 'modified'
            : isActiveRC
              ? 'active'
              : isAccessed
                ? 'comparing'
                : 'normal';
          const cellLabel =
            typeof cell === 'string' || typeof cell === 'number' || typeof cell === 'boolean'
              ? String(cell)
              : '—';
          return (
            <Block3D
              key={`${r}-${c}`}
              id={`${mat.name}-${r}-${c}`}
              position={[c * 1.15, -r * 1.15, 0]}
              label={cellLabel}
              subLabel={`${r},${c}`}
              state={state}
              speed={speed}
              reducedMotion={reducedMotion}
              details={{ matrix: mat.name, row: r, col: c, value: cell }}
              onHover={setHoveredElement}
              onSelect={setSelectedElement}
            />
          );
        }),
      )}
    </group>
  );
}
