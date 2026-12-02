'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DiegeticHUD } from '@/src/components/DiegeticHUD';
import { DockTerminalModal } from '@/src/components/DockTerminalModal';
import { JumpPortalModal } from '@/src/components/JumpPortalModal';
import { PauseModal } from '@/src/components/PauseModal';
import { TitleScreen } from '@/src/components/TitleScreen';
import {
  GameMode,
  HudDomRefs,
  HudSnapshot,
  SpaceEngine,
  TouchControlState,
} from '@/src/game/SpaceEngine';
import { UpgradeTrackId } from '@/src/game/progression';

const INITIAL_HUD: HudSnapshot = {
  speedMs: 0,
  altitudeKm: 32.0,
  zone: 'Low Orbit',
  nearestPlanetId: 'adrian',
  nearestPlanetName: 'Adrian',
  nearestPlanetAccent: '#4ade80',
  nearestPlanetHasBarrier: false,
  nearestPlanetIsLandable: true,
  orbitalRingName: null,
  distanceToHoleRs: 24.0,
  orbitAssist: true,
  cameraMode: 'chase',
  cinemaMode: false,
  muted: false,
  inAtmosphere: false,
  portalOpen: false,
  portalTargetName: null,
  portalDistanceM: null,
  portalEngaged: false,
  warpFlash: 0,
  iaSystemEnabled: true,
  perfPreset: 'balanced',
  hull: 100,
  maxHull: 100,
  engine: 100,
  maxEngine: 100,
  iaPhase: 'ready',
  iaTimeRemaining: 50,
  iaMaxDuration: 50,
  iaCooldownRemaining: 0,
  iaMaxCooldown: 16,
  iaCountdownText: '00:50.0',
  signalBlocked: false,
  isNeutralizing: false,
  lockedTarget: null,
  stormIntensity: 0,
  stormCommsJam: 0,
  stormEngineDamaging: false,
  stormPhase: 'clear',
  nearestDockable: null,
  dockingActive: false,
  dockedLocation: null,
  surfaceLanded: false,
  canSurfaceLand: false,
  alertText: null,
  alertKind: 'info',
  credits: 450,
  kills: 0,
  breaches: 0,
  upgrades: { iaTimer: 0, cannons: 0, hull: 0, dustFilter: 0 },
  repairCost: 0,
  activeContract: null,
  contracts: [],
  commsLog: [],
};

export default function PerigeePage() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SpaceEngine | null>(null);
  const [mode, setMode] = useState<GameMode>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [jumpModalOpen, setJumpModalOpen] = useState(false);
  const [commsOpen, setCommsOpen] = useState(false);

  // Sync document.body.dataset.state cleanly for testability and accessibility
  useEffect(() => {
    document.body.dataset.state = mode === 'docked' ? 'playing' : mode;
    document.body.dataset.docked = mode === 'docked' ? 'true' : 'false';
  }, [mode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new SpaceEngine(
      container,
      (snap) => setHud(snap),
      (nextMode) => setMode(nextMode),
      () => {
        setJumpModalOpen(false);
        setCommsOpen(false);
      },
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Global modal & launch hotkeys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        engineRef.current?.startGame();
        return;
      }

      if (e.code === 'KeyJ' && !e.repeat && (mode === 'playing' || mode === 'paused')) {
        setJumpModalOpen((open) => !open);
        return;
      }

      if (e.code === 'KeyT' && !e.repeat && mode === 'playing') {
        setCommsOpen((open) => !open);
        return;
      }

      if (e.code === 'Escape') {
        if (jumpModalOpen) {
          setJumpModalOpen(false);
        } else if (mode === 'docked') {
          engineRef.current?.undockFromTerminal();
        } else if (commsOpen) {
          setCommsOpen(false);
        } else if (mode === 'playing') {
          engineRef.current?.pauseGame();
        } else if (mode === 'paused') {
          engineRef.current?.resumeGame();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, jumpModalOpen, commsOpen]);

  const handleBindRefs = useCallback((refs: HudDomRefs) => {
    engineRef.current?.setHudDomRefs(refs);
  }, []);

  const handleTouchChange = useCallback((next: Partial<TouchControlState>) => {
    engineRef.current?.setTouchInput(next);
  }, []);

  const handleFireHeld = useCallback((active: boolean) => {
    engineRef.current?.setFiring(active);
  }, []);

  const handleSelectDest = useCallback((destId: string, intoAtmo: boolean) => {
    setJumpModalOpen(false);
    engineRef.current?.openWarpPortal(destId, intoAtmo);
  }, []);

  const handleBuyUpgrade = useCallback((trackId: UpgradeTrackId) => {
    engineRef.current?.buyUpgrade(trackId);
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#020306]">
      {/* Isolated WebGL canvas mount — zero React children inside */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full touch-none" />

      {mode === 'title' && (
        <TitleScreen onLaunch={() => engineRef.current?.startGame()} />
      )}

      {mode === 'playing' && (
        <DiegeticHUD
          hud={hud}
          commsOpen={commsOpen}
          onToggleComms={() => setCommsOpen((v) => !v)}
          onBindRefs={handleBindRefs}
          onOpenJumpModal={() => setJumpModalOpen(true)}
          onToggleIaField={() => engineRef.current?.toggleIaFieldAction()}
          onToggleIaSystem={() => engineRef.current?.toggleIaSystemEnabled()}
          onEngageDock={() => engineRef.current?.engageLandOrDock()}
          onLiftOff={() => engineRef.current?.liftOffFromSurface()}
          onToggleAtmosphere={() => engineRef.current?.triggerAtmosphereToggle()}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
          onToggleOrbitAssist={() => engineRef.current?.toggleOrbitAssist()}
          onToggleCinema={() => engineRef.current?.toggleCinemaMode()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.pauseGame()}
          onEngagePortal={() => engineRef.current?.engagePortalAutopilot()}
          onClosePortal={() => engineRef.current?.closeWarpPortal()}
          onTouchChange={handleTouchChange}
          onFireHeld={handleFireHeld}
        />
      )}

      <JumpPortalModal
        open={jumpModalOpen}
        onClose={() => setJumpModalOpen(false)}
        onSelectDestination={handleSelectDest}
      />

      <DockTerminalModal
        open={mode === 'docked'}
        hud={hud}
        onBuyUpgrade={handleBuyUpgrade}
        onRepair={() => engineRef.current?.repairShip()}
        onAcceptContract={(id) => engineRef.current?.acceptContractAction(id)}
        onClaimContract={(id) => engineRef.current?.claimContractAction(id)}
        onUndock={() => engineRef.current?.undockFromTerminal()}
      />

      <PauseModal
        mode={mode}
        kills={hud.kills}
        breaches={hud.breaches}
        credits={hud.credits}
        iaSystemEnabled={hud.iaSystemEnabled}
        perfPreset={hud.perfPreset}
        onToggleIaSystem={() => engineRef.current?.toggleIaSystemEnabled()}
        onSetPerfPreset={(preset) => engineRef.current?.setPerfPreset(preset)}
        onResume={() => engineRef.current?.resumeGame()}
        onOpenJumpModal={() => setJumpModalOpen(true)}
        onRespawn={() => engineRef.current?.respawnAfterGameOver()}
      />
    </main>
  );
}
