import { VoxelId, type VoxelDefinition } from '../../types/voxel';

const INITIAL_VOXELS: VoxelDefinition[] = [
  {
    id: VoxelId.Air,
    name: 'Air',
    displayColor: '#000000',
    solid: false,
    transparent: true,
    liquid: false,
    collision: 'none',
    hardness: 0,
    lightEmission: 0,
    lightAbsorption: 0,
    category: 'empty',
    colorVariation: 0,
  },
  {
    id: VoxelId.Grass,
    name: 'Grass',
    displayColor: '#5da145',
    faceColors: {
      top: '#63aa49',
      side: '#6e5c3e',
      bottom: '#76573b',
    },
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 1,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'organic',
    colorVariation: 0.055,
    moistureRetention: 0.5,
    flammability: 0.35,
  },
  {
    id: VoxelId.Dirt,
    name: 'Dirt',
    displayColor: '#7a593c',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 1.2,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'soil',
    colorVariation: 0.05,
    moistureRetention: 0.6,
  },
  {
    id: VoxelId.Stone,
    name: 'Stone',
    displayColor: '#818792',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 4,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'rock',
    colorVariation: 0.045,
    geologicalClass: 'silicate',
  },
  {
    id: VoxelId.Sand,
    name: 'Sand',
    displayColor: '#e6cf8e',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 0.9,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'sediment',
    colorVariation: 0.04,
    moistureRetention: 0.15,
  },
  {
    id: VoxelId.Water,
    name: 'Water',
    displayColor: '#2589bd',
    faceColors: {
      top: '#2ca2d8',
      side: '#1f78ab',
      bottom: '#176291',
    },
    solid: false,
    transparent: true,
    liquid: true,
    collision: 'liquid',
    hardness: 0,
    lightEmission: 0,
    lightAbsorption: 2,
    category: 'liquid',
    colorVariation: 0.02,
    moistureRetention: 1.0,
  },
  {
    id: VoxelId.Gravel,
    name: 'Gravel',
    displayColor: '#98948d',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 1.5,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'sediment',
    colorVariation: 0.07,
  },
  {
    id: VoxelId.Snow,
    name: 'Snow',
    displayColor: '#eef4f8',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 0.6,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'snow_ice',
    colorVariation: 0.02,
    temperatureOffset: -0.35,
  },
  {
    id: VoxelId.Ice,
    name: 'Ice',
    displayColor: '#9bd7ee',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 1.8,
    lightEmission: 0,
    lightAbsorption: 6,
    category: 'snow_ice',
    colorVariation: 0.03,
    temperatureOffset: -0.5,
  },
  {
    id: VoxelId.Wood,
    name: 'Oak Wood',
    displayColor: '#6b4a2f',
    faceColors: {
      top: '#8c6642',
      side: '#634329',
      bottom: '#6b4a2f',
    },
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 2.5,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'vegetation',
    colorVariation: 0.04,
    flammability: 0.7,
  },
  {
    id: VoxelId.Leaves,
    name: 'Leaves',
    displayColor: '#3f8438',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 0.4,
    lightEmission: 0,
    lightAbsorption: 3,
    category: 'vegetation',
    colorVariation: 0.075,
    flammability: 0.85,
  },
  {
    id: VoxelId.Bedrock,
    name: 'Bedrock',
    displayColor: '#2c3038',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: Infinity,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'bedrock',
    colorVariation: 0.03,
  },
  {
    id: VoxelId.Clay,
    name: 'Clay',
    displayColor: '#9ba2ab',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 1.6,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'sediment',
    colorVariation: 0.035,
  },
  {
    id: VoxelId.Mud,
    name: 'Mud',
    displayColor: '#544234',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 0.9,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'soil',
    colorVariation: 0.045,
    moistureRetention: 0.85,
  },
  {
    id: VoxelId.DryGrass,
    name: 'Dry Grass',
    displayColor: '#b5a24a',
    faceColors: {
      top: '#bca84f',
      side: '#7d683d',
      bottom: '#76573b',
    },
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 0.9,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'organic',
    colorVariation: 0.055,
    flammability: 0.75,
  },
  {
    id: VoxelId.DarkStone,
    name: 'Dark Stone',
    displayColor: '#4c525e',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 5.5,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'rock',
    colorVariation: 0.04,
    geologicalClass: 'basalt',
  },
  {
    id: VoxelId.Sandstone,
    name: 'Sandstone',
    displayColor: '#d4b375',
    faceColors: {
      top: '#dcc082',
      side: '#c8a363',
      bottom: '#b89253',
    },
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 3.2,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'rock',
    colorVariation: 0.04,
    geologicalClass: 'sedimentary',
  },
  {
    id: VoxelId.Terracotta,
    name: 'Terracotta',
    displayColor: '#b56345',
    faceColors: {
      top: '#bf6d4f',
      side: '#a5563b',
      bottom: '#914931',
    },
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 3.0,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'rock',
    colorVariation: 0.045,
    geologicalClass: 'claystone',
  },
  {
    id: VoxelId.Granite,
    name: 'Granite',
    displayColor: '#9d8580',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 5.0,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'rock',
    colorVariation: 0.05,
    geologicalClass: 'igneous',
  },
  {
    id: VoxelId.Limestone,
    name: 'Limestone',
    displayColor: '#cfd2c7',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 3.4,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'rock',
    colorVariation: 0.035,
    geologicalClass: 'carbonate',
  },
  {
    id: VoxelId.MossyStone,
    name: 'Mossy Stone',
    displayColor: '#697a63',
    faceColors: {
      top: '#5f874f',
      side: '#6d7a67',
      bottom: '#72777e',
    },
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 3.8,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'rock',
    colorVariation: 0.05,
  },
  {
    id: VoxelId.CoalOre,
    name: 'Coal Ore',
    displayColor: '#363940',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 4.2,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'mineral',
    colorVariation: 0.05,
    flammability: 0.8,
    geologicalClass: 'carbon',
  },
  {
    id: VoxelId.IronOre,
    name: 'Iron Ore',
    displayColor: '#a67b63',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 4.8,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'mineral',
    colorVariation: 0.05,
    geologicalClass: 'ferrous',
  },
  {
    id: VoxelId.GlowCrystal,
    name: 'Glow Crystal',
    displayColor: '#2de2d6',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 2.8,
    lightEmission: 11,
    lightAbsorption: 4,
    category: 'mineral',
    colorVariation: 0.04,
    renderShape: 'crystal',
    geologicalClass: 'crystal',
  },
  {
    id: VoxelId.PineWood,
    name: 'Pine Wood',
    displayColor: '#4e3524',
    faceColors: {
      top: '#78573b',
      side: '#472f20',
      bottom: '#4e3524',
    },
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 2.5,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'vegetation',
    colorVariation: 0.04,
    flammability: 0.72,
  },
  {
    id: VoxelId.PineLeaves,
    name: 'Pine Needles',
    displayColor: '#29573f',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 0.45,
    lightEmission: 0,
    lightAbsorption: 3,
    category: 'vegetation',
    colorVariation: 0.06,
    flammability: 0.85,
  },
  {
    id: VoxelId.BirchWood,
    name: 'Birch Wood',
    displayColor: '#dfd9cc',
    faceColors: {
      top: '#bca882',
      side: '#dbd5c9',
      bottom: '#c9c1b2',
    },
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 2.4,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'vegetation',
    colorVariation: 0.06,
    flammability: 0.7,
  },
  {
    id: VoxelId.BlossomLeaves,
    name: 'Blossom Leaves',
    displayColor: '#f29bb8',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 0.4,
    lightEmission: 0,
    lightAbsorption: 2,
    category: 'vegetation',
    colorVariation: 0.065,
    flammability: 0.85,
  },
  {
    id: VoxelId.Cactus,
    name: 'Cactus',
    displayColor: '#3f873f',
    faceColors: {
      top: '#529c4d',
      side: '#3a7c3a',
      bottom: '#326c32',
    },
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 0.7,
    lightEmission: 0,
    lightAbsorption: 8,
    category: 'vegetation',
    colorVariation: 0.05,
  },
  {
    id: VoxelId.Lava,
    name: 'Lava',
    displayColor: '#ff5d1a',
    faceColors: {
      top: '#ff7b24',
      side: '#e8430c',
      bottom: '#c42e06',
    },
    solid: false,
    transparent: false,
    liquid: true,
    collision: 'liquid',
    hardness: 0,
    lightEmission: 14,
    lightAbsorption: 1,
    category: 'liquid',
    colorVariation: 0.06,
    temperatureOffset: 0.9,
  },
  {
    id: VoxelId.Wildflower,
    name: 'Wildflower',
    displayColor: '#f7c948',
    solid: false,
    transparent: true,
    liquid: false,
    collision: 'none',
    hardness: 0.1,
    lightEmission: 0,
    lightAbsorption: 0,
    category: 'vegetation',
    colorVariation: 0.08,
    renderShape: 'flora',
  },
  {
    id: VoxelId.Lantern,
    name: 'Lantern',
    displayColor: '#ffcf56',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 1.8,
    lightEmission: 15,
    lightAbsorption: 1,
    category: 'building',
    colorVariation: 0.02,
    renderShape: 'lantern',
  },
  {
    id: VoxelId.Planks,
    name: 'Timber Planks',
    displayColor: '#a87d4f',
    faceColors: {
      top: '#b38657',
      side: '#9c7143',
      bottom: '#8a6239',
    },
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 2.2,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'building',
    colorVariation: 0.035,
    flammability: 0.65,
  },
  {
    id: VoxelId.Cobblestone,
    name: 'Cobblestone',
    displayColor: '#767c85',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 4.5,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'building',
    colorVariation: 0.065,
  },
  {
    id: VoxelId.Brick,
    name: 'Terracotta Brick',
    displayColor: '#a84f3f',
    solid: true,
    transparent: false,
    liquid: false,
    collision: 'solid',
    hardness: 4.2,
    lightEmission: 0,
    lightAbsorption: 15,
    category: 'building',
    colorVariation: 0.04,
  },
  {
    id: VoxelId.Glass,
    name: 'Glass',
    displayColor: '#b9ebfa',
    solid: false,
    transparent: true,
    liquid: false,
    collision: 'solid',
    hardness: 0.6,
    lightEmission: 0,
    lightAbsorption: 1,
    category: 'building',
    colorVariation: 0.015,
  },
];

