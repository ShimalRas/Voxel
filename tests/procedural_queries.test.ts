import { describe, expect, it, vi } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { localToIndex } from '../src/engine/coordinates/Coordinates';
import { WorldGenerator } from '../src/engine/generation/WorldGenerator';
import { VegetationGenerator, type ColumnSampler } from '../src/engine/generation/vegetation/VegetationGenerator';
import { VoxelId } from '../src/types/voxel';
import type { BiomeId } from '../src/types/biome';
import type { WorldGenerationType } from '../src/types/world';

describe('Authoritative procedural queries', () => {
  it.each<WorldGenerationType>(['continents', 'single-island', 'archipelago', 'supercontinent', 'inland', 'flat'])(
    'matches generated voxels across negative chunk boundaries, caves, geology and water: %s', (generationType) => {
      const config = {
        ...createDefaultWorldConfig(), generationType, seed: `queries:${generationType}`,
        worldWidth: 64, worldLength: 64, worldHeight: 64, chunkSize: 16,
        baseElevation: 30, seaLevel: 24, caveDensity: 0.8, vegetationDensity: 1, treeDensity: 1,
      };
      const generator = new WorldGenerator(config);
      const chunks = new Map<string, Uint16Array>();
      for (const cx of [-1, 0]) for (const cz of [-1, 0]) for (const cy of [3, 2, 1, 0]) {
        chunks.set(`${cx},${cy},${cz}`, generator.generateChunkData(cx, cy, cz));
      }
      // Point queries must never call whole-chunk generation.
      const generate = vi.spyOn(generator, 'generateChunkData');
      for (const cx of [0, -1]) for (const cz of [0, -1]) for (const cy of [0, 1, 2, 3]) {
        const sampled = new Uint16Array(16 ** 3);
        for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) for (let y = 0; y < 16; y++) {
          sampled[localToIndex(x, y, z, 16)] = generator.sampleBaseVoxel(cx * 16 + x, cy * 16 + y, cz * 16 + z);
        }
        expect(sampled).toEqual(chunks.get(`${cx},${cy},${cz}`));
      }
      expect(generate).not.toHaveBeenCalled();
    },
  );

  it('uses identical vegetation stamps for every flora material across horizontal and vertical boundaries', () => {
    const config = {
      ...createDefaultWorldConfig(), worldWidth: 128, worldLength: 128,
      worldHeight: 64, seaLevel: 10, vegetationDensity: 1, treeDensity: 1,
    };
    const seen = new Set<number>();
    for (const biome of ['plains', 'temperate_forest', 'dense_forest', 'taiga', 'tropical_rainforest', 'desert'] as BiomeId[]) {
      const vegetation = new VegetationGenerator('vegetation-query-parity');
      const sampler: ColumnSampler = {
        getSurfaceInfo: () => ({ surfaceY: 30, biome, hasSurfaceCave: false }),
      };
      for (const cx of [-2, -1, 0, 1]) for (const cz of [-2, -1, 0, 1]) for (const cy of [1, 2]) {
        const generated = new Uint16Array(16 ** 3);
        vegetation.populateChunk(cx, cy, cz, 16, generated, config, sampler);
        const sampled = new Uint16Array(generated.length);
        for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) for (let y = 0; y < 16; y++) {
          const id = vegetation.sampleVoxel(cx * 16 + x, cy * 16 + y, cz * 16 + z, VoxelId.Air, config, sampler);
          sampled[localToIndex(x, y, z, 16)] = id;
          seen.add(id);
        }
        expect(sampled).toEqual(generated);
      }
    }
    for (const id of [VoxelId.Wood, VoxelId.Leaves, VoxelId.PineWood, VoxelId.PineLeaves,
      VoxelId.BirchWood, VoxelId.BlossomLeaves, VoxelId.Cactus, VoxelId.Wildflower]) {
      expect(seen.has(id), `missing material ${id}`).toBe(true);
    }
  }, 20_000);

  it('preserves baseline generated terrain and vegetation hashes for representative chunks', async () => {
    const generator = new WorldGenerator({
      ...createDefaultWorldConfig(), seed: 'v031-world-query-benchmark',
      worldWidth: 128, worldLength: 128, worldHeight: 96, workerCount: 1,
      vegetationDensity: 0.9, treeDensity: 0.9,
    });
    const fixtures = [
      [-1, 1, -1, '3a8e081fd3fd03a90bc2ce59290673b848b7f6a5abe8b817738e468d136a90e3'],
      [0, 1, 0, '29fa115ed5d8c4e5927798cfa4be6497b26a16f2c58cd27edf746973428cc66d'],
      [0, 0, 0, 'ef61f035d99a617f7eec19aac8db69d4efef1b5d951238755be89061627f0e3e'],
      [1, 2, 1, 'de2f256064a0af797747c2b97505dc0b9f3df0de4f489eac731c23ae9ca9cc31'],
    ] as const;
    for (const [cx, cy, cz, expected] of fixtures) {
      const data = generator.generateChunkData(cx, cy, cz);
      const bytes = new Uint8Array(data.byteLength);
      bytes.set(new Uint8Array(data.buffer));
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hash = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('');
      expect(hash).toBe(expected);
    }
    // Existing chunks quantize temperature to Float32 before hydrology. Preserve that
    // output even when the original double is just above the freezing threshold.
    const thresholdGenerator = new WorldGenerator({ ...generator.config, seaLevel: 10 });
    vi.spyOn(thresholdGenerator, 'sampleColumnInfo').mockReturnValue({
      surfaceY: 8, biome: 'plains', temperature: 0.190000001, humidity: 0.5,
    });
    expect(thresholdGenerator.generateChunkData(0, 0, 0)[localToIndex(0, 10, 0, 32)]).toBe(VoxelId.Ice);
    expect(thresholdGenerator.sampleBaseVoxel(0, 10, 0)).toBe(VoxelId.Ice);
  });
});
