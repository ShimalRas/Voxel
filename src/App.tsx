import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TerrainSandboxApp } from './apps/TerrainSandboxApp';
import { createDefaultWorldConfig } from './config/defaults';
import { WORLD_SIZE_PRESETS } from './config/presets';
import { VoxelEngine } from './engine/core/VoxelEngine';
import { MAX_ACTIVE_ENTITIES } from './engine/entities/SpawnManager';
import {
  deleteSavedWorldFromIndexedDB,
  generateWorldSaveId,
  listSavedWorldsFromIndexedDB,
  loadWorldFromIndexedDB,
  parseAndValidateWorldJson,
  saveWorldToIndexedDB,
  serializeWorldExportJson,
} from './engine/persistence/WorldStorage';
import { useStudioStore } from './stores/studioStore';
import { BottomStatusBar } from './studio/components/BottomStatusBar';
import { TopToolbar } from './studio/components/TopToolbar';
import { WorldModal } from './studio/components/WorldModal';
import { InspectorSidebar } from './studio/inspectors/InspectorSidebar';
import { ConfigSidebar } from './studio/panels/ConfigSidebar';
import { EngineViewport } from './studio/viewport/EngineViewport';
import type { SavedWorldRecordV2 } from './types/persistence';
import type { WorldGenerationType, WorldPresetId } from './types/world';

const AUTOSAVE_INTERVAL_MS = 60_000;

