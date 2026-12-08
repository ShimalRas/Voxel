import * as THREE from 'three';
import type { ChunkMeshData } from '../../types/chunk';
import type { VisualizationMode } from '../../types/visualization';
import type { ShadowQuality, WorldConfig } from '../../types/world';
import { parseChunkKey } from '../coordinates/Coordinates';
import { buildThreeGeometries } from './ChunkMeshBuilder';
import { EffectsRenderer } from './EffectsRenderer';
import { EntityRenderer } from './EntityRenderer';

interface RenderedChunkEntry {
  opaqueMesh: THREE.Mesh | null;
  transparentMesh: THREE.Mesh | null;
  emissiveMesh: THREE.Mesh | null;
  boundaryBox: THREE.LineSegments | null;
  triangles: number;
}

const SKY_NOON = new THREE.Color('#86c9ea');
const SKY_SUNRISE = new THREE.Color('#eba886');
const SKY_SUNSET = new THREE.Color('#d97d6a');
const SKY_NIGHT = new THREE.Color('#0f1930');

const SUN_DAY = new THREE.Color('#fff4dc');
const SUN_GOLDEN = new THREE.Color('#ffaf70');
const SUN_NIGHT = new THREE.Color('#7fa2e8');

/**
 * Manages the Three.js WebGLRenderer, animated water shader, time-of-day atmospheric lighting,
 * chunk mesh lifecycle (opaque, transparent, emissive) & disposal, and EntityRenderer.
 */
