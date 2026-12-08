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
import type { SavedWorldRecordV2, SavedWorldRecordV3 } from '../../types/persistence';
import { VoxelId } from '../../types/voxel';
import type { WorldConfig } from '../../types/world';
import { IsometricCameraController } from '../../engine/camera/IsometricCameraController';

import { VoxelRaycaster } from '../../engine/interaction/VoxelRaycaster';
import { SceneRenderer } from '../../engine/rendering/SceneRenderer';
import { ThreeRenderAdapter } from '../../engine/rendering/ThreeRenderAdapter';
import type { EngineRuntime } from '../../engine/core/EngineRuntime';
import { createFantasyApplication, type FantasyApplicationServices } from './FantasyApplication';

import type { SerializedChunkEdits } from '../../engine/world/VoxelEditStore';
import { validateWorldConfig } from '../../engine/world/WorldConfigValidator';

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
 * Fantasy presentation facade: camera, input, selection, callbacks and visual synchronization.
 * EngineRuntime and plugin services own all authoritative state and simulation execution.
 */
export class VoxelEngine {
  readonly runtime: EngineRuntime;
  private readonly services: FantasyApplicationServices;
  private get config(): WorldConfig { return this.runtime.getConfig(); }
  private get worldGenerator() { return this.runtime.worldData.getGenerator(); }
  private get chunkManager() { return this.runtime.chunkManager; }
  private get editStore() { return this.runtime.editStore; }
  private get timeOfDay() { return this.runtime.getTimeOfDay(); }
  private readonly renderer: SceneRenderer;
  private readonly cameraController: IsometricCameraController;
  private readonly raycaster = new VoxelRaycaster();
  private readonly threeRaycaster = new THREE.Raycaster();
  get simulationClock() { return this.runtime.clock; }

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


  private pointerDownPos: { x: number; y: number; button: number } | null = null;
  private isMarqueeDragging = false;

