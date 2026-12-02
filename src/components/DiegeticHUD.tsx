'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Navigation,
  Pause,
  Radio,
  Shield,
  ShieldOff,
  Smartphone,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { HudDomRefs, HudSnapshot, TouchControlState } from '../game/SpaceEngine';

interface DiegeticHUDProps {
  hud: HudSnapshot;
  commsOpen: boolean;
  onToggleComms: () => void;
  onBindRefs: (refs: HudDomRefs) => void;
  onOpenJumpModal: () => void;
  onToggleIaField: () => void;
  onToggleIaSystem: () => void;
  onEngageDock: () => void;
  onLiftOff: () => void;
  onToggleAtmosphere: () => void;
  onToggleCamera: () => void;
  onToggleOrbitAssist: () => void;
  onToggleCinema: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onEngagePortal: () => void;
  onClosePortal: () => void;
  onTouchChange: (next: Partial<TouchControlState>) => void;
  onFireHeld: (active: boolean) => void;
}

export const DiegeticHUD: React.FC<DiegeticHUDProps> = ({
  hud,
  commsOpen,
  onToggleComms,
  onBindRefs,
  onOpenJumpModal,
  onToggleIaField,
  onToggleIaSystem,
  onEngageDock,
  onLiftOff,
  onToggleAtmosphere,
  onToggleCamera,
  onToggleOrbitAssist,
  onToggleCinema,
  onToggleMute,
  onPause,
  onEngagePortal,
  onClosePortal,
  onTouchChange,
  onFireHeld,
}) => {
  const reticleRef = useRef<HTMLDivElement>(null);
  const horizonRef = useRef<HTMLDivElement>(null);
  const waypointRef = useRef<HTMLDivElement>(null);
  const waypointLabelRef = useRef<HTMLSpanElement>(null);
  const speedBarRef = useRef<HTMLDivElement>(null);
  const atmoGlowRef = useRef<HTMLDivElement>(null);
  const targetBracketRef = useRef<HTMLDivElement>(null);
  const targetLeadRef = useRef<HTMLDivElement>(null);
  const iaTimerRef = useRef<HTMLSpanElement>(null);
  const stormStaticRef = useRef<HTMLDivElement>(null);

  const [touchVisible, setTouchVisible] = useState(false);

  // Auto-enable touch controls on touch devices or narrow mobile viewports
  useEffect(() => {
    const check = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      if (coarse || window.innerWidth < 860) {
        setTouchVisible(true);
      }
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    onBindRefs({
      reticleEl: reticleRef.current,
      horizonEl: horizonRef.current,
      waypointEl: waypointRef.current,
      waypointLabelEl: waypointLabelRef.current,
      speedBarEl: speedBarRef.current,
      atmoGlowEl: atmoGlowRef.current,
      targetBracketEl: targetBracketRef.current,
      targetLeadEl: targetLeadRef.current,
      iaTimerEl: iaTimerRef.current,
      stormStaticEl: stormStaticRef.current,
    });
  }, [onBindRefs]);

  // Dual virtual joystick state
  const leftStickOrigin = useRef<{ x: number; y: number } | null>(null);
  const rightStickOrigin = useRef<{ x: number; y: number } | null>(null);
  const [leftKnob, setLeftKnob] = useState({ x: 0, y: 0 });
  const [rightKnob, setRightKnob] = useState({ x: 0, y: 0 });

  const handleStickMove = (
    side: 'left' | 'right',
    clientX: number,
    clientY: number,
  ) => {
    const origin = side === 'left' ? leftStickOrigin.current : rightStickOrigin.current;
    if (!origin) return;
    const maxR = 38;
    const dx = clientX - origin.x;
    const dy = clientY - origin.y;
    const dist = Math.hypot(dx, dy);
    const scale = dist > maxR ? maxR / dist : 1;
    const cx = dx * scale;
    const cy = dy * scale;
    if (side === 'left') {
      setLeftKnob({ x: cx, y: cy });
      onTouchChange({ moveX: cx / maxR, moveY: cy / maxR });
    } else {
      setRightKnob({ x: cx, y: cy });
      onTouchChange({ lookX: cx / maxR, lookY: cy / maxR });
    }
  };

  const resetStick = (side: 'left' | 'right') => {
    if (side === 'left') {
      leftStickOrigin.current = null;
      setLeftKnob({ x: 0, y: 0 });
      onTouchChange({ moveX: 0, moveY: 0 });
    } else {
      rightStickOrigin.current = null;
      setRightKnob({ x: 0, y: 0 });
      onTouchChange({ lookX: 0, lookY: 0 });
    }
  };

  const hullPct = Math.max(0, Math.min(100, Math.round((hud.hull / Math.max(hud.maxHull, 1)) * 100)));
  const enginePct = Math.max(
    0,
    Math.min(100, Math.round((hud.engine / Math.max(hud.maxEngine, 1)) * 100)),
  );
  const iaLow = hud.iaPhase === 'active' && hud.iaTimeRemaining < 10;
  const iaRatio =
    hud.iaPhase === 'cooldown'
      ? 1 - hud.iaCooldownRemaining / Math.max(hud.iaMaxCooldown, 1)
      : hud.iaTimeRemaining / Math.max(hud.iaMaxDuration, 1);

  const locked = hud.lockedTarget;
  const commsJammed = hud.stormCommsJam > 0.35;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden text-slate-100">
      {/* Subtle atmospheric entry glow */}
      <div
        ref={atmoGlowRef}
        className="pointer-events-none fixed inset-0 opacity-0 transition-opacity duration-200"
        style={{
          background: `radial-gradient(circle at 50% 50%, transparent 64%, ${hud.nearestPlanetAccent}28 100%)`,
        }}
      />

      {/* Arrakis Kagomite Dust Storm HUD Static Scrim */}
      <div
        ref={stormStaticRef}
        className="kagomite-static-overlay pointer-events-none fixed inset-0 opacity-0"
      />

      {/* Center Diegetic Flight Reticle & Horizon Hairlines */}
      {!hud.cinemaMode && (
        <>
          <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
            <div ref={horizonRef} className="relative h-44 w-44 opacity-20">
              <div className="absolute left-0 top-1/2 h-[1px] w-7 bg-white/45" />
              <div className="absolute right-0 top-1/2 h-[1px] w-7 bg-white/45" />
            </div>
          </div>

          <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
            <div ref={reticleRef} className="relative flex h-12 w-12 items-center justify-center">
              <span className="h-1 w-1 rounded-full bg-cyan-300/90" />
              <span className="absolute left-1 top-1/2 h-[1px] w-2.5 -translate-y-1/2 bg-white/60" />
              <span className="absolute right-1 top-1/2 h-[1px] w-2.5 -translate-y-1/2 bg-white/60" />
              <span className="absolute top-1 left-1/2 h-2.5 w-[1px] -translate-x-1/2 bg-white/40" />
              <span className="absolute bottom-1 left-1/2 h-2.5 w-[1px] -translate-x-1/2 bg-white/40" />
            </div>
          </div>

          {/* 3D Projected Locked Target Bracket */}
          <div
            ref={targetBracketRef}
            className="pointer-events-none fixed -translate-x-1/2 -translate-y-1/2 opacity-0 transition-opacity duration-75"
          >
            <div
              className={`relative h-14 w-14 border ${
                locked?.telegraphing
                  ? 'border-red-400'
                  : locked?.neutralizing
                    ? 'border-amber-300'
                    : locked?.hasIaField && locked.iaShield > 0.01
                      ? 'border-amber-400/90'
                      : 'border-cyan-300/85'
              }`}
            >
              {locked && (
                <div className="absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap text-center">
                  <div className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-white hud-text-shadow">
                    {locked.label} · {locked.distance}m
                  </div>
                  <div className="mx-auto mt-0.5 flex w-24 flex-col gap-0.5">
                    <div className="h-1 w-full bg-slate-900/90">
                      <div
                        className="h-full bg-rose-500"
                        style={{ width: `${Math.round(locked.hpRatio * 100)}%` }}
                      />
                    </div>
                    {hud.iaSystemEnabled && locked.hasIaField && locked.iaShield > 0.01 && (
                      <div className="h-1 w-full bg-slate-900/90">
                        <div
                          className="h-full bg-amber-400"
                          style={{ width: `${Math.round(locked.iaShield * 100)}%` }}
                        />
                      </div>
                    )}
                  </div>
                  {hud.iaSystemEnabled && locked.hasIaField && locked.iaShield > 0.01 && (
                    <div
                      className={`mt-0.5 font-mono-num text-[9px] font-bold uppercase tracking-wider hud-text-shadow ${
                        locked.neutralizing
                          ? 'text-emerald-300'
                          : locked.inNeutralizeRange
                            ? 'text-amber-300'
                            : 'text-amber-200/90'
                      }`}
                    >
                      {locked.neutralizing
                        ? 'NEUTRALIZING IA FIELD...'
                        : locked.inNeutralizeRange
                          ? 'PRESS [E] TO BREACH IA'
                          : 'IA SHIELD · CLOSE IN'}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 3D Projected Lead Aim Pip */}
          <div
            ref={targetLeadRef}
            className="pointer-events-none fixed -translate-x-1/2 -translate-y-1/2 opacity-0"
          >
            <div className="h-3.5 w-3.5 rounded-full border border-cyan-300/90" />
          </div>

          {/* 3D Projected Portal / Hub Waypoint (offset above center so it never collides with target lock) */}
          <div
            ref={waypointRef}
            className="pointer-events-none fixed -translate-x-1/2 -translate-y-[150%] opacity-0"
          >
            <div className="flex flex-col items-center">
              <span
                ref={waypointLabelRef}
                className="mb-1.5 whitespace-nowrap bg-[#05080f]/86 px-1.5 py-0.5 font-mono-num text-[10px] uppercase tracking-[0.15em] text-amber-200 border border-amber-300/45"
              />
              <div className="h-4 w-4 rotate-45 border border-amber-300/90" />
            </div>
          </div>
        </>
      )}

      {/* Top Row: Telemetry + Alert Banner + Eva IA Field Module & Utilities */}
      {!hud.cinemaMode && (
        <div className="flex items-start justify-between p-3 sm:p-5">
          {/* Top-Left: Location, Hull/Engine Integrity, Credits, Active Contract */}
          <div className="flex flex-col gap-1.5 max-w-[154px] sm:max-w-[260px]">
            <div className="border-l-2 border-amber-400/80 bg-[#050810]/82 px-2.5 sm:px-3 py-1.5 sm:py-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-display text-sm font-bold uppercase tracking-[0.14em] text-white">
                  {hud.nearestPlanetName}
                </span>
                <span className="font-mono-num text-[10px] uppercase tracking-wider text-amber-300">
                  {hud.credits} CR
                </span>
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono-num uppercase tracking-wider text-slate-300/80">
                <span>{commsJammed ? 'SIGNAL JAMMED' : hud.zone}</span>
                <span>{hud.distanceToHoleRs} Rs</span>
              </div>

              {/* Velocity & Altitude */}
              <div className="mt-2 flex items-center justify-between text-[10px] font-mono-num text-slate-300">
                <span>SPD {hud.speedMs} m/s</span>
                <span>ALT {hud.altitudeKm} km</span>
              </div>
              <div className="mt-1 h-[2px] w-full overflow-hidden bg-white/10">
                <div
                  ref={speedBarRef}
                  className="h-full w-full origin-left bg-cyan-400"
                  style={{ transform: 'scaleX(0.1)' }}
                />
              </div>

              {/* Hull & Engine Integrity Bars */}
              <div className="mt-2.5 space-y-1.5">
                <div>
                  <div className="flex justify-between font-mono-num text-[10px] uppercase">
                    <span className="text-slate-300">HULL</span>
                    <span className={hullPct < 30 ? 'text-rose-400 font-bold' : 'text-cyan-200'}>
                      {hud.hull}/{hud.maxHull}
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 w-full bg-white/10">
                    <div
                      className={`h-full transition-all duration-150 ${
                        hullPct < 30 ? 'bg-rose-500' : 'bg-cyan-400'
                      }`}
                      style={{ width: `${hullPct}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between font-mono-num text-[10px] uppercase">
                    <span className={hud.stormEngineDamaging ? 'text-amber-300 font-bold' : 'text-slate-300'}>
                      {hud.stormEngineDamaging ? 'ENG · DUST DMG' : 'ENGINE'}
                    </span>
                    <span className={enginePct < 35 ? 'text-amber-400 font-bold' : 'text-emerald-200'}>
                      {hud.engine}/{hud.maxEngine}
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 w-full bg-white/10">
                    <div
                      className={`h-full transition-all duration-150 ${
                        hud.stormEngineDamaging
                          ? 'bg-amber-400'
                          : enginePct < 35
                            ? 'bg-orange-500'
                            : 'bg-emerald-400'
                      }`}
                      style={{ width: `${enginePct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Single-Line Active Contract Tracker */}
            {hud.activeContract && (
              <div className="border-l-2 border-cyan-400/70 bg-[#050810]/78 px-2.5 py-1.5 text-[10px]">
                <div className="flex items-center justify-between gap-2 font-mono-num uppercase tracking-wider">
                  <span className="truncate text-cyan-200">{hud.activeContract.title}</span>
                  <span className="shrink-0 text-amber-300">
                    {hud.activeContract.progress}/{hud.activeContract.goal}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Top-Center: Contextual Alert Banner (Barrier, Arrakis Storm, Breach, Dock Ready) */}
          <div className="hidden md:flex flex-col items-center gap-1.5 px-4 max-w-md">
            {hud.iaSystemEnabled && hud.stormIntensity > 0.35 && (
              <div className="border border-amber-400/75 bg-[#1b0e05]/90 px-3.5 py-1 font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-200">
                {hud.iaPhase === 'active'
                  ? 'ARRAKIS KAGOMITE STORM · IA FIELD PROTECTING ENGINES'
                  : 'KAGOMITE DUST STORM · COMMS JAMMED · PRESS [E] IA FIELD'}
              </div>
            )}
            {hud.alertText &&
              !(
                hud.iaSystemEnabled &&
                hud.stormIntensity > 0.35 &&
                hud.alertText.includes('KAGOMITE DUST STORM')
              ) && (
                <div
                  className={`border px-3.5 py-1 font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] ${
                    hud.alertKind === 'danger'
                      ? 'border-rose-400/80 bg-[#1a0709]/92 text-rose-200'
                      : hud.alertKind === 'warning'
                        ? 'border-amber-400/80 bg-[#181006]/92 text-amber-200'
                        : hud.alertKind === 'success'
                          ? 'border-emerald-400/80 bg-[#061810]/92 text-emerald-200'
                          : 'border-cyan-400/70 bg-[#06111c]/90 text-cyan-100'
                  }`}
                >
                  {hud.alertText}
                </div>
              )}
          </div>

          {/* Top-Right: Evangelion-style IA Field Countdown Module + Utility Icon Row */}
          <div className="pointer-events-auto flex flex-col items-end gap-1.5 sm:gap-2">
            {/* Utility Icon Row */}
            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                data-ia-system-toggle="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleIaSystem();
                }}
                title="Toggle IA Field System ON/OFF [I] (for landing tests)"
                className={`flex h-7 sm:h-8 items-center gap-1 border px-1.5 sm:px-2 font-mono-num text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider transition-colors whitespace-nowrap ${
                  hud.iaSystemEnabled
                    ? 'border-amber-400/55 bg-[#120d05]/90 text-amber-200 hover:border-amber-300'
                    : 'border-emerald-400/65 bg-[#061a12]/90 text-emerald-200 hover:border-emerald-300'
                }`}
              >
                {hud.iaSystemEnabled ? (
                  <Shield className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                ) : (
                  <ShieldOff className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                )}
                <span>{hud.iaSystemEnabled ? 'IA ON' : 'IA OFF'}</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleComms();
                }}
                title="Hull-Seal Comms [T]"
                className={`flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center border transition-colors ${
                  commsOpen
                    ? 'border-cyan-400 bg-cyan-950/90 text-cyan-200'
                    : 'border-white/15 bg-[#060a12]/85 text-slate-300 hover:border-white/35 hover:text-white'
                }`}
              >
                <Radio className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                title="Mute [M]"
                className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center border border-white/15 bg-[#060a12]/85 text-slate-300 hover:border-white/35 hover:text-white"
              >
                {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTouchVisible((v) => !v);
                }}
                title="Toggle Touch Controls"
                className={`hidden sm:flex h-8 w-8 items-center justify-center border transition-colors ${
                  touchVisible
                    ? 'border-amber-400/70 bg-amber-950/80 text-amber-200'
                    : 'border-white/15 bg-[#060a12]/85 text-slate-300 hover:border-white/35 hover:text-white'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleCinema();
                }}
                title="Cinema Mode [H]"
                className="hidden sm:flex h-8 w-8 items-center justify-center border border-white/15 bg-[#060a12]/85 text-slate-300 hover:border-white/35 hover:text-white"
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                title="Pause [P]"
                className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center border border-white/15 bg-[#060a12]/85 text-slate-300 hover:border-white/35 hover:text-white"
              >
                <Pause className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Evangelion-Style Isogonal Aegis (IA) Field Digital Countdown Module */}
            {hud.iaSystemEnabled ? (
              <button
                type="button"
                tabIndex={-1}
                data-ia-toggle="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleIaField();
                }}
                className={`w-[148px] sm:w-[192px] border px-2.5 sm:px-3 py-1.5 sm:py-2 text-left transition-colors ${
                  hud.iaPhase === 'active'
                    ? iaLow
                      ? 'border-rose-400 bg-[#23080b]/92'
                      : 'border-amber-400 bg-[#1b1105]/92'
                    : hud.iaPhase === 'cooldown'
                      ? 'border-slate-600/80 bg-[#080c14]/88'
                      : 'border-amber-400/45 bg-[#060a12]/86 hover:border-amber-300'
                }`}
              >
                <div className="flex items-center justify-between text-[9px] font-mono-num uppercase tracking-[0.18em]">
                  <span
                    className={
                      hud.iaPhase === 'active'
                        ? iaLow
                          ? 'text-rose-300 font-bold'
                          : 'text-amber-300 font-bold'
                        : 'text-slate-300'
                    }
                  >
                    IA FIELD [E]
                  </span>
                  <span className="text-slate-400">
                    {hud.iaPhase === 'active'
                      ? hud.isNeutralizing
                        ? 'BREACHING'
                        : 'ACTIVE'
                      : hud.iaPhase === 'cooldown'
                        ? 'COOLING'
                        : 'READY'}
                  </span>
                </div>

                <div className="mt-1 flex items-baseline justify-between">
                  <span
                    ref={iaTimerRef}
                    data-ia-timer="true"
                    className={`font-mono-num text-xl sm:text-2xl font-bold tracking-[0.06em] ${
                      hud.iaPhase === 'active'
                        ? iaLow
                          ? 'text-rose-400'
                          : 'text-amber-300'
                        : hud.iaPhase === 'cooldown'
                          ? 'text-slate-400'
                          : 'text-white'
                    }`}
                  >
                    {hud.iaCountdownText}
                  </span>
                  <Shield
                    className={`h-4 w-4 ${
                      hud.iaPhase === 'active'
                        ? iaLow
                          ? 'text-rose-400'
                          : 'text-amber-300'
                        : 'text-slate-500'
                    }`}
                  />
                </div>

                <div className="mt-1.5 h-1 w-full bg-white/10">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.iaPhase === 'active'
                        ? iaLow
                          ? 'bg-rose-500'
                          : 'bg-amber-400'
                        : hud.iaPhase === 'cooldown'
                          ? 'bg-slate-400'
                          : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, Math.round(iaRatio * 100)))}%` }}
                  />
                </div>
              </button>
            ) : (
              <button
                type="button"
                tabIndex={-1}
                data-ia-toggle="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleIaSystem();
                }}
                className="w-[154px] sm:w-[192px] border border-emerald-400/45 bg-[#06120e]/88 px-2.5 sm:px-3 py-1.5 text-left hover:border-emerald-300 transition-colors"
              >
                <div className="flex items-center justify-between text-[9px] font-mono-num uppercase tracking-[0.16em]">
                  <span className="text-emerald-300 font-semibold">IA SYSTEM OFF</span>
                  <ShieldOff className="h-3.5 w-3.5 text-emerald-300" />
                </div>
                <div className="mt-1 font-mono-num text-[10px] uppercase tracking-wider text-slate-300">
                  FREE TEST · TAP [I]
                </div>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Cinema mode minimal restore button */}
      {hud.cinemaMode && (
        <div className="pointer-events-auto fixed right-4 top-4">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCinema();
            }}
            className="flex items-center gap-1.5 border border-white/20 bg-[#050810]/85 px-3 py-1.5 text-[11px] font-mono-num uppercase tracking-wider text-slate-200 hover:border-white/40"
          >
            <Eye className="h-3.5 w-3.5" /> HUD [H]
          </button>
        </div>
      )}

      {/* Compact Hull-Seal Comms Drawer (Right Side, non-blocking) */}
      {!hud.cinemaMode && commsOpen && (
        <div className="pointer-events-auto fixed right-3 sm:right-5 top-36 z-30 w-72 sm:w-80 border border-cyan-400/35 bg-[#050912]/92 p-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div className="flex items-center gap-2 text-[11px] font-mono-num uppercase tracking-[0.16em] text-cyan-200">
              <Radio className="h-3.5 w-3.5 text-cyan-400" />
              Hull-Seal Comms
            </div>
            <button
              type="button"
              tabIndex={-1}
              onClick={onToggleComms}
              className="text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {commsJammed ? (
            <div className="py-5 text-center font-mono-num text-[11px] uppercase tracking-wider text-amber-300">
              SIGNAL DISRUPTED BY KAGOMITE DUST STORM · ACTIVATE [E] IA FIELD TO CLEAR
            </div>
          ) : (
            <div className="mt-2 max-h-56 space-y-2 overflow-y-auto pr-1">
              {hud.commsLog.map((msg) => (
                <div key={msg.id} className="border-l border-white/20 pl-2 text-[11px]">
                  <div className="flex items-center justify-between font-mono-num text-[9px] uppercase tracking-wider text-slate-400">
                    <span className="font-semibold text-amber-300">{msg.sender}</span>
                    <span>{msg.timestamp}</span>
                  </div>
                  <p className="mt-0.5 text-slate-200/90 leading-snug">{msg.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bottom Dock: Portal Action Bar + Dock Prompt + Consolidated Flight Controls */}
      {!hud.cinemaMode && (
        <div className="pointer-events-none fixed inset-x-0 bottom-3 sm:bottom-5 flex flex-col items-center gap-2 px-3">
          {/* Active Jump Portal Action Strip */}
          {hud.portalOpen && (
            <div className="pointer-events-auto flex items-center gap-2 border border-amber-400/70 bg-[#0b0e18]/92 px-3 py-1.5">
              <span className="font-mono-num text-[11px] uppercase tracking-wider text-amber-200">
                PORTAL → {hud.portalTargetName} ({hud.portalDistanceM ?? 0}m)
              </span>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onEngagePortal();
                }}
                className="bg-amber-400 px-3 py-1 font-mono-num text-[11px] font-bold uppercase tracking-wider text-slate-950 hover:bg-amber-300"
              >
                {hud.portalEngaged ? 'Engaging...' : 'Enter Portal'}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onClosePortal();
                }}
                className="border border-white/20 px-2 py-1 font-mono-num text-[10px] uppercase text-slate-300 hover:text-white"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Contextual Dock / Land Action Strip when near Trade Ring, Kestrel Hollow, or Frontier Pad (desktop only; mobile uses dedicated LAND button above stick) */}
          {!touchVisible && hud.nearestDockable && !hud.portalOpen && !hud.surfaceLanded && (
            <div className="pointer-events-auto flex items-center gap-3 border border-emerald-400/75 bg-[#05140e]/92 px-3.5 py-1.5">
              <Anchor className="h-3.5 w-3.5 text-emerald-300" />
              <span className="font-mono-num text-[11px] uppercase tracking-wider text-emerald-100">
                {hud.nearestDockable.name} · {hud.nearestDockable.distance}m
              </span>
              <button
                type="button"
                tabIndex={-1}
                data-dock-btn="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onEngageDock();
                }}
                className="bg-emerald-400 px-3 py-1 font-mono-num text-[11px] font-bold uppercase tracking-wider text-slate-950 hover:bg-emerald-300"
              >
                {hud.dockingActive
                  ? 'Docking...'
                  : hud.nearestDockable.kind === 'surface_outpost'
                    ? 'Land [L]'
                    : 'Dock [L]'}
              </button>
            </div>
          )}

          {/* Free-Surface Touchdown Strip (anywhere below 2.4km on landable planets, desktop only) */}
          {!touchVisible && !hud.nearestDockable && !hud.portalOpen && hud.canSurfaceLand && (
            <div className="pointer-events-auto flex items-center gap-3 border border-emerald-400/75 bg-[#05140e]/92 px-3.5 py-1.5">
              <Anchor className="h-3.5 w-3.5 text-emerald-300" />
              <span className="font-mono-num text-[11px] uppercase tracking-wider text-emerald-100">
                {hud.nearestPlanetName} SURFACE · ALT {hud.altitudeKm} KM
              </span>
              <button
                type="button"
                tabIndex={-1}
                data-surface-land-btn="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onEngageDock();
                }}
                className="bg-emerald-400 px-3 py-1 font-mono-num text-[11px] font-bold uppercase tracking-wider text-slate-950 hover:bg-emerald-300"
              >
                Land [L]
              </button>
            </div>
          )}

          {/* Landed on Surface Strip (desktop only; mobile uses dedicated LIFT OFF button) */}
          {!touchVisible && hud.surfaceLanded && (
            <div className="pointer-events-auto flex items-center gap-3 border border-cyan-400/80 bg-[#05121a]/92 px-3.5 py-1.5">
              <span className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-cyan-100">
                LANDED ON {hud.nearestPlanetName.toUpperCase()}
              </span>
              <button
                type="button"
                tabIndex={-1}
                data-liftoff-btn="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onLiftOff();
                }}
                className="bg-cyan-400 px-3 py-1 font-mono-num text-[11px] font-bold uppercase tracking-wider text-slate-950 hover:bg-cyan-300"
              >
                Take Off [W / L]
              </button>
            </div>
          )}

          {/* Consolidated Single-Row Flight Bar */}
          {!touchVisible && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 border border-white/15 bg-[#050810]/86 px-2.5 py-1.5">
              <button
                type="button"
                tabIndex={-1}
                data-jump-btn="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenJumpModal();
                }}
                className="flex items-center gap-1.5 border border-amber-400/50 bg-amber-400/10 px-2.5 py-1 font-mono-num text-[11px] uppercase tracking-wider text-amber-200 hover:bg-amber-400/20"
              >
                <Compass className="h-3.5 w-3.5" /> Jump [J]
              </button>

              <button
                type="button"
                tabIndex={-1}
                onMouseDown={() => onFireHeld(true)}
                onMouseUp={() => onFireHeld(false)}
                onMouseLeave={() => onFireHeld(false)}
                onClick={(e) => e.currentTarget.blur()}
                className="flex items-center gap-1.5 border border-cyan-400/50 bg-cyan-400/10 px-2.5 py-1 font-mono-num text-[11px] uppercase tracking-wider text-cyan-200 hover:bg-cyan-400/20"
              >
                <Crosshair className="h-3.5 w-3.5" /> Fire [Space]
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleAtmosphere();
                }}
                className="flex items-center gap-1.5 border border-white/15 px-2.5 py-1 font-mono-num text-[11px] uppercase tracking-wider text-slate-200 hover:border-white/35"
              >
                <Navigation className="h-3.5 w-3.5" />
                {hud.nearestPlanetHasBarrier && !hud.inAtmosphere
                  ? 'Trade Ring [F]'
                  : hud.inAtmosphere
                    ? 'Orbit [F]'
                    : 'Enter Atmo [F]'}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleCamera();
                }}
                className="border border-white/15 px-2 py-1 font-mono-num text-[11px] uppercase tracking-wider text-slate-300 hover:border-white/35 hover:text-white"
              >
                {hud.cameraMode === 'chase' ? 'Chase [V]' : 'Cockpit [V]'}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleOrbitAssist();
                }}
                className={`border px-2 py-1 font-mono-num text-[11px] uppercase tracking-wider ${
                  hud.orbitAssist
                    ? 'border-cyan-400/45 text-cyan-200'
                    : 'border-white/15 text-slate-400'
                }`}
              >
                Assist {hud.orbitAssist ? 'ON' : 'OFF'} [O]
              </button>
            </div>
          )}
        </div>
      )}

      {/* Phone-First Touch Dual Joysticks + Action Pads (FIRE, IA, BOOST, JUMP) */}
      {!hud.cinemaMode && touchVisible && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex items-end justify-between px-4">
          {/* Left Thrust/Strafe Stick */}
          <div className="pointer-events-auto flex flex-col items-start gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={onOpenJumpModal}
                className="border border-amber-400/60 bg-[#080d16]/90 px-3 py-1.5 font-mono-num text-[10px] font-bold uppercase tracking-wider text-amber-200"
              >
                JUMP
              </button>
              {(hud.canSurfaceLand || hud.nearestDockable || hud.surfaceLanded) && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={hud.surfaceLanded ? onLiftOff : onEngageDock}
                  className="border border-emerald-400/80 bg-emerald-400 px-3 py-1.5 font-mono-num text-[10px] font-bold uppercase tracking-wider text-slate-950"
                >
                  {hud.surfaceLanded ? 'LIFT OFF' : 'LAND'}
                </button>
              )}
            </div>
            <div
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const rect = e.currentTarget.getBoundingClientRect();
                leftStickOrigin.current = {
                  x: rect.left + rect.width / 2,
                  y: rect.top + rect.height / 2,
                };
                handleStickMove('left', e.clientX, e.clientY);
              }}
              onPointerMove={(e) => handleStickMove('left', e.clientX, e.clientY)}
              onPointerUp={() => resetStick('left')}
              onPointerCancel={() => resetStick('left')}
              className="relative flex h-24 w-24 touch-none items-center justify-center rounded-full border border-white/25 bg-[#050810]/70"
            >
              <span className="font-mono-num text-[9px] uppercase text-slate-400">THRUST</span>
              <div
                className="absolute h-10 w-10 rounded-full border border-cyan-300/70 bg-cyan-400/25"
                style={{ transform: `translate(${leftKnob.x}px, ${leftKnob.y}px)` }}
              />
            </div>
          </div>

          {/* Right Steer Stick + FIRE / IA / BOOST */}
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={() => onTouchChange({ boost: true })}
                onPointerUp={() => onTouchChange({ boost: false })}
                onPointerCancel={() => onTouchChange({ boost: false })}
                className="flex h-11 w-14 touch-none items-center justify-center border border-sky-400/70 bg-[#071422]/90 font-mono-num text-[10px] font-bold uppercase text-sky-200 active:bg-sky-400 active:text-slate-950"
              >
                <Zap className="h-3.5 w-3.5 mr-0.5" /> BST
              </button>
              {hud.iaSystemEnabled && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={onToggleIaField}
                  className={`flex h-11 w-14 touch-none items-center justify-center border font-mono-num text-[10px] font-bold uppercase ${
                    hud.iaPhase === 'active'
                      ? 'border-amber-300 bg-amber-400 text-slate-950'
                      : 'border-amber-400/70 bg-[#1a1106]/90 text-amber-200'
                  }`}
                >
                  IA
                </button>
              )}
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={() => onTouchChange({ fire: true })}
                onPointerUp={() => onTouchChange({ fire: false })}
                onPointerCancel={() => onTouchChange({ fire: false })}
                className="flex h-11 w-16 touch-none items-center justify-center border border-rose-400/80 bg-rose-500/25 font-mono-num text-[11px] font-bold uppercase text-rose-100 active:bg-rose-400 active:text-slate-950"
              >
                FIRE
              </button>
            </div>
            <div
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const rect = e.currentTarget.getBoundingClientRect();
                rightStickOrigin.current = {
                  x: rect.left + rect.width / 2,
                  y: rect.top + rect.height / 2,
                };
                handleStickMove('right', e.clientX, e.clientY);
              }}
              onPointerMove={(e) => handleStickMove('right', e.clientX, e.clientY)}
              onPointerUp={() => resetStick('right')}
              onPointerCancel={() => resetStick('right')}
              className="relative flex h-24 w-24 touch-none items-center justify-center rounded-full border border-white/25 bg-[#050810]/70"
            >
              <span className="font-mono-num text-[9px] uppercase text-slate-400">STEER</span>
              <div
                className="absolute h-10 w-10 rounded-full border border-amber-300/70 bg-amber-400/25"
                style={{ transform: `translate(${rightKnob.x}px, ${rightKnob.y}px)` }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
