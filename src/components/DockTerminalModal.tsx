'use client';

import React, { useState } from 'react';
import { Anchor, CheckCircle2, FileText, Radio, Wrench } from 'lucide-react';
import type { HudSnapshot } from '../game/SpaceEngine';
import { UPGRADE_TRACKS, UpgradeTrackId } from '../game/progression';

interface DockTerminalModalProps {
  open: boolean;
  hud: HudSnapshot;
  onBuyUpgrade: (trackId: UpgradeTrackId) => void;
  onRepair: () => void;
  onAcceptContract: (contractId: string) => void;
  onClaimContract: (contractId: string) => void;
  onUndock: () => void;
}

type TerminalTab = 'upgrades' | 'contracts' | 'comms';

export const DockTerminalModal: React.FC<DockTerminalModalProps> = ({
  open,
  hud,
  onBuyUpgrade,
  onRepair,
  onAcceptContract,
  onClaimContract,
  onUndock,
}) => {
  const [tab, setTab] = useState<TerminalTab>('upgrades');

  if (!open || !hud.dockedLocation) return null;

  const dock = hud.dockedLocation;
  const needsRepair = hud.repairCost > 0;
  const canAffordRepair = hud.credits >= hud.repairCost;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#02040a]/84 p-3 sm:p-6">
      <div
        data-dock-terminal="true"
        className="flex max-h-[88vh] w-full max-w-3xl flex-col border border-emerald-400/40 bg-[#070b14] text-slate-100 shadow-2xl"
      >
        {/* Terminal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div>
            <div className="flex items-center gap-2 font-mono-num text-[10px] uppercase tracking-[0.22em] text-emerald-300">
              <Anchor className="h-3.5 w-3.5" />
              HULL-SEAL DOCKING LINK ESTABLISHED
            </div>
            <h2 className="mt-0.5 font-display text-xl font-bold uppercase tracking-[0.1em] text-white">
              {dock.name}
            </h2>
            <p className="text-xs text-slate-400">{dock.subtitle}</p>
          </div>

          <div className="flex items-center gap-3">
            <div className="border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-right">
              <div className="font-mono-num text-[9px] uppercase tracking-widest text-amber-300/80">
                CREDITS
              </div>
              <div data-credits="true" className="font-mono-num text-base font-bold text-amber-200">
                {hud.credits} CR
              </div>
            </div>
            <button
              type="button"
              data-undock-btn="true"
              onClick={onUndock}
              className="border border-emerald-300 bg-emerald-400 px-4 py-2.5 font-mono-num text-xs font-bold uppercase tracking-[0.14em] text-slate-950 hover:bg-emerald-300"
            >
              Undock & Launch
            </button>
          </div>
        </div>

        {/* Terminal Tabs */}
        <div className="flex border-b border-white/10 bg-[#050810] px-5">
          <button
            type="button"
            onClick={() => setTab('upgrades')}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 font-mono-num text-xs uppercase tracking-wider transition-colors ${
              tab === 'upgrades'
                ? 'border-amber-400 text-amber-200'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" /> Ship Bay & Upgrades
          </button>
          <button
            type="button"
            onClick={() => setTab('contracts')}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 font-mono-num text-xs uppercase tracking-wider transition-colors ${
              tab === 'contracts'
                ? 'border-cyan-400 text-cyan-200'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <FileText className="h-3.5 w-3.5" /> Contracts
          </button>
          <button
            type="button"
            onClick={() => setTab('comms')}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 font-mono-num text-xs uppercase tracking-wider transition-colors ${
              tab === 'comms'
                ? 'border-emerald-400 text-emerald-200'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Radio className="h-3.5 w-3.5" /> Hull-Seal Comms
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'upgrades' && (
            <div className="space-y-4">
              {/* Repair Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 border border-white/12 bg-[#0b111e] p-3.5">
                <div className="font-mono-num text-xs">
                  <span className="text-slate-300">HULL </span>
                  <span className="font-bold text-cyan-300">
                    {hud.hull}/{hud.maxHull}
                  </span>
                  <span className="mx-3 text-slate-600">|</span>
                  <span className="text-slate-300">ENGINE </span>
                  <span className="font-bold text-emerald-300">
                    {hud.engine}/{hud.maxEngine}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!needsRepair || !canAffordRepair}
                  onClick={onRepair}
                  className={`px-3.5 py-1.5 font-mono-num text-xs font-semibold uppercase tracking-wider border ${
                    !needsRepair
                      ? 'border-white/10 text-slate-500 cursor-default'
                      : canAffordRepair
                        ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200 hover:bg-cyan-400 hover:text-slate-950'
                        : 'border-rose-500/40 text-rose-300/60 cursor-not-allowed'
                  }`}
                >
                  {needsRepair ? `Repair All · ${hud.repairCost} CR` : 'Systems Nominal'}
                </button>
              </div>

              {/* 4 Upgrade Tracks */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {UPGRADE_TRACKS.map((track) => {
                  const lvl = hud.upgrades[track.id];
                  const isMax = lvl >= track.maxLevel;
                  const cost = isMax ? null : track.costs[lvl];
                  const canAfford = cost !== null && hud.credits >= cost;

                  return (
                    <div
                      key={track.id}
                      className="flex flex-col justify-between border border-white/12 bg-[#0b111e] p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-display text-sm font-bold uppercase tracking-wider text-white">
                            {track.name}
                          </span>
                          <span className="font-mono-num text-[10px] uppercase text-amber-300">
                            LVL {lvl}/{track.maxLevel}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">{track.shortRole}</p>

                        {/* Level pips */}
                        <div className="mt-2.5 flex gap-1.5">
                          {Array.from({ length: track.maxLevel }, (_, idx) => (
                            <span
                              key={idx}
                              className={`h-1.5 flex-1 ${
                                idx < lvl ? 'bg-amber-400' : 'bg-white/12'
                              }`}
                            />
                          ))}
                        </div>

                        <div className="mt-2 font-mono-num text-[11px] text-cyan-200">
                          {track.statLabels[lvl]}
                          {!isMax && (
                            <span className="text-emerald-300"> → {track.statLabels[lvl + 1]}</span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        data-upgrade-id={track.id}
                        disabled={isMax || !canAfford}
                        onClick={() => onBuyUpgrade(track.id)}
                        className={`mt-3 w-full py-2 font-mono-num text-xs font-bold uppercase tracking-wider border transition-colors ${
                          isMax
                            ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300 cursor-default'
                            : canAfford
                              ? 'border-amber-400 bg-amber-400/15 text-amber-200 hover:bg-amber-400 hover:text-slate-950'
                              : 'border-white/10 bg-white/5 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {isMax ? 'Max Level' : `Upgrade · ${cost} CR`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'contracts' && (
            <div className="space-y-2.5">
              {hud.contracts.map((c) => {
                const isActive = hud.activeContract?.id === c.id;
                return (
                  <div
                    key={c.id}
                    className={`flex flex-wrap items-center justify-between gap-3 border p-3.5 ${
                      c.status === 'completed'
                        ? 'border-emerald-400/60 bg-emerald-950/20'
                        : isActive
                          ? 'border-cyan-400/60 bg-cyan-950/20'
                          : 'border-white/12 bg-[#0b111e]'
                    }`}
                  >
                    <div className="max-w-lg">
                      <div className="flex items-center gap-2 font-mono-num text-[10px] uppercase tracking-wider">
                        <span className="text-amber-300">{c.client}</span>
                        <span className="text-slate-600">·</span>
                        <span className="text-emerald-300">+{c.reward} CR</span>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-300">
                          {c.progress}/{c.goal}
                        </span>
                      </div>
                      <div className="mt-0.5 font-display text-sm font-bold uppercase tracking-wide text-white">
                        {c.title}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">{c.brief}</p>
                    </div>

                    <div>
                      {c.status === 'completed' ? (
                        <button
                          type="button"
                          onClick={() => onClaimContract(c.id)}
                          className="inline-flex items-center gap-1.5 bg-emerald-400 px-3.5 py-2 font-mono-num text-xs font-bold uppercase tracking-wider text-slate-950 hover:bg-emerald-300"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Claim {c.reward} CR
                        </button>
                      ) : c.status === 'claimed' ? (
                        <span className="font-mono-num text-xs uppercase text-slate-500">
                          Claimed
                        </span>
                      ) : isActive ? (
                        <span className="border border-cyan-400/50 px-3 py-1.5 font-mono-num text-[11px] uppercase text-cyan-200">
                          Tracking
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAcceptContract(c.id)}
                          className="border border-amber-400/60 bg-amber-400/12 px-3.5 py-1.5 font-mono-num text-xs font-semibold uppercase text-amber-200 hover:bg-amber-400 hover:text-slate-950"
                        >
                          Accept
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'comms' && (
            <div className="space-y-2.5">
              <p className="font-mono-num text-[11px] uppercase tracking-wider text-slate-400">
                HULL-SEAL PROTOCOL · SHIP-TO-SHIP RELAY LOG (NO PHYSICAL BOARDING)
              </p>
              {hud.commsLog.map((msg) => (
                <div key={msg.id} className="border border-white/12 bg-[#0b111e] p-3">
                  <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-wider">
                    <span className="font-bold text-amber-300">
                      {msg.sender} · [{msg.channel}]
                    </span>
                    <span className="text-slate-500">{msg.timestamp}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-200 leading-relaxed">{msg.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
