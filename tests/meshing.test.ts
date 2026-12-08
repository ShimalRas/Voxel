import { describe, expect, it } from 'vitest';
import { createDefaultWorldConfig } from '../src/config/defaults';
import { localToIndex } from '../src/engine/coordinates/Coordinates';
import { buildChunkMesh, extractBoundarySlab } from '../src/engine/meshing/GreedyMesher';
import { VoxelId } from '../src/types/voxel';

describe('GreedyMesher & Hidden-Face Culling', () => {
  it('generates 6 faces (12 triangles) for an isolated solid voxel', () => {
    const S = 16;
    const data = new Uint16Array(S * S * S);
    data[localToIndex(4, 4, 4, S)] = VoxelId.Stone;

    const mesh = buildChunkMesh({
      cx: 0,
      cy: 0,
      cz: 0,
      chunkSize: S,
      voxelSize: 1,
      worldHeight: 64,
      aoQuality: 'off',
      visualizationMode: 'natural',
      centerData: data,
      posXData: null,
      negXData: null,
      posYData: null,
      negYData: null,
      posZData: null,
      negZData: null,
    });

    expect(mesh.opaqueTriangles).toBe(12);
    expect(mesh.transparentTriangles).toBe(0);
  });

  it('culls internal shared faces between adjacent solid voxels', () => {
    const S = 16;
    const data = new Uint16Array(S * S * S);
    data[localToIndex(4, 4, 4, S)] = VoxelId.Stone;
    data[localToIndex(5, 4, 4, S)] = VoxelId.Dirt;

    const mesh = buildChunkMesh({
      cx: 0,
      cy: 0,
      cz: 0,
      chunkSize: S,
      voxelSize: 1,
      worldHeight: 64,
      aoQuality: 'off',
      visualizationMode: 'natural',
      centerData: data,
      posXData: null,
      negXData: null,
      posYData: null,
      negYData: null,
      posZData: null,
      negZData: null,
    });

    // Two cubes = 12 faces total minus 2 shared internal faces = 10 faces = 20 triangles
    expect(mesh.opaqueTriangles).toBe(20);
  });

  it('merges uniform flat planes via greedy meshing into fewer triangles', () => {
    const S = 16;
    const data = new Uint16Array(S * S * S);
    // 4x4 flat slab of Bedrock (uniform bucket when in elevation mode)
    for (let z = 2; z < 6; z++) {
      for (let x = 2; x < 6; x++) {
        data[localToIndex(x, 4, z, S)] = VoxelId.Bedrock;
      }
    }

    const mesh = buildChunkMesh({
      cx: 0,
      cy: 0,
      cz: 0,
      chunkSize: S,
      voxelSize: 1,
      worldHeight: 64,
      aoQuality: 'off',
      visualizationMode: 'elevation',
      centerData: data,
      posXData: null,
      negXData: null,
      posYData: null,
      negYData: null,
      posZData: null,
      negZData: null,
    });

    // Naive exposed-face count for 4x4x1 slab = (16 top + 16 bottom + 16 perimeter) = 48 faces (96 tris).
    // Greedy meshing merges top(1), bottom(1), and 4 side walls(4) = 6 quads = 12 triangles!
    expect(mesh.opaqueTriangles).toBe(12);
  });

  it('separates water transparent geometry and culls boundary faces against neighbor chunks', () => {
    const S = 16;
    const center = new Uint16Array(S * S * S);
    const neighborPosX = new Uint16Array(S * S * S);

    center[localToIndex(S - 1, 4, 4, S)] = VoxelId.Stone;
    center[localToIndex(S - 1, 5, 4, S)] = VoxelId.Water;

    const meshWithoutNeighbor = buildChunkMesh({
      cx: 0,
      cy: 0,
      cz: 0,
      chunkSize: S,
      voxelSize: 1,
      worldHeight: 64,
      aoQuality: 'off',
      visualizationMode: 'natural',
      centerData: center,
      posXData: null,
      negXData: null,
      posYData: null,
      negYData: null,
      posZData: null,
      negZData: null,
    });

    // Neighbor has matching Stone and Water at x=0 across the chunk boundary
    neighborPosX[localToIndex(0, 4, 4, S)] = VoxelId.Stone;
    neighborPosX[localToIndex(0, 5, 4, S)] = VoxelId.Water;

    const meshWithNeighbor = buildChunkMesh({
      cx: 0,
      cy: 0,
      cz: 0,
      chunkSize: S,
      voxelSize: 1,
      worldHeight: 64,
      aoQuality: 'off',
      visualizationMode: 'natural',
      centerData: center,
      posXData: neighborPosX,
      negXData: null,
      posYData: null,
      negYData: null,
      posZData: null,
      negZData: null,
    });

    // +X faces of both Stone (2 tris) and Water (2 tris) should be culled
    expect(meshWithNeighbor.opaqueTriangles).toBe(meshWithoutNeighbor.opaqueTriangles - 2);
    expect(meshWithNeighbor.transparentTriangles).toBe(meshWithoutNeighbor.transparentTriangles - 2);

    // Compact SxS boundary slab produces identical triangle counts to full neighbor array
    const slabPosX = extractBoundarySlab(neighborPosX, S, 'posX');
    expect(slabPosX.length).toBe(S * S);
    const meshWithSlab = buildChunkMesh({
      cx: 0,
      cy: 0,
      cz: 0,
      chunkSize: S,
      voxelSize: 1,
      worldHeight: 64,
      aoQuality: 'off',
      visualizationMode: 'natural',
      centerData: center,
      posXData: slabPosX,
      negXData: null,
      posYData: null,
      negYData: null,
      posZData: null,
      negZData: null,
    });
    expect(meshWithSlab.opaqueTriangles).toBe(meshWithNeighbor.opaqueTriangles);
    expect(meshWithSlab.transparentTriangles).toBe(meshWithNeighbor.transparentTriangles);
  });

  it('aligns surface water side faces with inset water top surface and supports climate views', () => {
    const S = 16;
    const data = new Uint16Array(S * S * S);
    data[localToIndex(4, 5, 4, S)] = VoxelId.Water;

    const cfg = createDefaultWorldConfig();
    const waterMesh = buildChunkMesh({
      cx: 0,
      cy: 0,
      cz: 0,
      chunkSize: S,
      voxelSize: 1,
      worldHeight: 64,
      aoQuality: 'off',
      visualizationMode: 'temperature',
      config: cfg,
      centerData: data,
      posXData: null,
      negXData: null,
      posYData: null,
      negYData: null,
      posZData: null,
      negZData: null,
    });

    expect(waterMesh.transparentTriangles).toBe(12);
    for (let i = 1; i < waterMesh.transparentPositions.length; i += 3) {
      expect(waterMesh.transparentPositions[i]).toBeLessThanOrEqual(5.8801);
    }

    const solidData = new Uint16Array(S * S * S);
    solidData[localToIndex(4, 4, 4, S)] = VoxelId.Grass;
    const humidityMesh = buildChunkMesh({
      cx: 0,
      cy: 0,
      cz: 0,
      chunkSize: S,
      voxelSize: 1,
      worldHeight: 64,
      aoQuality: 'off',
      visualizationMode: 'humidity',
      config: cfg,
      centerData: solidData,
      posXData: null,
      negXData: null,
      posYData: null,
      negYData: null,
      posZData: null,
      negZData: null,
    });
    expect(humidityMesh.opaqueTriangles).toBe(12);
  });

  it('emits 3D micro-voxel geometry for wildflowers, glow crystals, lanterns, and lava emissives', () => {
    const S = 16;
    const data = new Uint16Array(S * S * S);
    data[localToIndex(2, 4, 2, S)] = VoxelId.Wildflower;
    data[localToIndex(4, 4, 4, S)] = VoxelId.GlowCrystal;
    data[localToIndex(6, 4, 6, S)] = VoxelId.Lantern;
    data[localToIndex(8, 4, 8, S)] = VoxelId.Lava;

    const cfg = createDefaultWorldConfig();
    const mesh = buildChunkMesh({
      cx: 0,
      cy: 0,
      cz: 0,
      chunkSize: S,
      voxelSize: 1,
      worldHeight: 64,
      aoQuality: 'off',
      visualizationMode: 'resources',
      config: cfg,
      centerData: data,
      posXData: null,
      negXData: null,
      posYData: null,
      negYData: null,
      posZData: null,
      negZData: null,
    });

    // Wildflower (3 boxes = 36 tris) + Lantern frame (2 boxes = 24 tris) -> opaqueTriangles
    expect(mesh.opaqueTriangles).toBe(60);
    // GlowCrystal (3 boxes = 36 tris) + Lantern core (1 box = 12 tris) + Lava cube (6 faces = 12 tris) -> emissiveTriangles
    expect(mesh.emissiveTriangles).toBe(60);
  });
});
