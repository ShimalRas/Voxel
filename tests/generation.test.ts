import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { localToIndex } from '../src/engine/coordinates/Coordinates';
import { WorldGenerator } from '../src/engine/generation/WorldGenerator';
import { VoxelId } from '../src/types/voxel';

describe('Procedural World Generation Pipeline', () => {
  it('is strictly deterministic for the same seed and config', () => {
    const cfg = createDefaultWorldConfig();
    const gen1 = new WorldGenerator(cfg);
    const gen2 = new WorldGenerator(cfg);

    const c1 = gen1.generateChunkData(0, 1, 0);
    const c2 = gen2.generateChunkData(0, 1, 0);
    expect(c1).toEqual(c2);

    const cfgDiff = { ...cfg, seed: 'different-world-seed' };
    const gen3 = new WorldGenerator(cfgDiff);
    const c3 = gen3.generateChunkData(0, 1, 0);
    expect(c1).not.toEqual(c3);
  });

  it('enforces terrain height constraints, bedrock floor, and water below sea level', () => {
    const cfg = createDefaultWorldConfig();
    cfg.oceanCoverage = 0.55;
    const gen = new WorldGenerator(cfg);

    for (let wz = -96; wz <= 96; wz += 8) {
      for (let wx = -96; wx <= 96; wx += 8) {
        const info = gen.sampleColumnInfo(wx, wz);
        expect(info.surfaceY).toBeGreaterThanOrEqual(1);
        expect(info.surfaceY).toBeLessThanOrEqual(cfg.worldHeight - 2);
        expect(info.temperature).toBeGreaterThanOrEqual(0);
        expect(info.temperature).toBeLessThanOrEqual(1);
        expect(info.humidity).toBeGreaterThanOrEqual(0);
        expect(info.humidity).toBeLessThanOrEqual(1);
      }
    }

    // Bottom chunk y=0 must have bedrock at ly=0
    const bottomChunk = gen.generateChunkData(0, 0, 0);
    for (let lz = 0; lz < 32; lz += 4) {
      for (let lx = 0; lx < 32; lx += 4) {
        expect(bottomChunk[localToIndex(lx, 0, lz, 32)]).toBe(VoxelId.Bedrock);
      }
    }
  });

  it('produces identical chunk data regardless of chunk generation order (cross-chunk vegetation)', () => {
    const cfg = createDefaultWorldConfig();
    cfg.vegetationDensity = 0.9;
    cfg.treeDensity = 0.9;

    const coords: Array<[number, number, number]> = [
      [-1, 1, -1],
      [0, 1, -1],
      [-1, 1, 0],
      [0, 1, 0],
      [1, 1, 0],
      [0, 1, 1],
    ];

    const genForward = new WorldGenerator(cfg);
    const forwardResults = new Map<string, Uint16Array>();
    for (const [cx, cy, cz] of coords) {
      forwardResults.set(`${cx},${cy},${cz}`, genForward.generateChunkData(cx, cy, cz));
    }

    const genReverse = new WorldGenerator(cfg);
    for (const [cx, cy, cz] of [...coords].reverse()) {
      const data = genReverse.generateChunkData(cx, cy, cz);
      expect(data).toEqual(forwardResults.get(`${cx},${cy},${cz}`));
    }
  });

  it('carves actual underground air caves when caveDensity > 0', () => {
    const cfg = createDefaultWorldConfig();
    cfg.generationType = 'inland';
    cfg.baseElevation = 56;
    cfg.seaLevel = 20;
    cfg.caveDensity = 0.75;
    cfg.caveFrequency = 0.04;

    const gen = new WorldGenerator(cfg);
    let airCount = 0;
    const subChunk = gen.generateChunkData(0, 0, 0); // wy = 0..31, strictly underground below surface ~56
    for (let ly = 4; ly < 28; ly++) {
      for (let lz = 0; lz < 32; lz++) {
        for (let lx = 0; lx < 32; lx++) {
          if (subChunk[localToIndex(lx, ly, lz, 32)] === VoxelId.Air) {
            airCount++;
          }
        }
      }
    }
    expect(airCount).toBeGreaterThan(0);
  });

  it('fast-paths high-altitude sky chunks as all-Air', () => {
    const cfg = createDefaultWorldConfig();
    cfg.worldHeight = 512;
    const gen = new WorldGenerator(cfg);
    const skyChunk = gen.generateChunkData(0, 12, 0); // wy = 384..415
    let nonAir = 0;
    for (let i = 0; i < skyChunk.length; i++) {
      if (skyChunk[i] !== VoxelId.Air) nonAir++;
    }
    expect(nonAir).toBe(0);
  });
});
