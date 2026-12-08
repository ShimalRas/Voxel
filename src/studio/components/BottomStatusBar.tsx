import React from 'react';
import { useStudioStore } from '../../stores/studioStore';

export const BottomStatusBar: React.FC = () => {
  const diag = useStudioStore((s) => s.diagnostics);
  const progressPct = Math.round(diag.generationProgress * 100);

  return (
    <footer className="h-7 shrink-0 bg-slate-900/95 border-t border-slate-800 px-3 flex items-center justify-between text-[11px] font-mono text-slate-300 z-20 overflow-x-auto gap-4">
      <div className="flex items-center gap-3 shrink-0">
        <span>
          FPS:{' '}
          <strong className={diag.fps >= 50 ? 'text-emerald-400' : diag.fps >= 30 ? 'text-amber-400' : 'text-rose-400'}>
            {diag.fps}
          </strong>
        </span>
        <span className="text-slate-600">|</span>
        <span>
          Frame: <strong className="text-slate-100">{diag.frameTimeMs.toFixed(1)} ms</strong>
        </span>
        <span className="text-slate-600">|</span>
        <span>
          Chunks: <strong className="text-sky-300">{diag.activeChunks}</strong> active /{' '}
          <strong className="text-emerald-300">{diag.visibleChunks}</strong> visible
        </span>
        <span className="text-slate-600">|</span>
        <span>
          Jobs: <strong className={diag.pendingJobs > 0 ? 'text-amber-300' : 'text-slate-400'}>{diag.pendingJobs}</strong>
        </span>
        <span className="text-slate-600">|</span>
        <span>
          Spawns: <strong className="text-emerald-300">{diag.entityCount}</strong>
        </span>
        <span className="text-slate-600">|</span>
        <span>
          Time: <strong className="text-amber-300">{diag.worldCalendarLabel}</strong>
        </span>
        {diag.activeFluidCells > 0 && (
          <>
            <span className="text-slate-600">|</span>
            <span>
              Fluids: <strong className="text-cyan-300">{diag.activeFluidCells}</strong>
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span>
          Tris: <strong className="text-slate-100">{diag.renderedTriangles.toLocaleString()}</strong>
        </span>
        <span className="text-slate-600">|</span>
        <span>
          Draw Calls: <strong className="text-slate-100">{diag.drawCalls}</strong>
        </span>
        <span className="text-slate-600">|</span>
        <span>
          Cam: ({diag.cameraTarget.x}, {diag.cameraTarget.y}, {diag.cameraTarget.z}) · {diag.cameraZoom}x
        </span>
        <span className="text-slate-600">|</span>
        <span>
          Gen: <strong className="text-sky-300">{progressPct}%</strong>
        </span>
      </div>
    </footer>
  );
};
