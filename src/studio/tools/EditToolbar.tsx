import React from 'react';
import {
  AlignCenterVertical,
  Crown,
  Hammer,
  MousePointer,
  Navigation,
  Paintbrush,
  Redo2,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { ENTITY_SPECIES_LIST } from '../../engine/entities/EntitySpecies';
import { GOD_POWER_LIST } from '../../engine/magic/SpellDefinitions';
import { defaultVoxelRegistry } from '../../engine/voxels/VoxelRegistry';
import { useStudioStore } from '../../stores/studioStore';
import type { BrushRadius, EditTool } from '../../types/diagnostics';
import type { EntityKind } from '../../types/entity';
import type { GodPowerId } from '../../types/magic';

const MATERIALS = defaultVoxelRegistry.getPlaceableMaterials();

interface EditToolbarProps {
  onUndo: () => void;
  onRedo: () => void;
}

export const EditToolbar: React.FC<EditToolbarProps> = ({ onUndo, onRedo }) => {
  const editTool = useStudioStore((s) => s.editTool);
  const brushRadius = useStudioStore((s) => s.brushRadius);
  const selectedMaterialId = useStudioStore((s) => s.selectedMaterialId);
  const selectedEntityKind = useStudioStore((s) => s.selectedEntityKind);
  const selectedGodPower = useStudioStore((s) => s.selectedGodPower);
  const selectedUnitCount = useStudioStore((s) => s.diagnostics.selectedUnitCount);
  const canUndo = useStudioStore((s) => s.diagnostics.canUndo);
  const canRedo = useStudioStore((s) => s.diagnostics.canRedo);

  const setEditTool = useStudioStore((s) => s.setEditTool);
  const setBrushRadius = useStudioStore((s) => s.setBrushRadius);
  const setSelectedMaterialId = useStudioStore((s) => s.setSelectedMaterialId);
  const setSelectedEntityKind = useStudioStore((s) => s.setSelectedEntityKind);
  const setSelectedGodPower = useStudioStore((s) => s.setSelectedGodPower);

  const tools: Array<{ id: EditTool; label: string; keyHint: string; icon: React.ReactNode }> = [
    { id: 'inspect', label: 'Inspect', keyHint: '1', icon: <MousePointer className="w-3.5 h-3.5" /> },
    { id: 'place', label: 'Place', keyHint: '2', icon: <Hammer className="w-3.5 h-3.5" /> },
    { id: 'remove', label: 'Remove', keyHint: '3', icon: <Trash2 className="w-3.5 h-3.5" /> },
    { id: 'paint', label: 'Paint', keyHint: '4', icon: <Paintbrush className="w-3.5 h-3.5" /> },
    { id: 'flatten', label: 'Level', keyHint: '5', icon: <AlignCenterVertical className="w-3.5 h-3.5" /> },
    { id: 'spawn', label: 'Spawn', keyHint: '6', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'command', label: 'Command', keyHint: '7', icon: <Navigation className="w-3.5 h-3.5" /> },
    { id: 'god', label: 'God', keyHint: '8', icon: <Crown className="w-3.5 h-3.5" /> },
  ];

  const brushes: Array<{ radius: BrushRadius; label: string }> = [
    { radius: 0, label: '1×1' },
    { radius: 1, label: '3×3' },
    { radius: 2, label: '5×5' },
  ];

  const activeMat = defaultVoxelRegistry.get(selectedMaterialId);
  const showBrush = editTool === 'place' || editTool === 'remove' || editTool === 'paint' || editTool === 'flatten';

  return (
    <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-lg p-1.5 shadow-lg text-xs">
      <div className="flex items-center gap-0.5">
        {tools.map((t) => (
          <button
            key={t.id}
            type="button"
            title={`${t.label} (Key ${t.keyHint})`}
            onClick={() => setEditTool(t.id)}
            className={`flex items-center gap-1 px-2 py-1 rounded transition-colors ${
              editTool === t.id
                ? t.id === 'spawn'
                  ? 'bg-emerald-400 text-slate-950 font-semibold'
                  : t.id === 'command'
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : t.id === 'god'
                      ? 'bg-purple-400 text-slate-950 font-semibold'
                      : 'bg-sky-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {t.icon}
            <span className="hidden xl:inline">{t.label}</span>
          </button>
        ))}
      </div>

      {showBrush && (
        <>
          <div className="h-4 w-px bg-slate-700 mx-0.5" />
          <div className="flex items-center gap-0.5" title="Brush Size">
            {brushes.map((b) => (
              <button
                key={b.radius}
                type="button"
                onClick={() => setBrushRadius(b.radius)}
                className={`px-1.5 py-1 rounded font-mono text-[11px] transition-colors ${
                  brushRadius === b.radius
                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/50'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="h-4 w-px bg-slate-700 mx-0.5" />

      {editTool === 'spawn' ? (
        <div className="flex items-center gap-1.5">
          <select
            aria-label="Spawn Species"
            value={selectedEntityKind}
            onChange={(e) => setSelectedEntityKind(e.target.value as EntityKind)}
            className="bg-slate-950 border border-emerald-500/50 rounded px-2 py-1 text-xs text-slate-100 focus:outline-none cursor-pointer"
          >
            {ENTITY_SPECIES_LIST.map((sp) => (
              <option key={sp.kind} value={sp.kind}>
                {sp.name} ({sp.diet})
              </option>
            ))}
          </select>
        </div>
      ) : editTool === 'god' ? (
        <div className="flex items-center gap-1.5">
          <select
            aria-label="Active God Power"
            value={selectedGodPower}
            onChange={(e) => setSelectedGodPower(e.target.value as GodPowerId)}
            className="bg-slate-950 border border-purple-500/50 rounded px-2 py-1 text-xs text-slate-100 focus:outline-none cursor-pointer"
          >
            {GOD_POWER_LIST.map((gp) => (
              <option key={gp.id} value={gp.id}>
                {gp.label}
              </option>
            ))}
          </select>
        </div>
      ) : editTool === 'command' ? (
        <span className="px-1.5 text-[11px] text-amber-300 font-medium">
          {selectedUnitCount > 0
            ? `${selectedUnitCount} selected • Right-click to direct`
            : 'Drag box or click unit'}
        </span>
      ) : (
        <div className="flex items-center gap-1.5" title="Block Material (Alt+Click viewport to eyedrop)">
          <span
            className="w-3.5 h-3.5 rounded-sm border border-slate-500 shrink-0"
            style={{ backgroundColor: activeMat?.displayColor ?? '#5da145' }}
          />
          <select
            aria-label="Selected Placement Material"
            value={selectedMaterialId}
            onChange={(e) => setSelectedMaterialId(parseInt(e.target.value, 10))}
            className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 focus:outline-none cursor-pointer max-w-[135px]"
          >
            {MATERIALS.map((mat) => (
              <option key={mat.id} value={mat.id}>
                {mat.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="h-4 w-px bg-slate-700 mx-0.5" />

      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className="p-1.5 rounded text-slate-300 hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          className="p-1.5 rounded text-slate-300 hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
