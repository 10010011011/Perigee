import React, { useRef, useState } from 'react';
import { HudParallaxRefs, HudSnapshot } from '../game/SpaceEngine';

interface DiegeticHUDProps {
  hud: HudSnapshot;
  parallaxRefs: React.MutableRefObject<HudParallaxRefs>;
  cinemaMode: boolean;
  onToggleCinema: () => void;
  onOpenJumpMenu: () => void;
  onEngagePortalJump: () => void;
  onClosePortal: () => void;
  onToggleDive: () => void;
  onToggleOrbitAssist: () => void;
  onToggleCockpit: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onTouchInput: (lx: number, ly: number, rx: number, ry: number, boost: boolean) => void;
}

function formatAltitude(meters: number): { value: string; unit: string } {
  if (meters >= 10000) {
    return { value: (meters / 1000).toFixed(1), unit: 'KM' };
  }
  if (meters >= 1000) {
    return { value: (meters / 1000).toFixed(2), unit: 'KM' };
  }
  return { value: String(Math.round(meters)), unit: 'M' };
}

function formatSpeed(mps: number): { value: string; unit: string } {
  if (mps >= 10000) {
    return { value: (mps / 1000).toFixed(1), unit: 'KM/S' };
  }
  return { value: String(Math.round(mps)), unit: 'M/S' };
}

