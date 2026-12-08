import React, { useEffect, useRef } from 'react';
import { VoxelEngine } from '../../engine/core/VoxelEngine';
import { defaultVoxelRegistry } from '../../engine/voxels/VoxelRegistry';
import { useStudioStore } from '../../stores/studioStore';
import { GodModePanel } from '../panels/GodModePanel';
import { EditToolbar } from '../tools/EditToolbar';
import { CompassOverlay } from './CompassOverlay';

interface EngineViewportProps {
  engineRef: React.MutableRefObject<VoxelEngine | null>;
}

export const EngineViewport: React.FC<EngineViewportProps> = ({ engineRef }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeConfig = useStudioStore((s) => s.activeConfig);
  const cameraMode = useStudioStore((s) => s.cameraMode);
  const visualizationMode = useStudioStore((s) => s.visualizationMode);
  const editTool = useStudioStore((s) => s.editTool);
  const brushRadius = useStudioStore((s) => s.brushRadius);
  const selectedMaterialId = useStudioStore((s) => s.selectedMaterialId);
  const selectedEntityKind = useStudioStore((s) => s.selectedEntityKind);
  const selectedGodPower = useStudioStore((s) => s.selectedGodPower);
  const showGrid = useStudioStore((s) => s.showGrid);
  const simulationPaused = useStudioStore((s) => s.simulationPaused);
  const simSpeed = useStudioStore((s) => s.simSpeed);
  const timeOfDay = useStudioStore((s) => s.timeOfDay);
  const autoDayNight = useStudioStore((s) => s.autoDayNight);
  const selectionBox = useStudioStore((s) => s.selectionBox);
  const generationProgress = useStudioStore((s) => s.diagnostics.generationProgress);
  const statusToast = useStudioStore((s) => s.statusToast);

  const setDiagnostics = useStudioStore((s) => s.setDiagnostics);
  const setHoveredVoxel = useStudioStore((s) => s.setHoveredVoxel);
  const setSelectedVoxel = useStudioStore((s) => s.setSelectedVoxel);
  const setSelectedEntity = useStudioStore((s) => s.setSelectedEntity);
  const setSelectedSquad = useStudioStore((s) => s.setSelectedSquad);
  const setSelectionBox = useStudioStore((s) => s.setSelectionBox);
  const setCivilizationState = useStudioStore((s) => s.setCivilizationState);
  const setSelectedMaterialId = useStudioStore((s) => s.setSelectedMaterialId);
  const setEditTool = useStudioStore((s) => s.setEditTool);
  const showToast = useStudioStore((s) => s.showToast);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const engine = new VoxelEngine(container, useStudioStore.getState().activeConfig, {
      onDiagnostics: (diag) => setDiagnostics(diag),
      onHoverVoxel: (hit) => setHoveredVoxel(hit),
      onSelectVoxel: (hit) => setSelectedVoxel(hit),
      onSelectEntity: (ent) => setSelectedEntity(ent),
      onSelectSquad: (squad) => setSelectedSquad(squad),
      onSelectionBox: (box) => setSelectionBox(box),
      onCivilizationState: (factions, settlements) => setCivilizationState(factions, settlements),
      onSelectTool: (tool) => setEditTool(tool),
      onStatusMessage: (msg) => showToast(msg),
      onPickMaterial: (matId) => {
        setSelectedMaterialId(matId);
        const name = defaultVoxelRegistry.get(matId)?.name ?? `ID ${matId}`;
        showToast(`Picked material: ${name}`);
      },
    });

    engineRef.current = engine;

    const observer = new ResizeObserver(() => {
      engine.resize();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setCameraMode(cameraMode);
  }, [cameraMode, engineRef]);

  useEffect(() => {
    engineRef.current?.setVisualizationMode(visualizationMode);
  }, [visualizationMode, engineRef]);

  useEffect(() => {
    engineRef.current?.setEditTool(editTool);
  }, [editTool, engineRef]);

  useEffect(() => {
    engineRef.current?.setBrushRadius(brushRadius);
  }, [brushRadius, engineRef]);

  useEffect(() => {
    engineRef.current?.setSelectedMaterial(selectedMaterialId);
  }, [selectedMaterialId, engineRef]);

  useEffect(() => {
    engineRef.current?.setSelectedEntityKind(selectedEntityKind);
  }, [selectedEntityKind, engineRef]);

  useEffect(() => {
    engineRef.current?.setSelectedGodPower(selectedGodPower);
  }, [selectedGodPower, engineRef]);

  useEffect(() => {
    engineRef.current?.setGridVisible(showGrid);
  }, [showGrid, engineRef]);

  useEffect(() => {
    engineRef.current?.simulationClock.setPaused(simulationPaused);
  }, [simulationPaused, engineRef]);

  useEffect(() => {
    engineRef.current?.setSimSpeed(simSpeed);
  }, [simSpeed, engineRef]);

  useEffect(() => {
    engineRef.current?.setTimeOfDay(timeOfDay);
  }, [timeOfDay, engineRef]);

  useEffect(() => {
    engineRef.current?.setAutoDayNight(autoDayNight);
  }, [autoDayNight, engineRef]);

  const progressPct = Math.round(generationProgress * 100);

  return (
    <main className="relative flex-1 h-full overflow-hidden bg-slate-950">
      <div
        ref={containerRef}
        className="w-full h-full outline-none cursor-crosshair"
        aria-label="3D Voxel World Viewport"
      />

      {/* Marquee Selection Box in Commander Mode */}
      {selectionBox && (
        <div
          className="absolute pointer-events-none border-2 border-amber-400 bg-amber-400/15 z-10"
          style={{
            left: selectionBox.x,
            top: selectionBox.y,
            width: selectionBox.w,
            height: selectionBox.h,
          }}
        />
      )}

      {/* Top-Left Edit Toolbar */}
      <div className="absolute top-3 left-3 z-10 pointer-events-auto max-w-[calc(100%-6rem)]">
        <EditToolbar
          onUndo={() => engineRef.current?.undo()}
          onRedo={() => engineRef.current?.redo()}
        />
      </div>

      {/* Top-Right Compass & Camera Quick Controls */}
      <div className="absolute top-3 right-3 z-10 pointer-events-auto">
        <CompassOverlay
          onRotate90={(dir) => engineRef.current?.rotateCamera90(dir)}
          onResetCamera={() => engineRef.current?.resetCamera()}
        />
      </div>

      {/* Floating God Mode & Diplomacy Dock */}
      <GodModePanel
        onFoundCivilization={(race) => engineRef.current?.foundCivilizationNearCamera(race)}
        onSetRelation={(a, b, status) => engineRef.current?.setFactionRelation(a, b, status)}
        onOrderStance={(stance) => engineRef.current?.setSelectedSquadStance(stance)}
        onOrderBuild={(b) => engineRef.current?.orderSelectedBuild(b)}
      />

      {/* Streaming Generation Progress Indicator */}
      {progressPct < 100 && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none bg-slate-900/90 border border-sky-500/40 rounded-full px-3 py-1 flex items-center gap-2 text-xs shadow-lg">
          <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
          <span className="text-slate-200">Streaming World Chunks</span>
          <span className="font-mono text-sky-300">{progressPct}%</span>
        </div>
      )}

      {/* Toast Notification */}
      {statusToast && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none bg-emerald-950/95 border border-emerald-500/50 text-emerald-200 px-3.5 py-1.5 rounded-md text-xs shadow-xl">
          {statusToast}
        </div>
      )}

      {/* Bottom-Left Controls Hint Pill */}
      <div className="absolute bottom-3 left-3 z-10 pointer-events-none bg-slate-950/75 backdrop-blur-sm border border-slate-800/80 rounded px-2.5 py-1 text-[10px] text-slate-400 hidden md:flex items-center gap-2">
        <span>WASD: Move</span>
        <span>•</span>
        <span>Wheel: Zoom</span>
        <span>•</span>
        <span>Q/E: Rotate 90°</span>
        <span>•</span>
        <span>1–8: Tools</span>
        <span>•</span>
        <span>F: Follow</span>
        <span>•</span>
        <span className="text-slate-300 font-mono">Seed: {activeConfig.seed}</span>
      </div>
    </main>
  );
};
