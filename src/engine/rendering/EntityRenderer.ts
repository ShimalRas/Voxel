import * as THREE from 'three';
import type { EntityKind, EntityRole, WorldEntity } from '../../types/entity';

interface EntityVisualInstance {
  root: THREE.Group;
  body: THREE.Group;
  head?: THREE.Object3D;
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  legs: THREE.Object3D[];
  hpBarGroup: THREE.Group;
  hpFillMesh: THREE.Mesh;
  roleKey: string;
}

/**
 * Renders animated miniature 3D voxel creature, sentient race, golem, and winged dragon models
 * with shared geometries/materials, billboarded health bars, death collapse, and multi-select rings.
 */
export class EntityRenderer {
  readonly group = new THREE.Group();
  private readonly instances = new Map<string, EntityVisualInstance>();
  private readonly boxGeometryCache = new Map<string, THREE.BoxGeometry>();
  private readonly extraGeometries: THREE.BufferGeometry[] = [];
  private readonly sharedMaterials = new Map<string, THREE.Material>();

  private readonly ringGroup = new THREE.Group();
  private readonly ringPool: THREE.Mesh[] = [];
  private readonly selectionRingGeom: THREE.RingGeometry;
  private readonly selectionRingMat: THREE.MeshBasicMaterial;
  private readonly hpBgGeom: THREE.PlaneGeometry;
  private readonly hpFillGeom: THREE.PlaneGeometry;
  private readonly hpBgMat: THREE.MeshBasicMaterial;
  private readonly hpGreenMat: THREE.MeshBasicMaterial;
  private readonly hpAmberMat: THREE.MeshBasicMaterial;
  private readonly hpRedMat: THREE.MeshBasicMaterial;

