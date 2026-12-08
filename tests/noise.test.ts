import { describe, expect, it } from 'vitest';
import { SeededNoise } from '../src/engine/generation/noise/Noise';
import { hashSeed, mulberry32 } from '../src/engine/generation/noise/PRNG';

describe('Seeded PRNG & Noise determinism', () => {
  it('produces identical PRNG sequences for identical seeds', () => {
    const r1 = mulberry32(hashSeed('alpha-seed'));
    const r2 = mulberry32(hashSeed('alpha-seed'));
    const r3 = mulberry32(hashSeed('beta-seed'));

    const seq1 = Array.from({ length: 10 }, () => r1());
    const seq2 = Array.from({ length: 10 }, () => r2());
    const seq3 = Array.from({ length: 10 }, () => r3());

    expect(seq1).toEqual(seq2);
    expect(seq1).not.toEqual(seq3);
  });

  it('produces deterministic bounded 2D/3D simplex, FBM, and ridged noise', () => {
    const nA = new SeededNoise('terra-42');
    const nB = new SeededNoise('terra-42');
    const nC = new SeededNoise('terra-99');

    for (let i = -50; i <= 50; i += 13) {
      const fbmA = nA.fbm2D(i * 0.1, i * 0.2, 5, 0.5, 2.0, 0.05);
      const fbmB = nB.fbm2D(i * 0.1, i * 0.2, 5, 0.5, 2.0, 0.05);
      expect(fbmA).toBe(fbmB);
      expect(fbmA).toBeGreaterThanOrEqual(-1);
      expect(fbmA).toBeLessThanOrEqual(1);

      const ridged = nA.ridged2D(i, -i, 4, 0.5, 2.0, 0.02);
      expect(ridged).toBeGreaterThanOrEqual(0);
      expect(ridged).toBeLessThanOrEqual(1);
    }

    expect(nA.noise3D(12.3, 4.5, -8.9)).toBe(nB.noise3D(12.3, 4.5, -8.9));
    expect(nA.noise3D(12.3, 4.5, -8.9)).not.toBe(nC.noise3D(12.3, 4.5, -8.9));
  });
});
