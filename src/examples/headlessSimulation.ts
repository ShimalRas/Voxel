import { createDefaultWorldConfig } from '../config/defaults';
import {
  createEngineRuntime,
  NullRenderBackend,
  VoxelId,
  type EngineRuntimeSnapshot,
  type SavedWorldRecordV3,
} from '../engine';
import { createFantasySandboxPlugins } from '../plugins/FantasySandboxPack';
import { StandardMaterialsPlugin } from '../plugins/StandardMaterialsPlugin';

export interface HeadlessSimulationOptions {
  seed?: string;
  worldName?: string;
  ticks?: number;
  enableFantasy?: boolean;
}

export interface HeadlessSimulationResult {
  snapshot: EngineRuntimeSnapshot;
  surfaceSampleY: number | null;
  modifiedStatus: string;
  savedRecord: SavedWorldRecordV3;
}

/**
 * Demonstrates complete headless execution of EngineRuntime with zero Three.js/DOM/React:
 * configures a procedural world, queries & edits terrain without rendered chunks,
 * steps the simulation clock, and exports a SavedWorldRecordV3 loadable by the Studio UI.
 */
export function runHeadlessSimulation(
  options: HeadlessSimulationOptions = {},
): HeadlessSimulationResult {
  const config = createDefaultWorldConfig();
  config.worldName = options.worldName ?? (options.enableFantasy ? 'Headless Fantasy' : 'Headless Terrain');
  config.seed = options.seed ?? 'headless-v03';
  config.worldWidth = 128;
  config.worldLength = 128;
  config.worldHeight = 64;
  config.workerCount = 0;

  const plugins = options.enableFantasy
    ? createFantasySandboxPlugins()
    : [new StandardMaterialsPlugin()];

  const runtime = createEngineRuntime({
    config,
    renderBackend: new NullRenderBackend(),
    plugins,
  });

  // Query surface elevation & modify unloaded terrain without any rendered chunks
  const surf = runtime.worldQuery.getSurfaceHeight(12, -18);
  const editY = Math.min(config.worldHeight - 2, (surf.surfaceY ?? 20) + 1);
  runtime.setVoxel(12, editY, -18, VoxelId.Brick);
  const readBack = runtime.worldQuery.getVoxel(12, editY, -18);

  // Advance deterministic simulation steps
  runtime.step(options.ticks ?? 20);

  const savedRecord = runtime.saveWorld();
  const snapshot = runtime.getSnapshot();
  runtime.dispose();

  return {
    snapshot,
    surfaceSampleY: surf.surfaceY,
    modifiedStatus: `${readBack.status}:${readBack.voxelId}`,
    savedRecord,
  };
}
