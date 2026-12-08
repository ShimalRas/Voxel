import type { BiomeId } from '../../types/biome';
import type { ChunkMeshData } from '../../types/chunk';
import type { VisualizationMode } from '../../types/visualization';
import { VoxelId } from '../../types/voxel';
import type { AOQuality, WorldConfig } from '../../types/world';
import { localToIndex } from '../coordinates/Coordinates';
import { getBiomeDefinition } from '../generation/biomes/BiomeClassifier';
import { hash2D, hash3D, hashSeed } from '../generation/noise/PRNG';
import { WorldGenerator, type ColumnDiagnosticInfo } from '../generation/WorldGenerator';
import {
  elevationToRgb,
  hexToRgb01,
  humidityToRgb,
  lerpColor,
  temperatureToRgb,
  type RGB,
} from '../utilities/ColorUtils';
import { defaultVoxelRegistry, type VoxelRegistry } from '../voxels/VoxelRegistry';

export type BoundaryFace = 'posX' | 'negX' | 'posY' | 'negY' | 'posZ' | 'negZ';

/**
 * Extracts a compact S x S 1-voxel boundary slab from a chunk's Uint16Array
 * to minimize worker IPC structured-clone overhead (2 KB instead of 64 KB).
 */
export function extractBoundarySlab(
  data: Uint16Array,
  chunkSize: number,
  face: BoundaryFace,
): Uint16Array {
  const S = chunkSize;
  const slab = new Uint16Array(S * S);

  switch (face) {
    case 'negX':
      for (let ly = 0; ly < S; ly++) {
        for (let lz = 0; lz < S; lz++) {
          slab[lz + S * ly] = data[localToIndex(S - 1, ly, lz, S)];
        }
      }
      break;
    case 'posX':
      for (let ly = 0; ly < S; ly++) {
        for (let lz = 0; lz < S; lz++) {
          slab[lz + S * ly] = data[localToIndex(0, ly, lz, S)];
        }
      }
      break;
    case 'negY':
      for (let lz = 0; lz < S; lz++) {
        for (let lx = 0; lx < S; lx++) {
          slab[lx + S * lz] = data[localToIndex(lx, S - 1, lz, S)];
        }
      }
      break;
    case 'posY':
      for (let lz = 0; lz < S; lz++) {
        for (let lx = 0; lx < S; lx++) {
          slab[lx + S * lz] = data[localToIndex(lx, 0, lz, S)];
        }
      }
      break;
    case 'negZ':
      for (let ly = 0; ly < S; ly++) {
        for (let lx = 0; lx < S; lx++) {
          slab[lx + S * ly] = data[localToIndex(lx, ly, S - 1, S)];
        }
      }
      break;
    case 'posZ':
      for (let ly = 0; ly < S; ly++) {
        for (let lx = 0; lx < S; lx++) {
          slab[lx + S * ly] = data[localToIndex(lx, ly, 0, S)];
        }
      }
      break;
  }

  return slab;
}

export interface GreedyMeshInput {
  cx: number;
  cy: number;
  cz: number;
  chunkSize: number;
  voxelSize: number;
  worldHeight: number;
  aoQuality: AOQuality;
  visualizationMode: VisualizationMode;
  config?: WorldConfig;
  generator?: WorldGenerator;
  centerData: Uint16Array;
  posXData: Uint16Array | null;
  negXData: Uint16Array | null;
  posYData: Uint16Array | null;
  negYData: Uint16Array | null;
  posZData: Uint16Array | null;
  negZData: Uint16Array | null;
  registry?: VoxelRegistry;
}

const FACE_SHADING = {
  posY: 1.0,
  negY: 0.56,
  posX: 0.88,
  negX: 0.78,
  posZ: 0.84,
  negZ: 0.72,
} as const;

const AO_CURVE_HIGH = [0.48, 0.68, 0.85, 1.0];
const AO_CURVE_LOW = [0.72, 0.82, 0.91, 1.0];

const FLOWER_PALETTE: RGB[] = [
  { r: 0.98, g: 0.82, b: 0.24 }, // Marigold
  { r: 0.95, g: 0.36, b: 0.42 }, // Wild Poppy
  { r: 0.44, g: 0.74, b: 0.98 }, // Bluebell
  { r: 0.82, g: 0.56, b: 0.96 }, // Lavender
  { r: 0.97, g: 0.95, b: 0.92 }, // Daisy
];

