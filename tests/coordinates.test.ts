import { describe, expect, it } from 'vitest';
import {
  chunkAndLocalToWorld,
  chunkKey,
  getWorldBounds,
  indexToLocal,
  isWithinWorldBounds,
  localToIndex,
  parseChunkKey,
  renderToWorldCoord,
  worldToChunkCoord,
  worldToLocalCoord,
  worldToRenderCoord,
} from '../src/engine/coordinates/Coordinates';

describe('Coordinates', () => {
  it('converts positive world coordinates to chunk and local coordinates', () => {
    expect(worldToChunkCoord(0, 32)).toBe(0);
    expect(worldToLocalCoord(0, 32)).toBe(0);
    expect(worldToChunkCoord(31, 32)).toBe(0);
    expect(worldToLocalCoord(31, 32)).toBe(31);
    expect(worldToChunkCoord(32, 32)).toBe(1);
    expect(worldToLocalCoord(32, 32)).toBe(0);
    expect(worldToChunkCoord(65, 32)).toBe(2);
    expect(worldToLocalCoord(65, 32)).toBe(1);
  });

  it('handles negative coordinates accurately without -0', () => {
    expect(worldToChunkCoord(-1, 32)).toBe(-1);
    expect(worldToLocalCoord(-1, 32)).toBe(31);
    expect(worldToChunkCoord(-32, 32)).toBe(-1);
    expect(Object.is(worldToLocalCoord(-32, 32), 0)).toBe(true);
    expect(worldToChunkCoord(-33, 32)).toBe(-2);
    expect(worldToLocalCoord(-33, 32)).toBe(31);

    for (let w = -100; w <= 100; w++) {
      const c = worldToChunkCoord(w, 32);
      const l = worldToLocalCoord(w, 32);
      expect(l).toBeGreaterThanOrEqual(0);
      expect(l).toBeLessThan(32);
      expect(Object.is(l, -0)).toBe(false);
      expect(chunkAndLocalToWorld(c, l, 32)).toBe(w);
    }
  });

  it('round-trips local voxel indexing', () => {
    const S = 32;
    const seen = new Set<number>();
    for (let y = 0; y < S; y += 5) {
      for (let z = 0; z < S; z += 5) {
        for (let x = 0; x < S; x += 5) {
          const idx = localToIndex(x, y, z, S);
          expect(idx).toBeGreaterThanOrEqual(0);
          expect(idx).toBeLessThan(S * S * S);
          seen.add(idx);
          expect(indexToLocal(idx, S)).toEqual({ lx: x, ly: y, lz: z });
        }
      }
    }
    expect(seen.size).toBe(7 * 7 * 7);
  });

  it('converts between world and render coordinates with configurable voxelSize', () => {
    const render = worldToRenderCoord(-10, 24, 5, 2);
    expect(render).toEqual({ x: -20, y: 48, z: 10 });
    expect(renderToWorldCoord(-19.2, 48.9, 10.1, 2)).toEqual({ wx: -10, wy: 24, wz: 5 });
  });

  it('computes centered world bounds and chunk keys', () => {
    const bounds = getWorldBounds({
      worldWidth: 512,
      worldLength: 512,
      worldHeight: 128,
      chunkSize: 32,
    });
    expect(bounds.minX).toBe(-256);
    expect(bounds.maxX).toBe(255);
    expect(bounds.minY).toBe(0);
    expect(bounds.maxY).toBe(127);
    expect(bounds.minChunkX).toBe(-8);
    expect(bounds.maxChunkX).toBe(7);
    expect(bounds.maxChunkY).toBe(3);

    expect(isWithinWorldBounds(-256, 0, 255, bounds)).toBe(true);
    expect(isWithinWorldBounds(-257, 0, 0, bounds)).toBe(false);
    expect(isWithinWorldBounds(0, 128, 0, bounds)).toBe(false);

    const k = chunkKey(-3, 2, 7);
    expect(k).toBe('-3,2,7');
    expect(parseChunkKey(k)).toEqual({ cx: -3, cy: 2, cz: 7 });
  });
});
