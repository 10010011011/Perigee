'use client';

import React from 'react';
import { Play } from 'lucide-react';

interface TitleScreenProps {
  onLaunch: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ onLaunch }) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-10">
      {/* Subtle top-left location tag */}
      <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.26em] text-slate-300/75">
        <span className="hud-text-shadow font-mono-num">GARGANTUA PRIME SYSTEM · ADRIAN ORBIT</span>
        <span className="hud-text-shadow hidden sm:inline font-mono-num text-amber-300/80">
          KAGOMITE IA-DRIVE SALVAGED
        </span>
      </div>

      {/* Bottom-left hero lockup leaving the live 3D black hole & planet unobstructed */}
      <div className="max-w-xl space-y-5">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.34em] text-amber-300/90 hud-text-shadow">
            <span className="inline-block h-[1px] w-7 bg-amber-400/80" />
            FREELANCE COURIER · ISOGONAL AEGIS
          </div>
          <h1 className="font-display text-5xl sm:text-7xl font-bold tracking-[0.14em] text-white hud-text-shadow leading-none">
            PERIGEE
          </h1>
          <p className="text-sm sm:text-base text-slate-200/85 max-w-md hud-text-shadow leading-relaxed">
            Run orbital errands, breach Kagomite Aegis fields at point-blank range, and survive Arrakis dust storms around a living black hole.
          </p>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-4">
          <button
            type="button"
            data-start="true"
            onClick={onLaunch}
            className="group inline-flex items-center gap-3 rounded-sm border border-amber-300/80 bg-amber-400 px-6 py-3 text-sm font-bold uppercase tracking-[0.2em] text-slate-950 transition-colors hover:bg-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-300/60"
          >
            <Play className="h-4 w-4 fill-slate-950" />
            Launch Flight
          </button>
        </div>

        <p className="text-[11px] tracking-[0.14em] uppercase text-slate-300/80 font-mono-num hud-text-shadow">
          WASD Thrust · Drag / Arrows Steer · Space Fire · E IA Field · L Dock · J Jump
        </p>
      </div>
    </div>
  );
};
