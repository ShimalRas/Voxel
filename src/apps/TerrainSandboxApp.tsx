import { IsometricCameraController, SceneRenderer, ThreeRenderAdapter, VoxelRaycaster } from '../engine/rendering';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Box, Compass, Hammer, MousePointer, RefreshCw, Trash2 } from 'lucide-react';
import { createDefaultWorldConfig, generateRandomSeed } from '../config/defaults';
import {
  createEngineRuntime,
  defaultVoxelRegistry,
  EngineRuntime,
  VoxelId,
} from '../engine';
import { StandardMaterialsPlugin } from '../plugins/StandardMaterialsPlugin';
import type { CameraMode } from '../types/camera';

interface TerrainSandboxAppProps {
  onExitToFantasyStudio: () => void;
}

const SANDBOX_MATERIALS = defaultVoxelRegistry.getPlaceableMaterials().slice(0, 16);

/**
 * Reference App B: Lightweight Terrain-Only Sandbox built directly on EngineRuntime + StandardMaterialsPlugin
 * (no magic, no dragons, no factions, no civilizations — reusing the exact same core voxel engine).
 */
export const TerrainSandboxApp: React.FC<TerrainSandboxAppProps> = ({ onExitToFantasyStudio }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<EngineRuntime | null>(null);
  const toolRef = useRef<'inspect' | 'place' | 'remove'>('place');
  const matRef = useRef<number>(VoxelId.Stone);

  const [seed, setSeed] = useState('terrain-sandbox-03');
  const [tool, setTool] = useState<'inspect' | 'place' | 'remove'>('place');
  const [materialId, setMaterialId] = useState<number>(VoxelId.Stone);
  const [cameraMode, setCameraMode] = useState<CameraMode>('isometric');
  const [probeInfo, setProbeInfo] = useState<string>('Click terrain to place/remove/inspect voxels');
  const [stats, setStats] = useState({ chunks: 0, edits: 0, plugins: 0 });
  const cameraCtrlRef = useRef<IsometricCameraController | null>(null);

  useEffect(() => {
    toolRef.current = tool;
  }, [tool]);

  useEffect(() => {
    matRef.current = materialId;
  }, [materialId]);

  useEffect(() => {
    cameraCtrlRef.current?.setMode(cameraMode);
  }, [cameraMode]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const cfg = createDefaultWorldConfig();
    cfg.worldName = 'Terrain Sandbox (Core Engine Only)';
    cfg.seed = seed;
    cfg.worldWidth = 256;
    cfg.worldLength = 256;
    cfg.worldHeight = 128;

    const sceneRenderer = new SceneRenderer(container, cfg);
    const runtime = createEngineRuntime({
      config: cfg,
      renderBackend: new ThreeRenderAdapter(sceneRenderer),
      plugins: [new StandardMaterialsPlugin()],
    });
    runtimeRef.current = runtime;

    const col = runtime.worldQuery.getSurfaceHeight(0, 0);
    const camCtrl = new IsometricCameraController(
      container.clientWidth || 800,
      container.clientHeight || 600,
      Math.max(cfg.seaLevel, col.surfaceY ?? cfg.baseElevation) * cfg.voxelSize,
    );
    cameraCtrlRef.current = camCtrl;
    const raycaster = new VoxelRaycaster();
    const canvas = sceneRenderer.renderer.domElement;

    let pointerDown: { x: number; y: number; button: number } | null = null;
    const onPointerDown = (e: PointerEvent) => {
      pointerDown = { x: e.clientX, y: e.clientY, button: e.button };
      camCtrl.handlePointerDown(e.button, e.shiftKey, e.clientX, e.clientY);
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      camCtrl.handlePointerMove(e.clientX, e.clientY, rect.height);
    };
    const onPointerUp = (e: PointerEvent) => {
      camCtrl.handlePointerUp();
      const short =
        pointerDown &&
        pointerDown.button === 0 &&
        !e.shiftKey &&
        Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y) < 5;
      pointerDown = null;
      if (!short) return;

      const rect = canvas.getBoundingClientRect();
      const ndcX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ndcY = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      const hit = raycaster.raycast(ndcX, ndcY, camCtrl.camera, runtime.chunkManager, false);
      if (!hit) return;

      if (toolRef.current === 'place') {
        runtime.setVoxel(hit.placeWx, hit.placeWy, hit.placeWz, matRef.current);
        setProbeInfo(`Placed voxel at (${hit.placeWx}, ${hit.placeWy}, ${hit.placeWz})`);
      } else if (toolRef.current === 'remove') {
        if (hit.voxelId !== VoxelId.Bedrock) {
          runtime.setVoxel(hit.wx, hit.wy, hit.wz, VoxelId.Air);
          setProbeInfo(`Removed voxel at (${hit.wx}, ${hit.wy}, ${hit.wz})`);
        }
      } else {
        const name = defaultVoxelRegistry.get(hit.voxelId)?.name ?? `ID ${hit.voxelId}`;
        const biomeRes = runtime.worldQuery.getBiome(hit.wx, hit.wz);
        setProbeInfo(`${name} at (${hit.wx}, ${hit.wy}, ${hit.wz}) • Biome: ${biomeRes.biome}`);
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camCtrl.handleWheel(e.deltaY);
    };
    const onKeyDown = (e: KeyboardEvent) => camCtrl.handleKeyDown(e.code);
    const onKeyUp = (e: KeyboardEvent) => camCtrl.handleKeyUp(e.code);
    const onContext = (e: Event) => e.preventDefault();

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContext);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camCtrl.resize(w, h);
      sceneRenderer.resize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let last = performance.now();
    let lastUi = 0;

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const dt = (now - last) / 1000;
      last = now;

      runtime.advance(dt);
      camCtrl.update(dt);
      const camSnap = camCtrl.getSnapshot();
      runtime.streamAround(camSnap.targetX / cfg.voxelSize, camSnap.targetZ / cfg.voxelSize);
      sceneRenderer.updateWaterTime(now / 1000);
      sceneRenderer.setSunTarget(camSnap.targetX, camSnap.targetY, camSnap.targetZ, camSnap.zoom);
      runtime.renderBackend.render(camCtrl.camera);

      if (now - lastUi > 250) {
        lastUi = now;
        const snap = runtime.getSnapshot();
        setStats({
          chunks: snap.loadedChunks,
          edits: snap.editedVoxels,
          plugins: snap.enabledPlugins.length,
        });
      }
    };
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContext);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      runtime.dispose();
      runtimeRef.current = null;
      cameraCtrlRef.current = null;
    };
  }, [seed]);

  return (
    <div className="w-screen h-screen flex flex-col bg-slate-950 text-slate-100 text-xs">
      <header className="h-11 bg-slate-900 border-b border-slate-800 px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExitToFantasyStudio}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Fantasy Studio (App A)
          </button>
          <div className="flex items-center gap-1.5 pl-2 border-l border-slate-800 font-semibold text-slate-100">
            <Box className="w-4 h-4 text-emerald-400" />
            Terrain-Only Sandbox (App B • EngineRuntime v0.3.0)
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded px-2 py-1">
            <Compass className="w-3.5 h-3.5 text-sky-400" />
            <select
              value={cameraMode}
              onChange={(e) => setCameraMode(e.target.value as CameraMode)}
              className="bg-transparent text-slate-100 focus:outline-none"
            >
              <option value="isometric" className="bg-slate-900">Isometric</option>
              <option value="free-orbit" className="bg-slate-900">Free Orbit</option>
              <option value="top-down" className="bg-slate-900">Top-Down</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => setSeed(generateRandomSeed())}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-emerald-200"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            New Seed ({seed})
          </button>
        </div>
      </header>

      <div className="relative flex-1 min-h-0">
        <div ref={containerRef} className="w-full h-full cursor-crosshair" />

        <div className="absolute top-3 left-3 bg-slate-900/90 border border-slate-700 rounded-lg p-1.5 flex items-center gap-1.5 shadow-lg">
          <button
            type="button"
            onClick={() => setTool('inspect')}
            className={`flex items-center gap-1 px-2 py-1 rounded ${
              tool === 'inspect' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <MousePointer className="w-3.5 h-3.5" /> Inspect
          </button>
          <button
            type="button"
            onClick={() => setTool('place')}
            className={`flex items-center gap-1 px-2 py-1 rounded ${
              tool === 'place' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Hammer className="w-3.5 h-3.5" /> Place
          </button>
          <button
            type="button"
            onClick={() => setTool('remove')}
            className={`flex items-center gap-1 px-2 py-1 rounded ${
              tool === 'remove' ? 'bg-sky-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" /> Remove
          </button>
          <select
            value={materialId}
            onChange={(e) => setMaterialId(parseInt(e.target.value, 10))}
            className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100"
          >
            {SANDBOX_MATERIALS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="absolute bottom-3 left-3 bg-slate-950/85 border border-slate-800 rounded px-3 py-1.5 font-mono text-[11px] text-slate-300">
          {probeInfo}
        </div>
      </div>

      <footer className="h-7 bg-slate-900 border-t border-slate-800 px-3 flex items-center justify-between font-mono text-[11px] text-slate-400">
        <span>Active Plugins: {stats.plugins} (StandardMaterialsOnly — zero fantasy/civ logic)</span>
        <span>
          Chunks: <strong className="text-sky-300">{stats.chunks}</strong> • Edited Voxels:{' '}
          <strong className="text-amber-300">{stats.edits}</strong>
        </span>
      </footer>
    </div>
  );
};
