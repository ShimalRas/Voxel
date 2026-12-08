export const VoxelId = {
  Air: 0,
  Grass: 1,
  Dirt: 2,
  Stone: 3,
  Sand: 4,
  Water: 5,
  Gravel: 6,
  Snow: 7,
  Ice: 8,
  Wood: 9,
  Leaves: 10,
  Bedrock: 11,
  Clay: 12,
  Mud: 13,
  DryGrass: 14,
  DarkStone: 15,
  Sandstone: 16,
  Terracotta: 17,
  Granite: 18,
  Limestone: 19,
  MossyStone: 20,
  CoalOre: 21,
  IronOre: 22,
  GlowCrystal: 23,
  PineWood: 24,
  PineLeaves: 25,
  BirchWood: 26,
  BlossomLeaves: 27,
  Cactus: 28,
  Lava: 29,
  Wildflower: 30,
  Lantern: 31,
  Planks: 32,
  Cobblestone: 33,
  Brick: 34,
  Glass: 35,
} as const;

export type VoxelIdValue = number;

export type VoxelCategory =
  | 'empty'
  | 'organic'
  | 'soil'
  | 'rock'
  | 'sediment'
  | 'liquid'
  | 'snow_ice'
  | 'vegetation'
  | 'bedrock'
  | 'mineral'
  | 'building';

export type CollisionBehavior = 'none' | 'solid' | 'liquid';

export type VoxelRenderShape = 'cube' | 'flora' | 'crystal' | 'lantern';

export interface FaceColors {
  top?: string;
  side?: string;
  bottom?: string;
}

export interface VoxelDefinition {
  id: number;
  name: string;
  displayColor: string;
  solid: boolean;
  transparent: boolean;
  liquid: boolean;
  collision: CollisionBehavior;
  hardness: number;
  lightEmission: number;
  lightAbsorption: number;
  category: VoxelCategory;
  colorVariation: number;
  faceColors?: FaceColors;
  renderShape?: VoxelRenderShape;

  // Reserved for Phase 2+ simulation
  temperatureOffset?: number;
  moistureRetention?: number;
  flammability?: number;
  geologicalClass?: string;
}
