import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const server = await createServer({
  root,
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null },
  appType: 'custom',
});

try {
  const { createDefaultWorldConfig } = await server.ssrLoadModule('/src/config/defaults.ts');
  const { WorldGenerator } = await server.ssrLoadModule('/src/engine/generation/WorldGenerator.ts');
  const { WorldDataStore } = await server.ssrLoadModule('/src/engine/world/WorldDataStore.ts');
  const { WorldQueryService } = await server.ssrLoadModule('/src/engine/world/WorldQueryService.ts');
  const config = {
    ...createDefaultWorldConfig(),
    seed: 'v031-world-query-benchmark',
    worldWidth: 128,
    worldLength: 128,
    worldHeight: 96,
    workerCount: 1,
    vegetationDensity: 0.9,
    treeDensity: 0.9,
  };
  const generator = new WorldGenerator(config);
  const query = new WorldQueryService(new WorldDataStore(config));
  const measurements = [];
  let checksum = 0;

  function measure(name, operationsPerSample, work) {
    for (let i = 0; i < 3; i++) work();
    const timings = [];
    for (let i = 0; i < 20; i++) {
      const start = performance.now();
      work();
      timings.push(performance.now() - start);
    }
    timings.sort((a, b) => a - b);
    const percentile = (p) => timings[Math.ceil(p * timings.length) - 1];
    measurements.push({
      name,
      samples: timings.length,
      operationsPerSample,
      meanMs: timings.reduce((a, b) => a + b, 0) / timings.length,
      medianMs: (timings[9] + timings[10]) / 2,
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
    });
  }

  measure('generate-four-chunks', 4, () => {
    for (const cx of [-1, 0]) {
      for (const cz of [-1, 0]) checksum += generator.generateChunkData(cx, 1, cz)[1234];
    }
  });
  measure('procedural-voxel-queries', 4096, () => {
    for (let i = 0; i < 4096; i++) {
      checksum += generator.sampleBaseVoxel((i % 64) - 32, 24 + (i % 48), Math.floor(i / 64) - 32);
    }
  });
  measure('surface-queries-cached', 1024, () => {
    for (let i = 0; i < 1024; i++) {
      checksum += query.getSurfaceHeight((i % 32) - 16, Math.floor(i / 32) - 16).surfaceY ?? 0;
    }
  });
  measure('surface-query-after-edit', 64, () => {
    for (let i = 0; i < 64; i++) {
      const x = i - 32;
      const old = query.getVoxel(x, 80, 0).voxelId;
      query.setVoxel(x, 80, 0, old === 3 ? 0 : 3);
      checksum += query.getSurfaceHeight(x, 0).surfaceY ?? 0;
    }
  });

  const chunkHashes = {};
  for (const [cx, cy, cz] of [[-1, 1, -1], [0, 1, 0], [0, 0, 0], [1, 2, 1]]) {
    const bytes = generator.generateChunkData(cx, cy, cz);
    chunkHashes[`${cx},${cy},${cz}`] = createHash('sha256').update(new Uint8Array(bytes.buffer)).digest('hex');
  }
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const report = {
    timestamp: new Date().toISOString(),
    engineVersion: pkg.version,
    increment: 'phase3-boundary-verification-unreleased',
    source: { baseCommit: process.env.BENCHMARK_COMMIT ?? process.env.GITHUB_SHA ?? null,
      workingTree: process.env.BENCHMARK_WORKTREE ?? (process.env.CI ? 'CI checkout' : 'unspecified') },
    environment: { node: process.version, platform: process.platform, arch: process.arch },
    hardware: { cpu: os.cpus()[0]?.model, logicalCpus: os.cpus().length, memoryBytes: os.totalmem() },
    config,
    plugins: [],
    entityCount: 0,
    warmupSamples: 3,
    measurements,
    memory: process.memoryUsage(),
    checksum,
    chunkHashes,
    limitations: 'Node + Vite SSR; sequential local generation; no browser/GPU/worker timing; warm caches except edit invalidation; 20 samples make P99 the maximum. Timings are reports, not CI thresholds.',
  };
  const outputArg = process.argv[2] ?? 'benchmarks/results/latest.json';
  const output = path.resolve(root, outputArg);
  if (!output.startsWith(path.join(root, 'benchmarks', 'results') + path.sep)) {
    throw new Error('Benchmark output must be inside benchmarks/results/.');
  }
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ output: path.relative(root, output), measurements, checksum, chunkHashes }, null, 2));
} finally {
  await server.close();
}
