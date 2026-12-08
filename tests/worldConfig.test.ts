import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { WORLD_SIZE_PRESETS } from '../src/config/presets';
import { validateWorldConfig } from '../src/engine/world/WorldConfigValidator';

describe('WorldConfig validation & presets', () => {
  it('uses Medium (512x512x128) as initial default preset and passes validation', () => {
    const cfg = createDefaultWorldConfig();
    expect(cfg.preset).toBe('medium');
    expect(cfg.worldWidth).toBe(512);
    expect(cfg.worldLength).toBe(512);
    expect(cfg.worldHeight).toBe(128);
    expect(cfg.chunkSize).toBe(32);

    const res = validateWorldConfig(cfg);
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it('validates all defined world size presets', () => {
    for (const preset of Object.values(WORLD_SIZE_PRESETS)) {
      const cfg = createDefaultWorldConfig();
      cfg.preset = preset.id;
      cfg.worldWidth = preset.width;
      cfg.worldLength = preset.length;
      cfg.worldHeight = preset.height;
      cfg.seaLevel = Math.min(cfg.seaLevel, preset.height - 16);
      cfg.baseElevation = Math.min(cfg.baseElevation, preset.height - 14);
      const res = validateWorldConfig(cfg);
      expect(res.valid).toBe(true);
    }
  });

  it('rejects invalid configurations with meaningful errors', () => {
    const cfg = createDefaultWorldConfig();
    cfg.worldName = '   ';
    cfg.seed = '';
    cfg.worldWidth = 100; // Not divisible by chunkSize=32
    cfg.seaLevel = 500;   // Exceeds worldHeight
    cfg.noiseOctaves = 12;

    const res = validateWorldConfig(cfg);
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(4);
    expect(res.errors.some((e) => e.includes('World name'))).toBe(true);
    expect(res.errors.some((e) => e.includes('divisible by chunk size'))).toBe(true);
    expect(res.errors.some((e) => e.includes('Sea level'))).toBe(true);
  });
});
