import { create } from 'zustand';
import { createDefaultWorldConfig, generateRandomSeed } from '../config/defaults';
import { WORLD_SIZE_PRESETS } from '../config/presets';
import type { SelectionMarqueeBox } from '../engine/core/VoxelEngine';
import type { SavedWorldSummary } from '../engine/persistence/WorldStorage';
import { validateWorldConfig } from '../engine/world/WorldConfigValidator';
import type { CameraMode } from '../types/camera';
import type { Faction, Settlement } from '../types/civilization';
import type { BrushRadius, EditTool, EngineDiagnostics, VoxelHitInfo } from '../types/diagnostics';
import type { EntityKind, WorldEntity } from '../types/entity';
import type { GodPowerId } from '../types/magic';
import type { VisualizationMode } from '../types/visualization';
import { VoxelId } from '../types/voxel';
import type { WorldConfig, WorldPresetId } from '../types/world';

interface StudioState {
  activeConfig: WorldConfig;
  draftConfig: WorldConfig;
  validationErrors: string[];
  hasUnappliedChanges: boolean;
  worldRevision: number;

  cameraMode: CameraMode;
  visualizationMode: VisualizationMode;
  editTool: EditTool;
  brushRadius: BrushRadius;
  selectedMaterialId: number;
  selectedEntityKind: EntityKind;
  selectedGodPower: GodPowerId;
  godModeOpen: boolean;
  showGrid: boolean;
  simulationPaused: boolean;
  simSpeed: number;
  timeOfDay: number;
  autoDayNight: boolean;

  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  worldModalMode: 'closed' | 'open' | 'create' | 'save-as';
  statusToast: string | null;

  activeSaveId: string | null;
  autosaveEnabled: boolean;
  lastSavedAt: number | null;

  hoveredVoxel: VoxelHitInfo | null;
  selectedVoxel: VoxelHitInfo | null;
  selectedEntity: WorldEntity | null;
  selectedSquad: WorldEntity[];
  selectionBox: SelectionMarqueeBox | null;
  factions: Faction[];
  settlements: Settlement[];
  diagnostics: EngineDiagnostics;
  savedWorlds: SavedWorldSummary[];

  updateDraftField: <K extends keyof WorldConfig>(key: K, value: WorldConfig[K]) => void;
  applyPresetToDraft: (preset: WorldPresetId) => void;
  randomizeDraftSeed: () => void;
  resetDraftToDefaults: () => void;
  commitDraftConfig: () => boolean;
  setActiveAndDraftConfig: (config: WorldConfig) => void;

  setCameraMode: (mode: CameraMode) => void;
  setVisualizationMode: (mode: VisualizationMode) => void;
  setEditTool: (tool: EditTool) => void;
  setBrushRadius: (radius: BrushRadius) => void;
  setSelectedMaterialId: (id: number) => void;
  setSelectedEntityKind: (kind: EntityKind) => void;
  setSelectedGodPower: (power: GodPowerId) => void;
  toggleGodModeOpen: () => void;
  setSimSpeed: (speed: number) => void;
  setTimeOfDay: (time: number) => void;
  toggleAutoDayNight: () => void;
  toggleGrid: () => void;
  toggleSimulationPaused: () => void;
  toggleLeftSidebar: () => void;
  toggleRightSidebar: () => void;
  setWorldModalMode: (mode: 'closed' | 'open' | 'create' | 'save-as') => void;
  setSaveMetadata: (id: string | null, savedAt?: number | null) => void;
  toggleAutosaveEnabled: () => void;
  setSimulationPaused: (paused: boolean) => void;
  showToast: (message: string) => void;

  setHoveredVoxel: (hit: VoxelHitInfo | null) => void;
  setSelectedVoxel: (hit: VoxelHitInfo | null) => void;
  setSelectedEntity: (entity: WorldEntity | null) => void;
  setSelectedSquad: (squad: WorldEntity[]) => void;
  setSelectionBox: (box: SelectionMarqueeBox | null) => void;
  setCivilizationState: (factions: Faction[], settlements: Settlement[]) => void;
  setDiagnostics: (diag: EngineDiagnostics) => void;
  setSavedWorlds: (worlds: SavedWorldSummary[]) => void;
}

