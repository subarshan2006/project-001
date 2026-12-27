export const VIZ_COLORS = {
  background: '#090D16',
  backgroundLight: '#F8FAFC',
  panel: '#111827',
  panelLight: '#FFFFFF',
  normalElement: '#334155',
  activeElement: '#38BDF8',
  completed: '#10B981',
  comparing: '#F59E0B',
  modifiedValue: '#A855F7',
  error: '#F43F5E',
  pointer: '#06B6D4',
  primaryText: '#F8FAFC',
  secondaryText: '#94A3B8',
} as const;

export const VIZ_TIMING_MS = {
  variableUpdate: 250,
  blockCreation: 400,
  blockMovement: 450,
  valueReplacement: 300,
  pointerMovement: 350,
  comparisonHighlight: 300,
  rowTransition: 400,
  cameraAdjustment: 500,
  errorIndication: 350,
} as const;

export type CameraProjectionMode = 'orthographic' | 'perspective';
export type ViewDimensionMode = '3d' | '2d';
export type QualityMode = 'auto' | 'high' | 'low';

export type ElementVisualState =
  'normal' | 'active' | 'completed' | 'comparing' | 'modified' | 'error' | 'pointer';

export type EventFilterKind = 'all' | 'write' | 'loop' | 'call' | 'output' | 'error';

export interface Camera2DState {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface Camera3DPose {
  position: [number, number, number];
  target: [number, number, number];
  zoom: number;
}

export type VisualizerModuleId =
  | 'auto'
  | 'pattern'
  | 'array'
  | 'matrix'
  | 'string'
  | 'linked-list'
  | 'stack'
  | 'queue'
  | 'hashmap'
  | 'tree'
  | 'graph'
  | 'recursion'
  | 'generic';

export interface InspectedElementInfo {
  id: string;
  label: string;
  kind: string;
  details: Record<string, unknown>;
}
