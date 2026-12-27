import type { BinaryTreeViewItem } from '@codelens/visualization-core';
import { Arrow3D } from '../primitives/Arrow3D';
import { Label3D } from '../primitives/Label3D';
import { Node3D } from '../primitives/Node3D';
import { VIZ_COLORS } from '../types/visualization.types';

/**
 * 3D Tree / Heap Visualizer rendering circular nodes and parent-child edges.
 */
export function TreeVisualizer({ trees }: { trees: BinaryTreeViewItem[] }) {
  const tree = trees[0];
  if (!tree) return null;

  const byId = new Map(tree.nodes.map((n) => [n.id, n]));
  const scaleX = 0.04;
  const scaleY = -0.04;

  return (
    <group>
      <Label3D
        position={[0, 1.5, 0]}
        text={tree.title}
        fontSize={0.26}
        color={VIZ_COLORS.primaryText}
      />
      {tree.nodes.map((node) => {
        const nx = (node.x - 180) * scaleX;
        const ny = (node.y - 40) * scaleY;
        const parent = node.parentId ? byId.get(node.parentId) : undefined;
        return (
          <group key={node.id}>
            {parent && (
              <Arrow3D
                from={[(parent.x - 180) * scaleX, (parent.y - 40) * scaleY, 0]}
                to={[nx, ny, 0]}
                color={VIZ_COLORS.secondaryText}
              />
            )}
            <Node3D
              position={[nx, ny, 0]}
              label={node.label}
              state={node.pointedBy.length > 0 ? 'active' : 'completed'}
            />
          </group>
        );
      })}
    </group>
  );
}
