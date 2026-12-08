import type { RaceId } from '../../types/civilization';
import type { WorldEntity } from '../../types/entity';
import type { GodPowerId } from '../../types/magic';
import { VoxelId } from '../../types/voxel';
import type { WorldBounds } from '../../types/world';
import type { FactionManager } from '../civilization/FactionManager';
import type { SettlementManager } from '../civilization/SettlementManager';
import { damageEntity } from '../entities/behaviors/BehaviorUtils';
import type { SpawnManager } from '../entities/SpawnManager';
import type { SpellSystem } from '../magic/SpellSystem';

export interface GodPowerContext {
  getVoxel(wx: number, wy: number, wz: number): number | undefined;
  setVoxelFromSimulation(wx: number, wy: number, wz: number, voxelId: number): boolean;
  sampleSurfaceY(wx: number, wz: number): number;
  getSeaLevel(): number;
  getBounds(): WorldBounds;
  factionManager: FactionManager;
  settlementManager: SettlementManager;
  spawnManager: SpawnManager;
  spellSystem: SpellSystem;
}

function foundRaceAt(
  race: RaceId,
  wx: number,
  wy: number,
  wz: number,
  ctx: GodPowerContext,
): string {
  const faction = ctx.factionManager.getOrCreateRaceFaction(race);
  const settlement = ctx.settlementManager.foundSettlement(
    faction.id,
    race,
    wx,
    wy + 1,
    wz,
    ctx,
    ctx.spawnManager,
  );
  ctx.spellSystem.addBurst(wx + 0.5, wy + 1.5, wz + 0.5, 4.5, faction.bannerColor, 0.7);
  return `Founded ${settlement.name} (${faction.name})`;
}

/**
 * Executes divine terrain shaping, miracles, disasters, civilization founding, and mythic summons.
 */
