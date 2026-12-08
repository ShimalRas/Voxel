import React, { useState } from 'react';
import { Crown, Flame, Hammer, Shield, Swords, X } from 'lucide-react';
import { GOD_POWER_LIST } from '../../engine/magic/SpellDefinitions';
import { useStudioStore } from '../../stores/studioStore';
import type { BuildingType, DiplomaticStatus, RaceId } from '../../types/civilization';
import type { EntityStance } from '../../types/entity';

interface GodModePanelProps {
  onFoundCivilization: (race: RaceId) => void;
  onSetRelation: (a: string, b: string, status: DiplomaticStatus) => void;
  onOrderStance: (stance: EntityStance) => void;
  onOrderBuild: (buildingType: BuildingType) => void;
}

export const GodModePanel: React.FC<GodModePanelProps> = ({
  onFoundCivilization,
  onSetRelation,
  onOrderStance,
  onOrderBuild,
}) => {
  const godModeOpen = useStudioStore((s) => s.godModeOpen);
  const selectedGodPower = useStudioStore((s) => s.selectedGodPower);
  const factions = useStudioStore((s) => s.factions);
  const selectedUnitCount = useStudioStore((s) => s.diagnostics.selectedUnitCount);
  const toggleGodModeOpen = useStudioStore((s) => s.toggleGodModeOpen);
  const setSelectedGodPower = useStudioStore((s) => s.setSelectedGodPower);
  const setEditTool = useStudioStore((s) => s.setEditTool);

  const [tab, setTab] = useState<'powers' | 'diplomacy' | 'orders'>('powers');

  if (!godModeOpen) return null;

  return (
    <div className="absolute bottom-12 right-3 z-20 w-80 bg-slate-900/95 backdrop-blur-md border border-purple-500/50 rounded-xl shadow-2xl overflow-hidden text-xs">
      <div className="px-3 py-2 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-semibold text-purple-200">
          <Crown className="w-4 h-4 text-purple-400" />
          God Mode & Command
        </div>
        <button
          type="button"
          onClick={toggleGodModeOpen}
          className="p-0.5 text-slate-400 hover:text-slate-100 rounded"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-800 bg-slate-900 text-[11px]">
        <button
          type="button"
          onClick={() => setTab('powers')}
          className={`py-1.5 font-medium flex items-center justify-center gap-1 ${
            tab === 'powers' ? 'bg-purple-500/20 text-purple-200 border-b-2 border-purple-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Flame className="w-3 h-3" /> Powers
        </button>
        <button
          type="button"
          onClick={() => setTab('diplomacy')}
          className={`py-1.5 font-medium flex items-center justify-center gap-1 ${
            tab === 'diplomacy' ? 'bg-amber-500/20 text-amber-200 border-b-2 border-amber-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Swords className="w-3 h-3" /> Factions ({factions.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`py-1.5 font-medium flex items-center justify-center gap-1 ${
            tab === 'orders' ? 'bg-sky-500/20 text-sky-200 border-b-2 border-sky-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Shield className="w-3 h-3" /> Orders
        </button>
      </div>

      <div className="p-2.5 max-h-72 overflow-y-auto space-y-2.5">
        {tab === 'powers' && (
          <>
            <div className="text-[10px] text-slate-400">
              Select a power below, then <strong>Left-Click</strong> anywhere on the terrain:
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {GOD_POWER_LIST.map((gp) => (
                <button
                  key={gp.id}
                  type="button"
                  title={gp.description}
                  onClick={() => {
                    setSelectedGodPower(gp.id);
                    setEditTool('god');
                  }}
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded border text-left transition-colors ${
                    selectedGodPower === gp.id
                      ? 'bg-purple-500/25 border-purple-400 text-purple-100 font-semibold'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: gp.color }}
                  />
                  <span className="truncate text-[11px]">{gp.label}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {tab === 'diplomacy' && (
          <>
            <div className="grid grid-cols-2 gap-1">
              {(['human', 'elf', 'orc', 'dwarf', 'dragonoid'] as RaceId[]).map((race) => (
                <button
                  key={race}
                  type="button"
                  onClick={() => onFoundCivilization(race)}
                  className="py-1 px-2 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 capitalize text-[11px]"
                >
                  + Found {race}
                </button>
              ))}
            </div>

            {factions.length === 0 ? (
              <div className="py-4 text-center text-slate-500">
                No civilizations founded yet. Click a race above to found an outpost near the camera.
              </div>
            ) : (
              <div className="space-y-2">
                {factions.map((f) => (
                  <div key={f.id} className="p-2 rounded bg-slate-950/80 border border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-semibold text-slate-100">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: f.bannerColor }}
                        />
                        {f.name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        W:{f.stockpile.wood} S:{f.stockpile.stone} O:{f.stockpile.ore}
                      </span>
                    </div>

                    {factions
                      .filter((o) => o.id !== f.id)
                      .map((other) => {
                        const rel = f.relations[other.id] ?? 'neutral';
                        return (
                          <div key={other.id} className="flex items-center justify-between text-[11px] pl-2">
                            <span className="text-slate-400 truncate max-w-[125px]">
                              vs {other.name}
                            </span>
                            <select
                              value={rel}
                              onChange={(e) =>
                                onSetRelation(f.id, other.id, e.target.value as DiplomaticStatus)
                              }
                              className={`bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[10px] ${
                                rel === 'hostile'
                                  ? 'text-rose-300'
                                  : rel === 'allied'
                                    ? 'text-emerald-300'
                                    : 'text-slate-300'
                              }`}
                            >
                              <option value="allied">Allied</option>
                              <option value="neutral">Neutral</option>
                              <option value="hostile">Hostile (War)</option>
                            </select>
                          </div>
                        );
                      })}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'orders' && (
          <div className="space-y-2.5">
            <div className="text-[11px] text-slate-300">
              Selected Squad: <strong className="text-amber-300">{selectedUnitCount}</strong> unit(s)
              <div className="text-[10px] text-slate-400 mt-0.5">
                Use <strong>Command (7)</strong> tool: drag-box to select squad, right-click terrain to move/gather, or right-click an enemy to attack.
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Unit Stance</div>
              <div className="grid grid-cols-3 gap-1">
                {(['aggressive', 'defensive', 'passive'] as EntityStance[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onOrderStance(st)}
                    className="py-1 px-2 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 capitalize text-[11px]"
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Hammer className="w-3 h-3" /> Build at Selected/Hovered Tile
              </div>
              <div className="grid grid-cols-2 gap-1">
                {(['cottage', 'watchtower', 'forge', 'shrine'] as BuildingType[]).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => onOrderBuild(b)}
                    className="py-1 px-2 rounded bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-200 capitalize text-[11px]"
                  >
                    Build {b}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