export class SceneRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly entityRenderer: EntityRenderer;
  readonly effectsRenderer: EffectsRenderer;

  private readonly chunkGroup = new THREE.Group();
  private readonly chunkEntries = new Map<string, RenderedChunkEntry>();

  private readonly opaqueMaterial: THREE.MeshLambertMaterial;
  private readonly transparentMaterial: THREE.MeshLambertMaterial;
  private readonly emissiveMaterial: THREE.MeshBasicMaterial;
  private readonly boundaryMaterial: THREE.LineBasicMaterial;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;

  private gridHelper: THREE.GridHelper | null = null;
  private readonly selectionBox: THREE.LineSegments;

  private showChunkBoundaries = false;
  private unitBoundaryGeometry: THREE.EdgesGeometry | null = null;
  private currentChunkWorldExtent = 0;

  private readonly waterTimeUniform = { value: 0 };
  private timeOfDay = 0.38; // Crisp mid-morning default
  private baseFogDensity = 0.0012;

  constructor(container: HTMLElement, config: WorldConfig) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, config.maxPixelRatio));
    this.renderer.setSize(container.clientWidth || 1, container.clientHeight || 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = SKY_NOON.clone();
    this.scene.fog = new THREE.FogExp2(SKY_NOON.clone(), this.baseFogDensity);

    this.hemiLight = new THREE.HemisphereLight('#d9f2ff', '#454f42', 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff4de', 1.72);
    this.sunLight.position.set(160, 240, 120);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillLight = new THREE.DirectionalLight('#9bc7f0', 0.36);
    this.fillLight.position.set(-140, 90, -120);
    this.scene.add(this.fillLight);

    this.opaqueMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
    });

    this.transparentMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.transparentMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterTime = this.waterTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uWaterTime;
           varying vec3 vWaterWorldPos;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vWaterWorldPos = position;
           if (normal.y > 0.5) {
             transformed.y += sin(position.x * 0.75 + uWaterTime * 2.1) * cos(position.z * 0.75 - uWaterTime * 1.7) * 0.045;
           }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uWaterTime;
           varying vec3 vWaterWorldPos;`,
        )
        .replace(
          '#include <dithering_fragment>',
          `float ripple = sin(vWaterWorldPos.x * 1.35 + uWaterTime * 2.3) * sin(vWaterWorldPos.z * 1.35 - uWaterTime * 1.9);
           gl_FragColor.rgb += vec3(0.035, 0.06, 0.075) * max(0.0, ripple);
           #include <dithering_fragment>`,
        );
    };

    this.emissiveMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true,
      toneMapped: false,
    });

    this.boundaryMaterial = new THREE.LineBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.65,
    });

    this.scene.add(this.chunkGroup);

    this.entityRenderer = new EntityRenderer();
    this.scene.add(this.entityRenderer.group);

    this.effectsRenderer = new EffectsRenderer();
    this.scene.add(this.effectsRenderer.group);

    const boxGeom = new THREE.BoxGeometry(1.01, 1.01, 1.01);
    const edges = new THREE.EdgesGeometry(boxGeom);
    boxGeom.dispose();
    const selMat = new THREE.LineBasicMaterial({
      color: '#fde047',
      depthTest: true,
    });
    this.selectionBox = new THREE.LineSegments(edges, selMat);
    this.selectionBox.visible = false;
    this.selectionBox.renderOrder = 10;
    this.scene.add(this.selectionBox);

    this.applyConfigSettings(config);
    this.setTimeOfDay(this.timeOfDay);
  }

  applyConfigSettings(config: WorldConfig): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, config.maxPixelRatio));
    this.configureShadows(config.shadowQuality);

    const chunkExtent = config.chunkSize * config.voxelSize;
    if (this.currentChunkWorldExtent !== chunkExtent) {
      this.currentChunkWorldExtent = chunkExtent;
      this.unitBoundaryGeometry?.dispose();
      const box = new THREE.BoxGeometry(chunkExtent, chunkExtent, chunkExtent);
      box.translate(chunkExtent * 0.5, chunkExtent * 0.5, chunkExtent * 0.5);
      this.unitBoundaryGeometry = new THREE.EdgesGeometry(box);
      box.dispose();
    }

    const gridWasVisible = this.gridHelper?.visible ?? false;
    if (this.gridHelper) {
      this.scene.remove(this.gridHelper);
      this.gridHelper.geometry.dispose();
      (this.gridHelper.material as THREE.Material).dispose();
    }
    const gridSpan = Math.min(2048, Math.max(config.worldWidth, config.worldLength)) * config.voxelSize;
    const divisions = Math.max(8, Math.round(gridSpan / (config.chunkSize * config.voxelSize)));
    this.gridHelper = new THREE.GridHelper(gridSpan, divisions, '#38bdf8', '#1e293b');
    this.gridHelper.position.y = config.seaLevel * config.voxelSize + 0.04;
    this.gridHelper.visible = gridWasVisible;
    this.scene.add(this.gridHelper);
  }

  private configureShadows(quality: ShadowQuality): void {
    if (quality === 'off') {
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      return;
    }

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sunLight.castShadow = true;

    const mapSize = quality === 'high' ? 2048 : quality === 'medium' ? 1024 : 512;
    if (this.sunLight.shadow.mapSize.width !== mapSize) {
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }

    const d = 180;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 850;
    this.sunLight.shadow.bias = -0.0005;
  }

  setTimeOfDay(t: number): void {
    this.timeOfDay = ((t % 1) + 1) % 1;
    const angle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const sunElev = Math.sin(angle); // > 0 daytime, < 0 night

    const skyCol = new THREE.Color();
    const sunCol = new THREE.Color();

    if (sunElev > 0.22) {
      const k = Math.min(1, (sunElev - 0.22) / 0.55);
      skyCol.copy(SKY_SUNRISE).lerp(SKY_NOON, k);
      sunCol.copy(SUN_GOLDEN).lerp(SUN_DAY, k);
      this.sunLight.intensity = 1.2 + k * 0.6;
      this.hemiLight.intensity = 0.58 + k * 0.24;
    } else if (sunElev > -0.08) {
      const k = (sunElev + 0.08) / 0.3;
      const horizonSky = this.timeOfDay < 0.5 ? SKY_SUNRISE : SKY_SUNSET;
      skyCol.copy(SKY_NIGHT).lerp(horizonSky, k);
      sunCol.copy(SUN_NIGHT).lerp(SUN_GOLDEN, k);
      this.sunLight.intensity = 0.45 + k * 0.75;
      this.hemiLight.intensity = 0.28 + k * 0.3;
    } else {
      skyCol.copy(SKY_NIGHT);
      sunCol.copy(SUN_NIGHT);
      this.sunLight.intensity = 0.42;
      this.hemiLight.intensity = 0.24;
    }

    this.scene.background = skyCol;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(skyCol);
    }
    this.sunLight.color.copy(sunCol);
    this.hemiLight.color.copy(skyCol).lerp(new THREE.Color('#ffffff'), 0.35);
    this.fillLight.intensity = sunElev > 0 ? 0.36 : 0.18;
  }

  setSunTarget(x: number, y: number, z: number, zoom = 1): void {
    const safeZoom = Math.max(0.25, zoom);
    const d = THREE.MathUtils.clamp(150 / safeZoom, 48, 320);

    if (this.sunLight.castShadow && Math.abs(this.sunLight.shadow.camera.right - d) > 2) {
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = THREE.MathUtils.clamp(
        this.baseFogDensity * Math.min(1.2, Math.sqrt(safeZoom)),
        0.0004,
        0.0016,
      );
    }

    const angle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const sunY = Math.max(0.32, Math.abs(Math.sin(angle)));
    const sunX = Math.cos(angle);
    this.sunLight.target.position.set(x, y, z);
    this.sunLight.position.set(
      x + sunX * d * 1.15 + d * 0.4,
      y + sunY * d * 1.55,
      z + d * 0.65,
    );
    this.sunLight.target.updateMatrixWorld();
  }

  setGridVisible(visible: boolean): void {
    if (this.gridHelper) {
      this.gridHelper.visible = visible;
    }
  }

  setVisualizationMode(mode: VisualizationMode): void {
    const wf = mode === 'wireframe';
    this.opaqueMaterial.wireframe = wf;
    this.transparentMaterial.wireframe = wf;
    this.emissiveMaterial.wireframe = wf;
    this.showChunkBoundaries = mode === 'chunk-boundaries';

    for (const [key, entry] of this.chunkEntries.entries()) {
      if (this.showChunkBoundaries) {
        if (!entry.boundaryBox && this.unitBoundaryGeometry) {
          const { cx, cy, cz } = parseChunkKey(key);
          const box = new THREE.LineSegments(this.unitBoundaryGeometry, this.boundaryMaterial);
          box.position.set(
            cx * this.currentChunkWorldExtent,
            cy * this.currentChunkWorldExtent,
            cz * this.currentChunkWorldExtent,
          );
          this.chunkGroup.add(box);
          entry.boundaryBox = box;
        }
        if (entry.boundaryBox) entry.boundaryBox.visible = true;
      } else if (entry.boundaryBox) {
        entry.boundaryBox.visible = false;
      }
    }
  }

  setSelectedVoxelHighlight(
    wx: number | null,
    wy: number | null,
    wz: number | null,
    voxelSize: number,
  ): void {
    if (wx === null || wy === null || wz === null) {
      this.selectionBox.visible = false;
      return;
    }
    this.selectionBox.visible = true;
    this.selectionBox.scale.set(voxelSize, voxelSize, voxelSize);
    this.selectionBox.position.set(
      (wx + 0.5) * voxelSize,
      (wy + 0.5) * voxelSize,
      (wz + 0.5) * voxelSize,
    );
  }

  upsertChunkMesh(key: string, meshData: ChunkMeshData): void {
    this.removeChunkMesh(key);

    const built = buildThreeGeometries(meshData);
    if (!built.opaqueGeometry && !built.transparentGeometry && !built.emissiveGeometry) {
      return;
    }

    let opaqueMesh: THREE.Mesh | null = null;
    let transparentMesh: THREE.Mesh | null = null;
    let emissiveMesh: THREE.Mesh | null = null;
    let boundaryBox: THREE.LineSegments | null = null;

    if (built.opaqueGeometry) {
      opaqueMesh = new THREE.Mesh(built.opaqueGeometry, this.opaqueMaterial);
      opaqueMesh.castShadow = this.sunLight.castShadow;
      opaqueMesh.receiveShadow = this.sunLight.castShadow;
      this.chunkGroup.add(opaqueMesh);
    }

    if (built.transparentGeometry) {
      transparentMesh = new THREE.Mesh(built.transparentGeometry, this.transparentMaterial);
      transparentMesh.renderOrder = 2;
      transparentMesh.receiveShadow = this.sunLight.castShadow;
      this.chunkGroup.add(transparentMesh);
    }

    if (built.emissiveGeometry) {
      emissiveMesh = new THREE.Mesh(built.emissiveGeometry, this.emissiveMaterial);
      emissiveMesh.renderOrder = 1;
      this.chunkGroup.add(emissiveMesh);
    }

    if (this.showChunkBoundaries && this.unitBoundaryGeometry) {
      const { cx, cy, cz } = parseChunkKey(key);
      boundaryBox = new THREE.LineSegments(this.unitBoundaryGeometry, this.boundaryMaterial);
      boundaryBox.position.set(
        cx * this.currentChunkWorldExtent,
        cy * this.currentChunkWorldExtent,
        cz * this.currentChunkWorldExtent,
      );
      this.chunkGroup.add(boundaryBox);
    }

    this.chunkEntries.set(key, {
      opaqueMesh,
      transparentMesh,
      emissiveMesh,
      boundaryBox,
      triangles: built.triangleCount,
    });
  }

  removeChunkMesh(key: string): void {
    const entry = this.chunkEntries.get(key);
    if (!entry) return;

    if (entry.opaqueMesh) {
      this.chunkGroup.remove(entry.opaqueMesh);
      entry.opaqueMesh.geometry.dispose();
    }
    if (entry.transparentMesh) {
      this.chunkGroup.remove(entry.transparentMesh);
      entry.transparentMesh.geometry.dispose();
    }
    if (entry.emissiveMesh) {
      this.chunkGroup.remove(entry.emissiveMesh);
      entry.emissiveMesh.geometry.dispose();
    }
    if (entry.boundaryBox) {
      this.chunkGroup.remove(entry.boundaryBox);
    }
    this.chunkEntries.delete(key);
  }

  clearAllChunks(): void {
    for (const key of Array.from(this.chunkEntries.keys())) {
      this.removeChunkMesh(key);
    }
  }

  getVisibleChunkCount(camera: THREE.Camera): number {
    const frustum = new THREE.Frustum();
    const projScreenMatrix = new THREE.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    frustum.setFromProjectionMatrix(projScreenMatrix);

    let visible = 0;
    for (const entry of this.chunkEntries.values()) {
      const mesh = entry.opaqueMesh ?? entry.transparentMesh ?? entry.emissiveMesh;
      if (mesh && frustum.intersectsObject(mesh)) {
        visible++;
      }
    }
    return visible;
  }

  updateWaterTime(elapsedSeconds: number): void {
    this.waterTimeUniform.value = elapsedSeconds;
  }

  render(camera: THREE.Camera): void {
    this.renderer.render(this.scene, camera);
  }

  captureScreenshotDataUrl(camera: THREE.Camera): string {
    this.renderer.render(this.scene, camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(Math.max(1, width), Math.max(1, height));
  }

  getRenderStats(): { triangles: number; drawCalls: number } {
    return {
      triangles: this.renderer.info.render.triangles,
      drawCalls: this.renderer.info.render.calls,
    };
  }

  dispose(): void {
    this.clearAllChunks();
    this.entityRenderer.dispose();
    this.effectsRenderer.dispose();
    this.opaqueMaterial.dispose();
    this.transparentMaterial.dispose();
    this.emissiveMaterial.dispose();
    this.boundaryMaterial.dispose();
    this.unitBoundaryGeometry?.dispose();
    this.selectionBox.geometry.dispose();
    (this.selectionBox.material as THREE.Material).dispose();
    if (this.gridHelper) {
      this.gridHelper.geometry.dispose();
      (this.gridHelper.material as THREE.Material).dispose();
    }
    this.sunLight.shadow.map?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