export const DiegeticHUD: React.FC<DiegeticHUDProps> = ({
  hud,
  parallaxRefs,
  cinemaMode,
  onToggleCinema,
  onOpenJumpMenu,
  onEngagePortalJump,
  onClosePortal,
  onToggleDive,
  onToggleOrbitAssist,
  onToggleCockpit,
  onToggleMute,
  onTogglePause,
  onTouchInput,
}) => {
  const [showTouchPads, setShowTouchPads] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches,
  );
  const touchStateRef = useRef({ lx: 0, ly: 0, rx: 0, ry: 0, boost: false });
  const leftKnobRef = useRef<HTMLDivElement>(null);
  const rightKnobRef = useRef<HTMLDivElement>(null);

  const emitTouch = () => {
    const t = touchStateRef.current;
    onTouchInput(t.lx, t.ly, t.rx, t.ry, t.boost);
  };

  const makeStickHandlers = (side: 'left' | 'right', knobRef: React.RefObject<HTMLDivElement | null>) => {
    let activeId: number | null = null;
    const updateFromEvent = (el: HTMLDivElement, e: React.PointerEvent<HTMLDivElement>) => {
      const rect = el.getBoundingClientRect();
      const r = rect.width / 2;
      let x = e.clientX - rect.left - r;
      let y = e.clientY - rect.top - r;
      const dist = Math.hypot(x, y) || 1;
      const clamped = Math.min(dist, r * 0.82);
      x = (x / dist) * clamped;
      y = (y / dist) * clamped;
      if (knobRef.current) {
        knobRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      }
      if (side === 'left') {
        touchStateRef.current.lx = x / (r * 0.82);
        touchStateRef.current.ly = -y / (r * 0.82);
      } else {
        touchStateRef.current.rx = x / (r * 0.82);
        touchStateRef.current.ry = -y / (r * 0.82);
      }
      emitTouch();
    };

    return {
      onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
        activeId = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromEvent(e.currentTarget, e);
      },
      onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.pointerId !== activeId) return;
        updateFromEvent(e.currentTarget, e);
      },
      onPointerUp: () => {
        activeId = null;
        if (knobRef.current) knobRef.current.style.transform = 'translate3d(0,0,0)';
        if (side === 'left') {
          touchStateRef.current.lx = 0;
          touchStateRef.current.ly = 0;
        } else {
          touchStateRef.current.rx = 0;
          touchStateRef.current.ry = 0;
        }
        emitTouch();
      },
    };
  };

  const leftStick = makeStickHandlers('left', leftKnobRef);
  const rightStick = makeStickHandlers('right', rightKnobRef);

  const alt = formatAltitude(hud.altitudeMeters);
  const spd = formatSpeed(hud.speedMetersPerSec);
  const inAtmo = hud.zone === 'Upper Atmosphere' || hud.zone === 'Lower Atmosphere';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Subtle peripheral atmospheric pressure glow responding smoothly to entry depth */}
      <div
        ref={(el) => {
          parallaxRefs.current.atmoGlowEl = el;
        }}
        className="fixed inset-0 pointer-events-none transition-opacity duration-200"
        style={{ opacity: 0 }}
      />

      {/* Center Diegetic Movement-Responsive Holographic Flight Reticle & Pitch Horizon */}
      {!cinemaMode && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          {/* Artificial Planetary Horizon Arc (shifts & rotates with ship attitude relative to planet) */}
          <div
            ref={(el) => {
              parallaxRefs.current.horizonEl = el;
            }}
            className="w-56 h-56 flex items-center justify-center will-change-transform"
          >
            <svg viewBox="0 0 220 220" className="w-full h-full overflow-visible opacity-45" aria-hidden="true">
              <line x1="22" y1="110" x2="72" y2="110" stroke={hud.nearestAccent} strokeWidth="1" />
              <line x1="148" y1="110" x2="198" y2="110" stroke={hud.nearestAccent} strokeWidth="1" />
              <line x1="72" y1="110" x2="72" y2="117" stroke={hud.nearestAccent} strokeWidth="1" />
              <line x1="148" y1="110" x2="148" y2="117" stroke={hud.nearestAccent} strokeWidth="1" />
              <line x1="88" y1="84" x2="100" y2="84" stroke="rgba(226,232,240,0.45)" strokeWidth="1" />
              <line x1="120" y1="84" x2="132" y2="84" stroke="rgba(226,232,240,0.45)" strokeWidth="1" />
              <line x1="88" y1="136" x2="100" y2="136" stroke="rgba(226,232,240,0.45)" strokeWidth="1" />
              <line x1="120" y1="136" x2="132" y2="136" stroke="rgba(226,232,240,0.45)" strokeWidth="1" />
            </svg>
          </div>

          {/* Movement-Parallax Center Hex Reticle */}
          <div
            ref={(el) => {
              parallaxRefs.current.reticleEl = el;
            }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 flex items-center justify-center will-change-transform"
          >
            <svg viewBox="0 0 96 96" className="w-full h-full opacity-70" aria-hidden="true">
              <path
                d="M 28 34 L 22 48 L 28 62 M 68 34 L 74 48 L 68 62"
                fill="none"
                stroke="rgba(241,245,249,0.75)"
                strokeWidth="1.2"
              />
              <circle cx="48" cy="48" r="2.2" fill={hud.nearestAccent} />
              <line x1="48" y1="38" x2="48" y2="43" stroke="rgba(241,245,249,0.55)" strokeWidth="1" />
              <line x1="48" y1="53" x2="48" y2="58" stroke="rgba(241,245,249,0.55)" strokeWidth="1" />
            </svg>
          </div>
        </div>
      )}

      {/* 3D-Projected Hexagonal Jump Portal Waypoint Marker */}
      <div
        ref={(el) => {
          parallaxRefs.current.waypointEl = el;
        }}
        className="fixed left-0 top-0 -translate-x-1/2 -translate-y-1/2 pointer-events-none will-change-transform transition-opacity duration-150"
        style={{ opacity: 0 }}
      >
        <div className="flex flex-col items-center">
          <svg viewBox="0 0 44 44" className="w-10 h-10" aria-hidden="true">
            <polygon
              points="22,3 39,13 39,31 22,41 5,31 5,13"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="1.6"
            />
          </svg>
          <span
            ref={(el) => {
              parallaxRefs.current.waypointLabelEl = el;
            }}
            className="mt-1 font-mono-num text-[11px] font-medium tracking-wider uppercase text-amber-300 hud-text-shadow whitespace-nowrap"
          >
            {hud.portalTargetName ? `${hud.portalTargetName} · ${hud.portalDistance}m` : ''}
          </span>
        </div>
      </div>

      {/* Top-Left Minimal Diegetic Telemetry Cluster (World-tinted, tabular numerals, readable over any sky) */}
      {!cinemaMode && (
        <div className="fixed top-5 left-5 sm:top-6 sm:left-7 flex flex-col gap-1.5 px-3.5 py-2.5 rounded-sm bg-black/48 border border-white/10 hud-text-shadow">
          <div className="flex items-baseline gap-2.5">
            <span
              className="font-display text-lg sm:text-xl font-semibold tracking-wider uppercase text-slate-50"
              data-testid="hud-planet-name"
            >
              {hud.nearestName}
            </span>
            <span
              className="text-xs font-medium tracking-wider uppercase"
              style={{ color: hud.nearestAccent }}
              data-testid="hud-zone"
            >
              {hud.zone}
            </span>
          </div>

          <div className="flex items-baseline gap-5 text-slate-200">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[10px] tracking-widest uppercase text-slate-400">ALT</span>
              <span className="font-mono-num text-xl sm:text-2xl font-semibold text-white" data-testid="hud-altitude">
                {alt.value}
              </span>
              <span className="font-mono-num text-[11px] text-slate-300">{alt.unit}</span>
            </div>

            <div className="flex items-baseline gap-1.5">
              <span className="text-[10px] tracking-widest uppercase text-slate-400">VEL</span>
              <span className="font-mono-num text-base sm:text-lg font-medium text-slate-100">
                {spd.value}
              </span>
              <span className="font-mono-num text-[10px] text-slate-300">{spd.unit}</span>
            </div>

            <div className="hidden sm:flex items-baseline gap-1.5">
              <span className="text-[10px] tracking-widest uppercase text-slate-400">GRAV</span>
              <span className="font-mono-num text-sm text-slate-200">{hud.gravityG.toFixed(2)}G</span>
            </div>
          </div>

          {/* Thin velocity scale bar updated directly by ref */}
          <div className="w-44 h-[2px] bg-white/15 overflow-hidden">
            <div
              ref={(el) => {
                parallaxRefs.current.speedBarEl = el;
              }}
              className="h-full w-full origin-left"
              style={{ backgroundColor: hud.nearestAccent, transform: 'scaleX(0.15)' }}
            />
          </div>
        </div>
      )}

      {/* Top-Right Compact Utility Icon Buttons (Mute, Touch Pads, Cinema Mode, Pause) */}
      <div className="fixed top-5 right-5 sm:top-6 sm:right-7 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
          title="Mute [M]"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="cursor-pointer w-9 h-9 flex items-center justify-center rounded-sm bg-black/55 border border-white/15 text-slate-200 hover:border-white/40 hover:text-white transition-colors"
        >
          {hud.muted ? (
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="1.8">
              <path d="M11 5L6 9H2v6h4l5 4V5zM22 9l-6 6M16 9l6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="1.8">
              <path d="M11 5L6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.8 5.2a9.5 9.5 0 0 1 0 13.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label={showTouchPads ? 'Hide touch controls' : 'Show touch controls'}
          title="Touch Flight Sticks"
          onClick={(e) => {
            e.currentTarget.blur();
            setShowTouchPads((v) => !v);
          }}
          className={`cursor-pointer w-9 h-9 flex items-center justify-center rounded-sm border transition-colors ${
            showTouchPads
              ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
              : 'bg-black/55 border-white/15 text-slate-200 hover:border-white/40'
          }`}
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="1.8">
            <circle cx="12" cy="12" r="8" />
            <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
          </svg>
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label={cinemaMode ? 'Show HUD' : 'Hide HUD for Cinema Mode'}
          title="Toggle HUD [H]"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleCinema();
          }}
          className="cursor-pointer w-9 h-9 flex items-center justify-center rounded-sm bg-black/55 border border-white/15 text-slate-200 hover:border-white/40 hover:text-white transition-colors"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="1.8">
            <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" />
            <circle cx="12" cy="12" r="2.6" />
          </svg>
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause flight"
          title="Pause [P]"
          onClick={(e) => {
            e.currentTarget.blur();
            onTogglePause();
          }}
          className="cursor-pointer w-9 h-9 flex items-center justify-center rounded-sm bg-black/55 border border-white/15 text-slate-200 hover:border-white/40 hover:text-white transition-colors"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
            <line x1="9" y1="6" x2="9" y2="18" strokeLinecap="round" />
            <line x1="15" y1="6" x2="15" y2="18" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {hud.portalPending && !hud.portalOpen && !cinemaMode && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 pointer-events-none px-4 py-2 rounded-sm bg-black/75 border border-amber-400/50">
          <span className="font-display text-xs tracking-wider uppercase text-amber-300 whitespace-nowrap">
            Braking · jump point charging
          </span>
        </div>
      )}

      {/* Active Open Hexagonal Portal Action Banner (top-center, only when portal is materialized ahead!) */}
      {hud.portalOpen && !cinemaMode && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-sm bg-black/75 border border-amber-400/50">
          <span className="font-display text-xs tracking-wider uppercase text-amber-300 whitespace-nowrap">
            Jump Point Open: {hud.portalTargetName}
          </span>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onEngagePortalJump();
            }}
            className="cursor-pointer px-3 py-1 text-xs font-semibold uppercase tracking-wider bg-amber-400 text-slate-950 hover:bg-amber-300 rounded-sm whitespace-nowrap"
          >
            Enter Portal
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onClosePortal();
            }}
            className="cursor-pointer px-2 py-1 text-xs text-slate-300 hover:text-white whitespace-nowrap"
          >
            Close
          </button>
        </div>
      )}

      {/* Collapsible Unified Bottom Flight Dock (Zero side-panel occlusion!) */}
      <div
        className="fixed bottom-4 inset-x-0 flex justify-center pointer-events-none transition-transform duration-200"
        style={{ transform: cinemaMode ? 'translateY(140%)' : 'translateY(0)' }}
      >
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 px-2.5 py-2 rounded-sm bg-black/75 border border-white/15">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenJumpMenu();
            }}
            className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 text-xs font-display font-semibold tracking-wider uppercase text-amber-200 bg-amber-500/20 border border-amber-400/45 hover:bg-amber-500/30 rounded-sm transition-colors whitespace-nowrap shrink-0"
          >
            <svg viewBox="0 0 20 20" className="w-3.5 h-3.5 fill-none stroke-current" strokeWidth="1.6" aria-hidden="true">
              <polygon points="10,2 17,6 17,14 10,18 3,14 3,6" />
            </svg>
            <span>Jump Portal</span>
            <span className="text-[10px] opacity-70 font-mono-num">[J]</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleDive();
            }}
            className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 text-xs font-display font-semibold tracking-wider uppercase text-slate-100 bg-white/10 border border-white/15 hover:bg-white/18 rounded-sm transition-colors whitespace-nowrap shrink-0"
          >
            <span>{inAtmo ? 'Climb to Orbit' : 'Enter Atmosphere'}</span>
            <span className="text-[10px] opacity-70 font-mono-num">[F]</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCockpit();
            }}
            className={`cursor-pointer hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium tracking-wide rounded-sm border transition-colors whitespace-nowrap shrink-0 ${
              hud.isCockpit
                ? 'bg-sky-500/25 border-sky-400/50 text-sky-100'
                : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/12'
            }`}
          >
            <span>{hud.isCockpit ? 'Cockpit' : 'Chase Cam'}</span>
            <span className="text-[10px] opacity-65 font-mono-num">[V]</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleOrbitAssist();
            }}
            className={`cursor-pointer hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium tracking-wide rounded-sm border transition-colors whitespace-nowrap shrink-0 ${
              hud.orbitAssist
                ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/12'
            }`}
          >
            <span>Orbit Assist</span>
            <span className="text-[10px] opacity-65 font-mono-num">[O]</span>
          </button>
        </div>
      </div>

      {/* Optional / Mobile Virtual Flight Sticks */}
      {showTouchPads && !cinemaMode && (
        <div className="fixed inset-x-0 bottom-20 px-6 flex items-end justify-between pointer-events-none">
          <div
            {...leftStick}
            className="pointer-events-auto relative w-28 h-28 rounded-full border border-white/25 bg-black/35 flex items-center justify-center touch-none"
            aria-label="Thrust and strafe pad"
          >
            <div ref={leftKnobRef} className="w-11 h-11 rounded-full bg-white/25 border border-white/55" />
          </div>

          <div className="flex flex-col items-end gap-3 pointer-events-auto">
            <button
              type="button"
              onPointerDown={() => {
                touchStateRef.current.boost = true;
                emitTouch();
              }}
              onPointerUp={() => {
                touchStateRef.current.boost = false;
                emitTouch();
              }}
              onPointerCancel={() => {
                touchStateRef.current.boost = false;
                emitTouch();
              }}
              className="px-4 py-2 rounded-sm bg-amber-500/35 border border-amber-400/60 text-xs font-display font-semibold uppercase tracking-wider text-amber-100"
            >
              Boost
            </button>
            <div
              {...rightStick}
              className="relative w-28 h-28 rounded-full border border-white/25 bg-black/35 flex items-center justify-center touch-none"
              aria-label="Steering pad"
            >
              <div ref={rightKnobRef} className="w-11 h-11 rounded-full bg-white/25 border border-white/55" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
