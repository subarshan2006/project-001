import type { ObjectGraphViewModel } from '@codelens/visualization-core';
import { Arrow3D } from '../primitives/Arrow3D';
import { Label3D } from '../primitives/Label3D';
import { Node3D } from '../primitives/Node3D';
import { VIZ_COLORS } from '../types/visualization.types';

/**
 * 3D Linked List & Object Reference Visualizer displaying nodes and reference edges.
 */
export function LinkedListVisualizer({ vm }: { vm: ObjectGraphViewModel }) {
  const chain = vm.linkedChains[0];
  if (!chain) return null;

  return (
    <group>
      {chain.nodeRefIds.map((refId, idx) => {
        const node = vm.graph.nodes[refId];
        const x = idx * 1.9;
        const val = node ? Object.values(node.fields).find((v) => typeof v !== 'object') : refId;
        const displayVal =
          typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean'
            ? String(val)
            : refId;
        const aliases = vm.aliasesByRefId[refId] ?? [];
        return (
          <group key={refId}>
            <Node3D
              position={[x, 0, 0]}
              label={displayVal}
              state={aliases.length > 0 ? 'active' : 'normal'}
            />
            {aliases.length > 0 && (
              <Label3D
                position={[x, 0.72, 0]}
                text={aliases.join(',')}
                fontSize={0.2}
                color={VIZ_COLORS.pointer}
              />
            )}
            {idx < chain.nodeRefIds.length - 1 && (
              <Arrow3D from={[x + 0.45, 0, 0]} to={[x + 1.45, 0, 0]} />
            )}
          </group>
        );
      })}
    </group>
  );
}
