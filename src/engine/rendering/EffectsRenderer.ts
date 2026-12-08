import * as THREE from 'three';
import type { Settlement } from '../../types/civilization';
import type { DamagePopup } from '../../types/entity';
import type {
  LightningBeam,
  MagicProjectile,
  SpellEffectBurst,
  WaypointMarker,
} from '../../types/magic';
import type { FactionManager } from '../civilization/FactionManager';

const MAX_TEXT_CACHE = 64;

function popupStyle(p: DamagePopup): { label: string; color: string } {
  if (p.isHeal) {
    return { label: `+${Math.round(p.amount)}`, color: '#4ade80' };
  }
  const suffix = p.isCrit ? '!' : '';
  const label = `-${Math.round(p.amount)}${suffix}`;
  if (p.isCrit) return { label, color: '#fde047' };
  if (p.damageType === 'fire' || p.damageType === 'lava') return { label, color: '#fb923c' };
  if (p.damageType === 'frost') return { label, color: '#67e8f9' };
  if (p.damageType === 'lightning') return { label, color: '#d8b4fe' };
  return { label, color: '#f87171' };
}

/**
 * Renders magic projectiles, expanding spell bursts, lightning sky bolts,
 * commander waypoint beacons, settlement territory rings, and floating 3D damage values
 * using pooled Three.js meshes/sprites and bounded texture/material caches.
 */
export class EffectsRenderer {
  readonly group = new THREE.Group();

  private readonly projGeom = new THREE.SphereGeometry(1, 10, 8);
  private readonly ringGeom = new THREE.RingGeometry(0.88, 1.0, 32);
  private readonly boltGeom = new THREE.CylinderGeometry(0.18, 0.28, 36, 6);
  private readonly territoryGeom = new THREE.RingGeometry(0.96, 1.0, 48);

  private readonly dynamicGroup = new THREE.Group();
  private readonly territoryGroup = new THREE.Group();
  private readonly popupGroup = new THREE.Group();
  private readonly matCache = new Map<string, THREE.MeshBasicMaterial>();
  private readonly popupTexCache = new Map<string, THREE.CanvasTexture>();

  private readonly projPool: THREE.Mesh[] = [];
  private readonly ringPool: THREE.Mesh[] = [];
  private readonly boltPool: THREE.Mesh[] = [];
  private readonly territoryPool: THREE.Mesh[] = [];
  private readonly popupPool: THREE.Sprite[] = [];

  constructor() {
    this.ringGeom.rotateX(-Math.PI / 2);
    this.territoryGeom.rotateX(-Math.PI / 2);
    this.group.add(this.dynamicGroup);
    this.group.add(this.territoryGroup);
    this.group.add(this.popupGroup);
  }

