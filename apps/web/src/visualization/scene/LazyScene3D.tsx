import type {
  ArraySequenceViewItem,
  BinaryTreeViewItem,
  CallTreeNode,
  CollectionViewItem,
  GraphViewModel,
  MatrixGridViewItem,
  ObjectGraphViewModel,
  StringTileViewItem,
} from '@codelens/visualization-core';
import type { ReactNode } from 'react';
import type { RegistryResolution } from '../core/VisualizationRegistry';
import type { PlaybackSpeed, ProcessedStepView } from '../types/execution.types';
import { ArrayVisualizer } from '../visualizers/ArrayVisualizer';
import { GraphVisualizer } from '../visualizers/GraphVisualizer';
import { HashMapVisualizer } from '../visualizers/HashMapVisualizer';
import { LinkedListVisualizer } from '../visualizers/LinkedListVisualizer';
import { MatrixVisualizer } from '../visualizers/MatrixVisualizer';
import { PatternVisualizer } from '../visualizers/PatternVisualizer';
import { QueueVisualizer } from '../visualizers/QueueVisualizer';
import { RecursionVisualizer } from '../visualizers/RecursionVisualizer';
import { StackVisualizer } from '../visualizers/StackVisualizer';
import { StringVisualizer } from '../visualizers/StringVisualizer';
import { TreeVisualizer } from '../visualizers/TreeVisualizer';
import { VisualizationCanvas } from './VisualizationCanvas';

export interface LazyScene3DProps {
  processed: ProcessedStepView | null;
  registryResolution: RegistryResolution | null;
  rows: number;
  cols: number;
  speed: PlaybackSpeed;
  isDark: boolean;
  fallback2D: ReactNode;
}

export function LazyScene3D({
  processed,
  registryResolution,
  rows,
  cols,
  speed,
  isDark,
  fallback2D,
}: LazyScene3DProps) {
  const render3DContent = () => {
    if (!processed || !registryResolution) {
      return (
        <PatternVisualizer
          pattern={{
            cells: [],
            rawLines: [],
            rows: 4,
            cols: 4,
            cursorRow: 0,
            cursorCol: 0,
            rawCursorRow: 0,
            rawCursorCol: 0,
            justNewlined: false,
            hasAnyOutputEvent: false,
            stdout: '',
            latestWrite: null,
          }}
          speed={speed}
          isDark={isDark}
        />
      );
    }

    const mod = registryResolution.activeModule;
    const panels = registryResolution.panels2D;

    if (mod === 'array') {
      const p = panels.find((x) => x.id === 'array-sequence');
      const vm = p?.viewModel as { arrays: ArraySequenceViewItem[] } | undefined;
      if (vm?.arrays.length) return <ArrayVisualizer arrays={vm.arrays} speed={speed} />;
    }

    if (mod === 'matrix') {
      const p = panels.find((x) => x.id === 'matrix-grid');
      const vm = p?.viewModel as { matrices: MatrixGridViewItem[] } | undefined;
      if (vm?.matrices.length)
        return <MatrixVisualizer matrices={vm.matrices} speed={speed} />;
    }

    if (mod === 'string') {
      const p = panels.find((x) => x.id === 'string-tiles');
      const vm = p?.viewModel as { strings: StringTileViewItem[] } | undefined;
      if (vm?.strings.length)
        return <StringVisualizer strings={vm.strings} speed={speed} />;
    }

    if (mod === 'linked-list') {
      const p = panels.find((x) => x.id === 'object-graph-linked');
      const vm = p?.viewModel as ObjectGraphViewModel | undefined;
      if (vm) return <LinkedListVisualizer vm={vm} />;
    }

    if (mod === 'stack' || mod === 'queue' || mod === 'hashmap') {
      const p = panels.find((x) => x.id === 'collection-structures');
      const vm = p?.viewModel as { collections: CollectionViewItem[] } | undefined;
      const col = vm?.collections[0];
      if (col) {
        if (col.kind === 'stack') return <StackVisualizer collection={col} speed={speed} />;
        if (col.kind === 'queue' || col.kind === 'deque') {
          return <QueueVisualizer collection={col} speed={speed} />;
        }
        return <HashMapVisualizer collection={col} speed={speed} />;
      }
    }

    if (mod === 'tree') {
      const p = panels.find((x) => x.id === 'tree-heap');
      const vm = p?.viewModel as { trees: BinaryTreeViewItem[] } | undefined;
      if (vm?.trees.length) return <TreeVisualizer trees={vm.trees} />;
    }

    if (mod === 'graph') {
      const p = panels.find((x) => x.id === 'graph-traversal');
      const vm = p?.viewModel as GraphViewModel | undefined;
      if (vm) return <GraphVisualizer vm={vm} />;
    }

    if (mod === 'recursion') {
      const p = panels.find((x) => x.id === 'recursion-call-tree');
      const vm = p?.viewModel as { nodes: CallTreeNode[]; activeCallIds: string[] } | undefined;
      if (vm) {
        return (
          <RecursionVisualizer
            nodes={vm.nodes}
            activeCallIds={vm.activeCallIds}
            speed={speed}
          />
        );
      }
    }

    return <PatternVisualizer pattern={processed.pattern} speed={speed} isDark={isDark} />;
  };

  return (
    <VisualizationCanvas
      rows={rows}
      cols={cols}
      speed={speed}
      isDark={isDark}
      fallback2D={fallback2D}
    >
      {render3DContent()}
    </VisualizationCanvas>
  );
}

export default LazyScene3D;