export const App: React.FC = () => {
  const [appMode, setAppMode] = useState<'fantasy' | 'terrain'>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('app') === 'terrain'
        ? 'terrain'
        : 'fantasy';
    }
    return 'fantasy';
  });
  const engineRef = useRef<VoxelEngine | null>(null);
  const autosaveBusyRef = useRef(false);
  const autosaveEnabled = useStudioStore((s) => s.autosaveEnabled);

  const syncStoreAfterRecordLoad = useCallback((record: SavedWorldRecordV2, saveId: string | null) => {
    const store = useStudioStore.getState();
    store.setActiveAndDraftConfig(record.config);
    store.setSaveMetadata(saveId, record.updatedAt);

    if (record.simulation) {
      store.setTimeOfDay(record.simulation.timeOfDay);
      if (store.autoDayNight !== record.simulation.autoDayNight) {
        // Restore explicit autoDayNight preference without resetting timeOfDay
        useStudioStore.setState({ autoDayNight: record.simulation.autoDayNight });
      }
      store.setSimSpeed(record.simulation.clock.speedMultiplier);
      store.setSimulationPaused(record.simulation.clock.paused);
    } else {
      store.setSimulationPaused(false);
    }
  }, []);

  const handleGenerateFromDraft = useCallback(() => {
    const store = useStudioStore.getState();
    if (!store.commitDraftConfig()) return;
    const nextConfig = useStudioStore.getState().activeConfig;
    engineRef.current?.applyWorldConfig(nextConfig);
    store.setSaveMetadata(engineRef.current?.getWorldId() ?? null, null);
    store.showToast(`Generated "${nextConfig.worldName}" (seed: ${nextConfig.seed})`);
  }, []);

  const handleRegenerateActive = useCallback(() => {
    const store = useStudioStore.getState();
    engineRef.current?.applyWorldConfig(store.activeConfig);
    store.setSaveMetadata(engineRef.current?.getWorldId() ?? null, null);
    store.showToast(`Regenerated "${store.activeConfig.worldName}"`);
  }, []);

  const handleSaveWorld = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    const store = useStudioStore.getState();
    const saveId = store.activeSaveId || engine.getWorldId() || generateWorldSaveId(store.activeConfig.worldName);
    const record = engine.exportWorldRecord({ id: saveId, name: store.activeConfig.worldName });

    try {
      const saved = await saveWorldToIndexedDB(record);
      store.setSaveMetadata(saved.id, saved.updatedAt);
      const pop = saved.simulation?.entities.entities.length ?? 0;
      const towns = saved.simulation?.settlements.settlements.length ?? 0;
      store.showToast(
        `Saved "${saved.name}" (v2: ${saved.edits.length} chunks, ${towns} towns, ${pop} units)`,
      );
    } catch (err) {
      store.showToast(err instanceof Error ? err.message : 'Failed to save world');
    }
  }, []);

  const handleSaveWorldAs = useCallback(async (customName: string) => {
    const engine = engineRef.current;
    if (!engine) return false;
    const store = useStudioStore.getState();
    const cleanName = customName.trim() || store.activeConfig.worldName;
    const newId = generateWorldSaveId(cleanName);
    const updatedConfig = { ...store.activeConfig, worldName: cleanName };
    const record = engine.exportWorldRecord({ id: newId, name: cleanName });
    record.config = updatedConfig;

    try {
      const saved = await saveWorldToIndexedDB(record);
      store.setActiveAndDraftConfig(updatedConfig);
      store.setSaveMetadata(saved.id, saved.updatedAt);
      store.showToast(`Saved new slot "${saved.name}"`);
      return true;
    } catch (err) {
      store.showToast(err instanceof Error ? err.message : 'Failed to save world copy');
      return false;
    }
  }, []);

  // Periodic non-blocking autosave of complete living world snapshot
  useEffect(() => {
    if (!autosaveEnabled) return;
    const timer = window.setInterval(() => {
      const engine = engineRef.current;
      if (!engine || autosaveBusyRef.current) return;
      const store = useStudioStore.getState();
      if (store.simulationPaused && !store.activeSaveId) return;

      autosaveBusyRef.current = true;
      const saveId = store.activeSaveId || engine.getWorldId();
      const record = engine.exportWorldRecord({ id: saveId, name: store.activeConfig.worldName });
      saveWorldToIndexedDB(record)
        .then((saved) => {
          useStudioStore.getState().setSaveMetadata(saved.id, saved.updatedAt);
        })
        .catch(() => {
          // Silent fallback for autosave quota/unavailability
        })
        .finally(() => {
          autosaveBusyRef.current = false;
        });
    }, AUTOSAVE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [autosaveEnabled]);

  const handleExportWorldJson = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const store = useStudioStore.getState();
    const saveId = store.activeSaveId || engine.getWorldId();
    const record = engine.exportWorldRecord({ id: saveId, name: store.activeConfig.worldName });
    const json = serializeWorldExportJson(record);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = store.activeConfig.worldName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'world';
    a.href = url;
    a.download = `${safeName}.voxelworld.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    store.showToast(`Exported full v2 snapshot "${a.download}"`);
  }, []);

  const handleCaptureScreenshot = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const store = useStudioStore.getState();
    const dataUrl = engine.captureScreenshotDataUrl();
    const a = document.createElement('a');
    const safeName = store.activeConfig.worldName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'world';
    a.href = dataUrl;
    a.download = `${safeName}-snapshot.png`;
    a.click();
    store.showToast(`Saved PNG snapshot "${a.download}"`);
  }, []);

  const handleImportWorldJson = useCallback(
    (jsonText: string): boolean => {
      const store = useStudioStore.getState();
      try {
        const record = parseAndValidateWorldJson(jsonText);
        engineRef.current?.loadWorldRecord(record);
        syncStoreAfterRecordLoad(record, record.id);
        const suffix = record.migratedFromVersion
          ? ` (migrated v${record.migratedFromVersion} → v2)`
          : '';
        store.showToast(`Imported "${record.name}"${suffix}`);
        return true;
      } catch (err) {
        store.showToast(err instanceof Error ? err.message : 'Failed to parse JSON world file');
        return false;
      }
    },
    [syncStoreAfterRecordLoad],
  );

  const handleOpenWorldList = useCallback(async () => {
    const store = useStudioStore.getState();
    try {
      const list = await listSavedWorldsFromIndexedDB();
      store.setSavedWorlds(list);
      store.setWorldModalMode('open');
    } catch (err) {
      store.showToast(err instanceof Error ? err.message : 'Failed to access IndexedDB');
    }
  }, []);

  const handleLoadSavedWorld = useCallback(
    async (id: string) => {
      const store = useStudioStore.getState();
      try {
        const record = await loadWorldFromIndexedDB(id);
        if (!record) {
          store.showToast('Saved world record not found.');
          return;
        }
        engineRef.current?.loadWorldRecord(record);
        syncStoreAfterRecordLoad(record, record.id);
        const simLabel = record.simulation
          ? ` • ${record.simulation.entities.entities.length} units`
          : ' (migrated v1 → v2)';
        store.showToast(`Loaded "${record.name}"${simLabel}`);
      } catch (err) {
        store.showToast(err instanceof Error ? err.message : 'Failed to load world');
      }
    },
    [syncStoreAfterRecordLoad],
  );

  const handleDeleteSavedWorld = useCallback(async (id: string) => {
    const store = useStudioStore.getState();
    try {
      await deleteSavedWorldFromIndexedDB(id);
      if (store.activeSaveId === id) {
        store.setSaveMetadata(null, null);
      }
      const list = await listSavedWorldsFromIndexedDB();
      store.setSavedWorlds(list);
      store.showToast('Deleted saved world');
    } catch (err) {
      store.showToast(err instanceof Error ? err.message : 'Failed to delete saved world');
    }
  }, []);

  const handleCreateWorld = useCallback(
    (name: string, seed: string, preset: WorldPresetId, genType: WorldGenerationType) => {
      const store = useStudioStore.getState();
      const base = createDefaultWorldConfig();
      const dim = preset === 'custom' ? WORLD_SIZE_PRESETS.medium : WORLD_SIZE_PRESETS[preset];
      const next = {
        ...base,
        worldName: name,
        seed,
        preset,
        generationType: genType,
        worldWidth: dim.width,
        worldLength: dim.length,
        worldHeight: dim.height,
        seaLevel: Math.min(base.seaLevel, dim.height - 16),
        baseElevation: Math.min(base.baseElevation, dim.height - 14),
      };
      store.setActiveAndDraftConfig(next);
      engineRef.current?.applyWorldConfig(next);
      store.setSaveMetadata(engineRef.current?.getWorldId() ?? null, null);
      store.showToast(`Created "${next.worldName}"`);
    },
    [],
  );

  const handleStepTick = useCallback(() => {
    engineRef.current?.stepSimulationOnce();
  }, []);

  const handleTeleport = useCallback((wx: number, wz: number) => {
    engineRef.current?.focusWorldPosition(wx, wz);
  }, []);

  const handlePopulateWildlife = useCallback(() => {
    const count = engineRef.current?.populateWildlife(16) ?? 0;
    useStudioStore
      .getState()
      .showToast(
        count > 0
          ? `Spawned ${count} biome-matched creatures`
          : `Entity cap reached (${MAX_ACTIVE_ENTITIES} active spawns)`,
      );
  }, []);

  const handleClearEntities = useCallback(() => {
    engineRef.current?.clearAllEntities();
    useStudioStore.getState().showToast('Cleared all active spawns');
  }, []);

  const handleFollowEntity = useCallback((id: string) => {
    engineRef.current?.followEntity(id);
  }, []);

  const handleDespawnEntity = useCallback((id: string) => {
    engineRef.current?.despawnEntity(id);
  }, []);

  const handleRenameEntity = useCallback((id: string, name: string) => {
    engineRef.current?.renameEntity(id, name);
  }, []);

  if (appMode === 'terrain') {
    return <TerrainSandboxApp onExitToFantasyStudio={() => setAppMode('fantasy')} />;
  }

  return (
    <div className="w-screen h-screen overflow-hidden flex flex-col bg-slate-950 text-slate-100">
      <TopToolbar
        onRegenerate={handleRegenerateActive}
        onSaveWorld={handleSaveWorld}
        onExportWorldJson={handleExportWorldJson}
        onCaptureScreenshot={handleCaptureScreenshot}
        onOpenWorldList={handleOpenWorldList}
        onStepTick={handleStepTick}
        onSwitchToTerrainSandbox={() => setAppMode('terrain')}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <ConfigSidebar onGenerateWorld={handleGenerateFromDraft} />
        <EngineViewport engineRef={engineRef} />
        <InspectorSidebar
          onTeleport={handleTeleport}
          onPopulateWildlife={handlePopulateWildlife}
          onClearEntities={handleClearEntities}
          onFollowEntity={handleFollowEntity}
          onDespawnEntity={handleDespawnEntity}
          onRenameEntity={handleRenameEntity}
        />
      </div>

      <BottomStatusBar />

      <WorldModal
        onCreateWorld={handleCreateWorld}
        onLoadSavedWorld={handleLoadSavedWorld}
        onDeleteSavedWorld={handleDeleteSavedWorld}
        onImportWorldJson={handleImportWorldJson}
        onSaveWorldAs={handleSaveWorldAs}
      />
    </div>
  );
};

export default App;
