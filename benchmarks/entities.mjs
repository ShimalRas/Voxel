import { mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const server = await createServer({ root, configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null }, appType: 'custom' });
const measurements = [];
let checksum = 0;
function measure(name, operationsPerSample, work, samples = 20) {
  for (let i = 0; i < 3; i++) work();
  const times = [];
  for (let i = 0; i < samples; i++) {
    const start = performance.now(); work(); times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const percentile = (p) => times[Math.ceil(p * times.length) - 1];
  measurements.push({ name, operationsPerSample, samples,
    meanMs: times.reduce((a, b) => a + b, 0) / samples,
    medianMs: (times[Math.floor((samples - 1) / 2)] + times[Math.floor(samples / 2)]) / 2,
    p95Ms: percentile(0.95), p99Ms: percentile(0.99) });
}

try {
  const { EntityWorld } = await server.ssrLoadModule('/src/engine/entities/EntityWorld.ts');
  const { createDefaultWorldConfig } = await server.ssrLoadModule('/src/config/defaults.ts');
  const { createFantasyApplication } = await server.ssrLoadModule('/src/apps/fantasy/FantasyApplication.ts');
  for (const count of [100, 250, 500, 1000]) {
    const entities = new EntityWorld(8);
    const points = Array.from({ length: count }, (_, i) => ({
      id: `passive-${i}`, x: (i * 17) % 256 - 128, y: 17, z: (i * 31) % 256 - 128, yaw: 0,
    }));
    const populate = (world) => {
      for (const point of points) {
        world.createEntity('passive', point.id);
        world.setComponent(point.id, 'Transform', point);
        world.setComponent(point.id, 'Health', { hp: 100, maxHp: 100, dead: false });
      }
    };
    populate(entities);
    measure(`passive-${count}:create-and-remove`, count * 2, () => {
      const world = new EntityWorld(8); populate(world);
      for (const point of points) world.removeEntity(point.id);
      checksum += world.getCount();
    });
    const centers = Array.from({ length: 1000 }, (_, i) => ({ x: i % 256 - 128, z: (i * 3) % 256 - 128 }));
    measure(`passive-${count}:radius-index`, centers.length, () => {
      for (const center of centers) checksum += entities.queryRadius(center.x, center.z, 20).length;
    });
    measure(`passive-${count}:radius-full-scan`, centers.length, () => {
      for (const center of centers) checksum += points.filter((point) =>
        (point.x - center.x) ** 2 + (point.z - center.z) ** 2 <= 400).length;
    });
    measure(`passive-${count}:nearest`, centers.length, () => {
      for (const center of centers) checksum += entities.spatialIndex.findNearest(center.x, center.z, 20)?.distSq ?? 0;
    });
    measure(`passive-${count}:component-query`, 1, () => {
      checksum += entities.queryByComponents(['Transform', 'Health']).length;
    });
    let offset = 0;
    measure(`passive-${count}:transform-updates`, count, () => {
      offset = offset === 0 ? 1 : 0;
      for (const point of points) entities.setComponent(point.id, 'Transform', { ...point, x: point.x + offset });
    });
    entities.clear();
  }

  const scenarios = [];
  for (const requested of [20, 60, 100]) {
    const config = { ...createDefaultWorldConfig(), seed: `phase2-agents-${requested}`,
      generationType: 'flat', worldWidth: 128, worldLength: 128, worldHeight: 64,
      baseElevation: 16, seaLevel: 8, vegetationDensity: 0, caveDensity: 0, workerCount: 0 };
    const { runtime, services } = createFantasyApplication({ config,
      policy: { initialWildlife: requested, starterSettlement: false } });
    try {
      const initialAgents = services.entities.count();
      measure(`autonomous-${requested}:twenty-ticks`, 20, () => runtime.step(20), 10);
      const checkpoint = runtime.saveWorld();
      let bytes = 0;
      measure(`autonomous-${requested}:serialize-json`, 1, () => { bytes = JSON.stringify(runtime.saveWorld()).length; }, 10);
      measure(`autonomous-${requested}:restore`, 1, () => runtime.loadWorld(checkpoint), 10);
      const current = services.entities.list();
      scenarios.push({ requestedAgents: requested, initialAgents, finalAgents: current.length,
        finalLivingAgents: current.filter((entity) => !entity.dead).length, savedCharacters: bytes,
        ticks: runtime.clock.getTickCount(), config, plugins: runtime.plugins.getRegisteredPlugins() });
    } finally { runtime.dispose(); }
  }
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const report = { timestamp: new Date().toISOString(), engineVersion: pkg.version,
    increment: 'phase3-boundary-verification-unreleased',
    source: { baseCommit: process.env.BENCHMARK_COMMIT ?? process.env.GITHUB_SHA ?? null,
      workingTree: process.env.BENCHMARK_WORKTREE ?? (process.env.CI ? 'CI checkout' : 'unspecified') },
    environment: { node: process.version, platform: process.platform, arch: process.arch },
    hardware: { cpu: os.cpus()[0]?.model, logicalCpus: os.cpus().length, memoryBytes: os.totalmem() },
    warmupSamples: 3, measurements, scenarios, checksum, memory: process.memoryUsage(),
    limitations: 'Passive entity storage is not autonomous AI capacity. The 120-agent gameplay cap is unchanged. Radius comparison uses the same deterministic points and predicate. AI worlds evolve during timed samples; living populations can decline. Timings include Node/Vite SSR, exclude rendering/GPU/workers, and are reports without thresholds.' };
  const output = path.resolve(root, process.argv[2] ?? 'benchmarks/results/entities-latest.json');
  if (!output.startsWith(path.join(root, 'benchmarks', 'results') + path.sep)) throw new Error('Output must be in benchmarks/results/.');
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ output, measurements, scenarios: scenarios.map(({ config, plugins, ...rest }) => rest) }, null, 2));
} finally { await server.close(); }
