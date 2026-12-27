import type { CallTreeNode } from '@codelens/visualization-core';
import type { PlaybackSpeed } from '../types/execution.types';
import { useVisualizationStore } from '../store/visualizationStore';
import { Block3D } from '../primitives/Block3D';
import { Arrow3D } from '../primitives/Arrow3D';

/**
 * 3D Recursion Call Tree Visualizer showing active call stack frames and return values.
 */
export function RecursionVisualizer({
  nodes,
  activeCallIds,
  speed,
}: {
  nodes: CallTreeNode[];
  activeCallIds: string[];
  speed: PlaybackSpeed;
}) {
  const reducedMotion = useVisualizationStore((s) => s.reducedMotion);
  const positions = new Map<string, [number, number, number]>();
  const rowCounts = new Map<number, number>();

  nodes.forEach((n) => {
    const col = rowCounts.get(n.depth) ?? 0;
    rowCounts.set(n.depth, col + 1);
    positions.set(n.id, [col * 1.5, -n.depth * 1.3, 0]);
  });

  return (
    <group>
      {nodes.map((n) => {
        const pos = positions.get(n.id)!;
        const parentPos = n.parentId ? positions.get(n.parentId) : undefined;
        const isActive = activeCallIds.includes(n.id);
        const argsText = Object.values(n.args)
          .slice(0, 2)
          .map((v) => String(v))
          .join(',');
        return (
          <group key={n.id}>
            {parentPos && <Arrow3D from={parentPos} to={pos} />}
            <Block3D
              id={n.id}
              position={pos}
              size={[1.28, 0.86, 0.36]}
              label={`${n.methodName}(${argsText})`}
              subLabel={n.returned ? `ret=${String(n.returnValue)}` : 'active'}
              state={isActive ? 'active' : n.returned ? 'completed' : 'normal'}
              speed={speed}
              reducedMotion={reducedMotion}
            />
          </group>
        );
      })}
    </group>
  );
}
