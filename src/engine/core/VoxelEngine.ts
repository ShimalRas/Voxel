import * as THREE from 'three';
import type { CameraMode } from '../../types/camera';
import type {
  BuildingType,
  DiplomaticStatus,
  Faction,
  RaceId,
  Settlement,
} from '../../types/civilization';
import type { BrushRadius, EditTool, EngineDiagnostics, VoxelHitInfo } from '../../types/diagnostics';
import type { EntityKind, EntityStance, WorldEntity } from '../../types/entity';
import type { GodPowerId } from '../../types/magic';
import type { VisualizationMode } from '../../types/visualization';
import {
  createDefaultWorldRules,
  SAVE_FORMAT_VERSION,
  type SavedWorldRecordV2,
  type WorldRules,
} from '../../types/persistence';
import { VoxelId } from '../../types/voxel';
import type { WorldConfig } from '../../types/world';
import { IsometricCameraController } from '../camera/IsometricCameraController';
import { ChunkManager } from '../chunks/ChunkManager';
import { FactionManager } from '../civilization/FactionManager';
import { SettlementManager } from '../civilization/SettlementManager';
import { commandNearbyDragons } from '../entities/behaviors/CitizenBehavior';
import { SpawnManager } from '../entities/SpawnManager';
import type { WorldGenerator } from '../generation/WorldGenerator';
import { applyGodPower } from '../godmode/GodPowers';
import { VoxelRaycaster } from '../interaction/VoxelRaycaster';
import { SpellSystem } from '../magic/SpellSystem';
import { generateWorldSaveId } from '../persistence/WorldStorage';
import { SceneRenderer } from '../rendering/SceneRenderer';
import { SimulationClock } from '../simulation/SimulationClock';
import { WorkerPool } from '../workers/WorkerPool';
import { VoxelEditStore, type SerializedChunkEdits } from '../world/VoxelEditStore';
import { validateWorldConfig } from '../world/WorldConfigValidator';
import { WorldDataStore } from '../world/WorldDataStore';
import { WorldQueryService } from '../world/WorldQueryService';

export interface SelectionMarqueeBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EngineCallbacks {
  onDiagnostics?: (diag: EngineDiagnostics) => void;
  onHoverVoxel?: (hit: VoxelHitInfo | null) => void;
  onSelectVoxel?: (hit: VoxelHitInfo | null) => void;
  onSelectEntity?: (entity: WorldEntity | null) => void;
  onSelectSquad?: (entities: WorldEntity[]) => void;
  onSelectionBox?: (box: SelectionMarqueeBox | null) => void;
  onCivilizationState?: (factions: Faction[], settlements: Settlement[]) => void;
  onWorldModified?: (editCount: number) => void;
  onPickMaterial?: (materialId: number) => void;
  onSelectTool?: (tool: EditTool) => void;
  onStatusMessage?: (msg: string) => void;
}

/**
 * Framework-agnostic facade orchestrating terrain streaming, meshing workers,
 * WebGL rendering, orthographic isometric camera, voxel raycasting, fluid physics,
 * civilizations, dragons, magic spells, commander orders, and God Mode.
 */
export class VoxelEngine {
  private config: WorldConfig;
  private readonly worldData: WorldDataStore;
  private readonly worldQuery: WorldQueryService;
  private get worldGenerator(): WorldGenerator { return this.worldData.getGenerator(); }
  private readonly renderer: SceneRenderer;
  private readonly cameraController: IsometricCameraController;
  private readonly workerPool: WorkerPool;
  private readonly editStore: VoxelEditStore;
  private readonly chunkManager: ChunkManager;
  private readonly spawnManager: SpawnManager;
  private readonly factionManager = new FactionManager();
  private readonly settlementManager = new SettlementManager();
  private readonly spellSystem = new SpellSystem();
  private readonly raycaster = new VoxelRaycaster();
  private readonly threeRaycaster = new THREE.Raycaster();
  readonly simulationClock = new SimulationClock(20);

  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;

  private animationFrameId: number | null = null;
  private isDisposed = false;
  private lastFrameTime = performance.now();
  private startTime = performance.now();
  private fpsAccumTime = 0;
  private fpsFrameCount = 0;
  private currentFps = 60;
  private currentFrameTimeMs = 16.6;
  private lastDiagEmit = 0;

  private worldId: string;
  private createdAt = Date.now();
  private worldRules: WorldRules = createDefaultWorldRules();

  private selectedVoxel: VoxelHitInfo | null = null;
  private hoveredVoxel: VoxelHitInfo | null = null;
  private readonly selectedEntityIds = new Set<string>();
  private primarySelectedEntityId: string | null = null;
  private followingEntityId: string | null = null;

  private editTool: EditTool = 'inspect';
  private brushRadius: BrushRadius = 0;
  private selectedMaterialId: number = VoxelId.Grass;
  private selectedEntityKind: EntityKind = 'deer';
  private selectedGodPower: GodPowerId = 'found_human';
  private showTerritories = false;

  private timeOfDay = 0.38;
  private autoDayNight = false;

  private pointerDownPos: { x: number; y: number; button: number } | null = null;
  private isMarqueeDragging = false;

  constructor(container: HTMLElement, initialConfig: WorldConfig, callbacks: EngineCallbacks = {}) {
    const validation = validateWorldConfig(initialConfig);
    if (!validation.valid) {
      throw new Error(`Invalid WorldConfig: ${validation.errors.join(' ')}`);
    }

    this.container = container;
    this.config = structuredClone(initialConfig);
    this.callbacks = callbacks;
    this.worldId = generateWorldSaveId(this.config.worldName);
    this.editStore = new VoxelEditStore();
    this.worldData = new WorldDataStore(this.config, this.editStore);
    this.worldQuery = new WorldQueryService(this.worldData);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    this.renderer = new SceneRenderer(container, this.config);
    const centerInfo = this.worldGenerator.sampleColumnInfo(0, 0);
    const initialTargetY = Math.max(this.config.seaLevel, centerInfo.surfaceY) * this.config.voxelSize;
    this.cameraController = new IsometricCameraController(width, height, initialTargetY);

    this.workerPool = new WorkerPool(this.config.workerCount);
    this.chunkManager = new ChunkManager(this.config, this.workerPool, this.editStore, {
      onChunkMeshReady: (chunk, meshData) => {
        this.renderer.upsertChunkMesh(chunk.key, meshData);
        this.chunkManager.markChunkRendered(chunk.key);
      },
      onChunkUnloaded: (key) => {
        this.renderer.removeChunkMesh(key);
      },
    }, this.worldData);

    this.spawnManager = new SpawnManager(this.config.seed);
    this.simulationClock.setPaused(false);
    this.simulationClock.subscribe((tick, fixedDt) => {
      this.stepSimulation(tick, fixedDt);
    });

    this.seedInitialEcosystemAndSettlements();
    this.bindEvents();
    this.startLoop();
  }

