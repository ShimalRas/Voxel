/**
 * Voxel Engine Public SDK (`v0.3.0`)
 *
 * Applications, custom sandboxes, and plugins should import core engine primitives
 * from this entry point rather than reaching into internal subsystem files.
 *
 * Lifecycle rules:
 * - Construct an EngineRuntime with a RenderBackend (ThreeRenderAdapter or NullRenderBackend).
 * - Register all static EnginePlugins before or immediately after createEngineRuntime().
 * - Call step() or advance(dt) explicitly (headless) or inside requestAnimationFrame (browser).
 * - Always call runtime.dispose() when unmounting or tearing down a host application.
 */

export { ENGINE_VERSION, MODULAR_SAVE_FORMAT_VERSION, SAVE_FORMAT_VERSION, createDefaultWorldRules } from '../types/persistence';
export type {
  EnabledPluginMeta,
  ExportedWorldFileV2,
  ExportedWorldFileV3,
  SavedWorldRecordV1,
  SavedWorldRecordV2,
  SavedWorldRecordV3,
  SavedWorldSummary,
  WorldRules,
} from '../types/persistence';
export type { WorldBounds, WorldConfig, WorldGenerationType, WorldPresetId } from '../types/world';
export { VoxelId, type VoxelDefinition } from '../types/voxel';

// Core Runtime, EventBus & System Scheduler
export { EngineRuntime, createEngineRuntime, type EngineRuntimeOptions, type EngineRuntimeSnapshot } from './core/EngineRuntime';
export { EngineEventBus, type CoreEngineEvents, type CoreEventName, type EventHandler } from './core/EventBus';
export {
  SystemScheduler,
  SYSTEM_PHASE_ORDER,
  type ScheduledSystem,
  type SystemMetricsSnapshot,
  type SystemPhase,
  type SystemUpdateContext,
} from './core/SystemScheduler';
export { SimulationClock, type SerializedSimulationClock, type WorldCalendarState, type WorldSeason } from './simulation/SimulationClock';
export { accepted, rejected, type CommandResult, type CommandFailureStatus } from './core/CommandResult';

// Plugin System
export { PluginManager, type EnginePlugin, type EnginePluginContext } from './plugins/PluginManager';

// Authoritative World Data & Query Layer
export {
  WorldDataStore,
  type VoxelQueryResult,
  type VoxelReadStatus,
  type VoxelTransactionResult,
  type VoxelWriteDelta,
  type VoxelWriteOp,
} from './world/WorldDataStore';
export { WorldQueryService, type RegionSummary, type ColumnSurfaces, type SurfaceKind } from './world/WorldQueryService';
export { VoxelEditStore, type SerializedChunkEdits } from './world/VoxelEditStore';
export { validateWorldConfig } from './world/WorldConfigValidator';

// Chunk Streaming & Storage Subsystems
export { Chunk } from './chunks/Chunk';
export { ChunkDataStore } from './chunks/ChunkDataStore';
export { ChunkCache } from './chunks/ChunkCache';
export { ChunkGenerationService } from './chunks/ChunkGenerationService';
export { ChunkMeshService } from './chunks/ChunkMeshService';
export { ChunkStreamingManager, type StreamingPlan } from './chunks/ChunkStreamingManager';
export { ChunkRenderManager, type ChunkRenderTarget } from './chunks/ChunkRenderManager';
export { ChunkManager } from './chunks/ChunkManager';

// Procedural Generation & Coordinates
export { WorldGenerator, type ColumnDiagnosticInfo } from './generation/WorldGenerator';
export { getWorldBounds, isWithinWorldBounds, worldToChunkCoord, worldToLocalCoord, chunkKey } from './coordinates/Coordinates';

// Data-Driven Registries
export { ContentRegistry, EngineRegistries, type NamespacedEntry } from './registries/ContentRegistry';
export { VoxelRegistry, defaultVoxelRegistry } from './voxels/VoxelRegistry';

// Entity Framework & Spatial Indexing
export { EntitySpatialIndex } from './entities/EntitySpatialIndex';
export {
  EntityWorld,
  type BehaviourComponent,
  type ColliderComponent,
  type EntityRecord,
  type HealthComponent,
  type InteractionComponent,
  type InventoryComponent,
  type MovementComponent,
  type NavigationComponent,
  type RenderableComponent,
  type TransformComponent,
  type VelocityComponent,
} from './entities/EntityWorld';

// Physics
export { FluidSimulator, type FluidWorldAccessor, type SerializedFluidState } from './simulation/FluidSimulator';

// Persistence & Serialization
export {
  convertV3ToV2Bridge,
  generateWorldSaveId,
  migrateV2ToV3,
  parseAndValidateModularWorldJson,
  parseAndValidateWorldJson,
  serializeModularWorldExportJson,
  serializeWorldExportJson,
  summarizeSavedWorld,
  validateAndMigrateModularRecord,
  validateAndMigrateWorldRecord,
  validateChunkEdits,
} from './persistence/WorldStorage';

// Rendering & Camera Interfaces (Three.js adapter + NullRenderBackend)
export { NullRenderBackend, ThreeRenderAdapter, type RenderBackend, type RenderStats } from './rendering/RenderBackend';
export { SceneRenderer } from './rendering/SceneRenderer';
export { IsometricCameraController } from './camera/IsometricCameraController';
export { VoxelRaycaster, type RaycastVoxelResult } from './interaction/VoxelRaycaster';

// Experimental / Legacy Reference Facade (Reference App A)
export { VoxelEngine } from './core/VoxelEngine';
