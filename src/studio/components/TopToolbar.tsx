import React from 'react';
import {
  Box,
  Camera,
  Compass,
  Crown,
  Download,
  FastForward,
  FolderOpen,
  Grid3x3,
  Layers,
  Moon,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  PlusSquare,
  RefreshCw,
  Save,
  SaveAll,
  StepForward,
  Sun,
} from 'lucide-react';
import { useStudioStore } from '../../stores/studioStore';
import type { CameraMode } from '../../types/camera';
import type { VisualizationMode } from '../../types/visualization';

interface TopToolbarProps {
  onRegenerate: () => void;
  onSaveWorld: () => void;
  onExportWorldJson: () => void;
  onCaptureScreenshot: () => void;
  onOpenWorldList: () => void;
  onStepTick: () => void;
  onSwitchToTerrainSandbox?: () => void;
}

const SIM_SPEED_STEPS = [1, 2, 5, 10, 25, 100] as const;

export const TopToolbar: React.FC<TopToolbarProps> = ({
  onRegenerate,
  onSaveWorld,
  onExportWorldJson,
  onCaptureScreenshot,
  onOpenWorldList,
  onStepTick,
  onSwitchToTerrainSandbox,
}) => {
  const activeConfig = useStudioStore((s) => s.activeConfig);
  const cameraMode = useStudioStore((s) => s.cameraMode);
  const visualizationMode = useStudioStore((s) => s.visualizationMode);
  const showGrid = useStudioStore((s) => s.showGrid);
  const simulationPaused = useStudioStore((s) => s.simulationPaused);
  const simSpeed = useStudioStore((s) => s.simSpeed);
  const godModeOpen = useStudioStore((s) => s.godModeOpen);
  const timeOfDay = useStudioStore((s) => s.timeOfDay);
  const autoDayNight = useStudioStore((s) => s.autoDayNight);
  const diagTimeOfDay = useStudioStore((s) => s.diagnostics.timeOfDay);
  const leftSidebarOpen = useStudioStore((s) => s.leftSidebarOpen);
  const rightSidebarOpen = useStudioStore((s) => s.rightSidebarOpen);

  const setCameraMode = useStudioStore((s) => s.setCameraMode);
  const setVisualizationMode = useStudioStore((s) => s.setVisualizationMode);
  const setSimSpeed = useStudioStore((s) => s.setSimSpeed);
  const toggleGodModeOpen = useStudioStore((s) => s.toggleGodModeOpen);
  const setTimeOfDay = useStudioStore((s) => s.setTimeOfDay);
  const toggleAutoDayNight = useStudioStore((s) => s.toggleAutoDayNight);
  const toggleGrid = useStudioStore((s) => s.toggleGrid);
  const toggleSimulationPaused = useStudioStore((s) => s.toggleSimulationPaused);
  const toggleLeftSidebar = useStudioStore((s) => s.toggleLeftSidebar);
  const toggleRightSidebar = useStudioStore((s) => s.toggleRightSidebar);
  const setWorldModalMode = useStudioStore((s) => s.setWorldModalMode);
  const autosaveEnabled = useStudioStore((s) => s.autosaveEnabled);
  const toggleAutosaveEnabled = useStudioStore((s) => s.toggleAutosaveEnabled);

  const displayTime = autoDayNight ? diagTimeOfDay : timeOfDay;
  const isNight = displayTime < 0.22 || displayTime > 0.78;

  const cycleSpeed = () => {
    const idx = SIM_SPEED_STEPS.indexOf(simSpeed as (typeof SIM_SPEED_STEPS)[number]);
    const next = idx === -1 ? 1 : SIM_SPEED_STEPS[(idx + 1) % SIM_SPEED_STEPS.length];
    setSimSpeed(next);
  };

  return (
    <header className="h-11 shrink-0 bg-slate-900/95 border-b border-slate-800 px-3 flex items-center justify-between gap-2 text-xs z-20">
      <div className="flex items-center gap-2 min-w-0">
        <button
          onClick={toggleLeftSidebar}
          title="Toggle Configuration Panel"
          className={`p-1.5 rounded border transition-colors ${
            leftSidebarOpen
              ? 'bg-slate-800 border-slate-700 text-sky-400'
              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <PanelLeft className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center gap-2 pr-2 border-r border-slate-800">
          <div className="w-6 h-6 rounded bg-gradient-to-br from-emerald-500 to-sky-500 flex items-center justify-center shadow-sm">
            <Box className="w-3.5 h-3.5 text-slate-950 stroke-[2.4]" />
          </div>
          <div className="leading-tight hidden md:block">
            <div className="font-semibold text-slate-100 tracking-tight truncate">
              Voxel World Engine <span className="text-[10px] font-mono text-sky-400">v0.3.0</span>
            </div>
            <div className="text-[10px] text-slate-400 truncate max-w-[140px]">
              {activeConfig.worldName}
            </div>
          </div>
          {onSwitchToTerrainSandbox && (
            <button
              type="button"
              onClick={onSwitchToTerrainSandbox}
              title="Open Reference App B: Terrain-Only Core Engine Sandbox"
              className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] text-emerald-300"
            >
              App B
            </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setWorldModalMode('create')}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/80 transition-colors"
            title="Create New World"
          >
            <PlusSquare className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden xl:inline">New</span>
          </button>

          <button
            onClick={onOpenWorldList}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/80 transition-colors"
            title="Open Saved World or Import JSON"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
          </button>

          <button
            onClick={onSaveWorld}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/80 transition-colors"
            title="Save Living World Locally (IndexedDB v2)"
          >
            <Save className="w-3.5 h-3.5 text-sky-400" />
          </button>

          <button
            onClick={() => setWorldModalMode('save-as')}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/80 transition-colors"
            title="Save As New Slot"
          >
            <SaveAll className="w-3.5 h-3.5 text-indigo-300" />
          </button>

          <button
            onClick={toggleAutosaveEnabled}
            className={`hidden xl:inline-flex items-center px-1.5 py-1 rounded border text-[10px] font-mono transition-colors ${
              autosaveEnabled
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300'
            }`}
            title="Toggle 60s Living World Autosave"
          >
            Auto
          </button>

          <button
            onClick={onExportWorldJson}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/80 transition-colors"
            title="Export World JSON"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
          </button>

          <button
            onClick={onCaptureScreenshot}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/80 transition-colors"
            title="Capture Viewport PNG Screenshot"
          >
            <Camera className="w-3.5 h-3.5 text-purple-400" />
          </button>

          <button
            onClick={onRegenerate}
            className="flex items-center gap-1 px-2 py-1 rounded bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 border border-sky-500/40 transition-colors"
            title="Regenerate Active World"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Camera, View & Time-of-Day */}
      <div className="flex items-center gap-1.5">
        <label className="flex items-center gap-1.5 bg-slate-950/70 border border-slate-800 rounded px-2 py-1">
          <Compass className="w-3.5 h-3.5 text-sky-400" />
          <select
            aria-label="Camera Mode"
            value={cameraMode}
            onChange={(e) => setCameraMode(e.target.value as CameraMode)}
            className="bg-transparent text-slate-100 focus:outline-none cursor-pointer"
          >
            <option value="isometric" className="bg-slate-900">
              Isometric Locked
            </option>
            <option value="free-orbit" className="bg-slate-900">
              Free Orbit
            </option>
            <option value="top-down" className="bg-slate-900">
              Top-Down Ortho
            </option>
          </select>
        </label>

        <label className="flex items-center gap-1.5 bg-slate-950/70 border border-slate-800 rounded px-2 py-1">
          <Layers className="w-3.5 h-3.5 text-emerald-400" />
          <select
            aria-label="Visualization Mode"
            value={visualizationMode}
            onChange={(e) => setVisualizationMode(e.target.value as VisualizationMode)}
            className="bg-transparent text-slate-100 focus:outline-none cursor-pointer"
          >
            <option value="natural" className="bg-slate-900">
              Natural Terrain
            </option>
            <option value="civilization-territories" className="bg-slate-900">
              Civilization Territories
            </option>
            <option value="biome" className="bg-slate-900">
              Biome Map
            </option>
            <option value="elevation" className="bg-slate-900">
              Elevation Hypsometric
            </option>
            <option value="temperature" className="bg-slate-900">
              Temperature Heatmap
            </option>
            <option value="humidity" className="bg-slate-900">
              Humidity Map
            </option>
            <option value="resources" className="bg-slate-900">
              Mineral Resources
            </option>
            <option value="chunk-boundaries" className="bg-slate-900">
              Chunk Boundaries
            </option>
            <option value="wireframe" className="bg-slate-900">
              Wireframe Mesh
            </option>
          </select>
        </label>

        <div
          className="hidden md:flex items-center gap-1.5 bg-slate-950/70 border border-slate-800 rounded px-2 py-1"
          title="Time of Day Lighting (dragging switches off auto-cycle)"
        >
          {isNight ? (
            <Moon className="w-3.5 h-3.5 text-indigo-300" />
          ) : (
            <Sun className="w-3.5 h-3.5 text-amber-300" />
          )}
          <input
            aria-label="Time of Day"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={displayTime}
            onChange={(e) => setTimeOfDay(parseFloat(e.target.value))}
            className="w-14 accent-amber-400 h-1 cursor-pointer"
          />
          <button
            type="button"
            onClick={toggleAutoDayNight}
            className={`text-[10px] px-1 py-0.5 rounded font-mono ${
              autoDayNight
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Cycle
          </button>
        </div>

        <button
          onClick={toggleGrid}
          title="Toggle Coordinate Grid"
          className={`flex items-center gap-1 px-2 py-1 rounded border transition-colors ${
            showGrid
              ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
              : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Grid3x3 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Right: God Mode, Sim Speed, Play/Pause, Inspector */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={toggleGodModeOpen}
          title="Toggle God Mode & Diplomacy Dock"
          className={`flex items-center gap-1 px-2.5 py-1 rounded border transition-colors ${
            godModeOpen
              ? 'bg-purple-500/25 border-purple-400/60 text-purple-200 font-semibold'
              : 'bg-slate-800/80 border-slate-700 text-purple-300 hover:bg-slate-700'
          }`}
        >
          <Crown className="w-3.5 h-3.5" />
          <span className="hidden md:inline">God Mode</span>
        </button>

        <button
          onClick={cycleSpeed}
          title="Cycle Simulation Speed (1x / 2x / 5x / 10x / 25x / 100x)"
          className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-amber-300 font-mono"
        >
          <FastForward className="w-3 h-3" />
          {simSpeed}x
        </button>

        {simulationPaused && (
          <button
            onClick={onStepTick}
            title="Step Forward 1 Simulation Tick"
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-sky-300"
          >
            <StepForward className="w-3 h-3" />
          </button>
        )}

        <button
          onClick={toggleSimulationPaused}
          title="Pause or Resume Simulation"
          className={`flex items-center gap-1 px-2 py-1 rounded border transition-colors ${
            simulationPaused
              ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
              : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
          }`}
        >
          {simulationPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
        </button>

        <button
          onClick={toggleRightSidebar}
          title="Toggle Inspector Panel"
          className={`p-1.5 rounded border transition-colors ${
            rightSidebarOpen
              ? 'bg-slate-800 border-slate-700 text-sky-400'
              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