export class VoxelRegistry {
  private revision = 0;
  private readonly definitionsById: Array<VoxelDefinition | undefined> = [];
  private readonly definitionsByName = new Map<string, VoxelDefinition>();
  private readonly namespaceToId = new Map<string, number>();
  private readonly idToNamespace = new Map<number, string>();

  constructor(initial: VoxelDefinition[] = INITIAL_VOXELS) {
    for (const def of initial) {
      this.register(def);
    }
  }

  register(definition: VoxelDefinition, namespacedId?: string): void {
    definition = structuredClone(definition);
    if (definition.faceColors) Object.freeze(definition.faceColors);
    Object.freeze(definition);
    if (!Number.isInteger(definition.id) || definition.id < 0 || definition.id > 65535) {
      throw new Error('Voxel material IDs must be integers in the Uint16 range.');
    }
    const previous = this.definitionsById[definition.id];
    if (previous) {
      this.definitionsByName.delete(previous.name.toLowerCase());
      const oldNamespace = this.idToNamespace.get(definition.id);
      if (oldNamespace) this.namespaceToId.delete(oldNamespace);
    }
    this.definitionsById[definition.id] = definition;
    this.definitionsByName.set(definition.name.toLowerCase(), definition);
    const ns = namespacedId ?? this.defaultNamespacedId(definition);
    this.namespaceToId.set(ns, definition.id);
    this.idToNamespace.set(definition.id, ns);
    this.revision++;
  }

