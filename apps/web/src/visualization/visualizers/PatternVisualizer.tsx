import type { PatternGridState, PlaybackSpeed } from '../types/execution.types';
import { useVisualizationStore } from '../store/visualizationStore';
import { VIZ_COLORS } from '../types/visualization.types';
import { Block3D } from '../primitives/Block3D';
import { Grid3D, InstancedBlocks3D } from '../primitives/Grid3D';
import { Label3D } from '../primitives/Label3D';
import { Pointer3D } from '../primitives/Pointer3D';

export interface PatternVisualizerProps {
  pattern: PatternGridState;
  speed: PlaybackSpeed;
  isDark?: boolean;
}

const SPACING_X = 1.15;
const SPACING_Y = 1.15;
const INSTANCED_THRESHOLD = 150;

/**
 * First-class 3D Star / Console Pattern visualizer rendering progressive rounded 3D blocks
 * derived strictly from real STDOUT events and output cursor advances.
 */
export function PatternVisualizer({ pattern, speed, isDark = true }: PatternVisualizerProps) {
  const reducedMotion = useVisualizationStore((s) => s.reducedMotion);
  const selectedEntityId = useVisualizationStore((s) => s.selectedEntityId);
  const setHoveredElement = useVisualizationStore((s) => s.setHoveredElement);
  const setSelectedElement = useVisualizationStore((s) => s.setSelectedElement);

  const displayRows = Math.max(pattern.rows, pattern.cursorRow + 1, 1);
  const displayCols = Math.max(pattern.cols, pattern.cursorCol + 1, 1);
  const labelColor = isDark ? VIZ_COLORS.secondaryText : '#475569';

  return (
    <group>
      <Grid3D
        rows={displayRows}
        cols={displayCols}
        spacingX={SPACING_X}
        spacingY={SPACING_Y}
        activeRow={pattern.cursorRow}
      />

      {/* Row index indicators (1-indexed for educational clarity) */}
      {Array.from({ length: displayRows }, (_, r) => (
        <Label3D
          key={`row-${r}`}
          position={[-0.95, -r * SPACING_Y, 0]}
          text={`R${r + 1}`}
          fontSize={0.22}
          color={r === pattern.cursorRow ? VIZ_COLORS.activeElement : labelColor}
        />
      ))}

      {/* Column index indicators */}
      {Array.from({ length: displayCols }, (_, c) => (
        <Label3D
          key={`col-${c}`}
          position={[c * SPACING_X, 0.9, 0]}
          text={`C${c + 1}`}
          fontSize={0.22}
          color={c === pattern.cursorCol ? VIZ_COLORS.pointer : labelColor}
        />
      ))}

      {pattern.cells.length > INSTANCED_THRESHOLD ? (
        <InstancedBlocks3D cells={pattern.cells} spacingX={SPACING_X} spacingY={SPACING_Y} />
      ) : (
        pattern.cells.map((cell) => (
          <Block3D
            key={cell.key}
            id={cell.key}
            position={[cell.col * SPACING_X, -cell.row * SPACING_Y, 0]}
            label={cell.token}
            state={cell.state}
            selected={selectedEntityId === cell.key}
            justCreated={cell.justCreated}
            speed={speed}
            reducedMotion={reducedMotion}
            details={{
              row: cell.row + 1,
              column: cell.col + 1,
              step: cell.emittedStep,
            }}
            onHover={setHoveredElement}
            onSelect={setSelectedElement}
          />
        ))
      )}

      {/* Output cursor tracking current (cursorRow, cursorCol) */}
      <Pointer3D
        position={[pattern.cursorCol * SPACING_X, -pattern.cursorRow * SPACING_Y, 0.05]}
        label={`cursor (${pattern.cursorRow + 1},${pattern.cursorCol + 1})`}
        speed={speed}
        reducedMotion={reducedMotion}
        isRowTransition={pattern.justNewlined}
      />

      {pattern.cells.length === 0 && (
        <Label3D
          position={[1.5, -1.6, 0.3]}
          text="Awaiting output event..."
          fontSize={0.26}
          color={labelColor}
        />
      )}
    </group>
  );
}
