import React, { useEffect, useRef, useState } from 'react';
import { FolderOpen, Plus, SaveAll, Trash2, Upload, X } from 'lucide-react';
import { createDefaultWorldConfig, generateRandomSeed } from '../../config/defaults';
import { WORLD_PRESET_LIST } from '../../config/presets';
import { useStudioStore } from '../../stores/studioStore';
import type { WorldGenerationType, WorldPresetId } from '../../types/world';

interface WorldModalProps {
  onCreateWorld: (name: string, seed: string, preset: WorldPresetId, genType: WorldGenerationType) => void;
  onLoadSavedWorld: (id: string) => void;
  onDeleteSavedWorld: (id: string) => void;
  onImportWorldJson: (jsonText: string) => boolean;
  onSaveWorldAs: (customName: string) => Promise<boolean>;
}

export const WorldModal: React.FC<WorldModalProps> = ({
  onCreateWorld,
  onLoadSavedWorld,
  onDeleteSavedWorld,
  onImportWorldJson,
  onSaveWorldAs,
}) => {
  const mode = useStudioStore((s) => s.worldModalMode);
  const savedWorlds = useStudioStore((s) => s.savedWorlds);
  const activeConfig = useStudioStore((s) => s.activeConfig);
  const setMode = useStudioStore((s) => s.setWorldModalMode);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState('New Procedural World');
  const [seed, setSeed] = useState(() => generateRandomSeed());
  const [preset, setPreset] = useState<WorldPresetId>('medium');
  const [genType, setGenType] = useState<WorldGenerationType>('continents');
  const [saveAsName, setSaveAsName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (mode === 'create') {
      setSeed(generateRandomSeed());
      setConfirmDeleteId(null);
    } else if (mode === 'save-as') {
      setSaveAsName(`${activeConfig.worldName} Copy`);
      setConfirmDeleteId(null);
    } else if (mode === 'open') {
      setConfirmDeleteId(null);
    }
  }, [mode, activeConfig.worldName]);

  useEffect(() => {
    if (mode === 'closed') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMode('closed');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, setMode]);

  if (mode === 'closed') return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const ok = onImportWorldJson(text);
      if (ok) setMode('closed');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setMode('closed');
      }}
    >
      <div role="dialog" aria-modal="true" aria-label="World dialog" className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden text-xs">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-100">
            {mode === 'create' ? (
              <>
                <Plus className="w-4 h-4 text-emerald-400" />
                Create New Procedural World
              </>
            ) : mode === 'save-as' ? (
              <>
                <SaveAll className="w-4 h-4 text-indigo-400" />
                Save Living World As New Slot
              </>
            ) : (
              <>
                <FolderOpen className="w-4 h-4 text-amber-400" />
                Open Saved World (IndexedDB / JSON)
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMode('closed')}
            className="p-1 text-slate-400 hover:text-slate-100 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === 'create' ? (
          <div className="p-4 space-y-3">
            <label className="block space-y-1">
              <span className="text-slate-400">World Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
              />
            </label>

            <div className="space-y-1">
              <span className="text-slate-400">Seed</span>
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Seed"
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setSeed(generateRandomSeed())}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-sky-300"
                >
                  Randomize
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-400">World Size Preset</span>
                <select
                  value={preset}
                  onChange={(e) => setPreset(e.target.value as WorldPresetId)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-slate-100"
                >
                  {WORLD_PRESET_LIST.filter((p) => p.id !== 'custom').map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({p.width}×{p.length}×{p.height})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-slate-400">Generation Archetype</span>
                <select
                  value={genType}
                  onChange={(e) => setGenType(e.target.value as WorldGenerationType)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-slate-100"
                >
                  <option value="continents">Continents</option>
                  <option value="single-island">Single Island</option>
                  <option value="archipelago">Archipelago</option>
                  <option value="supercontinent">Supercontinent</option>
                  <option value="inland">Inland</option>
                  <option value="flat">Flat World</option>
                </select>
              </label>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMode('closed')}
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const fallback = createDefaultWorldConfig();
                  onCreateWorld(
                    name.trim() || fallback.worldName,
                    seed.trim() || fallback.seed,
                    preset,
                    genType,
                  );
                  setMode('closed');
                }}
                className="px-4 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold"
              >
                Create & Generate
              </button>
            </div>
          </div>
        ) : mode === 'save-as' ? (
          <div className="p-4 space-y-3">
            <label className="block space-y-1">
              <span className="text-slate-400">Save Slot Name</span>
              <input
                type="text"
                value={saveAsName}
                onChange={(e) => setSaveAsName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
              />
            </label>
            <p className="text-[11px] text-slate-400">
              Saves terrain modifications, settlements, construction queues, factions, creatures, fluids, and calendar state into an independent slot.
            </p>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMode('closed')}
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await onSaveWorldAs(saveAsName);
                  if (ok) setMode('closed');
                }}
                className="px-4 py-1.5 rounded bg-indigo-500 hover:bg-indigo-400 text-slate-950 font-semibold"
              >
                Save New Slot
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <span className="text-slate-400">Saved IndexedDB Worlds</span>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import .json
                </button>
              </div>
            </div>

            {savedWorlds.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                No locally saved worlds yet. Click <strong>Save</strong> in the top toolbar to store your living world in IndexedDB, or import a <code>.voxelworld.json</code> file.
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {savedWorlds.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between p-2.5 rounded bg-slate-950 border border-slate-800 hover:border-slate-700 gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-100 truncate">{w.name}</span>
                        <span className="px-1 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-sky-300">
                          v{w.formatVersion}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono truncate">
                        {w.calendarLabel} • {w.settlementCount} towns • {w.entityCount} units • {w.editCount} edits
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono truncate">
                        Seed: {w.seed} • {w.dimensions}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadSavedWorld(w.id);
                          setMode('closed');
                        }}
                        className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-medium"
                      >
                        Load
                      </button>
                      {confirmDeleteId === w.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSavedWorld(w.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium"
                        >
                          Confirm?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(w.id)}
                          className="p-1.5 rounded bg-slate-800 hover:bg-rose-900/70 text-slate-400 hover:text-rose-200"
                          title="Delete Saved World"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
