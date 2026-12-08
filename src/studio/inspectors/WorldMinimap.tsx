import React, { useEffect, useRef } from 'react';
import { getWorldBounds } from '../../engine/coordinates/Coordinates';
import { getBiomeDefinition } from '../../engine/generation/biomes/BiomeClassifier';
import { WorldGenerator } from '../../engine/generation/WorldGenerator';
import { hexToRgb01 } from '../../engine/utilities/ColorUtils';
import { useStudioStore } from '../../stores/studioStore';

interface WorldMinimapProps {
  onTeleport: (wx: number, wz: number) => void;
}

const MAP_RES = 84;

export const WorldMinimap: React.FC<WorldMinimapProps> = ({ onTeleport }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeConfig = useStudioStore((s) => s.activeConfig);
  const worldRevision = useStudioStore((s) => s.worldRevision);
  const camTarget = useStudioStore((s) => s.diagnostics.cameraTarget);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const gen = new WorldGenerator(activeConfig);
    const bounds = getWorldBounds(activeConfig);
    const img = ctx.createImageData(MAP_RES, MAP_RES);
    const data = img.data;

    const spanX = bounds.maxX - bounds.minX + 1;
    const spanZ = bounds.maxZ - bounds.minZ + 1;

    for (let py = 0; py < MAP_RES; py++) {
      const wz = Math.round(bounds.minZ + (py / (MAP_RES - 1)) * (spanZ - 1));
      for (let px = 0; px < MAP_RES; px++) {
        const wx = Math.round(bounds.minX + (px / (MAP_RES - 1)) * (spanX - 1));
        const info = gen.sampleColumnInfo(wx, wz);

        let r: number;
        let g: number;
        let b: number;

        if (info.surfaceY < activeConfig.seaLevel) {
          const depth = Math.min(1, (activeConfig.seaLevel - info.surfaceY) / 22);
          r = Math.round((0.15 - depth * 0.08) * 255);
          g = Math.round((0.52 - depth * 0.25) * 255);
          b = Math.round((0.76 - depth * 0.24) * 255);
        } else {
          const bDef = getBiomeDefinition(info.biome);
          const rgb = hexToRgb01(bDef.mapColor);
          const elevBoost = 0.85 + Math.min(0.32, (info.surfaceY - activeConfig.seaLevel) / 90);
          r = Math.min(255, Math.round(rgb.r * elevBoost * 255));
          g = Math.min(255, Math.round(rgb.g * elevBoost * 255));
          b = Math.min(255, Math.round(rgb.b * elevBoost * 255));
        }

        const idx = (py * MAP_RES + px) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
  }, [activeConfig, worldRevision]);

  const bounds = getWorldBounds(activeConfig);
  const normX = Math.max(
    0,
    Math.min(1, (camTarget.x - bounds.minX) / Math.max(1, bounds.maxX - bounds.minX)),
  );
  const normZ = Math.max(
    0,
    Math.min(1, (camTarget.z - bounds.minZ) / Math.max(1, bounds.maxZ - bounds.minZ)),
  );

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const v = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const wx = Math.round(bounds.minX + u * (bounds.maxX - bounds.minX));
    const wz = Math.round(bounds.minZ + v * (bounds.maxZ - bounds.minZ));
    onTeleport(wx, wz);
  };

  return (
    <div className="space-y-1.5">
      <div
        onClick={handleClick}
        title="Click anywhere on the minimap to move camera"
        className="relative w-full aspect-square rounded border border-slate-700 overflow-hidden cursor-crosshair bg-slate-950"
      >
        <canvas
          ref={canvasRef}
          width={MAP_RES}
          height={MAP_RES}
          className="w-full h-full block"
          style={{ imageRendering: 'pixelated' }}
        />

        {/* Camera Crosshair Overlay */}
        <div
          className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${normX * 100}%`, top: `${normZ * 100}%` }}
        >
          <div className="w-3.5 h-3.5 rounded-full border-2 border-amber-300 shadow-[0_0_6px_rgba(0,0,0,0.9)] bg-amber-400/30" />
        </div>
      </div>
      <div className="text-[10px] text-slate-500 text-center">
        Click map to jump camera
      </div>
    </div>
  );
};
