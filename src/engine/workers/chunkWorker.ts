import type { WorldConfig } from '../../types/world';
import type { WorkerJobRequest, WorkerJobResponse } from '../../types/worker';
import { WorldGenerator } from '../generation/WorldGenerator';
import { buildChunkMesh } from '../meshing/GreedyMesher';

let cachedConfigKey = '';
let cachedGenerator: WorldGenerator | null = null;

function getGenerator(config: WorldConfig): WorldGenerator {
  const key = JSON.stringify({
    seed: config.seed,
    generationType: config.generationType,
    boundaryType: config.boundaryType,
    worldWidth: config.worldWidth,
    worldLength: config.worldLength,
    worldHeight: config.worldHeight,
    chunkSize: config.chunkSize,
    seaLevel: config.seaLevel,
    baseElevation: config.baseElevation,
    continentalScale: config.continentalScale,
    terrainFrequency: config.terrainFrequency,
    terrainRoughness: config.terrainRoughness,
    mountainIntensity: config.mountainIntensity,
    mountainFrequency: config.mountainFrequency,
    hillDensity: config.hillDensity,
    valleyIntensity: config.valleyIntensity,
    oceanCoverage: config.oceanCoverage,
    islandFalloff: config.islandFalloff,
    noiseOctaves: config.noiseOctaves,
    noisePersistence: config.noisePersistence,
    noiseLacunarity: config.noiseLacunarity,
    globalTemperature: config.globalTemperature,
    globalHumidity: config.globalHumidity,
    biomeDiversity: config.biomeDiversity,
    vegetationDensity: config.vegetationDensity,
    treeDensity: config.treeDensity,
    caveFrequency: config.caveFrequency,
    caveDensity: config.caveDensity,
    geologicalResourceDensity: config.geologicalResourceDensity,
    generatorVersion: config.generatorVersion,
  });

  if (!cachedGenerator || cachedConfigKey !== key) {
    cachedGenerator = new WorldGenerator(config);
    cachedConfigKey = key;
  }
  return cachedGenerator;
}

self.onmessage = (event: MessageEvent<WorkerJobRequest>) => {
  const job = event.data;
  try {
    if (job.type === 'generate') {
      const gen = getGenerator(job.config);
      const data = gen.generateChunkData(job.cx, job.cy, job.cz);
      const response: WorkerJobResponse = {
        type: 'generate',
        jobId: job.jobId,
        epoch: job.epoch,
        cx: job.cx,
        cy: job.cy,
        cz: job.cz,
        data,
      };
      self.postMessage(response, { transfer: [data.buffer] });
      return;
    }

    if (job.type === 'mesh') {
      const gen = getGenerator(job.config);
      const meshData = buildChunkMesh({
        cx: job.cx,
        cy: job.cy,
        cz: job.cz,
        chunkSize: job.chunkSize,
        voxelSize: job.voxelSize,
        worldHeight: job.worldHeight,
        aoQuality: job.aoQuality,
        visualizationMode: job.visualizationMode,
        config: job.config,
        generator: gen,
        centerData: job.centerData,
        posXData: job.posXData,
        negXData: job.negXData,
        posYData: job.posYData,
        negYData: job.negYData,
        posZData: job.posZData,
        negZData: job.negZData,
      });

      const response: WorkerJobResponse = {
        type: 'mesh',
        jobId: job.jobId,
        epoch: job.epoch,
        cx: job.cx,
        cy: job.cy,
        cz: job.cz,
        meshData,
      };

      const transfers: Transferable[] = [
        meshData.opaquePositions.buffer,
        meshData.opaqueNormals.buffer,
        meshData.opaqueColors.buffer,
        meshData.opaqueIndices.buffer,
        meshData.transparentPositions.buffer,
        meshData.transparentNormals.buffer,
        meshData.transparentColors.buffer,
        meshData.transparentIndices.buffer,
        meshData.emissivePositions.buffer,
        meshData.emissiveNormals.buffer,
        meshData.emissiveColors.buffer,
        meshData.emissiveIndices.buffer,
      ];

      self.postMessage(response, { transfer: transfers });
    }
  } catch (err) {
    const response: WorkerJobResponse = {
      type: 'error',
      jobId: job.jobId,
      epoch: job.epoch,
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
