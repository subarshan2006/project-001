import type { GraphViewModel } from '@codelens/visualization-core';
import { Arrow3D } from '../primitives/Arrow3D';
import { Label3D } from '../primitives/Label3D';
import { Node3D } from '../primitives/Node3D';
import { VIZ_COLORS } from '../types/visualization.types';

/**
 * 3D Graph Visualizer supporting circular layout, visited/current/frontier states, and edges.
 */
export function GraphVisualizer({ vm }: { vm: GraphViewModel }) {
  const count = Math.max(1, vm.nodes.length);
  const radius = Math.max(1.8, count * 0.42);
  const positions = new Map<string, [number, number, number]>();

  vm.nodes.forEach((n, idx) => {
    const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
    positions.set(n.id, [Math.cos(angle) * radius, Math.sin(angle) * radius, 0]);
  });

  return (
    <group>
      <Label3D
        position={[0, radius + 1.0, 0]}
        text={`${vm.sourceVariable} (${vm.directed ? 'Directed' : 'Undirected'})`}
        fontSize={0.25}
        color={VIZ_COLORS.primaryText}
      />
      {vm.edges.map((edge) => {
        const from = positions.get(edge.source);
        const to = positions.get(edge.target);
        if (!from || !to) return null;
        return <Arrow3D key={edge.id} from={from} to={to} color={VIZ_COLORS.secondaryText} />;
      })}
      {vm.nodes.map((node) => {
        const pos = positions.get(node.id);
        if (!pos) return null;
        const state = node.current
          ? 'active'
          : node.inQueueOrStack
            ? 'comparing'
            : node.visited
              ? 'completed'
              : 'normal';
        return <Node3D key={node.id} position={pos} label={node.label} state={state} />;
      })}
    </group>
  );
}
