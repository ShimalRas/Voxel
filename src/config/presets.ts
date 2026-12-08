import type { WorldPresetId } from '../types/world';

export interface WorldSizePreset {
  id: WorldPresetId;
  label: string;
  width: number;
  length: number;
  height: number;
  description: string;
}

export const WORLD_SIZE_PRESETS: Record<Exclude<WorldPresetId, 'custom'>, WorldSizePreset> = {
  micro: {
    id: 'micro',
    label: 'Micro',
    width: 128,
    length: 128,
    height: 64,
    description: '128 × 128 × 64 — Rapid test island',
  },
  small: {
    id: 'small',
    label: 'Small',
    width: 256,
    length: 256,
    height: 128,
    description: '256 × 256 × 128 — Compact region',
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    width: 512,
    length: 512,
    height: 128,
    description: '512 × 512 × 128 — Default studio world',
  },
  large: {
    id: 'large',
    label: 'Large',
    width: 1024,
    length: 1024,
    height: 256,
    description: '1024 × 1024 × 256 — Regional expanse',
  },
  massive: {
    id: 'massive',
    label: 'Massive',
    width: 4096,
    length: 4096,
    height: 512,
    description: '4096 × 4096 × 512 — Streamed frontier',
  },
  continental: {
    id: 'continental',
    label: 'Continental',
    width: 16384,
    length: 16384,
    height: 512,
    description: '16384 × 16384 × 512 — Planetary scale',
  },
};

export const WORLD_PRESET_LIST: WorldSizePreset[] = [
  WORLD_SIZE_PRESETS.micro,
  WORLD_SIZE_PRESETS.small,
  WORLD_SIZE_PRESETS.medium,
  WORLD_SIZE_PRESETS.large,
  WORLD_SIZE_PRESETS.massive,
  WORLD_SIZE_PRESETS.continental,
  {
    id: 'custom',
    label: 'Custom',
    width: 512,
    length: 512,
    height: 128,
    description: 'User-defined world dimensions',
  },
];
