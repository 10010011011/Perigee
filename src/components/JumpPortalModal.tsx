'use client';

import React from 'react';
import { Compass, Shield, X } from 'lucide-react';
import { WARP_DESTINATIONS } from '../game/planets';

interface JumpPortalModalProps {
  open: boolean;
  onClose: () => void;
  onSelectDestination: (destId: string, intoAtmosphere: boolean) => void;
}

export const JumpPortalModal: React.FC<JumpPortalModalProps> = ({
  open,
  onClose,
  onSelectDestination,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#02040a]/80 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl border border-amber-400/35 bg-[#070b14] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <div className="flex items-center gap-2 font-mono-num text-[10px] uppercase tracking-[0.22em] text-amber-300">
              <Compass className="h-3.5 w-3.5" />
              HEXAGONAL JUMP PORTAL NETWORK
            </div>
            <h2 className="mt-1 font-display text-xl font-bold uppercase tracking-[0.1em] text-white">
              Select Destination Beacon
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center border border-white/15 text-slate-300 hover:border-white/40 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid max-h-[68vh] grid-cols-1 gap-2.5 overflow-y-auto p-5 sm:grid-cols-2">
          {WARP_DESTINATIONS.map((dest) => (
            <div
              key={dest.id}
              className="flex flex-col justify-between border border-white/12 bg-[#0b111e] p-3.5 hover:border-white/30 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold uppercase tracking-[0.1em] text-white">
                    {dest.name}
                  </span>
                  <span
                    className="font-mono-num text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 border"
                    style={{
                      borderColor: `${dest.accentHex}70`,
                      color: dest.accentHex,
                    }}
                  >
                    {dest.badge ?? dest.tag}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-300/85 leading-relaxed">{dest.subtitle}</p>
              </div>

              <div className="mt-3 flex items-center gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => onSelectDestination(dest.id, false)}
                  className="flex-1 border border-amber-400/60 bg-amber-400/12 px-2.5 py-1.5 font-mono-num text-[11px] font-semibold uppercase tracking-wider text-amber-200 hover:bg-amber-400 hover:text-slate-950 transition-colors"
                >
                  {dest.type === 'outlaw_hub'
                    ? 'Jump to Hub'
                    : dest.hasPlanetaryBarrier
                      ? 'Trade Ring Orbit'
                      : 'Open Orbit Portal'}
                </button>

                {dest.type === 'planet' &&
                  (dest.hasPlanetaryBarrier ? (
                    <span
                      title="Full-time Planetary IA Barrier — modern sci-fi core visible from orbit, no landing permitted"
                      className="inline-flex items-center gap-1 border border-amber-400/35 bg-amber-400/10 px-2.5 py-1.5 font-mono-num text-[10px] uppercase tracking-wider text-amber-200"
                    >
                      <Shield className="h-3 w-3" /> IA · No Land
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectDestination(dest.id, true)}
                      className="border border-cyan-400/55 bg-cyan-400/12 px-2.5 py-1.5 font-mono-num text-[11px] font-semibold uppercase tracking-wider text-cyan-200 hover:bg-cyan-400 hover:text-slate-950 transition-colors"
                    >
                      Atmo
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
