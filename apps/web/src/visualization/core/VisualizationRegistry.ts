import {
  createDefaultVisualizationRegistry,
  type ExecutionSnapshot,
  type ResolvedVisualizationPanel,
} from '@codelens/visualization-core';
import type { PatternGridState } from '../types/execution.types';
import type { VisualizerModuleId } from '../types/visualization.types';

export interface RegistryResolution {
  activeModule: Exclude<VisualizerModuleId, 'auto'>;
  availableModules: Array<{
    id: Exclude<VisualizerModuleId, 'auto'>;
    label: string;
    supported: boolean;
  }>;
  panels2D: ResolvedVisualizationPanel[];
  validationMessage: string | null;
}

const SPECIALIZED_PANEL_MAP: Record<
  Exclude<VisualizerModuleId, 'auto' | 'pattern' | 'generic'>,
  string
> = {
  array: 'array-sequence',
  matrix: 'matrix-grid',
  string: 'string-tiles',
  'linked-list': 'object-graph-linked',
  stack: 'collection-structures',
  queue: 'collection-structures',
  hashmap: 'collection-structures',
  tree: 'tree-heap',
  graph: 'graph-traversal',
  recursion: 'recursion-call-tree',
};

const MODULE_LABELS: Array<{ id: Exclude<VisualizerModuleId, 'auto'>; label: string }> = [
  { id: 'pattern', label: '3D Output Pattern' },
  { id: 'array', label: 'Array' },
  { id: 'matrix', label: 'Matrix / Grid' },
  { id: 'string', label: 'String' },
  { id: 'linked-list', label: 'Linked List' },
  { id: 'stack', label: 'Stack' },
  { id: 'queue', label: 'Queue' },
  { id: 'hashmap', label: 'HashMap / Set' },
  { id: 'tree', label: 'Tree / Heap' },
  { id: 'graph', label: 'Graph' },
  { id: 'recursion', label: 'Recursion Tree' },
  { id: 'generic', label: 'Generic Memory' },
];

/**
 * Resolves the appropriate 3D / 2D visualizer module from real runtime execution data.
 * Never assumes intent from variable names alone: validates selected module against snapshot.
 */
export function resolveActiveVisualization(
  snapshot: ExecutionSnapshot,
  pattern: PatternGridState,
  manualSelection: VisualizerModuleId,
  customNextField?: string,
  explicitGraphVar?: string,
): RegistryResolution {
  const registry = createDefaultVisualizationRegistry();
  const customSnapshot: ExecutionSnapshot =
    customNextField?.trim() || explicitGraphVar?.trim()
      ? {
          ...snapshot,
          customMapping: {
            nextField: customNextField?.trim() || undefined,
            explicitGraphMatrixVars: explicitGraphVar?.trim()
              ? [explicitGraphVar.trim()]
              : undefined,
          },
        }
      : snapshot;

  const panels2D = registry.resolvePanels(customSnapshot);
  const panelIds = new Set(panels2D.map((p) => p.id));

  const hasNestedLoops =
    snapshot.activeLoops.length >= 2 || snapshot.evaluatedConditions.some((c) => c.loopId);
  const hasRichStructure =
    panelIds.has('array-sequence') ||
    panelIds.has('matrix-grid') ||
    panelIds.has('object-graph-linked') ||
    panelIds.has('tree-heap') ||
    panelIds.has('graph-traversal') ||
    panelIds.has('recursion-call-tree');

  const isSupported = (id: Exclude<VisualizerModuleId, 'auto'>): boolean => {
    if (id === 'pattern')
      return pattern.cells.length > 0 || pattern.hasAnyOutputEvent || hasNestedLoops;
    if (id === 'generic') return true;
    return panelIds.has(SPECIALIZED_PANEL_MAP[id]);
  };

  const availableModules = MODULE_LABELS.map((m) => ({
    ...m,
    supported: isSupported(m.id),
  }));

  if (manualSelection !== 'auto') {
    if (isSupported(manualSelection)) {
      return {
        activeModule: manualSelection,
        availableModules,
        panels2D,
        validationMessage: null,
      };
    }
    return {
      activeModule: 'generic',
      availableModules,
      panels2D,
      validationMessage: `Selected module "${manualSelection}" does not match observable runtime data at this step; showing generic execution view.`,
    };
  }

  // Auto-recognition prioritizes real output blocks/loops when no higher-order DS is active
  if (!hasRichStructure && isSupported('pattern')) {
    return { activeModule: 'pattern', availableModules, panels2D, validationMessage: null };
  }
  if (panelIds.has('tree-heap')) {
    return { activeModule: 'tree', availableModules, panels2D, validationMessage: null };
  }
  if (panelIds.has('graph-traversal')) {
    return { activeModule: 'graph', availableModules, panels2D, validationMessage: null };
  }
  if (panelIds.has('object-graph-linked')) {
    return { activeModule: 'linked-list', availableModules, panels2D, validationMessage: null };
  }
  if (panelIds.has('matrix-grid')) {
    return { activeModule: 'matrix', availableModules, panels2D, validationMessage: null };
  }
  if (panelIds.has('array-sequence')) {
    return { activeModule: 'array', availableModules, panels2D, validationMessage: null };
  }
  if (panelIds.has('string-tiles')) {
    return { activeModule: 'string', availableModules, panels2D, validationMessage: null };
  }
  if (panelIds.has('recursion-call-tree')) {
    return { activeModule: 'recursion', availableModules, panels2D, validationMessage: null };
  }
  if (isSupported('pattern')) {
    return { activeModule: 'pattern', availableModules, panels2D, validationMessage: null };
  }

  return { activeModule: 'generic', availableModules, panels2D, validationMessage: null };
}