const BIOME_BUCKET_INDEX: Record<BiomeId, number> = {
  ocean: 0,
  beach: 1,
  plains: 2,
  grassland: 3,
  temperate_forest: 4,
  dense_forest: 5,
  tropical_rainforest: 6,
  desert: 7,
  savanna: 8,
  taiga: 9,
  tundra: 10,
  mountain: 11,
  snowy_mountain: 12,
  swamp: 13,
};

class MeshBuffer {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  indices: number[] = [];
  vertexCount = 0;

  pushQuad(
    c0: [number, number, number],
    c1: [number, number, number],
    c2: [number, number, number],
    c3: [number, number, number],
    normal: [number, number, number],
    r: number,
    g: number,
    b: number,
    aoFactors: [number, number, number, number],
    aoRaw: [number, number, number, number],
    flipOrder: boolean,
  ): void {
    const base = this.vertexCount;
    const corners = [c0, c1, c2, c3];
    for (let i = 0; i < 4; i++) {
      this.positions.push(corners[i][0], corners[i][1], corners[i][2]);
      this.normals.push(normal[0], normal[1], normal[2]);
      const f = aoFactors[i];
      this.colors.push(r * f, g * f, b * f);
    }

    const flipDiag = aoRaw[0] + aoRaw[2] < aoRaw[1] + aoRaw[3];

    if (!flipOrder) {
      if (!flipDiag) {
        this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      } else {
        this.indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
      }
    } else {
      if (!flipDiag) {
        this.indices.push(base, base + 3, base + 2, base, base + 2, base + 1);
      } else {
        this.indices.push(base + 3, base + 2, base + 1, base + 3, base + 1, base);
      }
    }

    this.vertexCount += 4;
  }

  /**
   * Emits a self-contained 3D cuboid inside the chunk geometry (used for micro-voxel flora, crystals, lanterns).
   */
  pushBox(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    r: number,
    g: number,
    b: number,
  ): void {
    const uniformAO: [number, number, number, number] = [1, 1, 1, 1];
    const rawAO: [number, number, number, number] = [3, 3, 3, 3];

    // +Y
    this.pushQuad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], r, g, b, uniformAO, rawAO, false);
    // -Y
    this.pushQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], r * 0.65, g * 0.65, b * 0.65, uniformAO, rawAO, false);
    // +X
    this.pushQuad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], r * 0.9, g * 0.9, b * 0.9, uniformAO, rawAO, false);
    // -X
    this.pushQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], r * 0.8, g * 0.8, b * 0.8, uniformAO, rawAO, false);
    // +Z
    this.pushQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], r * 0.86, g * 0.86, b * 0.86, uniformAO, rawAO, false);
    // -Z
    this.pushQuad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [0, 0, -1], r * 0.74, g * 0.74, b * 0.74, uniformAO, rawAO, false);
  }

  toTypedArrays(): {
    positions: Float32Array;
    normals: Float32Array;
    colors: Float32Array;
    indices: Uint32Array;
    triangles: number;
  } {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      colors: new Float32Array(this.colors),
      indices: new Uint32Array(this.indices),
      triangles: this.indices.length / 3,
    };
  }
}

/**
 * Material-aware greedy mesher with hidden-face culling, separate opaque / transparent / emissive passes,
 * water depth/shoreline shading, 3D micro-voxel flora/crystal/lantern geometry, and 4-corner vertex AO.
 */