  constructor() {
    this.selectionRingGeom = new THREE.RingGeometry(0.55, 0.74, 24);
    this.selectionRingGeom.rotateX(-Math.PI / 2);
    this.selectionRingMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    this.extraGeometries.push(this.selectionRingGeom);
    this.sharedMaterials.set('__ring__', this.selectionRingMat);
    this.group.add(this.ringGroup);

    this.hpBgGeom = new THREE.PlaneGeometry(0.9, 0.12);
    this.hpFillGeom = new THREE.PlaneGeometry(0.84, 0.08);
    this.hpBgMat = new THREE.MeshBasicMaterial({ color: '#0f172a', side: THREE.DoubleSide });
    this.hpGreenMat = new THREE.MeshBasicMaterial({ color: '#22c55e', side: THREE.DoubleSide });
    this.hpAmberMat = new THREE.MeshBasicMaterial({ color: '#f59e0b', side: THREE.DoubleSide });
    this.hpRedMat = new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide });
    this.extraGeometries.push(this.hpBgGeom, this.hpFillGeom);
    this.sharedMaterials.set('__hp_bg__', this.hpBgMat);
    this.sharedMaterials.set('__hp_g__', this.hpGreenMat);
    this.sharedMaterials.set('__hp_a__', this.hpAmberMat);
    this.sharedMaterials.set('__hp_r__', this.hpRedMat);
  }

  private getMaterial(color: string, emissive = false): THREE.Material {
    const key = `${color}:${emissive ? 'em' : 'lit'}`;
    let mat = this.sharedMaterials.get(key);
    if (!mat) {
      mat = emissive
        ? new THREE.MeshBasicMaterial({ color })
        : new THREE.MeshLambertMaterial({ color });
      this.sharedMaterials.set(key, mat);
    }
    return mat;
  }

  getCachedGeometryCount(): number {
    return this.boxGeometryCache.size + this.extraGeometries.length;
  }

  private getBoxGeometry(w: number, h: number, d: number): THREE.BoxGeometry {
    const key = `${w.toFixed(4)}x${h.toFixed(4)}x${d.toFixed(4)}`;
    let geom = this.boxGeometryCache.get(key);
    if (!geom) {
      geom = new THREE.BoxGeometry(w, h, d);
      this.boxGeometryCache.set(key, geom);
    }
    return geom;
  }

  private makeBox(
    w: number,
    h: number,
    d: number,
    color: string,
    emissive = false,
    castShadow = !emissive,
  ): THREE.Mesh {
    const geom = this.getBoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geom, this.getMaterial(color, emissive));
    mesh.castShadow = castShadow;
    mesh.receiveShadow = !emissive;
    return mesh;
  }

  private attachHpBar(root: THREE.Group, yHeight: number): { hpBarGroup: THREE.Group; hpFillMesh: THREE.Mesh } {
    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.set(0, yHeight, 0);
    hpBarGroup.visible = false;
    const bg = new THREE.Mesh(this.hpBgGeom, this.hpBgMat);
    const hpFillMesh = new THREE.Mesh(this.hpFillGeom, this.hpGreenMat);
    hpFillMesh.position.z = 0.01;
    hpBarGroup.add(bg, hpFillMesh);
    root.add(hpBarGroup);
    return { hpBarGroup, hpFillMesh };
  }

  private createHumanoid(
    tunicColor: string,
    skinColor: string,
    legColor: string,
    role: EntityRole,
    scaleY: number,
    accentColor: string,
  ): Omit<EntityVisualInstance, 'hpBarGroup' | 'hpFillMesh' | 'roleKey'> {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const torso = this.makeBox(0.46, 0.56 * scaleY, 0.28, tunicColor);
    torso.position.set(0, 0.72 * scaleY, 0);
    body.add(torso);

    const head = new THREE.Group();
    head.position.set(0, 1.18 * scaleY, 0);
    const face = this.makeBox(0.34, 0.34, 0.34, skinColor);
    head.add(face);

    if (role === 'mage') {
      const hat = this.makeBox(0.44, 0.22, 0.44, accentColor);
      hat.position.set(0, 0.22, 0);
      const staff = this.makeBox(0.08, 1.15, 0.08, '#7c4a26');
      staff.position.set(0.3, 0.65 * scaleY, 0.14);
      const orb = this.makeBox(0.16, 0.16, 0.16, accentColor, true);
      orb.position.set(0.3, 1.26 * scaleY, 0.14);
      head.add(hat);
      body.add(staff, orb);
    } else if (role === 'guard') {
      const helm = this.makeBox(0.38, 0.18, 0.38, '#94a3b8');
      helm.position.set(0, 0.18, 0);
      const blade = this.makeBox(0.08, 0.68, 0.12, '#cbd5e1');
      blade.position.set(0.3, 0.72 * scaleY, 0.26);
      blade.rotation.x = 0.6;
      head.add(helm);
      body.add(blade);
    } else {
      const pack = this.makeBox(0.34, 0.38, 0.16, '#8c5a32');
      pack.position.set(0, 0.74 * scaleY, -0.2);
      body.add(pack);
    }

    const legL = this.makeBox(0.18, 0.44 * scaleY, 0.18, legColor);
    legL.position.set(-0.12, 0.22 * scaleY, 0);
    const legR = this.makeBox(0.18, 0.44 * scaleY, 0.18, legColor);
    legR.position.set(0.12, 0.22 * scaleY, 0);

    body.add(head, legL, legR);
    return { root, body, head, legs: [legL, legR] };
  }

  private createVisual(kind: EntityKind, role: EntityRole): EntityVisualInstance {
    const roleKey = `${kind}:${role}`;

    if (kind === 'human') {
      const base = this.createHumanoid('#2563eb', '#f1c7a5', '#334155', role, 1.0, '#eab308');
      const { hpBarGroup, hpFillMesh } = this.attachHpBar(base.root, 1.85);
      return { ...base, hpBarGroup, hpFillMesh, roleKey };
    }
    if (kind === 'elf') {
      const base = this.createHumanoid('#059669', '#fde2c8', '#1e3a2f', role, 1.05, '#f472b6');
      const { hpBarGroup, hpFillMesh } = this.attachHpBar(base.root, 1.9);
      return { ...base, hpBarGroup, hpFillMesh, roleKey };
    }
    if (kind === 'orc') {
      const base = this.createHumanoid('#991b1b', '#4d7c0f', '#292524', role, 1.08, '#f97316');
      const { hpBarGroup, hpFillMesh } = this.attachHpBar(base.root, 1.95);
      return { ...base, hpBarGroup, hpFillMesh, roleKey };
    }
    if (kind === 'dwarf') {
      const base = this.createHumanoid('#b45309', '#eabfa0', '#475569', role, 0.85, '#38bdf8');
      const beard = this.makeBox(0.32, 0.24, 0.14, '#7c3f1d');
      beard.position.set(0, 0.85, 0.2);
      base.body.add(beard);
      const { hpBarGroup, hpFillMesh } = this.attachHpBar(base.root, 1.75);
      return { ...base, hpBarGroup, hpFillMesh, roleKey };
    }
    if (kind === 'dragonoid') {
      const base = this.createHumanoid('#9f1239', '#e11d48', '#1e293b', role, 1.15, '#f59e0b');
      const chest = this.makeBox(0.34, 0.36, 0.34, '#f59e0b');
      chest.position.set(0, 0.82, 0.02);
      const snout = this.makeBox(0.22, 0.16, 0.24, '#f59e0b');
      snout.position.set(0, -0.04, 0.24);
      const eyeL = this.makeBox(0.08, 0.06, 0.06, '#fde047', true);
      eyeL.position.set(-0.09, 0.05, 0.18);
      const eyeR = this.makeBox(0.08, 0.06, 0.06, '#fde047', true);
      eyeR.position.set(0.09, 0.05, 0.18);
      const hornL = this.makeBox(0.08, 0.24, 0.08, '#fde68a');
      hornL.position.set(-0.14, 0.24, -0.06);
      const hornR = this.makeBox(0.08, 0.24, 0.08, '#fde68a');
      hornR.position.set(0.14, 0.24, -0.06);
      base.head?.add(snout, eyeL, eyeR, hornL, hornR);

      const tail = this.makeBox(0.18, 0.16, 0.65, '#9f1239');
      tail.position.set(0, 0.42, -0.38);
      const leftWing = new THREE.Group();
      leftWing.position.set(-0.22, 0.96, -0.18);
      const lw = this.makeBox(0.62, 0.44, 0.06, '#c026d3');
      lw.position.set(-0.32, 0.08, -0.14);
      leftWing.add(lw);
      const rightWing = new THREE.Group();
      rightWing.position.set(0.22, 0.96, -0.18);
      const rw = this.makeBox(0.62, 0.44, 0.06, '#c026d3');
      rw.position.set(0.32, 0.08, -0.14);
      rightWing.add(rw);
      base.body.add(chest, tail, leftWing, rightWing);
      const { hpBarGroup, hpFillMesh } = this.attachHpBar(base.root, 2.2);
      return { ...base, leftWing, rightWing, hpBarGroup, hpFillMesh, roleKey };
    }

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const legs: THREE.Object3D[] = [];

    if (kind === 'fire_dragon' || kind === 'frost_dragon' || kind === 'crystal_dragon') {
      const bodyCol =
        kind === 'fire_dragon' ? '#b91c1c' : kind === 'frost_dragon' ? '#0284c7' : '#0d9488';
      const bellyCol =
        kind === 'fire_dragon' ? '#f59e0b' : kind === 'frost_dragon' ? '#bae6fd' : '#c084fc';

      const torso = this.makeBox(0.95, 0.72, 1.8, bodyCol);
      torso.position.set(0, 0.55, 0);
      const neck = this.makeBox(0.46, 0.52, 0.75, bodyCol);
      neck.position.set(0, 0.9, 1.05);
      const head = this.makeBox(0.56, 0.44, 0.78, bellyCol);
      head.position.set(0, 1.15, 1.55);
      const hornL = this.makeBox(0.12, 0.36, 0.16, '#e2e8f0');
      hornL.position.set(-0.22, 1.46, 1.38);
      const hornR = this.makeBox(0.12, 0.36, 0.16, '#e2e8f0');
      hornR.position.set(0.22, 1.46, 1.38);
      const tail = this.makeBox(0.3, 0.28, 1.45, bodyCol);
      tail.position.set(0, 0.5, -1.5);

      const leftWing = new THREE.Group();
      leftWing.position.set(-0.48, 0.85, 0.1);
      const lw = this.makeBox(1.85, 0.09, 1.05, bellyCol);
      lw.position.set(-0.92, 0, 0);
      leftWing.add(lw);

      const rightWing = new THREE.Group();
      rightWing.position.set(0.48, 0.85, 0.1);
      const rw = this.makeBox(1.85, 0.09, 1.05, bellyCol);
      rw.position.set(0.92, 0, 0);
      rightWing.add(rw);

      body.add(torso, neck, head, hornL, hornR, tail, leftWing, rightWing);
      const { hpBarGroup, hpFillMesh } = this.attachHpBar(root, 2.35);
      return { root, body, head, leftWing, rightWing, legs, hpBarGroup, hpFillMesh, roleKey };
    }

    if (kind === 'golem') {
      const torso = this.makeBox(0.84, 0.88, 0.54, '#64748b');
      torso.position.set(0, 1.05, 0);
      const core = this.makeBox(0.28, 0.28, 0.58, '#2de2d6', true);
      core.position.set(0, 1.05, 0);
      const head = this.makeBox(0.46, 0.42, 0.44, '#475569');
      head.position.set(0, 1.68, 0.04);
      const armL = this.makeBox(0.26, 0.85, 0.28, '#475569');
      armL.position.set(-0.56, 0.95, 0);
      const armR = this.makeBox(0.26, 0.85, 0.28, '#475569');
      armR.position.set(0.56, 0.95, 0);
      const legL = this.makeBox(0.28, 0.58, 0.3, '#334155');
      legL.position.set(-0.22, 0.29, 0);
      const legR = this.makeBox(0.28, 0.58, 0.3, '#334155');
      legR.position.set(0.22, 0.29, 0);
      body.add(torso, core, head, armL, armR, legL, legR);
      legs.push(legL, legR);
      const { hpBarGroup, hpFillMesh } = this.attachHpBar(root, 2.25);
      return { root, body, head, legs, hpBarGroup, hpFillMesh, roleKey };
    }

    const { hpBarGroup, hpFillMesh } = this.attachHpBar(root, kind === 'explorer' ? 1.85 : 1.55);

    switch (kind) {
      case 'deer': {
        const torso = this.makeBox(0.54, 0.44, 0.95, '#a66838');
        torso.position.set(0, 0.72, 0);
        body.add(torso);
        const tail = this.makeBox(0.18, 0.18, 0.16, '#f4efe6');
        tail.position.set(0, 0.82, -0.5);
        body.add(tail);
        const head = new THREE.Group();
        head.position.set(0, 0.92, 0.42);
        const neckHead = this.makeBox(0.32, 0.45, 0.36, '#9c5f32');
        neckHead.position.set(0, 0.18, 0.08);
        head.add(neckHead);
        const antlerL = this.makeBox(0.08, 0.34, 0.18, '#e3d2b6');
        antlerL.position.set(-0.14, 0.5, 0.04);
        const antlerR = this.makeBox(0.08, 0.34, 0.18, '#e3d2b6');
        antlerR.position.set(0.14, 0.5, 0.04);
        head.add(antlerL, antlerR);
        body.add(head);
        for (const [lx, lz] of [[-0.17, 0.34], [0.17, 0.34], [-0.17, -0.34], [0.17, -0.34]]) {
          const leg = this.makeBox(0.14, 0.5, 0.14, '#704424');
          leg.position.set(lx, 0.25, lz);
          body.add(leg);
          legs.push(leg);
        }
        return { root, body, head, legs, hpBarGroup, hpFillMesh, roleKey };
      }

      case 'sheep': {
        const wool = this.makeBox(0.68, 0.52, 0.82, '#f5f2ea');
        wool.position.set(0, 0.56, 0);
        body.add(wool);
        const head = this.makeBox(0.34, 0.32, 0.34, '#443d37');
        head.position.set(0, 0.68, 0.5);
        body.add(head);
        for (const [lx, lz] of [[-0.2, 0.25], [0.2, 0.25], [-0.2, -0.25], [0.2, -0.25]]) {
          const leg = this.makeBox(0.14, 0.32, 0.14, '#38322e');
          leg.position.set(lx, 0.16, lz);
          body.add(leg);
          legs.push(leg);
        }
        return { root, body, head, legs, hpBarGroup, hpFillMesh, roleKey };
      }

      case 'wolf': {
        const torso = this.makeBox(0.46, 0.38, 0.86, '#767c85');
        torso.position.set(0, 0.52, 0);
        body.add(torso);
        const tail = this.makeBox(0.14, 0.14, 0.42, '#555a63');
        tail.position.set(0, 0.58, -0.56);
        body.add(tail);
        const head = new THREE.Group();
        head.position.set(0, 0.62, 0.48);
        const snout = this.makeBox(0.32, 0.28, 0.38, '#878d96');
        const earL = this.makeBox(0.1, 0.14, 0.08, '#41464f');
        earL.position.set(-0.11, 0.19, -0.06);
        const earR = this.makeBox(0.1, 0.14, 0.08, '#41464f');
        earR.position.set(0.11, 0.19, -0.06);
        head.add(snout, earL, earR);
        body.add(head);
        for (const [lx, lz] of [[-0.15, 0.28], [0.15, 0.28], [-0.15, -0.28], [0.15, -0.28]]) {
          const leg = this.makeBox(0.12, 0.34, 0.12, '#474c54');
          leg.position.set(lx, 0.17, lz);
          body.add(leg);
          legs.push(leg);
        }
        return { root, body, head, legs, hpBarGroup, hpFillMesh, roleKey };
      }

      case 'crab': {
        const shell = this.makeBox(0.56, 0.22, 0.44, '#e85d3f');
        shell.position.set(0, 0.22, 0);
        body.add(shell);
        const clawL = this.makeBox(0.18, 0.16, 0.22, '#ff8e5e');
        clawL.position.set(-0.34, 0.24, 0.2);
        const clawR = this.makeBox(0.18, 0.16, 0.22, '#ff8e5e');
        clawR.position.set(0.34, 0.24, 0.2);
        body.add(clawL, clawR);
        for (const side of [-1, 1]) {
          for (const zOff of [-0.14, 0, 0.14]) {
            const leg = this.makeBox(0.18, 0.08, 0.08, '#c7432a');
            leg.position.set(side * 0.32, 0.08, zOff);
            body.add(leg);
            legs.push(leg);
          }
        }
        return { root, body, legs, hpBarGroup, hpFillMesh, roleKey };
      }

      case 'bird': {
        const torso = this.makeBox(0.28, 0.24, 0.56, '#5c4b43');
        torso.position.set(0, 0.2, 0);
        body.add(torso);
        const beak = this.makeBox(0.1, 0.08, 0.16, '#f4b942');
        beak.position.set(0, 0.22, 0.34);
        body.add(beak);
        const leftWing = new THREE.Group();
        leftWing.position.set(-0.14, 0.26, 0);
        const lwMesh = this.makeBox(0.44, 0.06, 0.32, '#826a5c');
        lwMesh.position.set(-0.22, 0, 0);
        leftWing.add(lwMesh);
        const rightWing = new THREE.Group();
        rightWing.position.set(0.14, 0.26, 0);
        const rwMesh = this.makeBox(0.44, 0.06, 0.32, '#826a5c');
        rwMesh.position.set(0.22, 0, 0);
        rightWing.add(rwMesh);
        body.add(leftWing, rightWing);
        return { root, body, leftWing, rightWing, legs, hpBarGroup, hpFillMesh, roleKey };
      }

      case 'wisp': {
        const core = this.makeBox(0.32, 0.32, 0.32, '#4cf7ea', true);
        core.position.set(0, 0.32, 0);
        const aura = this.makeBox(0.18, 0.18, 0.18, '#fff29c', true);
        aura.position.set(0, 0.6, 0);
        body.add(core, aura);
        return { root, body, head: aura, legs, hpBarGroup, hpFillMesh, roleKey };
      }

      case 'explorer':
      default: {
        const torso = this.makeBox(0.46, 0.56, 0.3, '#2563eb');
        torso.position.set(0, 0.72, 0);
        const pack = this.makeBox(0.36, 0.42, 0.18, '#925a2b');
        pack.position.set(0, 0.75, -0.22);
        const head = new THREE.Group();
        head.position.set(0, 1.18, 0);
        const face = this.makeBox(0.34, 0.34, 0.34, '#f1c7a5');
        const hat = this.makeBox(0.46, 0.14, 0.46, '#b47b3e');
        hat.position.set(0, 0.2, 0);
        head.add(face, hat);
        const lantern = this.makeBox(0.14, 0.18, 0.14, '#ffd754', true);
        lantern.position.set(0.3, 0.72, 0.22);
        const legL = this.makeBox(0.18, 0.44, 0.18, '#334155');
        legL.position.set(-0.12, 0.22, 0);
        const legR = this.makeBox(0.18, 0.44, 0.18, '#334155');
        legR.position.set(0.12, 0.22, 0);
        body.add(torso, pack, head, lantern, legL, legR);
        legs.push(legL, legR);
        return { root, body, head, legs, hpBarGroup, hpFillMesh, roleKey };
      }
    }
  }

  sync(
    entities: ReadonlyArray<WorldEntity>,
    voxelSize: number,
    selectedIds: ReadonlySet<string>,
    camera?: THREE.Camera,
  ): void {
    const activeIds = new Set<string>();
    let ringIdx = 0;

    for (const entity of entities) {
      activeIds.add(entity.id);
      const desiredKey = `${entity.kind}:${entity.role}`;
      let inst = this.instances.get(entity.id);

      if (!inst || inst.roleKey !== desiredKey) {
        if (inst) this.group.remove(inst.root);
        inst = this.createVisual(entity.kind, entity.role);
        this.instances.set(entity.id, inst);
        this.group.add(inst.root);
      }

      inst.root.position.set(entity.x * voxelSize, entity.y * voxelSize, entity.z * voxelSize);
      inst.root.scale.setScalar(voxelSize);
      inst.root.rotation.y = entity.yaw;

      const isSelected = selectedIds.has(entity.id);
      if (isSelected && !entity.dead) {
        let ring = this.ringPool[ringIdx];
        if (!ring) {
          ring = new THREE.Mesh(this.selectionRingGeom, this.selectionRingMat);
          this.ringPool.push(ring);
          this.ringGroup.add(ring);
        }
        ring.visible = true;
        ring.scale.setScalar(entity.role === 'dragon' ? 2.1 * voxelSize : voxelSize);
        ring.position.set(
          entity.x * voxelSize,
          entity.y * voxelSize + 0.08,
          entity.z * voxelSize,
        );
        ringIdx++;
      }

      if (entity.dead) {
        inst.body.rotation.z = Math.PI * 0.48;
        inst.body.position.y = 0.14;
        inst.hpBarGroup.visible = false;
        continue;
      }

      inst.body.rotation.z = entity.hurtTimer > 0 ? Math.sin(entity.hurtTimer * 40) * 0.18 : 0;

      const hpRatio = Math.max(0, Math.min(1, entity.hp / Math.max(1, entity.maxHp)));
      const showHp = isSelected || hpRatio < 0.99;
      inst.hpBarGroup.visible = showHp;
      if (showHp) {
        inst.hpFillMesh.scale.x = Math.max(0.01, hpRatio);
        inst.hpFillMesh.position.x = -0.42 * (1 - hpRatio);
        inst.hpFillMesh.material =
          hpRatio > 0.55 ? this.hpGreenMat : hpRatio > 0.28 ? this.hpAmberMat : this.hpRedMat;
        if (camera) {
          inst.hpBarGroup.quaternion.copy(inst.root.quaternion).invert().multiply(camera.quaternion);
        }
      }

      const speedMag = Math.hypot(entity.vx, entity.vz);
      const stride = speedMag > 0.15 ? Math.sin(entity.animPhase) * 0.45 : 0;

      for (let i = 0; i < inst.legs.length; i++) {
        const sign = i % 2 === 0 ? 1 : -1;
        inst.legs[i].rotation.x = stride * sign;
      }

      if (inst.head) {
        if (entity.state === 'graze') {
          inst.head.rotation.x = 0.55 + Math.sin(entity.animPhase * 2) * 0.12;
        } else if (entity.kind === 'wisp') {
          inst.head.position.y = 0.6 + Math.sin(entity.animPhase) * 0.12;
          inst.body.rotation.y += 0.04;
        } else {
          inst.head.rotation.x = 0;
        }
      }

      if (inst.leftWing && inst.rightWing) {
        const flap =
          entity.state === 'soar' || entity.role === 'dragon'
            ? Math.sin(entity.animPhase * 1.35) * 0.52
            : 0.12;
        inst.leftWing.rotation.z = flap;
        inst.rightWing.rotation.z = -flap;
      }

      if (entity.state === 'rest') {
        inst.body.position.y = -0.14;
      } else {
        inst.body.position.y = speedMag > 0.2 ? Math.abs(Math.sin(entity.animPhase)) * 0.06 : 0;
      }
    }

    for (let i = ringIdx; i < this.ringPool.length; i++) {
      this.ringPool[i].visible = false;
    }

    for (const [id, inst] of this.instances.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(inst.root);
        this.instances.delete(id);
      }
    }
  }

  clear(): void {
    for (const inst of this.instances.values()) {
      this.group.remove(inst.root);
    }
    this.instances.clear();
    for (const ring of this.ringPool) {
      ring.visible = false;
    }
  }

  dispose(): void {
    this.clear();
    this.ringGroup.clear();
    this.ringPool.length = 0;
    for (const g of this.boxGeometryCache.values()) {
      g.dispose();
    }
    this.boxGeometryCache.clear();
    for (const g of this.extraGeometries) {
      g.dispose();
    }
    this.extraGeometries.length = 0;
    for (const m of this.sharedMaterials.values()) {
      m.dispose();
    }
    this.sharedMaterials.clear();
  }
}