const initialConfig = createDefaultWorldConfig();

const initialDiagnostics: EngineDiagnostics = {
  fps: 0,
  frameTimeMs: 0,
  activeChunks: 0,
  visibleChunks: 0,
  pendingJobs: 0,
  renderedTriangles: 0,
  drawCalls: 0,
  cameraTarget: { x: 0, y: initialConfig.baseElevation, z: 0 },
  cameraZoom: 1.05,
  cameraAzimuthDeg: 45,
  generationProgress: 0,
  editedVoxelCount: 0,
  activeFluidCells: 0,
  entityCount: 0,
  factionCount: 0,
  settlementCount: 0,
  selectedUnitCount: 0,
  simSpeed: 1,
  timeOfDay: 0.38,
  canUndo: false,
  canRedo: false,
  worldTimeTicks: 0,
  worldCalendarLabel: 'Y1 Spring D1 00:00',
  simTickDurationMs: 0,
  droppedSimTimeMs: 0,
};

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useStudioStore = create<StudioState>((set, get) => ({
  activeConfig: initialConfig,
  draftConfig: structuredClone(initialConfig),
  validationErrors: [],
  hasUnappliedChanges: false,
  worldRevision: 1,

  cameraMode: 'isometric',
  visualizationMode: 'natural',
  editTool: 'inspect',
  brushRadius: 0,
  selectedMaterialId: VoxelId.Grass,
  selectedEntityKind: 'deer',
  selectedGodPower: 'found_human',
  godModeOpen: false,
  showGrid: false,
  simulationPaused: false,
  simSpeed: 1,
  timeOfDay: 0.38,
  autoDayNight: false,

  leftSidebarOpen: true,
  rightSidebarOpen: true,
  worldModalMode: 'closed',
  statusToast: null,

  activeSaveId: null,
  autosaveEnabled: true,
  lastSavedAt: null,

  hoveredVoxel: null,
  selectedVoxel: null,
  selectedEntity: null,
  selectedSquad: [],
  selectionBox: null,
  factions: [],
  settlements: [],
  diagnostics: initialDiagnostics,
  savedWorlds: [],

  updateDraftField: (key, value) => {
    set((state) => {
      const nextDraft: WorldConfig = {
        ...state.draftConfig,
        [key]: value,
      };
      if (
        (key === 'worldWidth' || key === 'worldLength' || key === 'worldHeight') &&
        nextDraft.preset !== 'custom'
      ) {
        nextDraft.preset = 'custom';
      }
      const validation = validateWorldConfig(nextDraft);
      return {
        draftConfig: nextDraft,
        validationErrors: validation.errors,
        hasUnappliedChanges: true,
      };
    });
  },

  applyPresetToDraft: (preset) => {
    set((state) => {
      if (preset === 'custom') {
        const nextDraft: WorldConfig = { ...state.draftConfig, preset: 'custom' };
        return {
          draftConfig: nextDraft,
          validationErrors: validateWorldConfig(nextDraft).errors,
          hasUnappliedChanges: true,
        };
      }
      const info = WORLD_SIZE_PRESETS[preset];
      const nextDraft: WorldConfig = {
        ...state.draftConfig,
        preset,
        worldWidth: info.width,
        worldLength: info.length,
        worldHeight: info.height,
        seaLevel: Math.min(state.draftConfig.seaLevel, info.height - 16),
        baseElevation: Math.min(state.draftConfig.baseElevation, info.height - 14),
      };
      return {
        draftConfig: nextDraft,
        validationErrors: validateWorldConfig(nextDraft).errors,
        hasUnappliedChanges: true,
      };
    });
  },

  randomizeDraftSeed: () => {
    set((state) => {
      const nextDraft = { ...state.draftConfig, seed: generateRandomSeed() };
      return {
        draftConfig: nextDraft,
        validationErrors: validateWorldConfig(nextDraft).errors,
        hasUnappliedChanges: true,
      };
    });
  },

  resetDraftToDefaults: () => {
    const fresh = createDefaultWorldConfig();
    set({
      draftConfig: fresh,
      validationErrors: [],
      hasUnappliedChanges: true,
    });
  },

  commitDraftConfig: () => {
    const { draftConfig } = get();
    const validation = validateWorldConfig(draftConfig);
    if (!validation.valid) {
      set({ validationErrors: validation.errors });
      return false;
    }
    set((state) => ({
      activeConfig: structuredClone(draftConfig),
      validationErrors: [],
      hasUnappliedChanges: false,
      worldRevision: state.worldRevision + 1,
    }));
    return true;
  },

  setActiveAndDraftConfig: (config) => {
    set((state) => ({
      activeConfig: structuredClone(config),
      draftConfig: structuredClone(config),
      validationErrors: [],
      hasUnappliedChanges: false,
      worldRevision: state.worldRevision + 1,
    }));
  },

  setCameraMode: (cameraMode) => set({ cameraMode }),
  setVisualizationMode: (visualizationMode) => set({ visualizationMode }),
  setEditTool: (editTool) => set({ editTool }),
  setBrushRadius: (brushRadius) => set({ brushRadius }),
  setSelectedMaterialId: (selectedMaterialId) => set({ selectedMaterialId }),
  setSelectedEntityKind: (selectedEntityKind) => set({ selectedEntityKind }),
  setSelectedGodPower: (selectedGodPower) => set({ selectedGodPower }),
  toggleGodModeOpen: () =>
    set((s) => ({
      godModeOpen: !s.godModeOpen,
      editTool: !s.godModeOpen ? 'god' : s.editTool === 'god' ? 'inspect' : s.editTool,
    })),
  setSimSpeed: (simSpeed) => set({ simSpeed }),
  setTimeOfDay: (timeOfDay) => set({ timeOfDay, autoDayNight: false }),
  toggleAutoDayNight: () =>
    set((s) => ({
      autoDayNight: !s.autoDayNight,
      timeOfDay: s.autoDayNight ? s.diagnostics.timeOfDay : s.timeOfDay,
    })),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  toggleSimulationPaused: () => set((s) => ({ simulationPaused: !s.simulationPaused })),
  setSimulationPaused: (simulationPaused) => set({ simulationPaused }),
  toggleLeftSidebar: () => set((s) => ({ leftSidebarOpen: !s.leftSidebarOpen })),
  toggleRightSidebar: () => set((s) => ({ rightSidebarOpen: !s.rightSidebarOpen })),
  setWorldModalMode: (worldModalMode) => set({ worldModalMode }),
  setSaveMetadata: (activeSaveId, lastSavedAt = null) => set({ activeSaveId, lastSavedAt }),
  toggleAutosaveEnabled: () => set((s) => ({ autosaveEnabled: !s.autosaveEnabled })),

  showToast: (message) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ statusToast: message });
    toastTimer = setTimeout(() => {
      set({ statusToast: null });
    }, 3200);
  },

  setHoveredVoxel: (hoveredVoxel) => set({ hoveredVoxel }),
  setSelectedVoxel: (selectedVoxel) => set({ selectedVoxel }),
  setSelectedEntity: (selectedEntity) => set({ selectedEntity }),
  setSelectedSquad: (selectedSquad) => set({ selectedSquad }),
  setSelectionBox: (selectionBox) => set({ selectionBox }),
  setCivilizationState: (factions, settlements) => set({ factions, settlements }),
  setDiagnostics: (diagnostics) => set({ diagnostics }),
  setSavedWorlds: (savedWorlds) => set({ savedWorlds }),
}));
