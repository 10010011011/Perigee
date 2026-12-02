import React from 'react';
import { PlanetKind, WARP_DESTINATIONS, WarpDestination } from '../game/planets';

interface JumpPortalModalProps {
  currentPlanetId: PlanetKind;
  onSelectDestination: (destId: string, autoTraverse: boolean) => void;
  onDirectAtmosphericEntry: (planetId: PlanetKind) => void;
  onClose: () => void;
}

export const JumpPortalModal: React.FC<JumpPortalModalProps> = ({
  currentPlanetId,
  onSelectDestination,
  onDirectAtmosphericEntry,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/72"
      role="dialog"
      aria-modal="true"
      aria-label="Hexagonal Jump Point Network"
    >
      <div className="w-full max-w-3xl rounded-sm bg-[#070b12] border border-amber-400/35 shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 28 28" className="w-6 h-6 text-amber-400 fill-none stroke-current" strokeWidth="1.8" aria-hidden="true">
              <polygon points="14,2 25,8 25,20 14,26 3,20 3,8" />
              <polygon points="14,7 20,10.5 20,17.5 14,21 8,17.5 8,10.5" strokeOpacity="0.6" />
            </svg>
            <div>
              <h2 className="font-display text-lg font-semibold tracking-wider uppercase text-slate-50">
                Hexagonal Jump Network
              </h2>
              <p className="text-xs text-slate-400">
                Open a 3D warp portal ahead of your starship or jump directly into orbital approach.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Jump Network"
            className="cursor-pointer px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white border border-white/15 hover:border-white/35 rounded-sm transition-colors"
          >
            Close
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[72vh] overflow-y-auto">
          {WARP_DESTINATIONS.map((dest: WarpDestination) => {
            const isCurrent = dest.type === 'planet' && dest.planetId === currentPlanetId;
            return (
              <div
                key={dest.id}
                className="flex flex-col justify-between p-4 rounded-sm bg-white/[0.03] border border-white/10 hover:border-white/25 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="font-display text-base font-semibold tracking-wide text-slate-50"
                      style={{ color: isCurrent ? dest.accentHex : undefined }}
                    >
                      {dest.name}
                    </span>
                    <span className="font-mono-num text-[11px] text-slate-400 whitespace-nowrap">
                      {dest.tag}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300/90 leading-relaxed">{dest.subtitle}</p>
                </div>

                <div className="mt-3.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectDestination(dest.id, false)}
                    className="cursor-pointer flex-1 px-3 py-1.5 text-xs font-display font-semibold tracking-wider uppercase rounded-sm border border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/28 transition-colors whitespace-nowrap"
                  >
                    Open Portal
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectDestination(dest.id, true)}
                    className="cursor-pointer px-3 py-1.5 text-xs font-medium rounded-sm border border-white/15 bg-white/8 text-slate-100 hover:bg-white/16 transition-colors whitespace-nowrap"
                  >
                    Auto-Jump
                  </button>
                  {dest.type === 'planet' && dest.planetId && (
                    <button
                      type="button"
                      onClick={() => onDirectAtmosphericEntry(dest.planetId!)}
                      className="cursor-pointer px-2.5 py-1.5 text-xs font-medium rounded-sm border border-white/15 bg-white/5 text-slate-200 hover:bg-white/14 transition-colors whitespace-nowrap"
                      title={`Enter ${dest.name} atmosphere`}
                    >
                      Atmo
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
