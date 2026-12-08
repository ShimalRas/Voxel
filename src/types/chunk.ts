export type ChunkState =
  | 'UNLOADED'
  | 'QUEUED'
  | 'GENERATING'
  | 'GENERATED'
  | 'MESHING'
  | 'READY'
  | 'RENDERED';

export interface ChunkCoord {
  cx: number;
  cy: number;
  cz: number;
}

export interface ChunkMeshData {
  opaquePositions: Float32Array;
  opaqueNormals: Float32Array;
  opaqueColors: Float32Array;
  opaqueIndices: Uint32Array;
  transparentPositions: Float32Array;
  transparentNormals: Float32Array;
  transparentColors: Float32Array;
  transparentIndices: Uint32Array;
  emissivePositions: Float32Array;
  emissiveNormals: Float32Array;
  emissiveColors: Float32Array;
  emissiveIndices: Uint32Array;
  opaqueTriangles: number;
  transparentTriangles: number;
  emissiveTriangles: number;
}
