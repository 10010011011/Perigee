import React from 'react';
import { HudSnapshot } from '../game/SpaceEngine';

interface PauseModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/72"
      role="dialog"
      aria-modal="true"
      aria-label="Flight Paused"
    >
      <div className="w-full max-w-sm rounded-sm bg-[#070b12] border border-white/15 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        <h2 className="font-display text-xl font-semibold tracking-widest uppercase text-slate-50">
          Flight Paused
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Simulation suspended in {hud.zone.toLowerCase()} near {hud.nearestName}.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3 py-3 border-y border-white/10">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-slate-400">Altitude</div>
            <div className="font-mono-num text-base font-semibold text-slate-100">
              {hud.altitudeMeters >= 1000
                ? `${(hud.altitudeMeters / 1000).toFixed(1)} km`
                : `${hud.altitudeMeters} m`}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest text-slate-400">Singularity</div>
            <div className="font-mono-num text-base font-semibold text-slate-100">
              {hud.blackHoleRs.toFixed(1)} Rs
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="cursor-pointer w-full py-2.5 text-xs font-display font-semibold tracking-widest uppercase bg-emerald-400 text-slate-950 hover:bg-emerald-300 rounded-sm transition-colors"
          >
            Resume Flight
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="cursor-pointer w-full py-2.5 text-xs font-medium tracking-wide bg-white/8 text-slate-100 hover:bg-white/15 border border-white/12 rounded-sm transition-colors"
          >
            Reset to Adrian Orbit
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="cursor-pointer w-full py-2 text-xs text-slate-300 hover:text-white transition-colors"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
};
