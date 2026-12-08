import type { WorldEntity } from '../../types/entity';
import type { EntityWorld, TransformComponent, VelocityComponent, HealthComponent, MovementComponent, BehaviourComponent } from '../../engine/entities/EntityWorld';

/** Compatibility projection: plugin-owned gameplay models remain authoritative. */
export function syncLegacyEntity(world: EntityWorld, ent: WorldEntity): void {
  if (!world.hasEntity(ent.id)) {
    world.createEntity(ent.kind, ent.id, [ent.role], 'ecology:wildlife');
  }

  // Public component writes keep the spatial index and movement notifications consistent.
  if (!ent.dead) world.setComponent<TransformComponent>(ent.id, 'Transform', {
    x: ent.x,
    y: ent.y,
    z: ent.z,
    yaw: ent.yaw,
  });
  if (ent.dead) world.removeComponent(ent.id, 'Transform');
  world.setComponent(ent.id, 'Identity', { name: ent.name });
  world.setComponent<VelocityComponent>(ent.id, 'Velocity', {
    vx: ent.vx,
    vy: ent.vy,
    vz: ent.vz,
  });
  world.setComponent<HealthComponent>(ent.id, 'Health', {
    hp: ent.hp,
    maxHp: ent.maxHp,
    dead: ent.dead,
  });
  world.setComponent<MovementComponent>(ent.id, 'Movement', {
    baseSpeed: ent.stats?.moveSpeed ?? 3,
    swims: ent.kind !== 'golem',
    amphibious: ent.kind === 'golem' || ent.kind === 'crab',
    grounded: ent.grounded,
  });
  world.setComponent<BehaviourComponent>(ent.id, 'Behaviour', {
    state: ent.state,
    timer: ent.stateTimer,
    order: ent.order,
  });
  if (ent.factionId !== undefined) {
    world.setComponent(ent.id, 'Faction', {
      factionId: ent.factionId,
      settlementId: ent.settlementId,
      role: ent.role,
    });
  }
}

