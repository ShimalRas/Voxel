import * as THREE from 'three';
import type { ChunkMeshData } from '../../types/chunk';

export interface BuiltChunkGeometry {
  opaqueGeometry: THREE.BufferGeometry | null;
  transparentGeometry: THREE.BufferGeometry | null;
  emissiveGeometry: THREE.BufferGeometry | null;
  triangleCount: number;
}

function createBufferGeometry(
  positions: Float32Array,
  normals: Float32Array,
  colors: Float32Array,
  indices: Uint32Array,
): THREE.BufferGeometry | null {
  if (indices.length === 0 || positions.length === 0) {
    return null;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function buildThreeGeometries(meshData: ChunkMeshData): BuiltChunkGeometry {
  const opaqueGeometry = createBufferGeometry(
    meshData.opaquePositions,
    meshData.opaqueNormals,
    meshData.opaqueColors,
    meshData.opaqueIndices,
  );
  const transparentGeometry = createBufferGeometry(
    meshData.transparentPositions,
    meshData.transparentNormals,
    meshData.transparentColors,
    meshData.transparentIndices,
  );
  const emissiveGeometry = createBufferGeometry(
    meshData.emissivePositions,
    meshData.emissiveNormals,
    meshData.emissiveColors,
    meshData.emissiveIndices,
  );

  return {
    opaqueGeometry,
    transparentGeometry,
    emissiveGeometry,
    triangleCount:
      meshData.opaqueTriangles + meshData.transparentTriangles + meshData.emissiveTriangles,
  };
}
