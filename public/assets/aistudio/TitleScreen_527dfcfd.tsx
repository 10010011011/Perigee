import React from 'react';

interface TitleScreenProps {
  onStart: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ onStart }) => {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 sm:p-10 md:p-14">
      {/* Upper-left calm negative space: Bespoke inline SVG Title Lockup & Launch CTA */}
      <div className="max-w-md pointer-events-auto">
        <svg
          viewBox="0 0 360 92"
          className="w-64 sm:w-80 md:w-[340px] h-auto overflow-visible"
          role="img"
          aria-label="PERIGEE"
        >
          {/* Minimal orbital arc + hexagonal jump emblem */}
          <g fill="none" stroke="rgba(226, 232, 240, 0.85)" strokeWidth="1.5">
            <path d="M 10 46 A 36 36 0 0 1 74 26" stroke="rgba(74, 222, 128, 0.9)" strokeWidth="2" />
            <polygon
              points="44,18 60,27 60,45 44,54 28,45 28,27"
              stroke="rgba(251, 191, 36, 0.85)"
              strokeWidth="1.4"
            />
            <circle cx="44" cy="36" r="4.5" fill="#4ade80" stroke="none" />
          </g>
          {/* Display wordmark */}
          <text
            x="82"
            y="48"
            fill="#f8fafc"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="44"
            letterSpacing="8"
            style={{ paintOrder: 'stroke fill', stroke: 'rgba(2,6,12,0.85)', strokeWidth: '4px' }}
          >
            PERIGEE
          </text>
          <text
            x="84"
            y="72"
            fill="rgba(203, 213, 225, 0.88)"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="500"
            fontSize="12.5"
            letterSpacing="3.5"
          >
            ORBITAL &amp; ATMOSPHERIC FLIGHT
          </text>
        </svg>

        <div className="mt-7 flex items-center gap-4">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="font-display cursor-pointer inline-flex items-center gap-3 px-7 py-3 text-sm font-semibold tracking-widest uppercase text-slate-950 bg-emerald-400 hover:bg-emerald-300 active:scale-[0.98] transition-all rounded-sm shadow-[0_0_28px_rgba(74,222,128,0.32)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 whitespace-nowrap shrink-0"
          >
            <span>Launch Flight</span>
            <svg viewBox="0 0 16 16" className="w-4 h-4 fill-current" aria-hidden="true">
              <path d="M3 8h9M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom safe margin: Single flat borderless control-hint line */}
      <div className="w-full flex items-center justify-between text-xs text-slate-300/85 tracking-wide hud-text-shadow">
        <p className="font-mono-num">
          W/S Thrust · A/D Strafe · Drag / Arrows Steer · Shift Boost · F Enter Atmosphere · J Jump Portal · V View · P Pause
        </p>
      </div>
    </div>
  );
};
