import { useCallback, useEffect, useRef, useState } from 'react';
import { DiegeticHUD } from './components/DiegeticHUD';
import { JumpPortalModal } from './components/JumpPortalModal';
import { PauseModal } from './components/PauseModal';
import { TitleScreen } from './components/TitleScreen';
import { PlanetKind } from './game/planets';
import { GameMode, HudParallaxRefs, HudSnapshot, SpaceEngine } from './game/SpaceEngine';

const INITIAL_HUD: HudSnapshot = {
  nearestName: 'Adrian',
  nearestId: 'adrian',
  nearestAccent: '#4ade80',
  zone: 'Low Orbit',
  altitudeMeters: 22300,
  speedMetersPerSec: 0,
  gravityG: 0.72,
  atmoFactor: 0,
  blackHoleRs: 30.0,
  orbitAssist: true,
  isCockpit: false,
  isDiving: false,
  muted: false,
  portalOpen: false,
  portalPending: false,
  portalTargetName: null,
  portalDistance: 0,
  fps: 60,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SpaceEngine | null>(null);
  const parallaxRefs = useRef<HudParallaxRefs>({
    reticleEl: null,
    horizonEl: null,
    waypointEl: null,
    waypointLabelEl: null,
    speedBarEl: null,
    atmoGlowEl: null,
  });

  const [mode, setMode] = useState<GameMode>('title');
  const [jumpMenuOpen, setJumpMenuOpen] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const modeRef = useRef<GameMode>('title');

  const syncMode = useCallback((next: GameMode) => {
    modeRef.current = next;
    setMode(next);
    document.body.dataset.state = next;
    engineRef.current?.setMode(next);
  }, []);

  // Initialize Three.js SpaceEngine ONCE in an isolated sibling container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const initialPlanet = params.get('planet') as PlanetKind | null;
    const startInAtmo = params.get('atmo') === '1';

    const engine = new SpaceEngine({
      container,
      onHudUpdate: (snap) => setHud(snap),
      onOpenJumpMenu: () => setJumpMenuOpen((prev) => !prev),
      onTogglePause: () => {
        setJumpMenuOpen(false);
        if (modeRef.current === 'playing') {
          syncMode('paused');
        } else if (modeRef.current === 'paused') {
          syncMode('playing');
        }
      },
      onToggleCinema: () => setCinemaMode((v) => !v),
      parallaxRefs: parallaxRefs.current,
    });
    engineRef.current = engine;

    if (initialPlanet) {
      engine.spawnAtPlanet(initialPlanet, 1.88, startInAtmo);
    }

    if (autostart) {
      syncMode('playing');
    } else {
      syncMode('title');
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [syncMode]);

  // Enter / Space starts flight cleanly from Title screen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modeRef.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        syncMode('playing');
      } else if (jumpMenuOpen && e.code === 'Escape') {
        e.preventDefault();
        setJumpMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [jumpMenuOpen, syncMode]);

  const handleStart = useCallback(() => {
    syncMode('playing');
  }, [syncMode]);

  const handleSelectDestination = useCallback((destId: string, autoTraverse: boolean) => {
    setJumpMenuOpen(false);
    engineRef.current?.openWarpPortal(destId, autoTraverse);
  }, []);

  const handleDirectAtmosphericEntry = useCallback((planetId: PlanetKind) => {
    setJumpMenuOpen(false);
    engineRef.current?.spawnAtPlanet(planetId, 1.62, true);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-black">
      {/* Isolated WebGL canvas mount so React HUD updates never tear down or reset the 3D loop */}
      <div
        ref={mountRef}
        data-testid="space-canvas-mount"
        className="fixed inset-0 w-full h-full"
      />

      {mode === 'title' && <TitleScreen onStart={handleStart} />}

      {mode === 'playing' && (
        <DiegeticHUD
          hud={hud}
          parallaxRefs={parallaxRefs}
          cinemaMode={cinemaMode}
          onToggleCinema={() => setCinemaMode((v) => !v)}
          onOpenJumpMenu={() => setJumpMenuOpen(true)}
          onEngagePortalJump={() => engineRef.current?.engagePortalJump()}
          onClosePortal={() => engineRef.current?.closePortal()}
          onToggleDive={() => engineRef.current?.toggleDiveToAtmosphere()}
          onToggleOrbitAssist={() => engineRef.current?.setOrbitAssist(!hud.orbitAssist)}
          onToggleCockpit={() => engineRef.current?.setCockpitView(!hud.isCockpit)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onTogglePause={() => syncMode('paused')}
          onTouchInput={(lx, ly, rx, ry, boost) =>
            engineRef.current?.setTouchInput(lx, ly, rx, ry, boost)
          }
        />
      )}

      {mode === 'playing' && jumpMenuOpen && (
        <JumpPortalModal
          currentPlanetId={hud.nearestId}
          onSelectDestination={handleSelectDestination}
          onDirectAtmosphericEntry={handleDirectAtmosphericEntry}
          onClose={() => setJumpMenuOpen(false)}
        />
      )}

      {mode === 'paused' && (
        <PauseModal
          hud={hud}
          onResume={() => syncMode('playing')}
          onRestart={() => {
            engineRef.current?.spawnAtPlanet('adrian', 1.62, false);
            syncMode('playing');
          }}
          onReturnTitle={() => {
            engineRef.current?.closePortal();
            engineRef.current?.spawnAtPlanet('adrian', 1.62, false);
            syncMode('title');
          }}
        />
      )}
    </main>
  );
}
