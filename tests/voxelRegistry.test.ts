import { describe, expect, it } from 'vitest';
import { VoxelRegistry, defaultVoxelRegistry } from '../src/engine/voxels/VoxelRegistry';
import { VoxelId } from '../src/types/voxel';

describe('VoxelRegistry', () => {
  it('registers all 36 initial materials (IDs 0-35)', () => {
    const all = defaultVoxelRegistry.getAll();
    expect(all.length).toBe(36);
    for (let id = 0; id <= 35; id++) {
      expect(defaultVoxelRegistry.get(id)).toBeDefined();
    }
    expect(defaultVoxelRegistry.get(VoxelId.Air)?.solid).toBe(false);
    expect(defaultVoxelRegistry.get(VoxelId.Water)?.liquid).toBe(true);
    expect(defaultVoxelRegistry.get(VoxelId.Water)?.transparent).toBe(true);
    expect(defaultVoxelRegistry.get(VoxelId.Water)?.solid).toBe(false);
    expect(defaultVoxelRegistry.get(VoxelId.Stone)?.solid).toBe(true);
    expect(defaultVoxelRegistry.get(VoxelId.DarkStone)?.name).toBe('Dark Stone');

    // New geological, vegetation, emissive, and building blocks
    expect(defaultVoxelRegistry.isEmissive(VoxelId.GlowCrystal)).toBe(true);
    expect(defaultVoxelRegistry.isEmissive(VoxelId.Lava)).toBe(true);
    expect(defaultVoxelRegistry.isEmissive(VoxelId.Lantern)).toBe(true);
    expect(defaultVoxelRegistry.get(VoxelId.Wildflower)?.renderShape).toBe('flora');
    expect(defaultVoxelRegistry.isSolid(VoxelId.Wildflower)).toBe(false);
    expect(defaultVoxelRegistry.isSolid(VoxelId.Lantern)).toBe(false); // Non-cube shape keeps neighbor faces visible
    expect(defaultVoxelRegistry.isCollidable(VoxelId.Lantern)).toBe(true);
  });

  it('supports lookup by name and custom material registration', () => {
    const reg = new VoxelRegistry();
    expect(reg.getByName('dry grass')?.id).toBe(VoxelId.DryGrass);
    expect(reg.getByName('glow crystal')?.id).toBe(VoxelId.GlowCrystal);
    reg.register({
      id: 99,
      name: 'Mythril Ore',
      displayColor: '#56c2e8',
      solid: true,
      transparent: false,
      liquid: false,
      collision: 'solid',
      hardness: 6.5,
      lightEmission: 4,
      lightAbsorption: 15,
      category: 'mineral',
      colorVariation: 0.04,
    });
    expect(reg.isSolid(99)).toBe(true);
    expect(reg.isEmissive(99)).toBe(true);
    expect(reg.get(99)?.name).toBe('Mythril Ore');
  });
});