  private getMaterial(color: string, opacity = 1): THREE.MeshBasicMaterial {
    const quantized = Math.max(0.1, Math.min(1, Math.round(opacity * 10) / 10));
    const key = `${color}:${quantized.toFixed(1)}`;
    let mat = this.matCache.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color,
        transparent: quantized < 1,
        opacity: quantized,
        side: THREE.DoubleSide,
        depthWrite: quantized >= 1,
      });
      this.matCache.set(key, mat);
    }
    return mat;
  }

  private getPopupTexture(label: string, color: string): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const key = `${label}:${color}`;
    let tex = this.popupTexCache.get(key);
    if (tex) return tex;

    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = 'bold 34px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeText(label, 80, 32);
    ctx.fillStyle = color;
    ctx.fillText(label, 80, 32);

    if (this.popupTexCache.size >= MAX_TEXT_CACHE) {
      const oldestKey = this.popupTexCache.keys().next().value;
      if (oldestKey) {
        this.popupTexCache.get(oldestKey)?.dispose();
        this.popupTexCache.delete(oldestKey);
      }
    }

    tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    this.popupTexCache.set(key, tex);
    return tex;
  }

  private borrowMesh(
    pool: THREE.Mesh[],
    index: number,
    geom: THREE.BufferGeometry,
    parent: THREE.Group,
    mat: THREE.MeshBasicMaterial,
  ): THREE.Mesh {
    let mesh = pool[index];
    if (!mesh) {
      mesh = new THREE.Mesh(geom, mat);
      pool.push(mesh);
      parent.add(mesh);
    } else if (mesh.material !== mat) {
      mesh.material = mat;
    }
    mesh.visible = true;
    return mesh;
  }

  private hideUnused(pool: THREE.Object3D[], startIdx: number): void {
    for (let i = startIdx; i < pool.length; i++) {
      pool[i].visible = false;
    }
  }

  sync(
    projectiles: ReadonlyArray<MagicProjectile>,
    bursts: ReadonlyArray<SpellEffectBurst>,
    bolts: ReadonlyArray<LightningBeam>,
    waypoints: ReadonlyArray<WaypointMarker>,
    settlements: ReadonlyArray<Settlement>,
    factionManager: FactionManager,
    showTerritories: boolean,
    voxelSize: number,
    damagePopups: ReadonlyArray<DamagePopup> = [],
  ): void {
    let projIdx = 0;
    for (const p of projectiles) {
      const m = this.borrowMesh(
        this.projPool,
        projIdx++,
        this.projGeom,
        this.dynamicGroup,
        this.getMaterial(p.color, 1),
      );
      m.position.set(p.x * voxelSize, p.y * voxelSize, p.z * voxelSize);
      m.scale.setScalar(p.radius * voxelSize);
    }
    this.hideUnused(this.projPool, projIdx);

    let ringIdx = 0;
    for (const b of bursts) {
      const t = Math.min(1, b.age / Math.max(0.05, b.duration));
      const opacity = Math.max(0.1, (1 - t) * 0.75);
      const m = this.borrowMesh(
        this.ringPool,
        ringIdx++,
        this.ringGeom,
        this.dynamicGroup,
        this.getMaterial(b.color, opacity),
      );
      m.position.set(b.x * voxelSize, (b.y + 0.15) * voxelSize, b.z * voxelSize);
      m.scale.setScalar(Math.max(0.3, t * b.maxRadius) * voxelSize);
    }
    for (const wp of waypoints) {
      const t = Math.min(1, wp.age / Math.max(0.1, wp.duration));
      const m = this.borrowMesh(
        this.ringPool,
        ringIdx++,
        this.ringGeom,
        this.dynamicGroup,
        this.getMaterial(wp.color, Math.max(0.2, 1 - t)),
      );
      m.position.set(wp.x * voxelSize, (wp.y + 0.12) * voxelSize, wp.z * voxelSize);
      m.scale.setScalar((0.75 + Math.sin(t * Math.PI) * 0.6) * voxelSize);
    }
    this.hideUnused(this.ringPool, ringIdx);

    let boltIdx = 0;
    for (const bolt of bolts) {
      const t = Math.min(1, bolt.age / Math.max(0.05, bolt.duration));
      const m = this.borrowMesh(
        this.boltPool,
        boltIdx++,
        this.boltGeom,
        this.dynamicGroup,
        this.getMaterial(bolt.color, 1 - t * 0.7),
      );
      m.position.set(bolt.x * voxelSize, (bolt.y + 18) * voxelSize, bolt.z * voxelSize);
      m.scale.set(voxelSize * (1 - t * 0.5), voxelSize, voxelSize * (1 - t * 0.5));
    }
    this.hideUnused(this.boltPool, boltIdx);

    let territoryIdx = 0;
    if (showTerritories) {
      for (const s of settlements) {
        const faction = factionManager.get(s.factionId);
        const color = faction?.bannerColor ?? '#38bdf8';
        const ring = this.borrowMesh(
          this.territoryPool,
          territoryIdx++,
          this.territoryGeom,
          this.territoryGroup,
          this.getMaterial(color, 0.7),
        );
        ring.position.set(
          (s.centerX + 0.5) * voxelSize,
          (s.centerY + 0.25) * voxelSize,
          (s.centerZ + 0.5) * voxelSize,
        );
        ring.scale.setScalar(s.radius * voxelSize);
      }
    }
    this.hideUnused(this.territoryPool, territoryIdx);

    // Floating 3D Damage & Heal Popups
    let popIdx = 0;
    for (const p of damagePopups) {
      const style = popupStyle(p);
      const tex = this.getPopupTexture(style.label, style.color);
      if (!tex) continue;

      let sprite = this.popupPool[popIdx];
      if (!sprite) {
        sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: tex,
            transparent: true,
            depthTest: false,
            depthWrite: false,
          }),
        );
        this.popupPool.push(sprite);
        this.popupGroup.add(sprite);
      }
      const mat = sprite.material as THREE.SpriteMaterial;
      if (mat.map !== tex) {
        mat.map = tex;
        mat.needsUpdate = true;
      }
      const t = Math.min(1, p.age / Math.max(0.1, p.duration));
      mat.opacity = Math.max(0, 1 - t * t);
      sprite.visible = true;
      sprite.renderOrder = 10;
      sprite.position.set(p.x * voxelSize, p.y * voxelSize, p.z * voxelSize);
      const scaleMult = p.isCrit ? 2.2 : 1.7;
      sprite.scale.set(scaleMult * voxelSize, scaleMult * 0.42 * voxelSize, 1);
      popIdx++;
    }
    this.hideUnused(this.popupPool, popIdx);
  }

  clear(): void {
    this.hideUnused(this.projPool, 0);
    this.hideUnused(this.ringPool, 0);
    this.hideUnused(this.boltPool, 0);
    this.hideUnused(this.territoryPool, 0);
    this.hideUnused(this.popupPool, 0);
  }

  dispose(): void {
    this.dynamicGroup.clear();
    this.territoryGroup.clear();
    this.popupGroup.clear();
    this.projPool.length = 0;
    this.ringPool.length = 0;
    this.boltPool.length = 0;
    this.territoryPool.length = 0;
    for (const sp of this.popupPool) {
      (sp.material as THREE.SpriteMaterial).dispose();
    }
    this.popupPool.length = 0;
    this.projGeom.dispose();
    this.ringGeom.dispose();
    this.boltGeom.dispose();
    this.territoryGeom.dispose();
    for (const tex of this.popupTexCache.values()) {
      tex.dispose();
    }
    this.popupTexCache.clear();
    for (const mat of this.matCache.values()) {
      mat.dispose();
    }
    this.matCache.clear();
  }
}