  constructor(container: HTMLElement, initialConfig: WorldConfig, callbacks: EngineCallbacks = {}) {
    const validation = validateWorldConfig(initialConfig);
    if (!validation.valid) throw new Error('Invalid WorldConfig: ' + validation.errors.join(' '));
    this.container = container;
    this.callbacks = callbacks;
    this.renderer = new SceneRenderer(container, initialConfig);
    const application = createFantasyApplication({ config: initialConfig,
      renderBackend: new ThreeRenderAdapter(this.renderer) });
    this.runtime = application.runtime;
    this.services = application.services;
    const info = this.worldGenerator.sampleColumnInfo(0, 0);
    const targetY = Math.max(this.config.seaLevel, info.surfaceY) * this.config.voxelSize;
    this.cameraController = new IsometricCameraController(container.clientWidth || 800, container.clientHeight || 600, targetY);
    this.bindEvents();
    this.startLoop();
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
        const ent = this.services.entities.get(this.primarySelectedEntityId);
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

    for (const ent of this.services.entities.list()) {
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
    if (this.selectedEntityIds.size === 0) return;
    const entity = this.raycastEntity(clientX, clientY, rect);
    if (entity && !this.selectedEntityIds.has(entity.id)) {
      const result = this.services.commands.execute({ type: 'attack', entityIds: [...this.selectedEntityIds], targetId: entity.id });
      this.callbacks.onStatusMessage?.(result.message);
      return;
    }
    const hit = this.getRaycastHit(clientX, clientY, rect);
    if (!hit) return;
    const result = this.services.commands.terrain([...this.selectedEntityIds], {
      voxelId: hit.voxelId, voxel: { x: hit.wx, y: hit.wy, z: hit.wz },
      placement: { x: hit.placeWx, y: hit.placeWy, z: hit.placeWz },
    });
    this.callbacks.onStatusMessage?.(result.message);
  }

  private emitSelectionCallbacks(): void {
    const squad: WorldEntity[] = [];
    for (const id of [...this.selectedEntityIds]) {
      const ent = this.services.entities.get(id);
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
      ? this.services.entities.get(this.primarySelectedEntityId)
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

    for (const ent of this.services.entities.list()) {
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
      const result = this.services.abilities.invokePower(this.selectedGodPower, { x: hit.wx, y: hit.wy, z: hit.wz });
      this.callbacks.onStatusMessage?.(result.message);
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
      const result = this.services.entities.spawnAtPlacement(this.selectedEntityKind,
        { x: hit.placeWx, y: hit.placeWy, z: hit.placeWz });
      if (result.status === 'accepted') {
        this.selectedEntityIds.clear();
        this.selectedEntityIds.add(result.value.id);
        this.primarySelectedEntityId = result.value.id;
        this.emitSelectionCallbacks();
      } else this.callbacks.onStatusMessage?.(result.message);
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
    const result = this.services.commands.execute({ type: 'stance', entityIds: [...this.selectedEntityIds], stance });
    if (result.status !== 'accepted') this.callbacks.onStatusMessage?.(result.message);
    this.emitSelectionCallbacks();
  }

  orderSelectedBuild(buildingType: BuildingType): void {
    const target = this.selectedVoxel ?? this.hoveredVoxel;
    if (!target) {
      this.callbacks.onStatusMessage?.('Click or hover a terrain spot first to place a building site.');
      return;
    }
    const result = this.services.commands.execute({ type: 'build', entityIds: [...this.selectedEntityIds],
      buildingType, target: { x: target.wx, y: target.wy, z: target.wz } });
    this.callbacks.onStatusMessage?.(result.message);
    this.emitSelectionCallbacks();
  }

  foundCivilizationNearCamera(race: RaceId): void {
    const camera = this.cameraController.getSnapshot();
    const x = Math.round(camera.targetX / this.config.voxelSize);
    const z = Math.round(camera.targetZ / this.config.voxelSize);
    const y = this.worldGenerator.sampleColumnInfo(x, z).surfaceY;
    this.callbacks.onStatusMessage?.(this.services.settlements.found(race, { x, y, z }).message);
  }

  setFactionRelation(a: string, b: string, status: DiplomaticStatus): void {
    const result = this.services.factions.setRelation(a, b, status);
    if (result.status !== 'accepted') this.callbacks.onStatusMessage?.(result.message);
    this.callbacks.onCivilizationState?.(this.services.factions.list(), this.services.settlements.list());
  }

  setSimSpeed(speed: number): void {
    this.services.simulation.setSpeed(speed);
  }

  stepSimulationOnce(): void {
    this.services.simulation.step();
  }

  setSimulationPaused(paused: boolean): void {
    if (paused) this.services.simulation.pause();
    else this.services.simulation.resume();
  }

  getWorldId(): string {
    return this.runtime.getWorldId();
  }

  setWorldId(id: string): void {
    this.runtime.setWorldId(id);
  }

  getTimeOfDay(): number {
    return this.timeOfDay;
  }

  setSelectedGodPower(power: GodPowerId): void {
    this.selectedGodPower = power;
  }

  populateWildlife(count = 16): number {
    const camera = this.cameraController.getSnapshot();
    const result = this.services.entities.populate(camera.targetX / this.config.voxelSize,
      camera.targetZ / this.config.voxelSize, count);
    if (result.status !== 'accepted') this.callbacks.onStatusMessage?.(result.message);
    return result.status === 'accepted' ? result.value : 0;
  }

  clearAllEntities(): void {
    this.services.entities.clear();
    this.selectedEntityIds.clear();
    this.primarySelectedEntityId = null;
    this.followingEntityId = null;
    this.emitSelectionCallbacks();
  }

  despawnEntity(id: string): void {
    const result = this.services.entities.remove(id);
    if (result.status !== 'accepted') this.callbacks.onStatusMessage?.(result.message);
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
    const result = this.services.entities.rename(id, name);
    if (result.status !== 'accepted') this.callbacks.onStatusMessage?.(result.message);
    this.emitSelectionCallbacks();
  }

  getEntities(): WorldEntity[] { return this.services.entities.list(); }
  setTimeOfDay(value: number): void { this.runtime.setTimeOfDay(value); }
  setAutoDayNight(enabled: boolean): void { this.runtime.setAutoDayNight(enabled); }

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

  applyWorldConfig(config: WorldConfig, edits?: SerializedChunkEdits[]): void {
    this.runtime.createWorld(config, edits);
    this.resetPresentation();
  }

  exportWorldRecord(options?: { id?: string; name?: string }): SavedWorldRecordV3 {
    return this.services.persistence.save(options);
  }

  loadWorldRecord(record: SavedWorldRecordV2 | SavedWorldRecordV3): void {
    this.services.persistence.load(record);
    this.resetPresentation();
  }

  private resetPresentation(): void {
    this.renderer.entityRenderer.clear();
    this.renderer.effectsRenderer.clear();
    const center = this.worldGenerator.sampleColumnInfo(0, 0);
    this.cameraController.setDefaultTargetY(Math.max(this.config.seaLevel, center.surfaceY) * this.config.voxelSize);
    this.cameraController.reset();
    this.selectedVoxel = null;
    this.hoveredVoxel = null;
    this.selectedEntityIds.clear();
    this.primarySelectedEntityId = null;
    this.followingEntityId = null;
    this.callbacks.onSelectVoxel?.(null);
    this.callbacks.onHoverVoxel?.(null);
    this.emitSelectionCallbacks();
    this.callbacks.onCivilizationState?.(this.services.factions.list(), this.services.settlements.list());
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

      this.runtime.advance(dtSec);

      if (this.followingEntityId) {
        const targetEnt = this.services.entities.get(this.followingEntityId);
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
        this.services.entities.list(),
        this.config.voxelSize,
        this.selectedEntityIds,
        this.cameraController.camera,
      );
      const effects = this.services.abilities.effects();
      this.renderer.effectsRenderer.sync(
        effects.projectiles,
        effects.bursts,
        effects.lightningBolts,
        effects.waypoints,
        this.services.settlements.list(),
        this.services.factions,
        this.showTerritories,
        this.config.voxelSize,
        effects.damagePopups,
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
          this.services.factions.list(),
          this.services.settlements.list(),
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
          entityCount: this.services.entities.count(),
          factionCount: this.services.factions.list().length,
          settlementCount: this.services.settlements.list().length,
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
    this.runtime.dispose();
  }
}
