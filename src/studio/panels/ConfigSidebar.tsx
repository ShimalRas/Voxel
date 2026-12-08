import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Dices,
  Play,
  RotateCcw,
} from 'lucide-react';
import { WORLD_PRESET_LIST } from '../../config/presets';
import { useStudioStore } from '../../stores/studioStore';
import type {
  AOQuality,
  ShadowQuality,
  WorldBoundaryType,
  WorldGenerationType,
  WorldPresetId,
} from '../../types/world';

interface ConfigSidebarProps {
  onGenerateWorld: () => void;
}

interface SectionProps {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const Section: React.FC<SectionProps> = ({ title, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-slate-800/80">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-300 hover:bg-slate-800/50 transition-colors"
      >
        <span>{title}</span>
        {open ? (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
        )}
      </button>
      {open && <div className="px-3 pb-3 pt-1 space-y-2.5">{children}</div>}
    </div>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
  disabled?: boolean;
  badge?: string;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
  disabled = false,
  badge,
}) => (
  <div className={`space-y-1 ${disabled ? 'opacity-50' : ''}`}>
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-slate-300 flex items-center gap-1.5">
        {label}
        {badge && (
          <span className="text-[9px] px-1 py-0.2 rounded bg-slate-800 text-amber-400 border border-slate-700">
            {badge}
          </span>
        )}
      </span>
      <span className="font-mono text-sky-300">
        {format ? format(value) : value}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full accent-sky-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer disabled:cursor-not-allowed"
    />
  </div>
);

export const ConfigSidebar: React.FC<ConfigSidebarProps> = ({ onGenerateWorld }) => {
  const leftSidebarOpen = useStudioStore((s) => s.leftSidebarOpen);
  const draft = useStudioStore((s) => s.draftConfig);
  const errors = useStudioStore((s) => s.validationErrors);
  const hasUnapplied = useStudioStore((s) => s.hasUnappliedChanges);

  const updateField = useStudioStore((s) => s.updateDraftField);
  const applyPreset = useStudioStore((s) => s.applyPresetToDraft);
  const randomizeSeed = useStudioStore((s) => s.randomizeDraftSeed);
  const resetDefaults = useStudioStore((s) => s.resetDraftToDefaults);

  if (!leftSidebarOpen) return null;

  return (
    <aside className="w-76 shrink-0 bg-slate-900/95 border-r border-slate-800 flex flex-col h-full overflow-hidden">
      <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between bg-slate-900">
        <span className="text-xs font-semibold text-slate-200 tracking-wide">
          World Configuration
        </span>
        <button
          type="button"
          onClick={resetDefaults}
          title="Reset all parameters to defaults"
          className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 px-1.5 py-0.5 rounded hover:bg-slate-800"
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <Section title="General Settings" defaultOpen>
          <label className="block space-y-1">
            <span className="text-[11px] text-slate-400">World Name</span>
            <input
              type="text"
              value={draft.worldName}
              onChange={(e) => updateField('worldName', e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
            />
          </label>

          <div className="space-y-1">
            <span className="text-[11px] text-slate-400">World Seed</span>
            <div className="flex gap-1">
              <input
                type="text"
                value={draft.seed}
                onChange={(e) => updateField('seed', e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={randomizeSeed}
                title="Random Seed"
                className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-sky-400"
              >
                <Dices className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Archetype</span>
              <select
                value={draft.generationType}
                onChange={(e) => updateField('generationType', e.target.value as WorldGenerationType)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-xs text-slate-100"
              >
                <option value="continents">Continents</option>
                <option value="single-island">Single Island</option>
                <option value="archipelago">Archipelago</option>
                <option value="supercontinent">Supercontinent</option>
                <option value="inland">Inland</option>
                <option value="flat">Flat World</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Boundary</span>
              <select
                value={draft.boundaryType}
                onChange={(e) => updateField('boundaryType', e.target.value as WorldBoundaryType)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-xs text-slate-100"
              >
                <option value="ocean">Ocean Edge</option>
                <option value="finite">Finite</option>
                <option value="void">Void Edge</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Voxel Size (m)</span>
              <input
                type="number"
                min={0.5}
                max={4}
                step={0.5}
                value={draft.voxelSize}
                onChange={(e) => updateField('voxelSize', parseFloat(e.target.value) || 1)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Chunk Size</span>
              <select
                value={draft.chunkSize}
                onChange={(e) => updateField('chunkSize', parseInt(e.target.value, 10))}
                className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-xs font-mono text-slate-100"
              >
                <option value={16}>16³</option>
                <option value={32}>32³ (Default)</option>
                <option value={64}>64³</option>
              </select>
            </label>
          </div>
        </Section>

        <Section title="World Dimensions" defaultOpen>
          <label className="block space-y-1">
            <span className="text-[11px] text-slate-400">Size Preset</span>
            <select
              value={draft.preset}
              onChange={(e) => applyPreset(e.target.value as WorldPresetId)}
              className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
            >
              {WORLD_PRESET_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.id === 'custom' ? 'User-defined' : `${p.width}×${p.length}×${p.height}`})
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-3 gap-1.5">
            <label className="block space-y-1">
              <span className="text-[10px] text-slate-400">Width (X)</span>
              <input
                type="number"
                step={draft.chunkSize}
                value={draft.worldWidth}
                onChange={(e) => updateField('worldWidth', parseInt(e.target.value, 10) || 0)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-xs font-mono text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] text-slate-400">Length (Z)</span>
              <input
                type="number"
                step={draft.chunkSize}
                value={draft.worldLength}
                onChange={(e) => updateField('worldLength', parseInt(e.target.value, 10) || 0)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-xs font-mono text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] text-slate-400">Height (Y)</span>
              <input
                type="number"
                step={draft.chunkSize}
                value={draft.worldHeight}
                onChange={(e) => updateField('worldHeight', parseInt(e.target.value, 10) || 0)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-xs font-mono text-slate-100"
              />
            </label>
          </div>
        </Section>

        <Section title="Terrain Generation">
          <SliderRow
            label="Sea Level"
            value={draft.seaLevel}
            min={8}
            max={Math.max(16, draft.worldHeight - 16)}
            step={1}
            onChange={(v) => updateField('seaLevel', v)}
          />
          <SliderRow
            label="Base Elevation"
            value={draft.baseElevation}
            min={8}
            max={Math.max(16, draft.worldHeight - 16)}
            step={1}
            onChange={(v) => updateField('baseElevation', v)}
          />
          <SliderRow
            label="Continental Scale"
            value={draft.continentalScale}
            min={80}
            max={1200}
            step={20}
            onChange={(v) => updateField('continentalScale', v)}
          />
          <SliderRow
            label="Ocean Coverage"
            value={draft.oceanCoverage}
            min={0}
            max={0.85}
            step={0.02}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => updateField('oceanCoverage', v)}
          />
          <SliderRow
            label="Island Falloff"
            value={draft.islandFalloff}
            min={0}
            max={1}
            step={0.05}
            format={(v) => v.toFixed(2)}
            onChange={(v) => updateField('islandFalloff', v)}
          />
          <SliderRow
            label="Mountain Intensity"
            value={draft.mountainIntensity}
            min={0}
            max={1.6}
            step={0.05}
            format={(v) => v.toFixed(2)}
            onChange={(v) => updateField('mountainIntensity', v)}
          />
          <SliderRow
            label="Hill Density"
            value={draft.hillDensity}
            min={0}
            max={1}
            step={0.05}
            format={(v) => v.toFixed(2)}
            onChange={(v) => updateField('hillDensity', v)}
          />
          <SliderRow
            label="Valley Intensity"
            value={draft.valleyIntensity}
            min={0}
            max={1}
            step={0.05}
            format={(v) => v.toFixed(2)}
            onChange={(v) => updateField('valleyIntensity', v)}
          />
          <SliderRow
            label="Terrain Roughness"
            value={draft.terrainRoughness}
            min={0}
            max={1}
            step={0.05}
            format={(v) => v.toFixed(2)}
            onChange={(v) => updateField('terrainRoughness', v)}
          />
          <SliderRow
            label="Noise Octaves"
            value={draft.noiseOctaves}
            min={1}
            max={8}
            step={1}
            onChange={(v) => updateField('noiseOctaves', v)}
          />
        </Section>

        <Section title="Climate & Biomes">
          <SliderRow
            label="Global Temperature"
            value={draft.globalTemperature}
            min={0.05}
            max={0.95}
            step={0.02}
            format={(v) => v.toFixed(2)}
            onChange={(v) => updateField('globalTemperature', v)}
          />
          <SliderRow
            label="Global Humidity"
            value={draft.globalHumidity}
            min={0.05}
            max={0.95}
            step={0.02}
            format={(v) => v.toFixed(2)}
            onChange={(v) => updateField('globalHumidity', v)}
          />
          <SliderRow
            label="Biome Diversity"
            value={draft.biomeDiversity}
            min={0}
            max={1}
            step={0.05}
            format={(v) => v.toFixed(2)}
            onChange={(v) => updateField('biomeDiversity', v)}
          />
        </Section>

        <Section title="Vegetation">
          <SliderRow
            label="Vegetation Density"
            value={draft.vegetationDensity}
            min={0}
            max={1}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => updateField('vegetationDensity', v)}
          />
          <SliderRow
            label="Tree Density"
            value={draft.treeDensity}
            min={0}
            max={1}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => updateField('treeDensity', v)}
          />
        </Section>

        <Section title="Underground Generation">
          <SliderRow
            label="Cave Frequency"
            value={draft.caveFrequency}
            min={0.01}
            max={0.08}
            step={0.002}
            format={(v) => v.toFixed(3)}
            onChange={(v) => updateField('caveFrequency', v)}
          />
          <SliderRow
            label="Cave Density"
            value={draft.caveDensity}
            min={0}
            max={0.85}
            step={0.02}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => updateField('caveDensity', v)}
          />
          <SliderRow
            label="Resource Veins"
            value={draft.geologicalResourceDensity}
            min={0}
            max={1}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => updateField('geologicalResourceDensity', v)}
          />
        </Section>

        <Section title="Performance">
          <SliderRow
            label="Render Distance (Chunks)"
            value={draft.renderDistance}
            min={1}
            max={10}
            step={1}
            onChange={(v) => updateField('renderDistance', v)}
          />
          <SliderRow
            label="Gen Budget / Frame"
            value={draft.chunkGenerationBudget}
            min={1}
            max={16}
            step={1}
            onChange={(v) => updateField('chunkGenerationBudget', v)}
          />
          <SliderRow
            label="Max Cached Chunks"
            value={draft.maxLoadedChunks}
            min={128}
            max={2048}
            step={64}
            onChange={(v) => updateField('maxLoadedChunks', v)}
          />
          <SliderRow
            label="Worker Threads"
            value={draft.workerCount}
            min={0}
            max={8}
            step={1}
            onChange={(v) => updateField('workerCount', v)}
          />

          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Shadows</span>
              <select
                value={draft.shadowQuality}
                onChange={(e) => updateField('shadowQuality', e.target.value as ShadowQuality)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-xs text-slate-100"
              >
                <option value="off">Off</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Ambient Occlusion</span>
              <select
                value={draft.aoQuality}
                onChange={(e) => updateField('aoQuality', e.target.value as AOQuality)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-xs text-slate-100"
              >
                <option value="off">Off</option>
                <option value="low">Low</option>
                <option value="high">High</option>
              </select>
            </label>
          </div>
        </Section>
      </div>

      {/* Footer: Validation & Explicit Generate Button */}
      <div className="p-3 border-t border-slate-800 bg-slate-900 space-y-2">
        {errors.length > 0 && (
          <div className="p-2 rounded bg-rose-950/70 border border-rose-700/70 text-[11px] text-rose-200 space-y-1 max-h-24 overflow-y-auto">
            <div className="flex items-center gap-1.5 font-semibold text-rose-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Invalid Configuration
            </div>
            {errors.map((err, i) => (
              <div key={i}>• {err}</div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onGenerateWorld}
          disabled={errors.length > 0}
          className={`w-full py-2 px-3 rounded font-semibold text-xs flex items-center justify-center gap-2 transition-colors ${
            errors.length > 0
              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
              : hasUnapplied
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-950/50'
                : 'bg-sky-600 hover:bg-sky-500 text-white'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          {hasUnapplied ? 'Apply & Generate World' : 'Generate World'}
        </button>
      </div>
    </aside>
  );
};
