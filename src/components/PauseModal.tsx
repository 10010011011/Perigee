'use client';

import React from 'react';
import { AlertTriangle, Compass, Gauge, Play, RotateCcw, Shield, ShieldOff } from 'lucide-react';
import type { GameMode, PerfPreset } from '../game/SpaceEngine';

interface PauseModalProps {
  mode: GameMode;
  kills: number;
  breaches: number;
  credits: number;
  iaSystemEnabled: boolean;
  perfPreset: PerfPreset;
  onToggleIaSystem: () => void;
  onSetPerfPreset: (preset: PerfPreset) => void;
  onResume: () => void;
  onOpenJumpModal: () => void;
  onRespawn: () => void;
}

const PERF_OPTIONS: { id: PerfPreset; label: string; hint: string }[] = [
  { id: 'smooth', label: 'Smooth', hint: 'Android / 60fps' },
  { id: 'balanced', label: 'Balanced', hint: 'Default' },
  { id: 'high', label: 'High', hint: 'Desktop GPU' },
];

export const PauseModal: React.FC<PauseModalProps> = ({
  mode,
  kills,
  breaches,
  credits,
  iaSystemEnabled,
  perfPreset,
  onToggleIaSystem,
  onSetPerfPreset,
  onResume,
  onOpenJumpModal,
  onRespawn,
}) => {
  if (mode !== 'paused' && mode !== 'gameover') return null;

  const isGameOver = mode === 'gameover';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#02040a]/84 p-4">
      <div className="w-full max-w-md border border-white/15 bg-[#070b14] p-6 text-slate-100 shadow-2xl max-h-[92vh] overflow-y-auto">
        {isGameOver ? (
          <>
            <div className="flex items-center gap-2 font-mono-num text-[11px] uppercase tracking-[0.2em] text-rose-400">
              <AlertTriangle className="h-4 w-4" />
              HULL INTEGRITY CRITICAL
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-[0.12em] text-white">
              Ship Lost
            </h2>
            <p className="mt-2 text-xs text-slate-300 leading-relaxed">
              Your hull gave way. Salvage insurance will reconstruct your craft in safe orbit with all credits and upgrades intact.
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 border border-white/10 bg-[#0b111e] p-3 text-center font-mono-num">
              <div>
                <div className="text-[10px] text-slate-400">CREDITS</div>
                <div className="text-sm font-bold text-amber-300">{credits}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">KILLS</div>
                <div className="text-sm font-bold text-cyan-200">{kills}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">BREACHES</div>
                <div className="text-sm font-bold text-emerald-300">{breaches}</div>
              </div>
            </div>
            <button
              type="button"
              data-start="true"
              onClick={onRespawn}
              className="mt-5 flex w-full items-center justify-center gap-2 bg-amber-400 py-3 font-mono-num text-xs font-bold uppercase tracking-[0.18em] text-slate-950 hover:bg-amber-300"
            >
              <RotateCcw className="h-4 w-4" /> Reconstruct & Launch
            </button>
          </>
        ) : (
          <>
            <div className="font-mono-num text-[10px] uppercase tracking-[0.24em] text-amber-300">
              FLIGHT PAUSED
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-[0.12em] text-white">
              PERIGEE
            </h2>

            {/* Interactive Testing & Performance Controls */}
            <div className="mt-4 space-y-2.5 border border-white/12 bg-[#0b111e] p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-white">
                    IA Field System [I]
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                    Turn OFF to test landings &amp; combat freely. Novara &amp; Corvus Prime barriers stay active.
                  </p>
                </div>
                <button
                  type="button"
                  data-pause-ia-toggle="true"
                  onClick={onToggleIaSystem}
                  className={`shrink-0 flex items-center gap-1.5 border px-3 py-1.5 font-mono-num text-[11px] font-bold uppercase tracking-wider transition-colors ${
                    iaSystemEnabled
                      ? 'border-amber-400 bg-amber-400/20 text-amber-200 hover:bg-amber-400/30'
                      : 'border-emerald-400 bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                  }`}
                >
                  {iaSystemEnabled ? <Shield className="h-3.5 w-3.5" /> : <ShieldOff className="h-3.5 w-3.5" />}
                  {iaSystemEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="border-t border-white/10 pt-2.5">
                <div className="flex items-center gap-1.5 font-mono-num text-[10px] uppercase tracking-wider text-slate-300">
                  <Gauge className="h-3.5 w-3.5 text-cyan-300" />
                  Graphics Quality (Android Smooth Mode)
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {PERF_OPTIONS.map((opt) => {
                    const active = perfPreset === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-perf-preset={opt.id}
                        onClick={() => onSetPerfPreset(opt.id)}
                        className={`border px-2 py-1.5 text-center transition-colors ${
                          active
                            ? 'border-cyan-400 bg-cyan-400/20 text-cyan-100'
                            : 'border-white/15 bg-white/5 text-slate-400 hover:border-white/30 hover:text-slate-200'
                        }`}
                      >
                        <div className="font-mono-num text-[11px] font-bold uppercase">{opt.label}</div>
                        <div className="font-mono-num text-[9px] text-slate-400">{opt.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-3 space-y-1.5 border border-white/10 bg-[#0b111e] p-3.5 font-mono-num text-[11px] text-slate-300">
              <div className="flex justify-between">
                <span>THRUST / STRAFE</span>
                <span className="text-white">W A S D</span>
              </div>
              <div className="flex justify-between">
                <span>STEER / ROLL</span>
                <span className="text-white">DRAG / ARROWS · Q / C</span>
              </div>
              <div className="flex justify-between">
                <span>PULSE CANNONS</span>
                <span className="text-cyan-300">SPACE</span>
              </div>
              <div className="flex justify-between">
                <span>IA FIELD / TOGGLE IA SYSTEM</span>
                <span className="text-amber-300">E · I</span>
              </div>
              <div className="flex justify-between">
                <span>LAND ON SURFACE / DOCK</span>
                <span className="text-emerald-300">L</span>
              </div>
              <div className="flex justify-between">
                <span>JUMP PORTALS / COMMS</span>
                <span className="text-white">J · T</span>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="flex w-full items-center justify-center gap-2 bg-amber-400 py-2.5 font-mono-num text-xs font-bold uppercase tracking-[0.18em] text-slate-950 hover:bg-amber-300"
              >
                <Play className="h-4 w-4 fill-slate-950" /> Resume Flight
              </button>
              <button
                type="button"
                onClick={onOpenJumpModal}
                className="flex w-full items-center justify-center gap-2 border border-white/20 bg-white/5 py-2.5 font-mono-num text-xs font-semibold uppercase tracking-[0.16em] text-slate-200 hover:border-white/40"
              >
                <Compass className="h-4 w-4" /> Open Jump Network
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
