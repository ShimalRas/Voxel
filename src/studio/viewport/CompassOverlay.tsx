import React from 'react';
import { Home, RotateCcw, RotateCw } from 'lucide-react';
import { useStudioStore } from '../../stores/studioStore';

interface CompassOverlayProps {
  onRotate90: (dir: 1 | -1) => void;
  onResetCamera: () => void;
}

export const CompassOverlay: React.FC<CompassOverlayProps> = ({
  onRotate90,
  onResetCamera,
}) => {
  const azimuthDeg = useStudioStore((s) => s.diagnostics.cameraAzimuthDeg);

  return (
    <div className="flex flex-col items-center gap-1.5 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-lg p-2 shadow-lg">
      <div className="relative w-12 h-12 rounded-full bg-slate-950/90 border border-slate-700 flex items-center justify-center">
        <div
          className="w-9 h-9 relative transition-transform duration-100"
          style={{ transform: `rotate(${azimuthDeg}deg)` }}
        >
          <span className="absolute -top-1 left-1/2 -translate-x-1/2 text-[9px] font-bold text-rose-400">
            N
          </span>
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-[8px] font-semibold text-slate-400">
            S
          </span>
          <span className="absolute top-1/2 -right-1 -translate-y-1/2 text-[8px] font-semibold text-slate-400">
            E
          </span>
          <span className="absolute top-1/2 -left-1 -translate-y-1/2 text-[8px] font-semibold text-slate-400">
            W
          </span>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-0.5 h-4 bg-gradient-to-t from-slate-600 to-rose-400 rounded-full" />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onRotate90(-1)}
          title="Rotate Left 90° (Q)"
          className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={onResetCamera}
          title="Reset Camera (Home)"
          className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-sky-300"
        >
          <Home className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => onRotate90(1)}
          title="Rotate Right 90° (E)"
          className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
        >
          <RotateCw className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