export function buildChunkMesh(input: GreedyMeshInput): ChunkMeshData {
  const S = input.chunkSize;
  const P = S + 2;
  const slabLen = S * S;
  const voxelSize = input.voxelSize;
  const registry = input.registry ?? defaultVoxelRegistry;

  const halo = new Uint16Array(P * P * P);
  const haloIdx = (hx: number, hy: number, hz: number): number => hx + P * (hz + P * hy);

  const center = input.centerData;
  let hasOpaqueCube = false;
  let hasTransparentCube = false;
  let hasEmissiveCube = false;
  let hasNonCubeShape = false;

  for (let ly = 0; ly < S; ly++) {
    for (let lz = 0; lz < S; lz++) {
      const srcRow = localToIndex(0, ly, lz, S);
      const dstRow = haloIdx(1, ly + 1, lz + 1);
      for (let lx = 0; lx < S; lx++) {
        const id = center[srcRow + lx];
        halo[dstRow + lx] = id;
        if (id !== 0) {
          if (id === VoxelId.Water || id === VoxelId.Glass) {
            hasTransparentCube = true;
          } else if (id === VoxelId.Lava) {
            hasEmissiveCube = true;
          } else if (
            id === VoxelId.Wildflower ||
            id === VoxelId.GlowCrystal ||
            id === VoxelId.Lantern
          ) {
            hasNonCubeShape = true;
          } else {
            const def = registry.get(id);
            if (def?.renderShape && def.renderShape !== 'cube') {
              hasNonCubeShape = true;
            } else if (def?.solid) {
              hasOpaqueCube = true;
            }
          }
        }
      }
    }
  }

  if (input.negXData) {
    const isSlab = input.negXData.length === slabLen;
    for (let ly = 0; ly < S; ly++) {
      for (let lz = 0; lz < S; lz++) {
        halo[haloIdx(0, ly + 1, lz + 1)] = isSlab
          ? input.negXData[lz + S * ly]
          : input.negXData[localToIndex(S - 1, ly, lz, S)];
      }
    }
  }
  if (input.posXData) {
    const isSlab = input.posXData.length === slabLen;
    for (let ly = 0; ly < S; ly++) {
      for (let lz = 0; lz < S; lz++) {
        halo[haloIdx(S + 1, ly + 1, lz + 1)] = isSlab
          ? input.posXData[lz + S * ly]
          : input.posXData[localToIndex(0, ly, lz, S)];
      }
    }
  }
  if (input.negYData) {
    const isSlab = input.negYData.length === slabLen;
    for (let lz = 0; lz < S; lz++) {
      for (let lx = 0; lx < S; lx++) {
        halo[haloIdx(lx + 1, 0, lz + 1)] = isSlab
          ? input.negYData[lx + S * lz]
          : input.negYData[localToIndex(lx, S - 1, lz, S)];
      }
    }
  }
  if (input.posYData) {
    const isSlab = input.posYData.length === slabLen;
    for (let lz = 0; lz < S; lz++) {
      for (let lx = 0; lx < S; lx++) {
        halo[haloIdx(lx + 1, S + 1, lz + 1)] = isSlab
          ? input.posYData[lx + S * lz]
          : input.posYData[localToIndex(lx, 0, lz, S)];
      }
    }
  }
  if (input.negZData) {
    const isSlab = input.negZData.length === slabLen;
    for (let ly = 0; ly < S; ly++) {
      for (let lx = 0; lx < S; lx++) {
        halo[haloIdx(lx + 1, ly + 1, 0)] = isSlab
          ? input.negZData[lx + S * ly]
          : input.negZData[localToIndex(lx, ly, S - 1, S)];
      }
    }
  }
  if (input.posZData) {
    const isSlab = input.posZData.length === slabLen;
    for (let ly = 0; ly < S; ly++) {
      for (let lx = 0; lx < S; lx++) {
        halo[haloIdx(lx + 1, ly + 1, S + 1)] = isSlab
          ? input.posZData[lx + S * ly]
          : input.posZData[localToIndex(lx, ly, 0, S)];
      }
    }
  }

  const cachedGen =
    input.generator ?? (input.config ? new WorldGenerator(input.config) : null);
  const columnCache: Array<ColumnDiagnosticInfo | undefined> | null = cachedGen
    ? new Array(slabLen)
    : null;
  const baseWx = input.cx * S;
  const baseWz = input.cz * S;

  const getColumnInfo = (lx: number, lz: number): ColumnDiagnosticInfo | null => {
    if (!cachedGen || !columnCache) return null;
    const idx = lx + lz * S;
    let info = columnCache[idx];
    if (!info) {
      info = cachedGen.sampleColumnInfo(baseWx + lx, baseWz + lz);
      columnCache[idx] = info;
    }
    return info;
  };

  const seedInt = input.config ? hashSeed(input.config.seed) : 1337;
  const opaqueBuf = new MeshBuffer();
  const transparentBuf = new MeshBuffer();
  const emissiveBuf = new MeshBuffer();

  const isOpaqueCube = (id: number): boolean => registry.isSolid(id);
  const isWaterVoxel = (id: number): boolean => id === VoxelId.Water;
  const isGlassVoxel = (id: number): boolean => id === VoxelId.Glass;
  const isLavaVoxel = (id: number): boolean => id === VoxelId.Lava;

  const aoCurve = input.aoQuality === 'high' ? AO_CURVE_HIGH : AO_CURVE_LOW;
  const computeCornerAO = (
    hx: number,
    hy: number,
    hz: number,
    du: [number, number, number],
    dv: [number, number, number],
  ): number => {
    if (input.aoQuality === 'off') return 3;
    const s1 = isOpaqueCube(halo[haloIdx(hx + du[0], hy + du[1], hz + du[2])]) ? 1 : 0;
    const s2 = isOpaqueCube(halo[haloIdx(hx + dv[0], hy + dv[1], hz + dv[2])]) ? 1 : 0;
    if (s1 && s2) return 0;
    const c = isOpaqueCube(halo[haloIdx(hx + du[0] + dv[0], hy + du[1] + dv[1], hz + du[2] + dv[2])]) ? 1 : 0;
    return 3 - (s1 + s2 + c);
  };

  const mask = new Int32Array(slabLen);
  const maskColorR = new Float32Array(slabLen);
  const maskColorG = new Float32Array(slabLen);
  const maskColorB = new Float32Array(slabLen);
  const maskAO = new Uint8Array(slabLen);

  const worldOriginX = input.cx * S * voxelSize;
  const worldOriginY = input.cy * S * voxelSize;
  const worldOriginZ = input.cz * S * voxelSize;

  const computeWaterColor = (lx: number, ly: number, lz: number): { rgb: RGB; bucket: number } => {
    const hx = lx + 1;
    const hy = ly + 1;
    const hz = lz + 1;

    // Check immediate shoreline contact
    const touchesShore =
      isOpaqueCube(halo[haloIdx(hx - 1, hy, hz)]) ||
      isOpaqueCube(halo[haloIdx(hx + 1, hy, hz)]) ||
      isOpaqueCube(halo[haloIdx(hx, hy, hz - 1)]) ||
      isOpaqueCube(halo[haloIdx(hx, hy, hz + 1)]);

    // Estimate shallow depth up to 4 blocks down
    let depth = 4;
    for (let d = 1; d <= 3; d++) {
      if (hy - d < 0) break;
      const below = halo[haloIdx(hx, hy - d, hz)];
      if (isOpaqueCube(below)) {
        depth = d;
        break;
      }
    }

    if (touchesShore) {
      return { rgb: hexToRgb01('#54d3eb'), bucket: 3 };
    }
    if (depth === 1) {
      return { rgb: hexToRgb01('#3abde0'), bucket: 2 };
    }
    if (depth === 2) {
      return { rgb: hexToRgb01('#289dcf'), bucket: 1 };
    }
    return { rgb: hexToRgb01('#1b7bb5'), bucket: 0 };
  };

  const resolveFaceColor = (
    voxelId: number,
    lx: number,
    ly: number,
    lz: number,
    axis: number,
    dir: number,
    isSurfaceLiquidSide: boolean,
  ): { rgb: RGB; bucket: number } => {
    const wy = input.cy * S + ly;
    const wx = input.cx * S + lx;
    const wz = input.cz * S + lz;

    if (input.visualizationMode === 'elevation') {
      const rgb = elevationToRgb(wy / Math.max(1, input.worldHeight - 1));
      return { rgb, bucket: Math.min(255, wy) };
    }

    if (input.visualizationMode === 'resources') {
      if (voxelId === VoxelId.CoalOre) return { rgb: { r: 0.14, g: 0.15, b: 0.18 }, bucket: 1 };
      if (voxelId === VoxelId.IronOre) return { rgb: { r: 0.94, g: 0.62, b: 0.24 }, bucket: 2 };
      if (voxelId === VoxelId.GlowCrystal) return { rgb: { r: 0.12, g: 0.96, b: 0.92 }, bucket: 3 };
      if (voxelId === VoxelId.Lava) return { rgb: { r: 1.0, g: 0.35, b: 0.08 }, bucket: 4 };
      if (voxelId === VoxelId.Water) return { rgb: { r: 0.16, g: 0.42, b: 0.62 }, bucket: 5 };
      return { rgb: { r: 0.42, g: 0.46, b: 0.52 }, bucket: 0 };
    }

    const needsClimateCol =
      input.visualizationMode === 'biome' ||
      input.visualizationMode === 'temperature' ||
      input.visualizationMode === 'humidity';
    const needsBiomeTint =
      input.visualizationMode === 'natural' &&
      ((voxelId === VoxelId.Grass && axis === 1 && dir === 1) || voxelId === VoxelId.Leaves);

    const colInfo =
      needsClimateCol || needsBiomeTint ? getColumnInfo(lx, lz) : null;

    if (input.visualizationMode === 'biome' && colInfo) {
      const bDef = getBiomeDefinition(colInfo.biome);
      const baseRgb = voxelId === VoxelId.Water ? hexToRgb01('#2178ad') : hexToRgb01(bDef.mapColor);
      return {
        rgb: baseRgb,
        bucket: BIOME_BUCKET_INDEX[colInfo.biome] + (isSurfaceLiquidSide ? 32 : 0),
      };
    }

    if (input.visualizationMode === 'temperature' && colInfo) {
      const q = Math.round(colInfo.temperature * 24);
      const rgb =
        voxelId === VoxelId.Water
          ? lerpColor(hexToRgb01('#1b5b82'), temperatureToRgb(colInfo.temperature), 0.35)
          : temperatureToRgb(colInfo.temperature);
      return { rgb, bucket: q + (isSurfaceLiquidSide ? 32 : 0) };
    }

    if (input.visualizationMode === 'humidity' && colInfo) {
      const q = Math.round(colInfo.humidity * 24);
      const rgb =
        voxelId === VoxelId.Water
          ? lerpColor(hexToRgb01('#1b5b82'), humidityToRgb(colInfo.humidity), 0.35)
          : humidityToRgb(colInfo.humidity);
      return { rgb, bucket: q + (isSurfaceLiquidSide ? 32 : 0) };
    }

    if (voxelId === VoxelId.Water) {
      return computeWaterColor(lx, ly, lz);
    }

    const def = registry.get(voxelId);
    if (!def) return { rgb: { r: 1, g: 0, b: 1 }, bucket: 0 };

    let hex = def.displayColor;
    if (def.faceColors) {
      if (axis === 1 && dir === 1 && def.faceColors.top) {
        hex = def.faceColors.top;
      } else if (axis === 1 && dir === -1 && def.faceColors.bottom) {
        hex = def.faceColors.bottom;
      } else if (def.faceColors.side) {
        hex = def.faceColors.side;
      }
    }

    let rgb = hexToRgb01(hex);
    let bucket = isSurfaceLiquidSide ? 1 : 0;

    if (colInfo) {
      const bDef = getBiomeDefinition(colInfo.biome);
      const bIdx = BIOME_BUCKET_INDEX[colInfo.biome];
      if (voxelId === VoxelId.Grass && axis === 1 && dir === 1) {
        rgb = lerpColor(rgb, hexToRgb01(bDef.grassTint), 0.65);
        bucket = bIdx;
      } else if (voxelId === VoxelId.Leaves) {
        rgb = lerpColor(rgb, hexToRgb01(bDef.foliageTint), 0.72);
        bucket = bIdx;
      }
    }

    if (def.colorVariation > 0) {
      const h = hash3D(seedInt, wx, wy, wz);
      const step = h < 0.33 ? -1 : h > 0.66 ? 1 : 0;
      bucket = (bucket << 2) | (step + 1);
      if (step !== 0) {
        const delta = step * def.colorVariation;
        rgb = {
          r: Math.min(1, Math.max(0, rgb.r + delta)),
          g: Math.min(1, Math.max(0, rgb.g + delta)),
          b: Math.min(1, Math.max(0, rgb.b + delta)),
        };
      }
    }

    return { rgb, bucket };
  };

  // Emit non-cube 3D micro-voxel geometry (flora, glow crystals, lanterns)
  if (hasNonCubeShape) for (let ly = 0; ly < S; ly++) {
    for (let lz = 0; lz < S; lz++) {
      for (let lx = 0; lx < S; lx++) {
        const voxelId = halo[haloIdx(lx + 1, ly + 1, lz + 1)];
        if (voxelId === VoxelId.Air) continue;

        const def = registry.get(voxelId);
        const shape = def?.renderShape;
        if (!shape || shape === 'cube') continue;

        const rx = worldOriginX + lx * voxelSize;
        const ry = worldOriginY + ly * voxelSize;
        const rz = worldOriginZ + lz * voxelSize;
        const wx = input.cx * S + lx;
        const wz = input.cz * S + lz;
        const h = hash2D(seedInt ^ 0x45d9f3b, wx, wz);

        if (shape === 'flora') {
          const ox = (0.28 + h * 0.34) * voxelSize;
          const oz = (0.28 + hash2D(seedInt ^ 0x119de1f3, wx, wz) * 0.34) * voxelSize;
          const petal = FLOWER_PALETTE[Math.floor(h * FLOWER_PALETTE.length) % FLOWER_PALETTE.length];
          // Stem
          opaqueBuf.pushBox(
            rx + ox,
            ry,
            rz + oz,
            rx + ox + 0.12 * voxelSize,
            ry + 0.38 * voxelSize,
            rz + oz + 0.12 * voxelSize,
            0.28,
            0.62,
            0.24,
          );
          // Blossom head
          opaqueBuf.pushBox(
            rx + ox - 0.1 * voxelSize,
            ry + 0.36 * voxelSize,
            rz + oz - 0.1 * voxelSize,
            rx + ox + 0.22 * voxelSize,
            ry + 0.56 * voxelSize,
            rz + oz + 0.22 * voxelSize,
            petal.r,
            petal.g,
            petal.b,
          );
          // Secondary small sprout
          opaqueBuf.pushBox(
            rx + ox + 0.22 * voxelSize,
            ry,
            rz + oz - 0.14 * voxelSize,
            rx + ox + 0.36 * voxelSize,
            ry + 0.25 * voxelSize,
            rz + oz,
            0.34,
            0.7,
            0.28,
          );
        } else if (shape === 'crystal') {
          const cCol =
            input.visualizationMode === 'resources'
              ? { r: 0.15, g: 1.0, b: 0.95 }
              : { r: 0.22, g: 0.92, b: 0.88 };
          // Central spire
          emissiveBuf.pushBox(
            rx + 0.34 * voxelSize,
            ry,
            rz + 0.34 * voxelSize,
            rx + 0.66 * voxelSize,
            ry + 0.92 * voxelSize,
            rz + 0.66 * voxelSize,
            cCol.r,
            cCol.g,
            cCol.b,
          );
          // Side shards
          emissiveBuf.pushBox(
            rx + 0.14 * voxelSize,
            ry,
            rz + 0.48 * voxelSize,
            rx + 0.36 * voxelSize,
            ry + 0.58 * voxelSize,
            rz + 0.72 * voxelSize,
            cCol.r * 0.85,
            cCol.g * 0.9,
            cCol.b,
          );
          emissiveBuf.pushBox(
            rx + 0.6 * voxelSize,
            ry,
            rz + 0.18 * voxelSize,
            rx + 0.82 * voxelSize,
            ry + 0.64 * voxelSize,
            rz + 0.42 * voxelSize,
            cCol.r * 0.9,
            cCol.g * 0.95,
            cCol.b,
          );
        } else if (shape === 'lantern') {
          // Dark iron base & top cap
          opaqueBuf.pushBox(
            rx + 0.22 * voxelSize,
            ry,
            rz + 0.22 * voxelSize,
            rx + 0.78 * voxelSize,
            ry + 0.16 * voxelSize,
            rz + 0.78 * voxelSize,
            0.18,
            0.2,
            0.24,
          );
          opaqueBuf.pushBox(
            rx + 0.22 * voxelSize,
            ry + 0.72 * voxelSize,
            rz + 0.22 * voxelSize,
            rx + 0.78 * voxelSize,
            ry + 0.86 * voxelSize,
            rz + 0.78 * voxelSize,
            0.18,
            0.2,
            0.24,
          );
          // Warm glowing lantern core
          emissiveBuf.pushBox(
            rx + 0.27 * voxelSize,
            ry + 0.16 * voxelSize,
            rz + 0.27 * voxelSize,
            rx + 0.73 * voxelSize,
            ry + 0.72 * voxelSize,
            rz + 0.73 * voxelSize,
            1.0,
            0.84,
            0.36,
          );
        }
      }
    }
  }

  // Run three greedy cube passes: 0 = opaque, 1 = transparent (water/glass), 2 = emissive (lava)
  for (let pass = 0; pass < 3; pass++) {
    if (pass === 0 && !hasOpaqueCube) continue;
    if (pass === 1 && !hasTransparentCube) continue;
    if (pass === 2 && !hasEmissiveCube) continue;
    const isTransparentPass = pass === 1;
    const isEmissivePass = pass === 2;
    const targetBuf = isEmissivePass
      ? emissiveBuf
      : isTransparentPass
        ? transparentBuf
        : opaqueBuf;

    for (let axis = 0; axis < 3; axis++) {
      const uAxis = (axis + 1) % 3;
      const vAxis = (axis + 2) % 3;

      const posU: [number, number, number] = [0, 0, 0];
      const posV: [number, number, number] = [0, 0, 0];
      posU[uAxis] = 1;
      posV[vAxis] = 1;
      const negU: [number, number, number] = [-posU[0], -posU[1], -posU[2]];
      const negV: [number, number, number] = [-posV[0], -posV[1], -posV[2]];

      for (const dir of [1, -1] as const) {
        const normal: [number, number, number] = [0, 0, 0];
        normal[axis] = dir;

        let faceShade = 1.0;
        if (!isEmissivePass) {
          if (axis === 1) faceShade = dir === 1 ? FACE_SHADING.posY : FACE_SHADING.negY;
          else if (axis === 0) faceShade = dir === 1 ? FACE_SHADING.posX : FACE_SHADING.negX;
          else faceShade = dir === 1 ? FACE_SHADING.posZ : FACE_SHADING.negZ;
        }

        for (let slice = 0; slice < S; slice++) {
          mask.fill(0);

          const coord = [0, 0, 0];
          const nCoord = [0, 0, 0];

          for (let v = 0; v < S; v++) {
            for (let u = 0; u < S; u++) {
              coord[axis] = slice;
              coord[uAxis] = u;
              coord[vAxis] = v;

              const lx = coord[0];
              const ly = coord[1];
              const lz = coord[2];

              const voxelId = halo[haloIdx(lx + 1, ly + 1, lz + 1)];
              if (voxelId === VoxelId.Air) continue;

              const matchesPass = isEmissivePass
                ? isLavaVoxel(voxelId)
                : isTransparentPass
                  ? isWaterVoxel(voxelId) || isGlassVoxel(voxelId)
                  : isOpaqueCube(voxelId);
              if (!matchesPass) continue;

              nCoord[0] = lx + 1 + normal[0];
              nCoord[1] = ly + 1 + normal[1];
              nCoord[2] = lz + 1 + normal[2];
              const neighborId = halo[haloIdx(nCoord[0], nCoord[1], nCoord[2])];

              if (isEmissivePass) {
                if (isOpaqueCube(neighborId) || isLavaVoxel(neighborId)) continue;
              } else if (isTransparentPass) {
                if (isOpaqueCube(neighborId) || neighborId === voxelId) continue;
              } else {
                if (isOpaqueCube(neighborId)) continue;
              }

              const isLiquid = isWaterVoxel(voxelId) || isLavaVoxel(voxelId);
              let isSurfaceLiquidSide = false;
              if (isLiquid && axis !== 1) {
                const aboveId = halo[haloIdx(lx + 1, ly + 2, lz + 1)];
                isSurfaceLiquidSide = aboveId !== voxelId && !isOpaqueCube(aboveId);
              }

              let ao0 = 3;
              let ao1 = 3;
              let ao2 = 3;
              let ao3 = 3;

              if (!isTransparentPass && !isEmissivePass && input.aoQuality !== 'off') {
                const ax = nCoord[0];
                const ay = nCoord[1];
                const az = nCoord[2];
                ao0 = computeCornerAO(ax, ay, az, negU, negV);
                ao1 = computeCornerAO(ax, ay, az, posU, negV);
                ao2 = computeCornerAO(ax, ay, az, posU, posV);
                ao3 = computeCornerAO(ax, ay, az, negU, posV);
              }

              const aoPacked = ao0 | (ao1 << 2) | (ao2 << 4) | (ao3 << 6);
              const { rgb, bucket } = resolveFaceColor(
                voxelId,
                lx,
                ly,
                lz,
                axis,
                dir,
                isSurfaceLiquidSide,
              );

              const mIdx = u + v * S;
              mask[mIdx] =
                (voxelId & 0xff) |
                ((bucket & 0xff) << 8) |
                ((aoPacked & 0xff) << 16) |
                (isSurfaceLiquidSide ? 1 << 24 : 0) |
                (isLiquid ? 1 << 25 : 0);
              maskColorR[mIdx] = rgb.r * faceShade;
              maskColorG[mIdx] = rgb.g * faceShade;
              maskColorB[mIdx] = rgb.b * faceShade;
              maskAO[mIdx] = aoPacked;
            }
          }

          for (let v = 0; v < S; v++) {
            for (let u = 0; u < S; ) {
              const mIdx = u + v * S;
              const key = mask[mIdx];
              if (key === 0) {
                u++;
                continue;
              }

              let w = 1;
              while (u + w < S && mask[u + w + v * S] === key) {
                w++;
              }

              let h = 1;
              outer: while (v + h < S) {
                for (let k = 0; k < w; k++) {
                  if (mask[u + k + (v + h) * S] !== key) {
                    break outer;
                  }
                }
                h++;
              }

              const planeOffset = slice + (dir === 1 ? 1 : 0);
              const p0 = [0, 0, 0];
              p0[axis] = planeOffset;
              p0[uAxis] = u;
              p0[vAxis] = v;

              const duVec = [0, 0, 0];
              duVec[uAxis] = w;
              const dvVec = [0, 0, 0];
              dvVec[vAxis] = h;

              const isLiquidQuad = (key & (1 << 25)) !== 0;
              const isLiquidTopFace = isLiquidQuad && axis === 1 && dir === 1;
              const isSurfaceLiquidSide = (key & (1 << 24)) !== 0;

              const makeCorner = (su: number, sv: number): [number, number, number] => {
                const dropTopY =
                  isLiquidTopFace ||
                  (isSurfaceLiquidSide && ((axis === 0 && su === 1) || (axis === 2 && sv === 1)));
                const yOffset = dropTopY ? -0.12 * voxelSize : 0;
                return [
                  worldOriginX + (p0[0] + duVec[0] * su + dvVec[0] * sv) * voxelSize,
                  worldOriginY + (p0[1] + duVec[1] * su + dvVec[1] * sv) * voxelSize + yOffset,
                  worldOriginZ + (p0[2] + duVec[2] * su + dvVec[2] * sv) * voxelSize,
                ];
              };

              const c0 = makeCorner(0, 0);
              const c1 = makeCorner(1, 0);
              const c2 = makeCorner(1, 1);
              const c3 = makeCorner(0, 1);

              const aoPacked = maskAO[mIdx];
              const a0 = aoPacked & 3;
              const a1 = (aoPacked >> 2) & 3;
              const a2 = (aoPacked >> 4) & 3;
              const a3 = (aoPacked >> 6) & 3;

              const aoFactors: [number, number, number, number] =
                input.aoQuality === 'off' || isTransparentPass || isEmissivePass
                  ? [1, 1, 1, 1]
                  : [aoCurve[a0], aoCurve[a1], aoCurve[a2], aoCurve[a3]];

              targetBuf.pushQuad(
                c0,
                c1,
                c2,
                c3,
                normal,
                maskColorR[mIdx],
                maskColorG[mIdx],
                maskColorB[mIdx],
                aoFactors,
                [a0, a1, a2, a3],
                dir === -1,
              );

              for (let l = 0; l < h; l++) {
                for (let k = 0; k < w; k++) {
                  mask[u + k + (v + l) * S] = 0;
                }
              }

              u += w;
            }
          }
        }
      }
    }
  }

  const opaque = opaqueBuf.toTypedArrays();
  const transparent = transparentBuf.toTypedArrays();
  const emissive = emissiveBuf.toTypedArrays();

  return {
    opaquePositions: opaque.positions,
    opaqueNormals: opaque.normals,
    opaqueColors: opaque.colors,
    opaqueIndices: opaque.indices,
    transparentPositions: transparent.positions,
    transparentNormals: transparent.normals,
    transparentColors: transparent.colors,
    transparentIndices: transparent.indices,
    emissivePositions: emissive.positions,
    emissiveNormals: emissive.normals,
    emissiveColors: emissive.colors,
    emissiveIndices: emissive.indices,
    opaqueTriangles: opaque.triangles,
    transparentTriangles: transparent.triangles,
    emissiveTriangles: emissive.triangles,
  };
}