  getRevision(): number {
    return this.revision;
  }

  private defaultNamespacedId(def: VoxelDefinition): string {
    const slug = def.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (def.id === VoxelId.Air) return 'core:air';
    if (def.id === VoxelId.GlowCrystal || def.id === VoxelId.Lantern) return `fantasy:${slug}`;
    return `standard:${slug}`;
  }

  getNamespacedId(id: number): string | undefined {
    return this.idToNamespace.get(id);
  }

  resolveNamespacedId(namespacedId: string): number | undefined {
    return this.namespaceToId.get(namespacedId);
  }

  exportNamespaceMapping(): Record<string, number> {
    const map: Record<string, number> = {};
    for (const [ns, id] of this.namespaceToId.entries()) {
      map[ns] = id;
    }
    return map;
  }

  get(id: number): VoxelDefinition | undefined {
    return this.definitionsById[id];
  }

  getByName(name: string): VoxelDefinition | undefined {
    return this.definitionsByName.get(name.toLowerCase());
  }

  isSolid(id: number): boolean {
    const def = this.definitionsById[id];
    return def !== undefined && def.solid && (def.renderShape === undefined || def.renderShape === 'cube');
  }

  isCollidable(id: number): boolean {
    const def = this.definitionsById[id];
    return def !== undefined && def.collision === 'solid';
  }

  isTransparent(id: number): boolean {
    const def = this.definitionsById[id];
    return def === undefined || def.transparent;
  }

  isLiquid(id: number): boolean {
    const def = this.definitionsById[id];
    return def !== undefined && def.liquid;
  }

  isEmissive(id: number): boolean {
    const def = this.definitionsById[id];
    return def !== undefined && def.lightEmission > 0;
  }

  getAll(): VoxelDefinition[] {
    return this.definitionsById.filter((d): d is VoxelDefinition => d !== undefined);
  }

  getPlaceableMaterials(): VoxelDefinition[] {
    return this.getAll().filter((d) => d.id !== VoxelId.Air && d.id !== VoxelId.Bedrock);
  }
}

export const defaultVoxelRegistry = new VoxelRegistry();
