import { create } from 'zustand';
import type {
  Camera2DState,
  Camera3DPose,
  CameraProjectionMode,
  EventFilterKind,
  InspectedElementInfo,
  QualityMode,
  ViewDimensionMode,
  VisualizerModuleId,
} from '../types/visualization.types';

interface VisualizationStoreState {
  viewMode: ViewDimensionMode;
  cameraMode: CameraProjectionMode;
  autoCamera: boolean;
  followActive: boolean;
  reducedMotion: boolean;
  isFullscreen: boolean;
  manualVisualizer: VisualizerModuleId;
  hoveredElement: InspectedElementInfo | null;
  selectedElement: InspectedElementInfo | null;
  selectedEntityId: string | null;
  camera2D: Camera2DState;
  camera3D: Camera3DPose | null;
  showWhitespaceMarks: boolean;
  showExpectedLayer: boolean;
  summaryMode: boolean;
  eventFilter: EventFilterKind;
  qualityMode: QualityMode;
  webglSupported: boolean;
  webglErrorReason: string | null;
  retry3DCounter: number;
  resetCameraCounter: number;
  fitViewCounter: number;
  zoomRequestDelta: number;
  zoomRequestCounter: number;

  setViewMode: (mode: ViewDimensionMode) => void;
  toggleViewMode: () => void;
  setCameraMode: (mode: CameraProjectionMode) => void;
  toggleCameraMode: () => void;
  setAutoCamera: (enabled: boolean) => void;
  setFollowActive: (enabled: boolean) => void;
  setReducedMotion: (enabled: boolean) => void;
  setIsFullscreen: (fs: boolean) => void;
  toggleFullscreen: () => void;
  setManualVisualizer: (mod: VisualizerModuleId) => void;
  setHoveredElement: (el: InspectedElementInfo | null) => void;
  setSelectedElement: (el: InspectedElementInfo | null) => void;
  setSelectedEntityId: (id: string | null) => void;
  setCamera2D: (cam: Camera2DState) => void;
  setCamera3D: (pose: Camera3DPose | null) => void;
  setShowWhitespaceMarks: (show: boolean) => void;
  setShowExpectedLayer: (show: boolean) => void;
  setSummaryMode: (enabled: boolean) => void;
  setEventFilter: (filter: EventFilterKind) => void;
  setQualityMode: (mode: QualityMode) => void;
  setWebglSupported: (supported: boolean, reason?: string | null) => void;
  retry3D: () => void;
  triggerResetCamera: () => void;
  triggerFitView: () => void;
  triggerZoom: (delta: number) => void;
}

export const useVisualizationStore = create<VisualizationStoreState>((set) => ({
  // Default to 2D SVG/HTML scene per Rule 4; lazy-load 3D R3F on demand
  viewMode: '2d',
  cameraMode: 'orthographic',
  autoCamera: true,
  followActive: true,
  reducedMotion: false,
  isFullscreen: false,
  manualVisualizer: 'auto',
  hoveredElement: null,
  selectedElement: null,
  selectedEntityId: null,
  camera2D: { scale: 1, offsetX: 0, offsetY: 0 },
  camera3D: null,
  showWhitespaceMarks: false,
  showExpectedLayer: false,
  summaryMode: false,
  eventFilter: 'all',
  qualityMode: 'auto',
  webglSupported: true,
  webglErrorReason: null,
  retry3DCounter: 0,
  resetCameraCounter: 0,
  fitViewCounter: 0,
  zoomRequestDelta: 0,
  zoomRequestCounter: 0,

  setViewMode: (viewMode) => set({ viewMode }),
  toggleViewMode: () => set((s) => ({ viewMode: s.viewMode === '3d' ? '2d' : '3d' })),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  toggleCameraMode: () =>
    set((s) => ({ cameraMode: s.cameraMode === 'orthographic' ? 'perspective' : 'orthographic' })),
  setAutoCamera: (autoCamera) => set({ autoCamera }),
  setFollowActive: (followActive) => set({ followActive, autoCamera: followActive }),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  setIsFullscreen: (isFullscreen) => set({ isFullscreen }),
  toggleFullscreen: () => set((s) => ({ isFullscreen: !s.isFullscreen })),
  setManualVisualizer: (manualVisualizer) => set({ manualVisualizer }),
  setHoveredElement: (hoveredElement) => set({ hoveredElement }),
  setSelectedElement: (selectedElement) =>
    set({
      selectedElement,
      selectedEntityId: selectedElement?.id ?? null,
    }),
  setSelectedEntityId: (selectedEntityId) => set({ selectedEntityId }),
  setCamera2D: (camera2D) => set({ camera2D }),
  setCamera3D: (camera3D) => set({ camera3D }),
  setShowWhitespaceMarks: (showWhitespaceMarks) => set({ showWhitespaceMarks }),
  setShowExpectedLayer: (showExpectedLayer) => set({ showExpectedLayer }),
  setSummaryMode: (summaryMode) => set({ summaryMode }),
  setEventFilter: (eventFilter) => set({ eventFilter }),
  setQualityMode: (qualityMode) => set({ qualityMode }),
  setWebglSupported: (webglSupported, reason = null) =>
    set((s) => ({
      webglSupported,
      webglErrorReason: webglSupported ? null : (reason ?? 'WebGL context unavailable'),
      viewMode: webglSupported ? s.viewMode : '2d',
    })),
  retry3D: () =>
    set((s) => ({
      webglSupported: true,
      webglErrorReason: null,
      retry3DCounter: s.retry3DCounter + 1,
      viewMode: '3d',
    })),
  triggerResetCamera: () => set((s) => ({ resetCameraCounter: s.resetCameraCounter + 1 })),
  triggerFitView: () => set((s) => ({ fitViewCounter: s.fitViewCounter + 1 })),
  triggerZoom: (delta) =>
    set((s) => ({
      zoomRequestDelta: delta,
      zoomRequestCounter: s.zoomRequestCounter + 1,
    })),
}));