export function applyGodPower(
  powerId: GodPowerId,
  wx: number,
  wy: number,
  wz: number,
  ctx: GodPowerContext,
): string {
  const bounds = ctx.getBounds();

  switch (powerId) {
    case 'raise_terrain': {
      const r = 4;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const dist = Math.hypot(dx, dz);
          if (dist > r) continue;
          const lift = Math.max(1, Math.round((1 - dist / (r + 0.5)) * 4));
          const tx = wx + dx;
          const tz = wz + dz;
          // Find local top solid voxel
          let topY = wy;
          for (let sy = Math.min(bounds.maxY - lift - 1, wy + 5); sy >= bounds.minY + 1; sy--) {
            const id = ctx.getVoxel(tx, sy, tz);
            if (id !== undefined && id !== VoxelId.Air && id !== VoxelId.Water) {
              topY = sy;
              break;
            }
          }
          for (let h = 1; h <= lift; h++) {
            const py = Math.min(bounds.maxY - 1, topY + h);
            ctx.setVoxelFromSimulation(tx, py, tz, h === lift ? VoxelId.Grass : VoxelId.Dirt);
          }
        }
      }
      ctx.spellSystem.addBurst(wx + 0.5, wy + 2, wz + 0.5, 4.5, '#4ade80', 0.6);
      return 'Raised terrain hill';
    }

    case 'lower_terrain': {
      const r = 4;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const dist = Math.hypot(dx, dz);
          if (dist > r) continue;
          const depth = Math.max(1, Math.round((1 - dist / (r + 0.5)) * 4));
          const tx = wx + dx;
          const tz = wz + dz;
          for (let dy = 3; dy >= -depth; dy--) {
            const ty = wy + dy;
            if (ty <= bounds.minY + 1 || ty > bounds.maxY) continue;
            const id = ctx.getVoxel(tx, ty, tz);
            if (id !== undefined && id !== VoxelId.Bedrock) {
              ctx.setVoxelFromSimulation(tx, ty, tz, VoxelId.Air);
            }
          }
        }
      }
      ctx.spellSystem.addBurst(wx + 0.5, wy + 1, wz + 0.5, 4.5, '#94a3b8', 0.6);
      return 'Carved terrain basin';
    }

    case 'oasis_bloom': {
      const r = 5;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const dist = Math.hypot(dx, dz);
          if (dist > r) continue;
          const tx = wx + dx;
          const tz = wz + dz;
          if (dist <= 1.8) {
            ctx.setVoxelFromSimulation(tx, wy, tz, VoxelId.Water);
            ctx.setVoxelFromSimulation(tx, Math.max(1, wy - 1), tz, VoxelId.Sand);
          } else {
            ctx.setVoxelFromSimulation(tx, wy, tz, VoxelId.Grass);
            if ((Math.abs(tx * 13 + tz * 7) % 4) === 0 && wy + 1 < bounds.maxY) {
              ctx.setVoxelFromSimulation(tx, wy + 1, tz, VoxelId.Wildflower);
            }
          }
        }
      }
      // Plant a small blossom tree on the oasis rim
      const tx = wx + 3;
      const tz = wz;
      for (let h = 1; h <= 4; h++) {
        if (wy + h < bounds.maxY) ctx.setVoxelFromSimulation(tx, wy + h, tz, VoxelId.BirchWood);
      }
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          if (wy + 4 < bounds.maxY) ctx.setVoxelFromSimulation(tx + ox, wy + 4, tz + oz, VoxelId.BlossomLeaves);
          if (wy + 5 < bounds.maxY && Math.abs(ox) + Math.abs(oz) <= 1) {
            ctx.setVoxelFromSimulation(tx + ox, wy + 5, tz + oz, VoxelId.BlossomLeaves);
          }
        }
      }
      ctx.spellSystem.addBurst(wx + 0.5, wy + 1.5, wz + 0.5, 5.5, '#22d3ee', 0.7);
      return 'Bloomed oasis spring';
    }

    case 'flood_spring': {
      ctx.setVoxelFromSimulation(wx, wy + 1, wz, VoxelId.Water);
      ctx.spellSystem.addBurst(wx + 0.5, wy + 1.5, wz + 0.5, 2.5, '#38bdf8', 0.5);
      return 'Created flowing water geyser';
    }

    case 'lava_eruption': {
      ctx.setVoxelFromSimulation(wx, wy, wz, VoxelId.DarkStone);
      ctx.setVoxelFromSimulation(wx, wy + 1, wz, VoxelId.Lava);
      ctx.spellSystem.addBurst(wx + 0.5, wy + 1.5, wz + 0.5, 3.0, '#f97316', 0.6);
      return 'Erupted volcanic lava vent';
    }

    case 'meteor': {
      ctx.spellSystem.castSpell(
        'meteor',
        wx,
        wy,
        wz,
        wx + 0.5,
        wy + 0.5,
        wz + 0.5,
        null,
        null,
        ctx,
        ctx.spawnManager.registry.getAll(),
        (k, x, y, z, opts) => ctx.spawnManager.spawnEntity(k, x, y, z, undefined, opts),
        ctx.factionManager,
      );
      return 'Called down Meteor Strike';
    }

    case 'lightning': {
      ctx.spellSystem.castSpell(
        'lightning',
        wx,
        wy,
        wz,
        wx + 0.5,
        wy + 0.5,
        wz + 0.5,
        null,
        null,
        ctx,
        ctx.spawnManager.registry.getAll(),
        (k, x, y, z, opts) => ctx.spawnManager.spawnEntity(k, x, y, z, undefined, opts),
        ctx.factionManager,
      );
      return 'Struck Sky Lightning';
    }

    case 'bless_all': {
      const rSq = 10 * 10;
      let count = 0;
      for (const ent of ctx.spawnManager.registry.getAll()) {
        if (ent.dead) continue;
        const d2 = (ent.x - wx) ** 2 + (ent.z - wz) ** 2;
        if (d2 <= rSq) {
          ent.hp = ent.maxHp;
          ent.mana = ent.maxMana;
          ent.energy = 1;
          count++;
        }
      }
      ctx.spellSystem.addBurst(wx + 0.5, wy + 1.5, wz + 0.5, 9, '#fde047', 0.8);
      return `Blessed ${count} creatures`;
    }

    case 'smite': {
      const rSq = 5.5 * 5.5;
      let smote = 0;
      const targets: WorldEntity[] = ctx.spawnManager.registry.getAll();
      for (const ent of targets) {
        if (ent.dead) continue;
        const d2 = (ent.x - wx) ** 2 + (ent.z - wz) ** 2;
        if (d2 <= rSq) {
          damageEntity(ent, 9999, ent.x - wx, ent.z - wz, {
            ignoreDefense: true,
            damageType: 'lightning',
            onDamagePopup: (p) => ctx.spellSystem.addDamagePopup(p),
          });
          smote++;
        }
      }
      ctx.spellSystem.addBurst(wx + 0.5, wy + 1.5, wz + 0.5, 5.5, '#f43f5e', 0.65);
      return `Smote ${smote} targets`;
    }

    case 'found_human':
      return foundRaceAt('human', wx, wy, wz, ctx);
    case 'found_elf':
      return foundRaceAt('elf', wx, wy, wz, ctx);
    case 'found_orc':
      return foundRaceAt('orc', wx, wy, wz, ctx);
    case 'found_dwarf':
      return foundRaceAt('dwarf', wx, wy, wz, ctx);
    case 'found_dragonoid':
      return foundRaceAt('dragonoid', wx, wy, wz, ctx);

    case 'spawn_fire_dragon':
      ctx.spawnManager.spawnEntity('fire_dragon', wx + 0.5, wy + 12, wz + 0.5, undefined, { role: 'dragon' });
      return 'Summoned Fire Dragon';
    case 'spawn_frost_dragon':
      ctx.spawnManager.spawnEntity('frost_dragon', wx + 0.5, wy + 12, wz + 0.5, undefined, { role: 'dragon' });
      return 'Summoned Frost Dragon';
    case 'spawn_crystal_dragon':
      ctx.spawnManager.spawnEntity('crystal_dragon', wx + 0.5, wy + 12, wz + 0.5, undefined, { role: 'dragon' });
      return 'Summoned Crystal Dragon';
  }
}