  private seedInitialEcosystemAndSettlements(): void {
    const spawnRadius = Math.min(88, Math.max(28, this.config.worldWidth * 0.35));
    this.spawnManager.populateBiomeWildlife(
      0,
      0,
      spawnRadius,
      20,
      (wx, wz) => this.worldGenerator.sampleColumnInfo(wx, wz),
      this.config.seaLevel,
      this.chunkManager.getBounds(),
    );

    // Try seeding a starter Human outpost near origin on dry land so civilizations begin alive
    for (let radius = 0; radius <= 40; radius += 8) {
      let founded = false;
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
        const wx = Math.round(Math.cos(angle) * radius);
        const wz = Math.round(Math.sin(angle) * radius);
        const col = this.worldGenerator.sampleColumnInfo(wx, wz);
        if (col.surfaceY > this.config.seaLevel + 1 && col.surfaceY < this.config.worldHeight - 16) {
          const faction = this.factionManager.getOrCreateRaceFaction('human');
          this.settlementManager.foundSettlement(
            faction.id,
            'human',
            wx,
            col.surfaceY + 1,
            wz,
            {
              getVoxel: (x, y, z) => this.worldData.readVoxel(x, y, z).voxelId ?? undefined,
              setVoxelFromSimulation: (x, y, z, id) => this.chunkManager.setVoxelFromSimulation(x, y, z, id),
              sampleSurfaceY: (x, z) => this.worldQuery.getSurfaceHeight(x, z).surfaceY ?? this.config.seaLevel,
              getSeaLevel: () => this.config.seaLevel,
            },
            this.spawnManager,
          );
          founded = true;
          break;
        }
      }
      if (founded) break;
    }
  }

  private stepSimulation(tick: number, fixedDt: number): void {
    this.chunkManager.stepPhysics(tick);

    if (this.autoDayNight) {
      this.timeOfDay = (this.timeOfDay + fixedDt * 0.008) % 1;
      this.renderer.setTimeOfDay(this.timeOfDay);
    }

    const worldAccessor = {
      getVoxel: (wx: number, wy: number, wz: number) => this.worldData.readVoxel(wx, wy, wz).voxelId ?? undefined,
      setVoxelFromSimulation: (wx: number, wy: number, wz: number, id: number) =>
        this.chunkManager.setVoxelFromSimulation(wx, wy, wz, id),
      sampleSurfaceY: (wx: number, wz: number) => this.worldQuery.getSurfaceHeight(wx, wz).surfaceY ?? this.config.seaLevel,
      getSeaLevel: () => this.config.seaLevel,
      getBounds: () => this.chunkManager.getBounds(),
    };

    this.settlementManager.step(fixedDt, worldAccessor, this.factionManager, this.spawnManager);

    this.spawnManager.step(fixedDt, {
      getVoxel: (wx, wy, wz) => this.worldData.readVoxel(wx, wy, wz).voxelId ?? undefined,
      setVoxel: (wx, wy, wz, id) => this.chunkManager.setVoxelFromSimulation(wx, wy, wz, id),
      sampleColumnInfo: (wx, wz) => this.worldGenerator.sampleColumnInfo(wx, wz),
      getBounds: () => this.chunkManager.getBounds(),
      getSeaLevel: () => this.config.seaLevel,
      getTimeOfDay: () => this.timeOfDay,
      factionManager: this.factionManager,
      settlementManager: this.settlementManager,
      spellSystem: this.spellSystem,
      onDamagePopup: (popup) => this.spellSystem.addDamagePopup(popup),
    });

    this.spellSystem.step(
      fixedDt,
      worldAccessor,
      this.spawnManager.registry.getAll(),
      (kind, x, y, z, opts) => this.spawnManager.spawnEntity(kind, x, y, z, undefined, opts),
      this.factionManager,
    );
  }

  private bindEvents(): void {
    const canvas = this.renderer.renderer.domElement;
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private unbindEvents(): void {
    const canvas = this.renderer.renderer.domElement;
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private readonly onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.cameraController.handleWheel(e.deltaY);
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY, button: e.button };
    this.isMarqueeDragging = false;
    this.cameraController.handlePointerDown(e.button, e.shiftKey, e.clientX, e.clientY);
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.renderer.domElement.getBoundingClientRect();

    // Marquee drag box in Commander mode
    if (
      this.pointerDownPos &&
      this.pointerDownPos.button === 0 &&
      !e.shiftKey &&
      this.editTool === 'command'
    ) {
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist > 6) {
        this.isMarqueeDragging = true;
        const x1 = Math.min(this.pointerDownPos.x, e.clientX) - rect.left;
        const y1 = Math.min(this.pointerDownPos.y, e.clientY) - rect.top;
        const x2 = Math.max(this.pointerDownPos.x, e.clientX) - rect.left;
        const y2 = Math.max(this.pointerDownPos.y, e.clientY) - rect.top;
        this.callbacks.onSelectionBox?.({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
        return;
      }
    }

    this.cameraController.handlePointerMove(e.clientX, e.clientY, rect.height);

    if (
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom &&
      e.buttons === 0
    ) {
      this.updateHoverAtClientPos(e.clientX, e.clientY, rect);
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    this.cameraController.handlePointerUp();
    const rect = this.renderer.renderer.domElement.getBoundingClientRect();

    if (this.isMarqueeDragging && this.pointerDownPos) {
      this.isMarqueeDragging = false;
      this.callbacks.onSelectionBox?.(null);
      this.selectEntitiesInScreenRect(this.pointerDownPos.x, this.pointerDownPos.y, e.clientX, e.clientY, rect);
      this.pointerDownPos = null;
      return;
    }

    const isShortClick =
      this.pointerDownPos &&
      Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) < 5;

    const insideCanvas =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;

    if (isShortClick && insideCanvas && this.pointerDownPos) {
      if (this.pointerDownPos.button === 0 && !e.shiftKey) {
        this.handlePrimaryClick(e.clientX, e.clientY, rect, e.altKey);
      } else if (this.pointerDownPos.button === 0 && e.shiftKey && this.editTool === 'command') {
        this.handleCommandToggleSelect(e.clientX, e.clientY, rect);
      } else if (this.pointerDownPos.button === 2 && this.editTool === 'command' && this.selectedEntityIds.size > 0) {
        this.handleCommandRightClick(e.clientX, e.clientY, rect);
      }
    }
    this.pointerDownPos = null;
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') {
      e.preventDefault();
      this.redo();
      return;
    }

    const toolShortcuts: Record<string, EditTool> = {
      Digit1: 'inspect',
      Digit2: 'place',
      Digit3: 'remove',
      Digit4: 'paint',
      Digit5: 'flatten',
      Digit6: 'spawn',
      Digit7: 'command',
      Digit8: 'god',
    };
    const nextTool = toolShortcuts[e.code];
    if (nextTool) {
      this.editTool = nextTool;
      this.callbacks.onSelectTool?.(nextTool);
      return;
    }

    if (e.code === 'KeyF') {
      if (this.primarySelectedEntityId) {
        const ent = this.spawnManager.registry.get(this.primarySelectedEntityId);
        if (ent) {
          this.followingEntityId = ent.id;
          const v = this.config.voxelSize;
          this.cameraController.focusOn(
            ent.x * v,
            ent.y * v,
            ent.z * v,
            Math.max(2.0, this.cameraController.getSnapshot().zoom),
          );
          return;
        }
      }
      const focusTarget = this.selectedVoxel ?? this.hoveredVoxel;
      if (focusTarget) {
        this.followingEntityId = null;
        const v = this.config.voxelSize;
        this.cameraController.focusOn(
          (focusTarget.wx + 0.5) * v,
          (focusTarget.wy + 0.5) * v,
          (focusTarget.wz + 0.5) * v,
          Math.max(1.8, this.cameraController.getSnapshot().zoom),
        );
      }
      return;
    }

    if (
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD' ||
      e.code.startsWith('Arrow')
    ) {
      this.followingEntityId = null;
    }

    this.cameraController.handleKeyDown(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.cameraController.handleKeyUp(e.code);
  };

  private readonly onWindowBlur = (): void => {
    this.pointerDownPos = null;
    this.isMarqueeDragging = false;
    this.callbacks.onSelectionBox?.(null);
    this.cameraController.clearKeys();
    this.cameraController.handlePointerUp();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') {
      this.lastFrameTime = performance.now();
    }
  };

  private selectEntitiesInScreenRect(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    rect: DOMRect,
  ): void {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    const v = this.config.voxelSize;
    const proj = new THREE.Vector3();

    this.selectedEntityIds.clear();
    this.primarySelectedEntityId = null;

    for (const ent of this.spawnManager.registry.getAll()) {
      if (ent.dead) continue;
      proj.set(ent.x * v, (ent.y + 0.6) * v, ent.z * v);
      proj.project(this.cameraController.camera);
      const sx = rect.left + ((proj.x + 1) * 0.5) * rect.width;
      const sy = rect.top + ((-proj.y + 1) * 0.5) * rect.height;

      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
        this.selectedEntityIds.add(ent.id);
        if (!this.primarySelectedEntityId) this.primarySelectedEntityId = ent.id;
      }
    }

    this.emitSelectionCallbacks();
  }

  private handleCommandToggleSelect(clientX: number, clientY: number, rect: DOMRect): void {
    const hitEnt = this.raycastEntity(clientX, clientY, rect);
    if (!hitEnt) return;
    if (this.selectedEntityIds.has(hitEnt.id)) {
      this.selectedEntityIds.delete(hitEnt.id);
      if (this.primarySelectedEntityId === hitEnt.id) {
        this.primarySelectedEntityId = this.selectedEntityIds.values().next().value ?? null;
      }
    } else {
      this.selectedEntityIds.add(hitEnt.id);
      this.primarySelectedEntityId = hitEnt.id;
    }
    this.emitSelectionCallbacks();
  }

  private handleCommandRightClick(clientX: number, clientY: number, rect: DOMRect): void {
    const commandEnv = {
      getVoxel: (wx: number, wy: number, wz: number) => this.chunkManager.getVoxel(wx, wy, wz),
      sampleColumnInfo: (wx: number, wz: number) => this.worldGenerator.sampleColumnInfo(wx, wz),
      getBounds: () => this.chunkManager.getBounds(),
      getSeaLevel: () => this.config.seaLevel,
      getTimeOfDay: () => this.timeOfDay,
      getAllEntities: () => this.spawnManager.registry.getAll(),
      nextRandom: () => this.spawnManager.nextRandom(),
      factionManager: this.factionManager,
      settlementManager: this.settlementManager,
      spellSystem: this.spellSystem,
    };

    const hitEnt = this.raycastEntity(clientX, clientY, rect);
    if (hitEnt && !this.selectedEntityIds.has(hitEnt.id)) {
      let dragonsRallied = 0;
      for (const id of this.selectedEntityIds) {
        const unit = this.spawnManager.registry.get(id);
        if (unit && !unit.dead) {
          unit.order = { type: 'attack', targetId: hitEnt.id };
          if (unit.kind === 'dragonoid') {
            dragonsRallied += commandNearbyDragons(
              unit,
              { type: 'attack', targetId: hitEnt.id },
              commandEnv,
              40,
            );
          }
        }
      }
      this.spellSystem.addWaypoint(hitEnt.x, hitEnt.y + 0.1, hitEnt.z, '#ef4444');
      const dragonSuffix = dragonsRallied > 0 ? ` (+${dragonsRallied} dragon)` : '';
      this.callbacks.onStatusMessage?.(
        `Ordered ${this.selectedEntityIds.size} unit(s)${dragonSuffix} to attack ${hitEnt.name}`,
      );
      return;
    }

    const hit = this.getRaycastHit(clientX, clientY, rect);
    if (!hit) return;

    const harvestable =
      hit.voxelId === VoxelId.Wood ||
      hit.voxelId === VoxelId.PineWood ||
      hit.voxelId === VoxelId.BirchWood ||
      hit.voxelId === VoxelId.Stone ||
      hit.voxelId === VoxelId.CoalOre ||
      hit.voxelId === VoxelId.IronOre ||
      hit.voxelId === VoxelId.GlowCrystal;

    let assignedCount = 0;
    let dragonsRallied = 0;
    const units = Array.from(this.selectedEntityIds)
      .map((id) => this.spawnManager.registry.get(id))
      .filter((u): u is WorldEntity => Boolean(u && !u.dead));

    for (let i = 0; i < units.length; i++) {
      const unit = units[i];
      if (harvestable && unit.role === 'worker') {
        unit.order = { type: 'gather', x: hit.wx, y: hit.wy, z: hit.wz };
      } else {
        // Fan out formation offsets around clicked target
        const angle = units.length > 1 ? (i / units.length) * Math.PI * 2 : 0;
        const spread = units.length > 1 ? 1.4 : 0;
        const moveOrder = {
          type: 'move' as const,
          x: hit.placeWx + 0.5 + Math.cos(angle) * spread,
          y: hit.placeWy,
          z: hit.placeWz + 0.5 + Math.sin(angle) * spread,
        };
        unit.order = moveOrder;
        if (unit.kind === 'dragonoid') {
          dragonsRallied += commandNearbyDragons(unit, moveOrder, commandEnv, 36);
        }
      }
      assignedCount++;
    }

    this.spellSystem.addWaypoint(
      hit.placeWx + 0.5,
      hit.placeWy,
      hit.placeWz + 0.5,
      harvestable ? '#f59e0b' : '#38bdf8',
    );
    const dragonSuffix = dragonsRallied > 0 ? ` (+${dragonsRallied} dragon)` : '';
    this.callbacks.onStatusMessage?.(
      harvestable
        ? `Ordered ${assignedCount} unit(s) to gather/move`
        : `Ordered ${assignedCount} unit(s)${dragonSuffix} to move to (${hit.placeWx}, ${hit.placeWz})`,
    );
  }

  private emitSelectionCallbacks(): void {
    const squad: WorldEntity[] = [];
    for (const id of [...this.selectedEntityIds]) {
      const ent = this.spawnManager.registry.get(id);
      if (ent && !ent.dead) {
        squad.push({ ...ent, stats: { ...ent.stats } });
      } else {
        this.selectedEntityIds.delete(id);
      }
    }
    if (this.primarySelectedEntityId && !this.selectedEntityIds.has(this.primarySelectedEntityId)) {
      this.primarySelectedEntityId = squad[0]?.id ?? null;
    }
    this.callbacks.onSelectSquad?.(squad);
    const primary = this.primarySelectedEntityId
      ? this.spawnManager.registry.get(this.primarySelectedEntityId)
      : squad[0] ?? null;
    this.callbacks.onSelectEntity?.(primary ? { ...primary, stats: { ...primary.stats } } : null);
  }

  private raycastEntity(clientX: number, clientY: number, rect: DOMRect): WorldEntity | null {
    const ndcX = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.threeRaycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.cameraController.camera);
    const ray = this.threeRaycaster.ray;
    const v = this.config.voxelSize;

    let closest: WorldEntity | null = null;
    let bestRayDist = Infinity;
    const pt = new THREE.Vector3();

    for (const ent of this.spawnManager.registry.getAll()) {
      const hitRadiusSq = (ent.role === 'dragon' ? 3.2 : 1.35) * v * v;
      pt.set(ent.x * v, (ent.y + 0.5) * v, ent.z * v);
      const distToRaySq = ray.distanceSqToPoint(pt);
      if (distToRaySq <= hitRadiusSq) {
        const along = pt.clone().sub(ray.origin).dot(ray.direction);
        if (along < bestRayDist) {
          bestRayDist = along;
          closest = ent;
        }
      }
    }

    return closest;
  }

  private getRaycastHit(clientX: number, clientY: number, rect: DOMRect): VoxelHitInfo | null {
    const ndcX = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    const includeLiquids = this.editTool === 'inspect' || this.editTool === 'god';
    const raw = this.raycaster.raycast(
      ndcX,
      ndcY,
      this.cameraController.camera,
      this.chunkManager,
      includeLiquids,
    );
    if (!raw) return null;

    const col = this.worldGenerator.sampleColumnInfo(raw.wx, raw.wz);
    return {
      ...raw,
      biome: col.biome,
      surfaceElevation: col.surfaceY,
      temperature: col.temperature,
      humidity: col.humidity,
    };
  }

  private updateHoverAtClientPos(clientX: number, clientY: number, rect: DOMRect): void {
    const hit = this.getRaycastHit(clientX, clientY, rect);
    this.hoveredVoxel = hit;
    this.callbacks.onHoverVoxel?.(hit);

    if (hit) {
      if (this.editTool === 'place' || this.editTool === 'spawn') {
        this.renderer.setSelectedVoxelHighlight(
          hit.placeWx,
          hit.placeWy,
          hit.placeWz,
          this.config.voxelSize,
        );
      } else {
        this.renderer.setSelectedVoxelHighlight(hit.wx, hit.wy, hit.wz, this.config.voxelSize);
      }
    } else if (this.selectedVoxel) {
      this.renderer.setSelectedVoxelHighlight(
        this.selectedVoxel.wx,
        this.selectedVoxel.wy,
        this.selectedVoxel.wz,
        this.config.voxelSize,
      );
    } else {
      this.renderer.setSelectedVoxelHighlight(null, null, null, this.config.voxelSize);
    }
  }

  private handlePrimaryClick(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    altKey: boolean,
  ): void {
    if ((this.editTool === 'inspect' || this.editTool === 'command') && !altKey) {
      const hitEnt = this.raycastEntity(clientX, clientY, rect);
      if (hitEnt) {
        this.selectedEntityIds.clear();
        this.selectedEntityIds.add(hitEnt.id);
        this.primarySelectedEntityId = hitEnt.id;
        this.emitSelectionCallbacks();
        return;
      }
    }

    const hit = this.getRaycastHit(clientX, clientY, rect);
    if (!hit) {
      this.selectedVoxel = null;
      this.selectedEntityIds.clear();
      this.primarySelectedEntityId = null;
      this.followingEntityId = null;
      this.callbacks.onSelectVoxel?.(null);
      this.emitSelectionCallbacks();
      this.renderer.setSelectedVoxelHighlight(null, null, null, this.config.voxelSize);
      return;
    }

    if (altKey) {
      if (hit.voxelId !== VoxelId.Air && hit.voxelId !== VoxelId.Bedrock) {
        this.selectedMaterialId = hit.voxelId;
        this.callbacks.onPickMaterial?.(hit.voxelId);
      }
      this.selectedVoxel = hit;
      this.callbacks.onSelectVoxel?.(hit);
      this.renderer.setSelectedVoxelHighlight(hit.wx, hit.wy, hit.wz, this.config.voxelSize);
      return;
    }

    if (this.editTool === 'god') {
      const msg = applyGodPower(this.selectedGodPower, hit.wx, hit.wy, hit.wz, {
        getVoxel: (x, y, z) => this.chunkManager.getVoxel(x, y, z),
        setVoxelFromSimulation: (x, y, z, id) => this.chunkManager.setVoxelFromSimulation(x, y, z, id),
        sampleSurfaceY: (x, z) => this.worldGenerator.sampleColumnInfo(x, z).surfaceY,
        getSeaLevel: () => this.config.seaLevel,
        getBounds: () => this.chunkManager.getBounds(),
        factionManager: this.factionManager,
        settlementManager: this.settlementManager,
        spawnManager: this.spawnManager,
        spellSystem: this.spellSystem,
      });
      this.callbacks.onStatusMessage?.(msg);
      this.callbacks.onWorldModified?.(this.editStore.getEditCount());
      return;
    }

    if (this.editTool === 'remove') {
      const changed = this.chunkManager.applyBrush(
        hit.wx,
        hit.wy,
        hit.wz,
        this.brushRadius,
        VoxelId.Air,
        true,
      );
      if (changed > 0) this.callbacks.onWorldModified?.(this.editStore.getEditCount());
    } else if (this.editTool === 'place') {
      const changed = this.chunkManager.applyBrush(
        hit.placeWx,
        hit.placeWy,
        hit.placeWz,
        this.brushRadius,
        this.selectedMaterialId,
        true,
      );
      if (changed > 0) this.callbacks.onWorldModified?.(this.editStore.getEditCount());
    } else if (this.editTool === 'paint') {
      const changed = this.chunkManager.applyPaint(
        hit.wx,
        hit.wy,
        hit.wz,
        this.brushRadius,
        this.selectedMaterialId,
      );
      if (changed > 0) this.callbacks.onWorldModified?.(this.editStore.getEditCount());
    } else if (this.editTool === 'flatten') {
      const fillId = hit.voxelId === VoxelId.Sand ? VoxelId.Sand : VoxelId.Dirt;
      const changed = this.chunkManager.applyFlatten(
        hit.wx,
        hit.wy,
        hit.wz,
        this.brushRadius,
        fillId,
      );
      if (changed > 0) this.callbacks.onWorldModified?.(this.editStore.getEditCount());
    } else if (this.editTool === 'spawn') {
      const isDragon =
        this.selectedEntityKind === 'fire_dragon' ||
        this.selectedEntityKind === 'frost_dragon' ||
        this.selectedEntityKind === 'crystal_dragon';
      const spawnY =
        this.selectedEntityKind === 'bird' || isDragon
          ? hit.placeWy + 10
          : this.selectedEntityKind === 'wisp'
            ? hit.placeWy + 1.5
            : hit.placeWy;

      let factionId: string | null = null;
      if (
        this.selectedEntityKind === 'human' ||
        this.selectedEntityKind === 'elf' ||
        this.selectedEntityKind === 'orc' ||
        this.selectedEntityKind === 'dwarf' ||
        this.selectedEntityKind === 'dragonoid'
      ) {
        factionId = this.factionManager.getOrCreateRaceFaction(this.selectedEntityKind).id;
      }

      const spawned = this.spawnManager.spawnEntity(
        this.selectedEntityKind,
        hit.placeWx + 0.5,
        spawnY,
        hit.placeWz + 0.5,
        undefined,
        { factionId },
      );
      if (spawned) {
        this.selectedEntityIds.clear();
        this.selectedEntityIds.add(spawned.id);
        this.primarySelectedEntityId = spawned.id;
        this.emitSelectionCallbacks();
      }
      return;
    }

    this.selectedEntityIds.clear();
    this.primarySelectedEntityId = null;
    this.followingEntityId = null;
    this.emitSelectionCallbacks();
    this.selectedVoxel = hit;
    this.callbacks.onSelectVoxel?.(hit);
    this.renderer.setSelectedVoxelHighlight(hit.wx, hit.wy, hit.wz, this.config.voxelSize);
  }

  // Commander & God Mode API methods
  setSelectedSquadStance(stance: EntityStance): void {
    for (const id of this.selectedEntityIds) {
      const u = this.spawnManager.registry.get(id);
      if (u && !u.dead) u.stance = stance;
    }
    this.emitSelectionCallbacks();
  }

  orderSelectedBuild(buildingType: BuildingType): void {
    const target = this.selectedVoxel ?? this.hoveredVoxel;
    if (!target) {
      this.callbacks.onStatusMessage?.('Click or hover a terrain spot first to place a building site.');
      return;
    }

    const worldAccessor = {
      getVoxel: (x: number, y: number, z: number) => this.chunkManager.getVoxel(x, y, z),
      setVoxelFromSimulation: (x: number, y: number, z: number, id: number) =>
        this.chunkManager.setVoxelFromSimulation(x, y, z, id),
      sampleSurfaceY: (x: number, z: number) => this.worldGenerator.sampleColumnInfo(x, z).surfaceY,
      getSeaLevel: () => this.config.seaLevel,
      getBounds: () => this.chunkManager.getBounds(),
    };

    let ordered = 0;
    let lastReason: string | undefined;
    for (const id of this.selectedEntityIds) {
      const u = this.spawnManager.registry.get(id);
      if (u && !u.dead && u.settlementId) {
        const res = this.settlementManager.queueValidatedBuilding(
          u.settlementId,
          buildingType,
          target.wx,
          target.wy,
          target.wz,
          worldAccessor,
          this.factionManager,
        );
        if (res.job) {
          u.role = 'worker';
          u.order = { type: 'build', settlementId: u.settlementId, jobId: res.job.id };
          ordered++;
          break;
        } else {
          lastReason = res.reason;
        }
      }
    }

    if (ordered === 0 && this.settlementManager.getCount() > 0 && !lastReason) {
      const firstSettlement = this.settlementManager.getAll()[0];
      const res = this.settlementManager.queueValidatedBuilding(
        firstSettlement.id,
        buildingType,
        target.wx,
        target.wy,
        target.wz,
        worldAccessor,
        this.factionManager,
      );
      if (res.job) {
        this.callbacks.onStatusMessage?.(`Queued ${buildingType} at (${target.wx}, ${target.wz})`);
      } else {
        this.callbacks.onStatusMessage?.(`Cannot build ${buildingType}: ${res.reason ?? 'invalid site'}`);
      }
    } else if (ordered > 0) {
      this.callbacks.onStatusMessage?.(`Dispatched worker to build ${buildingType}`);
    } else if (lastReason) {
      this.callbacks.onStatusMessage?.(`Cannot build ${buildingType}: ${lastReason}`);
    }
  }

  foundCivilizationNearCamera(race: RaceId): void {
    const snap = this.cameraController.getSnapshot();
    const wx = Math.round(snap.targetX / this.config.voxelSize);
    const wz = Math.round(snap.targetZ / this.config.voxelSize);
    const col = this.worldGenerator.sampleColumnInfo(wx, wz);
    const msg = applyGodPower(`found_${race}` as GodPowerId, wx, col.surfaceY, wz, {
      getVoxel: (x, y, z) => this.chunkManager.getVoxel(x, y, z),
      setVoxelFromSimulation: (x, y, z, id) => this.chunkManager.setVoxelFromSimulation(x, y, z, id),
      sampleSurfaceY: (x, z) => this.worldGenerator.sampleColumnInfo(x, z).surfaceY,
      getSeaLevel: () => this.config.seaLevel,
      getBounds: () => this.chunkManager.getBounds(),
      factionManager: this.factionManager,
      settlementManager: this.settlementManager,
      spawnManager: this.spawnManager,
      spellSystem: this.spellSystem,
    });
    this.callbacks.onStatusMessage?.(msg);
  }

  setFactionRelation(factionA: string, factionB: string, status: DiplomaticStatus): void {
    this.factionManager.setRelation(factionA, factionB, status);
    this.callbacks.onCivilizationState?.(
      this.factionManager.getAll(),
      this.settlementManager.getAll(),
    );
  }

  setSimSpeed(speed: number): void {
    this.simulationClock.setSpeedMultiplier(speed);
  }

  stepSimulationOnce(): void {
    this.simulationClock.stepOnce();
  }

  getWorldId(): string {
    return this.worldId;
  }

  setWorldId(id: string): void {
    this.worldId = id;
  }

  getTimeOfDay(): number {
    return this.timeOfDay;
  }

  setSelectedGodPower(power: GodPowerId): void {
    this.selectedGodPower = power;
  }

  populateWildlife(count = 16): number {
    const camSnap = this.cameraController.getSnapshot();
    const targetWx = camSnap.targetX / this.config.voxelSize;
    const targetWz = camSnap.targetZ / this.config.voxelSize;
    return this.spawnManager.populateBiomeWildlife(
      targetWx,
      targetWz,
      56,
      count,
      (wx, wz) => this.worldGenerator.sampleColumnInfo(wx, wz),
      this.config.seaLevel,
      this.chunkManager.getBounds(),
    );
  }

  clearAllEntities(): void {
    this.spawnManager.registry.clear();
    this.selectedEntityIds.clear();
    this.primarySelectedEntityId = null;
    this.followingEntityId = null;
    this.emitSelectionCallbacks();
  }

  despawnEntity(id: string): void {
    this.spawnManager.registry.unregister(id);
    this.selectedEntityIds.delete(id);
    if (this.primarySelectedEntityId === id) {
      this.primarySelectedEntityId = this.selectedEntityIds.values().next().value ?? null;
      this.followingEntityId = null;
    }
    this.emitSelectionCallbacks();
  }

  followEntity(id: string | null): void {
    this.followingEntityId = id;
  }

  renameEntity(id: string, name: string): void {
    const ent = this.spawnManager.registry.get(id);
    const trimmed = name.trim();
    if (!ent || !trimmed) return;
    ent.name = trimmed;
    this.emitSelectionCallbacks();
  }

  getEntities(): WorldEntity[] {
    return this.spawnManager.registry.getAll();
  }

  setTimeOfDay(t: number): void {
    this.timeOfDay = ((t % 1) + 1) % 1;
    this.renderer.setTimeOfDay(this.timeOfDay);
  }

  setAutoDayNight(enabled: boolean): void {
    this.autoDayNight = enabled;
  }

  captureScreenshotDataUrl(): string {
    return this.renderer.captureScreenshotDataUrl(this.cameraController.camera);
  }

  undo(): boolean {
    const ok = this.chunkManager.undo();
    if (ok) this.callbacks.onWorldModified?.(this.editStore.getEditCount());
    return ok;
  }

  redo(): boolean {
    const ok = this.chunkManager.redo();
    if (ok) this.callbacks.onWorldModified?.(this.editStore.getEditCount());
    return ok;
  }

  focusWorldPosition(wx: number, wz: number): void {
    this.followingEntityId = null;
    const col = this.worldGenerator.sampleColumnInfo(Math.round(wx), Math.round(wz));
    const y = Math.max(this.config.seaLevel, col.surfaceY) * this.config.voxelSize;
    this.cameraController.focusOn(wx * this.config.voxelSize, y, wz * this.config.voxelSize);
  }

  applyWorldConfig(newConfig: WorldConfig, edits?: SerializedChunkEdits[]): void {
    const validation = validateWorldConfig(newConfig);
    if (!validation.valid) {
      throw new Error(`Invalid WorldConfig: ${validation.errors.join(' ')}`);
    }

    this.config = structuredClone(newConfig);
    this.worldId = generateWorldSaveId(this.config.worldName);
    this.createdAt = Date.now();
    this.renderer.clearAllChunks();
    this.renderer.entityRenderer.clear();
    this.renderer.effectsRenderer.clear();
    this.renderer.applyConfigSettings(this.config);

    if (edits) {
      this.editStore.deserialize(edits);
      this.chunkManager.resetWorld(this.config, false);
    } else {
      this.chunkManager.resetWorld(this.config, true);
    }

    this.simulationClock.reset();
    this.factionManager.clear();
    this.settlementManager.clear();
    this.spellSystem.clear();
    this.spawnManager.reset(this.config.seed);
    this.seedInitialEcosystemAndSettlements();

    const centerInfo = this.worldGenerator.sampleColumnInfo(0, 0);
    const targetY = Math.max(this.config.seaLevel, centerInfo.surfaceY) * this.config.voxelSize;
    this.cameraController.setDefaultTargetY(targetY);
    this.cameraController.reset();

    this.selectedVoxel = null;
    this.hoveredVoxel = null;
    this.selectedEntityIds.clear();
    this.primarySelectedEntityId = null;
    this.followingEntityId = null;
    this.callbacks.onSelectVoxel?.(null);
    this.callbacks.onHoverVoxel?.(null);
    this.emitSelectionCallbacks();
    this.callbacks.onCivilizationState?.(
      this.factionManager.getAll(),
      this.settlementManager.getAll(),
    );
    this.callbacks.onWorldModified?.(this.editStore.getEditCount());
    this.renderer.setSelectedVoxelHighlight(null, null, null, this.config.voxelSize);
  }

  exportWorldRecord(override?: { id?: string; name?: string }): SavedWorldRecordV2 {
    const now = Date.now();
    const id = override?.id || this.worldId;
    const name = override?.name || this.config.worldName;
    this.worldId = id;

    return {
      formatVersion: SAVE_FORMAT_VERSION,
      id,
      name,
      seed: this.config.seed,
      createdAt: this.createdAt,
      updatedAt: now,
      config: structuredClone(this.config),
      edits: this.editStore.serialize(),
      simulation: {
        clock: this.simulationClock.serialize(),
        timeOfDay: this.timeOfDay,
        autoDayNight: this.autoDayNight,
        worldRules: { ...this.worldRules },
        factions: this.factionManager.serialize(),
        settlements: this.settlementManager.serialize(),
        entities: this.spawnManager.serialize(),
        fluids: this.chunkManager.fluidSimulator.serialize(),
        magic: this.spellSystem.serialize(),
      },
    };
  }

  loadWorldRecord(record: SavedWorldRecordV2): void {
    const validation = validateWorldConfig(record.config);
    if (!validation.valid) {
      throw new Error(`Invalid WorldConfig: ${validation.errors.join(' ')}`);
    }

    this.config = structuredClone(record.config);
    this.worldId = record.id;
    this.createdAt = record.createdAt;
    this.renderer.clearAllChunks();
    this.renderer.entityRenderer.clear();
    this.renderer.effectsRenderer.clear();
    this.renderer.applyConfigSettings(this.config);

    this.editStore.deserialize(record.edits);
    this.chunkManager.resetWorld(this.config, false);

    if (record.simulation) {
      const sim = record.simulation;
      this.simulationClock.restore(sim.clock);
      this.timeOfDay = sim.timeOfDay;
      this.autoDayNight = sim.autoDayNight;
      this.worldRules = { ...createDefaultWorldRules(), ...sim.worldRules };
      this.renderer.setTimeOfDay(this.timeOfDay);

      this.factionManager.deserialize(sim.factions);
      this.settlementManager.deserialize(sim.settlements);
      this.spawnManager.deserialize(sim.entities);
      this.chunkManager.fluidSimulator.deserialize(sim.fluids);
      this.spellSystem.deserialize(sim.magic);
    } else {
      // Migrated v1 terrain-only save: initialize a clean starting simulation without duplicating
      this.simulationClock.reset();
      this.factionManager.clear();
      this.settlementManager.clear();
      this.spellSystem.clear();
      this.spawnManager.reset(this.config.seed);
      this.seedInitialEcosystemAndSettlements();
    }

    const centerInfo = this.worldGenerator.sampleColumnInfo(0, 0);
    const targetY = Math.max(this.config.seaLevel, centerInfo.surfaceY) * this.config.voxelSize;
    this.cameraController.setDefaultTargetY(targetY);
    this.cameraController.reset();

    this.selectedVoxel = null;
    this.hoveredVoxel = null;
    this.selectedEntityIds.clear();
    this.primarySelectedEntityId = null;
    this.followingEntityId = null;
    this.callbacks.onSelectVoxel?.(null);
    this.callbacks.onHoverVoxel?.(null);
    this.emitSelectionCallbacks();
    this.callbacks.onCivilizationState?.(
      this.factionManager.getAll(),
      this.settlementManager.getAll(),
    );
    this.callbacks.onWorldModified?.(this.editStore.getEditCount());
    this.renderer.setSelectedVoxelHighlight(null, null, null, this.config.voxelSize);
  }

  setCameraMode(mode: CameraMode): void {
    this.cameraController.setMode(mode);
  }

  resetCamera(): void {
    this.followingEntityId = null;
    this.cameraController.reset();
  }

  rotateCamera90(dir: 1 | -1): void {
    this.cameraController.rotate90(dir);
  }

  setVisualizationMode(mode: VisualizationMode): void {
    this.showTerritories = mode === 'civilization-territories';
    this.renderer.setVisualizationMode(mode);
    this.chunkManager.setVisualizationMode(mode);
  }

  setGridVisible(visible: boolean): void {
    this.renderer.setGridVisible(visible);
  }

  setEditTool(tool: EditTool): void {
    this.editTool = tool;
  }

  setBrushRadius(radius: BrushRadius): void {
    this.brushRadius = radius;
  }

  setSelectedMaterial(materialId: number): void {
    this.selectedMaterialId = materialId;
  }

  setSelectedEntityKind(kind: EntityKind): void {
    this.selectedEntityKind = kind;
  }

  exportEdits(): SerializedChunkEdits[] {
    return this.editStore.serialize();
  }

  resize(): void {
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    this.cameraController.resize(width, height);
    this.renderer.resize(width, height);
  }

  private startLoop(): void {
    if (this.animationFrameId !== null || this.isDisposed) return;

    const step = (now: number) => {
      if (this.isDisposed) return;
      this.animationFrameId = requestAnimationFrame(step);
      const dtMs = now - this.lastFrameTime;
      this.lastFrameTime = now;
      const dtSec = dtMs / 1000;

      this.currentFrameTimeMs = this.currentFrameTimeMs * 0.85 + dtMs * 0.15;
      this.fpsAccumTime += dtSec;
      this.fpsFrameCount++;
      if (this.fpsAccumTime >= 0.35) {
        this.currentFps = Math.round(this.fpsFrameCount / this.fpsAccumTime);
        this.fpsAccumTime = 0;
        this.fpsFrameCount = 0;
      }

      this.simulationClock.advance(dtSec);

      if (this.followingEntityId) {
        const targetEnt = this.spawnManager.registry.get(this.followingEntityId);
        if (targetEnt) {
          const v = this.config.voxelSize;
          this.cameraController.focusOn(targetEnt.x * v, targetEnt.y * v, targetEnt.z * v);
        } else {
          this.followingEntityId = null;
        }
      }

      this.cameraController.update(dtSec);

      const camSnap = this.cameraController.getSnapshot();
      const targetWx = camSnap.targetX / this.config.voxelSize;
      const targetWz = camSnap.targetZ / this.config.voxelSize;

      this.chunkManager.update(targetWx, targetWz);

      this.renderer.updateWaterTime((now - this.startTime) / 1000);
      this.renderer.entityRenderer.sync(
        this.spawnManager.registry.getAll(),
        this.config.voxelSize,
        this.selectedEntityIds,
        this.cameraController.camera,
      );
      this.renderer.effectsRenderer.sync(
        this.spellSystem.projectiles,
        this.spellSystem.bursts,
        this.spellSystem.lightningBolts,
        this.spellSystem.waypoints,
        this.settlementManager.getAll(),
        this.factionManager,
        this.showTerritories,
        this.config.voxelSize,
        this.spellSystem.damagePopups,
      );

      this.renderer.setSunTarget(camSnap.targetX, camSnap.targetY, camSnap.targetZ, camSnap.zoom);
      this.renderer.render(this.cameraController.camera);

      if (now - this.lastDiagEmit >= 120) {
        this.lastDiagEmit = now;
        const stats = this.renderer.getRenderStats();
        const visibleChunks = this.renderer.getVisibleChunkCount(this.cameraController.camera);
        let azimuthDeg = (camSnap.azimuthRad * 180) / Math.PI;
        azimuthDeg = ((azimuthDeg % 360) + 360) % 360;

        if (this.selectedEntityIds.size > 0) {
          this.emitSelectionCallbacks();
        }

        this.callbacks.onCivilizationState?.(
          this.factionManager.getAll(),
          this.settlementManager.getAll(),
        );

        this.callbacks.onDiagnostics?.({
          fps: this.currentFps,
          frameTimeMs: Number(this.currentFrameTimeMs.toFixed(1)),
          activeChunks: this.chunkManager.getLoadedChunkCount(),
          visibleChunks,
          pendingJobs: this.chunkManager.getPendingJobCount(),
          renderedTriangles: stats.triangles,
          drawCalls: stats.drawCalls,
          cameraTarget: {
            x: Number(targetWx.toFixed(1)),
            y: Number((camSnap.targetY / this.config.voxelSize).toFixed(1)),
            z: Number(targetWz.toFixed(1)),
          },
          cameraZoom: Number(camSnap.zoom.toFixed(2)),
          cameraAzimuthDeg: Math.round(azimuthDeg),
          generationProgress: this.chunkManager.getGenerationProgress(),
          editedVoxelCount: this.editStore.getEditCount(),
          activeFluidCells: this.chunkManager.fluidSimulator.getActiveCount(),
          entityCount: this.spawnManager.registry.getCount(),
          factionCount: this.factionManager.getCount(),
          settlementCount: this.settlementManager.getCount(),
          selectedUnitCount: this.selectedEntityIds.size,
          simSpeed: this.simulationClock.getSpeedMultiplier(),
          timeOfDay: Number(this.timeOfDay.toFixed(3)),
          canUndo: this.chunkManager.canUndo(),
          canRedo: this.chunkManager.canRedo(),
          worldTimeTicks: this.simulationClock.getTickCount(),
          worldCalendarLabel: this.simulationClock.formatCalendarLabel(),
          simTickDurationMs: Number(this.simulationClock.getLastTickDurationMs().toFixed(2)),
          droppedSimTimeMs: Math.round(this.simulationClock.getDroppedTimeSeconds() * 1000),
        });
      }
    };

    this.animationFrameId = requestAnimationFrame(step);
  }

  dispose(): void {
    this.isDisposed = true;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.unbindEvents();
    this.workerPool.dispose();
    this.renderer.dispose();
  }
}
