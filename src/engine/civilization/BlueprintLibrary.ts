import type { BlueprintBlock, BuildingType, RaceId } from '../../types/civilization';
import { VoxelId } from '../../types/voxel';

interface RacePalette {
  floor: number;
  wall: number;
  pillar: number;
  roof: number;
  light: number;
  accent: number;
}

const RACE_PALETTES: Record<RaceId, RacePalette> = {
  human: {
    floor: VoxelId.Cobblestone,
    wall: VoxelId.Planks,
    pillar: VoxelId.Wood,
    roof: VoxelId.Brick,
    light: VoxelId.Lantern,
    accent: VoxelId.Glass,
  },
  elf: {
    floor: VoxelId.MossyStone,
    wall: VoxelId.BirchWood,
    pillar: VoxelId.Wood,
    roof: VoxelId.BlossomLeaves,
    light: VoxelId.GlowCrystal,
    accent: VoxelId.Wildflower,
  },
  orc: {
    floor: VoxelId.DarkStone,
    wall: VoxelId.Terracotta,
    pillar: VoxelId.PineWood,
    roof: VoxelId.DarkStone,
    light: VoxelId.Lantern,
    accent: VoxelId.IronOre,
  },
  dwarf: {
    floor: VoxelId.Granite,
    wall: VoxelId.Brick,
    pillar: VoxelId.DarkStone,
    roof: VoxelId.Limestone,
    light: VoxelId.Lantern,
    accent: VoxelId.GlowCrystal,
  },
  dragonoid: {
    floor: VoxelId.DarkStone,
    wall: VoxelId.Granite,
    pillar: VoxelId.DarkStone,
    roof: VoxelId.Brick,
    light: VoxelId.GlowCrystal,
    accent: VoxelId.IronOre,
  },
};

function sortBottomUp(blocks: BlueprintBlock[]): BlueprintBlock[] {
  return blocks.sort((a, b) => a.dy - b.dy || a.dz - b.dz || a.dx - b.dx);
}

/**
 * Generates deterministic, bottom-up sorted 3D voxel building blueprints tailored to each race.
 */
