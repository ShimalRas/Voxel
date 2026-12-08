import React, { useState } from 'react';
import {
  Castle,
  Crosshair,
  Globe2,
  Map,
  MapPin,
  Mountain,
  PawPrint,
  Pencil,
  Sparkles,
  Thermometer,
  Trash2,
} from 'lucide-react';
import { ENTITY_SPECIES } from '../../engine/entities/EntitySpecies';
import { getBiomeDefinition } from '../../engine/generation/biomes/BiomeClassifier';
import { defaultVoxelRegistry } from '../../engine/voxels/VoxelRegistry';
import { useStudioStore } from '../../stores/studioStore';
import { WorldMinimap } from './WorldMinimap';

interface InspectorSidebarProps {
  onTeleport: (wx: number, wz: number) => void;
  onPopulateWildlife: () => void;
  onClearEntities: () => void;
  onFollowEntity: (id: string) => void;
  onDespawnEntity: (id: string) => void;
  onRenameEntity: (id: string, name: string) => void;
}

export const InspectorSidebar: React.FC<InspectorSidebarProps> = ({
  onTeleport,
  onPopulateWildlife,
  onClearEntities,
  onFollowEntity,
  onDespawnEntity,
  onRenameEntity,
}) => {
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const rightSidebarOpen = useStudioStore((s) => s.rightSidebarOpen);
  const activeConfig = useStudioStore((s) => s.activeConfig);
  const diagnostics = useStudioStore((s) => s.diagnostics);
  const hoveredVoxel = useStudioStore((s) => s.hoveredVoxel);
  const selectedVoxel = useStudioStore((s) => s.selectedVoxel);
  const selectedEntity = useStudioStore((s) => s.selectedEntity);
  const selectedSquad = useStudioStore((s) => s.selectedSquad);
  const factions = useStudioStore((s) => s.factions);
  const settlements = useStudioStore((s) => s.settlements);

  if (!rightSidebarOpen) return null;

  const targetHit = hoveredVoxel ?? selectedVoxel;
  const targetVoxelDef = targetHit ? defaultVoxelRegistry.get(targetHit.voxelId) : undefined;
  const targetBiomeDef = targetHit ? getBiomeDefinition(targetHit.biome) : undefined;
  const speciesDef = selectedEntity ? ENTITY_SPECIES[selectedEntity.kind] : null;
  const entityFaction = selectedEntity?.factionId
    ? factions.find((f) => f.id === selectedEntity.factionId)
    : null;

  const logicalVoxels =
    activeConfig.worldWidth * activeConfig.worldLength * activeConfig.worldHeight;

  return (
    <aside className="w-72 shrink-0 bg-slate-900/95 border-l border-slate-800 flex flex-col h-full overflow-y-auto text-xs">
      <div className="px-3 py-2 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
        <span className="font-semibold text-slate-200 tracking-wide">World Inspector</span>
        <span className="text-[10px] font-mono text-slate-400">v{activeConfig.generatorVersion}</span>
      </div>

      {/* World Overview Minimap */}
      <div className="p-3 border-b border-slate-800/80 space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <Map className="w-3.5 h-3.5 text-emerald-400" />
          World Overview
        </div>
        <WorldMinimap onTeleport={onTeleport} />
      </div>

      {/* Settlements Quick List */}
      {settlements.length > 0 && (
        <div className="p-3 border-b border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Castle className="w-3.5 h-3.5 text-amber-400" />
              Civilizations
            </div>
            <span className="font-mono text-amber-300">{settlements.length} towns</span>
          </div>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {settlements.map((s) => {
              const fac = factions.find((f) => f.id === s.factionId);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onTeleport(s.centerX, s.centerZ)}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded bg-slate-950/70 hover:bg-slate-800 border border-slate-800 text-left"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: fac?.bannerColor ?? '#38bdf8' }}
                    />
                    <span className="text-slate-200 truncate">{s.name}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                    Lv{s.level} • {s.completedBuildings}bld
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Wildlife & Entity Spawner */}
      <div className="p-3 border-b border-slate-800/80 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <PawPrint className="w-3.5 h-3.5 text-emerald-400" />
            Ecosystem & Units
          </div>
          <span className="font-mono text-emerald-300 font-semibold">
            {diagnostics.entityCount} active
          </span>
        </div>

        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={onPopulateWildlife}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border border-emerald-500/40 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Populate +16
          </button>
          <button
            type="button"
            onClick={onClearEntities}
            title="Clear All Entities"
            className="px-2 py-1.5 rounded bg-slate-800 hover:bg-rose-950/60 text-slate-400 hover:text-rose-200 border border-slate-700 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {selectedSquad.length > 1 && (
          <div className="px-2 py-1 rounded bg-amber-500/15 border border-amber-500/40 text-amber-200 text-[11px]">
            Squad Selected: <strong>{selectedSquad.length}</strong> units (Right-click to direct)
          </div>
        )}

        {selectedEntity && speciesDef && (
          <div className="bg-slate-950/80 border border-emerald-500/40 rounded p-2.5 space-y-2">
            {/* Personal Stat Sheet Header */}
            <div className="flex items-start justify-between border-b border-slate-800 pb-1.5 gap-1.5">
              <div className="flex items-start gap-2 min-w-0">
                <span
                  className="w-3.5 h-3.5 mt-0.5 rounded-sm border border-slate-500 shrink-0"
                  style={{ backgroundColor: entityFaction?.bannerColor ?? speciesDef.primaryColor }}
                />
                <div className="min-w-0">
                  {editingNameId === selectedEntity.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onRenameEntity(selectedEntity.id, nameDraft);
                        setEditingNameId(null);
                      }}
                      className="flex items-center gap-1"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        onBlur={() => {
                          if (nameDraft.trim()) onRenameEntity(selectedEntity.id, nameDraft);
                          setEditingNameId(null);
                        }}
                        className="w-28 bg-slate-900 border border-sky-500 rounded px-1 py-0.5 text-slate-100 text-[11px]"
                      />
                    </form>
                  ) : (
                    <div className="flex items-center gap-1">
                      <span className="font-semibold text-slate-100 truncate">{selectedEntity.name}</span>
                      <button
                        type="button"
                        title="Rename Creature/Citizen"
                        onClick={() => {
                          setEditingNameId(selectedEntity.id);
                          setNameDraft(selectedEntity.name);
                        }}
                        className="text-slate-500 hover:text-sky-300"
                      >
                        <Pencil className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  )}
                  <div className="text-[10px] text-slate-400 capitalize truncate">
                    {speciesDef.name} • {selectedEntity.role} • {selectedEntity.trait}
                  </div>
                  {entityFaction && (
                    <div className="text-[10px] text-sky-300 truncate">{entityFaction.name}</div>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-end gap-0.5 shrink-0">
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px] font-semibold">
                  Lv.{selectedEntity.level}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[9px] uppercase ${
                    selectedEntity.dead
                      ? 'bg-rose-500/25 text-rose-300'
                      : selectedEntity.state === 'flee' ||
                          selectedEntity.state === 'hunt' ||
                          selectedEntity.state === 'breath' ||
                          selectedEntity.state === 'rally'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {selectedEntity.state}
                </span>
              </div>
            </div>

            {/* Live Activity & XP Progress */}
            <div className="text-[10px] text-slate-300 bg-slate-900/80 border border-slate-800 rounded px-2 py-1 truncate">
              {selectedEntity.activityDetail}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-slate-400">Experience</span>
                <span className="font-mono text-amber-300">
                  {selectedEntity.xp} / {selectedEntity.nextLevelXp} XP
                </span>
              </div>
              <div className="w-full h-1 rounded bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((selectedEntity.xp / Math.max(1, selectedEntity.nextLevelXp)) * 100))}%`,
                  }}
                />
              </div>
            </div>

            {/* Vitals */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-slate-400">Health</span>
                <span className="font-mono text-emerald-300">
                  {Math.ceil(selectedEntity.hp)} / {selectedEntity.maxHp}
                </span>
              </div>
              <div className="w-full h-1.5 rounded bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    selectedEntity.hp / Math.max(1, selectedEntity.maxHp) > 0.55
                      ? 'bg-emerald-400'
                      : selectedEntity.hp / Math.max(1, selectedEntity.maxHp) > 0.28
                        ? 'bg-amber-400'
                        : 'bg-rose-500'
                  }`}
                  style={{ width: `${Math.round((selectedEntity.hp / Math.max(1, selectedEntity.maxHp)) * 100)}%` }}
                />
              </div>
            </div>

            {selectedEntity.maxMana > 0 && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-slate-400">Mana</span>
                  <span className="font-mono text-purple-300">
                    {Math.floor(selectedEntity.mana)} / {selectedEntity.maxMana}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-purple-400 transition-all"
                    style={{ width: `${Math.round((selectedEntity.mana / Math.max(1, selectedEntity.maxMana)) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {selectedEntity.breath < 0.99 && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-slate-400">Oxygen</span>
                  <span className="font-mono text-cyan-300">{Math.round(selectedEntity.breath * 100)}%</span>
                </div>
                <div className="w-full h-1.5 rounded bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all"
                    style={{ width: `${Math.round(selectedEntity.breath * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Combat & Work Stat Sheet */}
            {selectedEntity.stats && (
              <>
                <div className="grid grid-cols-3 gap-1 pt-1 border-t border-slate-800/80 font-mono text-[10px]">
                  <div className="bg-slate-900/90 rounded px-1.5 py-1">
                    <span className="text-slate-500">ATK </span>
                    <span className="text-rose-300">{selectedEntity.stats.attackPower}</span>
                  </div>
                  <div className="bg-slate-900/90 rounded px-1.5 py-1">
                    <span className="text-slate-500">DEF </span>
                    <span className="text-sky-300">{selectedEntity.stats.defense}</span>
                  </div>
                  <div className="bg-slate-900/90 rounded px-1.5 py-1">
                    <span className="text-slate-500">MAG </span>
                    <span className="text-purple-300">{selectedEntity.stats.magicPower}</span>
                  </div>
                  <div className="bg-slate-900/90 rounded px-1.5 py-1">
                    <span className="text-slate-500">CRIT </span>
                    <span className="text-amber-300">{Math.round(selectedEntity.stats.critChance * 100)}%</span>
                  </div>
                  <div className="bg-slate-900/90 rounded px-1.5 py-1">
                    <span className="text-slate-500">SPD </span>
                    <span className="text-emerald-300">{selectedEntity.stats.moveSpeed}</span>
                  </div>
                  <div className="bg-slate-900/90 rounded px-1.5 py-1">
                    <span className="text-slate-500">FRES </span>
                    <span className="text-orange-300">{Math.round(selectedEntity.stats.fireResistance * 100)}%</span>
                  </div>
                </div>

                {/* Core Attributes Strip */}
                <div className="flex items-center justify-between text-[10px] font-mono bg-slate-900/70 border border-slate-800/80 rounded px-2 py-1 text-slate-300">
                  <span>STR {selectedEntity.stats.strength}</span>
                  <span>AGI {selectedEntity.stats.agility}</span>
                  <span>VIT {selectedEntity.stats.vitality}</span>
                  <span>INT {selectedEntity.stats.intelligence}</span>
                  <span>SPI {selectedEntity.stats.spirit}</span>
                </div>

                {/* Lifetime Record */}
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] text-slate-400">
                  <div className="flex justify-between">
                    <span>Kills</span>
                    <span className="font-mono text-rose-300">{selectedEntity.stats.kills}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Dmg Dealt</span>
                    <span className="font-mono text-amber-300">{Math.round(selectedEntity.stats.damageDealt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Blocks Built</span>
                    <span className="font-mono text-sky-300">{selectedEntity.stats.blocksBuilt}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Gathered</span>
                    <span className="font-mono text-emerald-300">{selectedEntity.stats.resourcesGathered}</span>
                  </div>
                </div>
              </>
            )}

            <div className="flex justify-between pt-0.5">
              <span className="text-slate-400">Position</span>
              <span className="font-mono text-sky-300">
                ({selectedEntity.x.toFixed(1)}, {selectedEntity.y.toFixed(1)}, {selectedEntity.z.toFixed(1)})
              </span>
            </div>

            {selectedEntity.order && (
              <div className="flex justify-between">
                <span className="text-slate-400">Order</span>
                <span className="font-mono text-amber-300 uppercase text-[10px]">
                  {selectedEntity.order.type}
                </span>
              </div>
            )}

            <div className="flex gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => onFollowEntity(selectedEntity.id)}
                className="flex-1 flex items-center justify-center gap-1 py-1 rounded bg-sky-600/30 hover:bg-sky-600/50 text-sky-200 border border-sky-500/40"
              >
                <Crosshair className="w-3 h-3" />
                Follow (F)
              </button>
              <button
                type="button"
                onClick={() => onDespawnEntity(selectedEntity.id)}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-rose-900/70 text-slate-300 hover:text-rose-200"
              >
                Despawn
              </button>
            </div>
          </div>
        )}
      </div>

      {/* World Summary */}
      <div className="p-3 border-b border-slate-800/80 space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <Globe2 className="w-3.5 h-3.5 text-sky-400" />
          World Metadata
        </div>
        <div className="bg-slate-950/70 border border-slate-800/80 rounded p-2.5 space-y-1.5">
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Name</span>
            <span className="text-slate-100 font-medium truncate">{activeConfig.worldName}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Seed</span>
            <span className="text-sky-300 font-mono truncate">{activeConfig.seed}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Dimensions</span>
            <span className="text-slate-200 font-mono">
              {activeConfig.worldWidth}×{activeConfig.worldLength}×{activeConfig.worldHeight}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Logical Voxels</span>
            <span className="text-slate-200 font-mono">{logicalVoxels.toLocaleString()}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Loaded Chunks</span>
            <span className="text-emerald-300 font-mono">{diagnostics.activeChunks}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Modified Voxels</span>
            <span className="text-amber-300 font-mono">{diagnostics.editedVoxelCount}</span>
          </div>
        </div>
      </div>

      {/* Targeted Voxel Inspector */}
      <div className="p-3 border-b border-slate-800/80 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <MapPin className="w-3.5 h-3.5 text-amber-400" />
            {hoveredVoxel ? 'Hovered Voxel' : selectedVoxel ? 'Selected Voxel' : 'Voxel Probe'}
          </div>
          {targetHit && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
              {hoveredVoxel ? 'LIVE' : 'LOCKED'}
            </span>
          )}
        </div>

        {targetHit ? (
          <div className="bg-slate-950/70 border border-slate-800/80 rounded p-2.5 space-y-2">
            <div className="flex items-center gap-2 pb-1.5 border-b border-slate-800/80">
              <span
                className="w-5 h-5 rounded border border-slate-600 shrink-0"
                style={{ backgroundColor: targetVoxelDef?.displayColor ?? '#888' }}
              />
              <div>
                <div className="text-slate-100 font-semibold">
                  {targetVoxelDef?.name ?? `ID ${targetHit.voxelId}`}
                </div>
                <div className="text-[10px] text-slate-400 capitalize">
                  {targetVoxelDef?.category} • Hardness:{' '}
                  {targetVoxelDef?.hardness === Infinity ? '∞' : targetVoxelDef?.hardness}
                </div>
              </div>
            </div>

            <div className="flex justify-between">
              <span className="text-slate-400">World Coords</span>
              <span className="font-mono text-sky-300">
                ({targetHit.wx}, {targetHit.wy}, {targetHit.wz})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Chunk Coords</span>
              <span className="font-mono text-slate-300">
                ({targetHit.chunkCoord.cx}, {targetHit.chunkCoord.cy}, {targetHit.chunkCoord.cz})
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Biome</span>
              <span className="flex items-center gap-1.5 text-slate-100 font-medium">
                <span
                  className="w-2.5 h-2.5 rounded-full inline-block"
                  style={{ backgroundColor: targetBiomeDef?.mapColor ?? '#4f8' }}
                />
                {targetBiomeDef?.name ?? targetHit.biome}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 flex items-center gap-1">
                <Mountain className="w-3 h-3" /> Surface Elev.
              </span>
              <span className="font-mono text-slate-200">{targetHit.surfaceElevation} m</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 flex items-center gap-1">
                <Thermometer className="w-3 h-3" /> Temperature
              </span>
              <span className="font-mono text-amber-300">
                {(targetHit.temperature * 45 - 10).toFixed(1)} °C ({(targetHit.temperature * 100).toFixed(0)}%)
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Humidity</span>
              <span className="font-mono text-cyan-300">
                {(targetHit.humidity * 100).toFixed(0)}%
              </span>
            </div>
          </div>
        ) : (
          <div className="bg-slate-950/50 border border-slate-800/60 rounded p-3 text-slate-500 text-center">
            Hover or click terrain or creatures in the viewport to inspect live details.
          </div>
        )}
      </div>
    </aside>
  );
};