export function getBuildingBlueprint(race: RaceId, buildingType: BuildingType): BlueprintBlock[] {
  const p = RACE_PALETTES[race];
  const blocks: BlueprintBlock[] = [];

  if (buildingType === 'cottage') {
    // 3x3 cozy dwelling with door, glass/accent window, pitched roof, and lantern
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        blocks.push({ dx, dy: 0, dz, voxelId: p.floor });
      }
    }
    for (let dy = 1; dy <= 2; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (Math.abs(dx) !== 1 && Math.abs(dz) !== 1) continue;
          if (dx === 0 && dz === 1) continue; // Front doorway
          const isCorner = Math.abs(dx) === 1 && Math.abs(dz) === 1;
          const isWindow = dy === 2 && !isCorner && dx === 0 && dz === -1;
          blocks.push({
            dx,
            dy,
            dz,
            voxelId: isCorner ? p.pillar : isWindow ? p.accent : p.wall,
          });
        }
      }
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        blocks.push({ dx, dy: 3, dz, voxelId: p.roof });
      }
    }
    blocks.push({ dx: 0, dy: 4, dz: 0, voxelId: p.roof });
    blocks.push({ dx: 1, dy: 2, dz: 2, voxelId: p.light });
    return sortBottomUp(blocks);
  }

  if (buildingType === 'watchtower') {
    // Tall 3x3 fortified spire with crenellations & glowing beacon top
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        blocks.push({ dx, dy: 0, dz, voxelId: p.floor });
      }
    }
    for (let dy = 1; dy <= 5; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (Math.abs(dx) !== 1 && Math.abs(dz) !== 1) continue;
          if (dy <= 2 && dx === 0 && dz === 1) continue; // Doorway
          const isCorner = Math.abs(dx) === 1 && Math.abs(dz) === 1;
          blocks.push({
            dx,
            dy,
            dz,
            voxelId: isCorner ? p.pillar : p.floor,
          });
        }
      }
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        blocks.push({ dx, dy: 6, dz, voxelId: p.wall });
      }
    }
    // Corner battlements + beacon
    blocks.push({ dx: -1, dy: 7, dz: -1, voxelId: p.roof });
    blocks.push({ dx: 1, dy: 7, dz: -1, voxelId: p.roof });
    blocks.push({ dx: -1, dy: 7, dz: 1, voxelId: p.roof });
    blocks.push({ dx: 1, dy: 7, dz: 1, voxelId: p.roof });
    blocks.push({ dx: 0, dy: 7, dz: 0, voxelId: p.light });
    return sortBottomUp(blocks);
  }

  if (buildingType === 'shrine') {
    // Crystal / sacred monument
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        blocks.push({ dx, dy: 0, dz, voxelId: p.floor });
      }
    }
    blocks.push({ dx: -1, dy: 1, dz: -1, voxelId: p.pillar });
    blocks.push({ dx: 1, dy: 1, dz: -1, voxelId: p.pillar });
    blocks.push({ dx: -1, dy: 1, dz: 1, voxelId: p.pillar });
    blocks.push({ dx: 1, dy: 1, dz: 1, voxelId: p.pillar });
    blocks.push({ dx: 0, dy: 1, dz: 0, voxelId: p.wall });
    blocks.push({ dx: 0, dy: 2, dz: 0, voxelId: VoxelId.GlowCrystal });
    return sortBottomUp(blocks);
  }

  if (buildingType === 'forge') {
    // Smithy / workshop with glowing hearth
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        blocks.push({ dx, dy: 0, dz, voxelId: p.floor });
      }
    }
    for (let dy = 1; dy <= 2; dy++) {
      blocks.push({ dx: -1, dy, dz: -1, voxelId: p.pillar });
      blocks.push({ dx: 1, dy, dz: -1, voxelId: p.pillar });
      blocks.push({ dx: 0, dy, dz: -1, voxelId: p.floor });
    }
    blocks.push({ dx: 0, dy: 1, dz: 0, voxelId: p.light });
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        blocks.push({ dx, dy: 3, dz, voxelId: p.roof });
      }
    }
    return sortBottomUp(blocks);
  }

  // 'town_hall': 5x5 grand central keep/hall
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      blocks.push({ dx, dy: 0, dz, voxelId: p.floor });
    }
  }
  for (let dy = 1; dy <= 3; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        if (Math.abs(dx) !== 2 && Math.abs(dz) !== 2) continue;
        if (dy <= 2 && Math.abs(dx) <= 0 && dz === 2) continue; // Grand entrance
        const isCorner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
        const isWindow = dy === 2 && !isCorner && (dx === 0 || dz === 0);
        blocks.push({
          dx,
          dy,
          dz,
          voxelId: isCorner ? p.pillar : isWindow ? p.accent : p.wall,
        });
      }
    }
  }
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      blocks.push({ dx, dy: 4, dz, voxelId: p.roof });
    }
  }
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      blocks.push({ dx, dy: 5, dz, voxelId: p.roof });
    }
  }
  blocks.push({ dx: 0, dy: 6, dz: 0, voxelId: p.light });
  blocks.push({ dx: -1, dy: 1, dz: 3, voxelId: p.light });
  blocks.push({ dx: 1, dy: 1, dz: 3, voxelId: p.light });
  return sortBottomUp(blocks);
}

export const BUILDING_COSTS: Record<BuildingType, { wood: number; stone: number }> = {
  town_hall: { wood: 14, stone: 12 },
  cottage: { wood: 8, stone: 4 },
  watchtower: { wood: 6, stone: 10 },
  forge: { wood: 6, stone: 8 },
  shrine: { wood: 4, stone: 8 },
};
