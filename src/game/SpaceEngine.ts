import * as THREE from 'three';
import { SpaceAudioEngine } from './audio';
import {
  ArrakisStormState,
  CombatVisualPool,
  ShipVitals,
  applyShipDamage,
  computeLeadTarget,
  createArrakisStormState,
  createCombatVisualPool,
  createShipVitals,
  getCannonCooldown,
  getCannonDamage,
  getMaxEngine,
  getMaxHull,
  stepArrakisStorm,
} from './combat';
import { EnemyManager, SpaceActor, createEnemyManager } from './enemies';
import { DockableLocation, WorldHubsSystem, createWorldHubsSystem } from './hubs';
import {
  IaFieldPhase,
  IaFieldState,
  IaFieldVisual,
  createIaFieldState,
  createIaFieldVisual,
  formatIaCountdown,
  isSignalBlocked,
  stepIaField,
  syncIaFieldUpgrades,
  toggleIaField,
} from './iaField';
import {
  AtmosphereState,
  OrbitalBodyState,
  advanceOrbitalBodies,
  checkPortalTraversal,
  clamp,
  computeAtmosphereState,
  computeCinemaCameraParams,
  computeGravityAcceleration,
  computePlanetArrivalPosition,
  createOrbitalBodies,
  enforceFlightFloor,
  enforcePlanetaryBarrier,
  findNearestBody,
  smoothstep,
} from './physics';
import {
  ASTEROID_BELT_INNER_RS,
  ASTEROID_BELT_OUTER_RS,
  DISK_TILT,
  PLANETS,
  PlanetKind,
  RS,
  WARP_DESTINATIONS,
} from './planets';
import {
  CommsMessage,
  ContractState,
  ProgressionState,
  UpgradeTrackId,
  acceptContract,
  claimContractReward,
  computeRepairCost,
  createInitialProgression,
  purchaseUpgrade,
  pushCommsMessage,
  recordDockProgress,
  recordKillProgress,
} from './progression';
import {
  CLOUD_LAYER_FRAG,
  CLOUD_LAYER_VERT,
  LOCAL_SURFACE_FRAG,
  LOCAL_SURFACE_VERT,
  SKY_DOME_FRAG,
  SKY_DOME_VERT,
} from './shaders/atmosphereShaders';
import {
  BLACKHOLE_FRAG,
  BLACKHOLE_VERT,
  FULLSCREEN_VERT,
  NOISE_BAKE_FRAG,
  POST_BLOOM_FRAG,
} from './shaders/blackHoleShaders';
import {
  ATMO_LIMB_FRAG,
  ATMO_LIMB_VERT,
  PLANET_FRAG,
  PLANET_VERT,
  RING_FRAG,
  RING_VERT,
} from './shaders/planetShaders';
import { StarshipRig, createGuardiansStarship } from './shipMesh';
import { SpaceDetails, createSpaceDetails } from './spaceDetails';
import { HexWarpPortal, createHexWarpPortal } from './warpPortal';

export type GameMode = 'title' | 'playing' | 'paused' | 'docked' | 'gameover';
export type PerfPreset = 'smooth' | 'balanced' | 'high';

export interface HudDomRefs {
  reticleEl: HTMLElement | null;
  horizonEl: HTMLElement | null;
  waypointEl: HTMLElement | null;
  waypointLabelEl: HTMLElement | null;
  speedBarEl: HTMLElement | null;
  atmoGlowEl: HTMLElement | null;
  targetBracketEl: HTMLElement | null;
  targetLeadEl: HTMLElement | null;
  iaTimerEl: HTMLElement | null;
  stormStaticEl: HTMLElement | null;
}

export interface LockedTargetHud {
  label: string;
  archetype: string;
  distance: number;
  hpRatio: number;
  hasIaField: boolean;
  iaShield: number;
  inNeutralizeRange: boolean;
  neutralizing: boolean;
  telegraphing: boolean;
}

export interface DockableHud {
  id: string;
  name: string;
  subtitle: string;
  kind: DockableLocation['kind'];
  distance: number;
  accentHex: string;
}

export interface HudSnapshot {
  speedMs: number;
  altitudeKm: number;
  zone: AtmosphereState['zone'];
  nearestPlanetId: PlanetKind;
  nearestPlanetName: string;
  nearestPlanetAccent: string;
  nearestPlanetHasBarrier: boolean;
  nearestPlanetIsLandable: boolean;
  orbitalRingName: string | null;
  distanceToHoleRs: number;
  orbitAssist: boolean;
  cameraMode: 'chase' | 'cockpit';
  cinemaMode: boolean;
  muted: boolean;
  inAtmosphere: boolean;
  portalOpen: boolean;
  portalTargetName: string | null;
  portalDistanceM: number | null;
  portalEngaged: boolean;
  warpFlash: number;
  // Combat & IA Field
  iaSystemEnabled: boolean;
  perfPreset: PerfPreset;
  hull: number;
  maxHull: number;
  engine: number;
  maxEngine: number;
  iaPhase: IaFieldPhase;
  iaTimeRemaining: number;
  iaMaxDuration: number;
  iaCooldownRemaining: number;
  iaMaxCooldown: number;
  iaCountdownText: string;
  signalBlocked: boolean;
  isNeutralizing: boolean;
  lockedTarget: LockedTargetHud | null;
  // Arrakis Dust Storm
  stormIntensity: number;
  stormCommsJam: number;
  stormEngineDamaging: boolean;
  stormPhase: ArrakisStormState['phase'];
  // Hubs & Landing
  nearestDockable: DockableHud | null;
  dockingActive: boolean;
  dockedLocation: DockableHud | null;
  surfaceLanded: boolean;
  canSurfaceLand: boolean;
  // Alert Banner
  alertText: string | null;
  alertKind: 'info' | 'warning' | 'danger' | 'success';
  // Progression & Comms
  credits: number;
  kills: number;
  breaches: number;
  upgrades: Record<UpgradeTrackId, number>;
  repairCost: number;
  activeContract: ContractState | null;
  contracts: ContractState[];
  commsLog: CommsMessage[];
}

export interface TouchControlState {
  moveX: number;
  moveY: number;
  lookX: number;
  lookY: number;
  boost: boolean;
  fire: boolean;
}

interface PlanetVisualRig {
  body: OrbitalBodyState;
  group: THREE.Group;
  surfaceMesh: THREE.Mesh;
  surfaceMat: THREE.ShaderMaterial;
  atmoMesh: THREE.Mesh;
  atmoMat: THREE.ShaderMaterial;
  ringMesh?: THREE.Mesh;
  ringMat?: THREE.ShaderMaterial;
}

const COMPRESSION_START = 1.0e6;
const CLOUD_LAYER_COUNT = 2;

function detectMobileDevice(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 0 && Math.min(window.innerWidth, window.innerHeight) <= 960)
  );
}

function detectSoftwareRenderer(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const str = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)).toLowerCase();
      if (str.includes('swiftshader') || str.includes('llvmpipe') || str.includes('software')) {
        return true;
      }
    }
  } catch {
    // ignore
  }
  return false;
}

export class SpaceEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private noiseTarget!: THREE.WebGLRenderTarget;
  private renderTarget: THREE.WebGLRenderTarget;
  private postScene: THREE.Scene;
  private postCamera: THREE.OrthographicCamera;
  private postMat: THREE.ShaderMaterial;
  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private perfPreset: PerfPreset;
  private asteroidCount: number;
  private sporeCount: number;
  private emaFrameMs = 16.6;
  private dynResCooldown = 1.5;
  private rw = 640;
  private rh = 360;
  private renderScale = 0.72;
  private exposureSmooth = -1;
  private cloudFog = 0;
  private entryHeat = 0;
  private lightningIntensity = 0;
  private surfBodyId = '';
  private surfUp = new THREE.Vector3(0, 1, 0);
  private surfTangX = new THREE.Vector3(1, 0, 0);
  private surfTangZ = new THREE.Vector3(0, 0, 1);
  private _diskN = new THREE.Vector3();
  private _diskAxis = new THREE.Vector3();
  private _rdM4 = new THREE.Matrix4();
  private _rdM3 = new THREE.Matrix3();
  private _camRot3 = new THREE.Matrix3();
  private _basisM4 = new THREE.Matrix4();
  private _col = new THREE.Color();
  private _col2 = new THREE.Color();
  private _col3 = new THREE.Color();
  private _worldUp = new THREE.Vector3(0, 1, 0);

  private audio = new SpaceAudioEngine();
  private bodies: OrbitalBodyState[];
  private planetRigs: PlanetVisualRig[] = [];
  private blackHoleMat!: THREE.ShaderMaterial;
  private blackHoleQuad!: THREE.Mesh;
  private skyDomeMesh!: THREE.Mesh;
  private skyDomeMat!: THREE.ShaderMaterial;
  private localSurfaceMesh!: THREE.Mesh;
  private localSurfaceMat!: THREE.ShaderMaterial;
  private cloudMeshes: THREE.Mesh[] = [];
  private cloudMats: THREE.ShaderMaterial[] = [];
  private asteroidMesh!: THREE.InstancedMesh;
  private asteroidOffsets: Float32Array = new Float32Array(0);
  private sporePoints!: THREE.Points;
  private sporePositions!: Float32Array;
  private shipRig!: StarshipRig;
  private iaVisual!: IaFieldVisual;
  private combatPool!: CombatVisualPool;
  private enemyManager!: EnemyManager;
  private worldHubs!: WorldHubsSystem;
  private warpPortal!: HexWarpPortal;
  private spaceDetails!: SpaceDetails;
  private keyLight!: THREE.DirectionalLight;

  // Ship state (floating origin in meters)
  private shipPos = new THREE.Vector3();
  private shipVel = new THREE.Vector3();
  private shipQuat = new THREE.Quaternion();
  private camWorldPos = new THREE.Vector3();
  private camQuat = new THREE.Quaternion();
  private smoothedBank = 0;
  private smoothedYawRate = 0;
  private smoothedPitchRate = 0;

  // Combat, IA Field, Storm, Progression state
  private iaSystemEnabled = true;
  private vitals: ShipVitals = createShipVitals(0, 0);
  private iaField: IaFieldState = createIaFieldState(0);
  private arrakisStorm: ArrakisStormState = createArrakisStormState();
  private progression: ProgressionState = createInitialProgression();
  private cannonCooldown = 0;
  private muzzleFlash = 0;
  private fireSideToggle = 0;
  private hitstopTimer = 0;
  private cameraTrauma = 0;
  private damageFlash = 0;
  private graceTimer = 4.0;
  private barrierWarningCooldown = 0;
  private alertText: string | null = null;
  private alertKind: HudSnapshot['alertKind'] = 'info';
  private alertTimer = 0;

  // Flight modes, surface landing & autopilot
  private mode: GameMode = 'title';
  private cameraMode: 'chase' | 'cockpit' = 'chase';
  private orbitAssist = true;
  private cinemaMode = false;
  private simTime = 0;
  private warpFlash = 0;
  private portalGrace = 0;
  private portalBraking = false;
  private prevShipPos = new THREE.Vector3();
  private pendingWarpDest: string | null = null;
  private pendingWarpAtmo = false;
  private dockingTarget: DockableLocation | null = null;
  private dockingTimer = 0;
  private dockedLocation: DockableLocation | null = null;
  private surfaceLanded = false;
  private surfaceLandingActive = false;
  private landedBodyId: PlanetKind | null = null;
  private landedRelDir = new THREE.Vector3(0, 1, 0);
  private landedRadius = 0;
  private diveAutopilot: {
    active: boolean;
    bodyId: PlanetKind;
    mode: 'enter' | 'exit';
    timer: number;
  } = { active: false, bodyId: 'adrian', mode: 'enter', timer: 0 };

  // Input state
  private keys = new Set<string>();
  private pointerDragging = false;
  private pointerLastX = 0;
  private pointerLastY = 0;
  private pointerDeltaX = 0;
  private pointerDeltaY = 0;
  private touchInput: TouchControlState = {
    moveX: 0,
    moveY: 0,
    lookX: 0,
    lookY: 0,
    boost: false,
    fire: false,
  };
  private hudFireHeld = false;

  // Callbacks & DOM refs
  private hudRefs: HudDomRefs = {
    reticleEl: null,
    horizonEl: null,
    waypointEl: null,
    waypointLabelEl: null,
    speedBarEl: null,
    atmoGlowEl: null,
    targetBracketEl: null,
    targetLeadEl: null,
    iaTimerEl: null,
    stormStaticEl: null,
  };
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onModeChange: (mode: GameMode) => void;
  private onDockOpen: (dock: DockableLocation) => void;
  private hudThrottleAccum = 0;
  private thunderAccum = 0;

  // Reusable scratch vectors (ZERO allocations in render loop)
  private _fwd = new THREE.Vector3();
  private _right = new THREE.Vector3();
  private _up = new THREE.Vector3();
  private _tmpA = new THREE.Vector3();
  private _tmpB = new THREE.Vector3();
  private _tmpC = new THREE.Vector3();
  private _tmpD = new THREE.Vector3();
  private _localUp = new THREE.Vector3();
  private _grav = { x: 0, y: 0, z: 0 };
  private _leadPt = { x: 0, y: 0, z: 0 };
  private _qTmp = new THREE.Quaternion();
  private _matTmp = new THREE.Matrix4();
  private _scaleTmp = new THREE.Vector3();
  private _titleOrbitAngle = 0.62;
  private _frameVel = new THREE.Vector3();
  private _muzzleWorld = new THREE.Vector3();
  private _boltDir = new THREE.Vector3();
  private _axisX = new THREE.Vector3(1, 0, 0);
  private _axisY = new THREE.Vector3(0, 1, 0);
  private _axisZ = new THREE.Vector3(0, 0, 1);
  private _eulerTmp = new THREE.Euler();
  private _vecTmp1 = new THREE.Vector3();
  private _vecTmp2 = new THREE.Vector3();

  private rafId = 0;
  private lastTimestamp = 0;
  private disposed = false;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: () => void;
  private boundResize: () => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    onModeChange: (mode: GameMode) => void,
    onDockOpen: (dock: DockableLocation) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onModeChange = onModeChange;
    this.onDockOpen = onDockOpen;

    this.bodies = createOrbitalBodies();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.isSoftwareGl = detectSoftwareRenderer(this.renderer);
    this.isMobile = detectMobileDevice();
    this.perfPreset = this.isMobile || this.isSoftwareGl ? 'smooth' : 'balanced';
    this.asteroidCount = this.perfPreset === 'smooth' ? 160 : 300;
    this.sporeCount = this.perfPreset === 'smooth' ? 110 : 210;

    const dpr = this.getTargetDpr();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    container.appendChild(this.renderer.domElement);

    this.renderScale = this.perfPreset === 'smooth' ? 0.78 : this.perfPreset === 'balanced' ? 0.92 : 1.0;
    this.rw = Math.max(2, Math.floor(width * dpr * this.renderScale));
    this.rh = Math.max(2, Math.floor(height * dpr * this.renderScale));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.35, 3.8e6);

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // Bake seamless accretion disk & nebula noise texture once on GPU (verbatim Round 3)
    const noiseSize = this.perfPreset === 'smooth' ? 256 : 512;
    this.noiseTarget = new THREE.WebGLRenderTarget(noiseSize, noiseSize, {
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      generateMipmaps: true,
      depthBuffer: false,
    });
    {
      const bakeScene = new THREE.Scene();
      const bakeGeo = new THREE.PlaneGeometry(2, 2);
      const bakeMat = new THREE.ShaderMaterial({
        vertexShader: FULLSCREEN_VERT,
        fragmentShader: NOISE_BAKE_FRAG,
      });
      bakeScene.add(new THREE.Mesh(bakeGeo, bakeMat));
      this.renderer.setRenderTarget(this.noiseTarget);
      this.renderer.render(bakeScene, this.postCamera);
      this.renderer.setRenderTarget(null);
      bakeGeo.dispose();
      bakeMat.dispose();
    }

    // Zero offscreen MSAA on mobile/smooth for 2.5x+ Android tile-GPU bandwidth gain
    this.renderTarget = new THREE.WebGLRenderTarget(this.rw, this.rh, {
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      depthBuffer: true,
      samples: this.isSoftwareGl || this.isMobile ? 0 : 2,
    });
    this.renderTarget.texture.colorSpace = THREE.SRGBColorSpace;

    this.postMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: POST_BLOOM_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTex: { value: this.renderTarget.texture },
        uRes: { value: new THREE.Vector2(width, height) },
        uTime: { value: 0 },
        uBloom: { value: 0.72 },
        uWarpFlash: { value: 0 },
        uHeat: { value: 0 },
        uHeatCol: { value: new THREE.Color(1, 0.6, 0.3) },
        uVeil: { value: new THREE.Vector4(0.6, 0.7, 0.7, 0) },
        uStormStatic: { value: 0 },
        uDamageFlash: { value: 0 },
      },
    });
    const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMat);
    postQuad.frustumCulled = false;
    this.postScene.add(postQuad);

    this.buildLighting();
    this.buildBlackHoleBackground();
    this.buildPlanets();
    this.buildAtmosphereRigs();
    this.buildAsteroidBelt();
    this.buildSpores();
    this.buildShipAndGameplaySystems();

    // Initialize at Adrian orbit (open atmosphere + Gargantua Prime blazing in background!)
    this.spawnAtPlanet('adrian', false);

    // Optional URL testing/deep-link query params (?planet=novara|corvus|arrakis&atmo=1&dest=outlaw_hub&storm=1&ia=0&autostart=1)
    const params = new URLSearchParams(window.location.search);
    const qDest = params.get('dest');
    const qPlanet = params.get('planet') as PlanetKind | null;
    const qAtmo = params.get('atmo') === '1';
    const qStorm = params.get('storm') === '1';
    const qIaOff = params.get('ia') === '0';
    const qAutostart = params.get('autostart') === '1';

    if (qIaOff) {
      this.iaSystemEnabled = false;
    }
    if (qDest) {
      this.warpToDestination(qDest, qAtmo);
    } else if (qPlanet && PLANETS.some((p) => p.id === qPlanet)) {
      this.spawnAtPlanet(qPlanet, qAtmo);
    }
    if (qStorm) {
      this.arrakisStorm.cycleTime = 38;
    }

    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
    this.boundResize = this.handleResize.bind(this);

    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('resize', this.boundResize);

    if (qAutostart) {
      this.startGame();
    }

    this.lastTimestamp = performance.now();
    this.emitHudSnapshot();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private buildLighting(): void {
    const ambient = new THREE.AmbientLight(0x8aa4c2, 0.78);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xffe9c7, 0x1e2c44, 0.85);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffebd0, 2.35);
    this.keyLight.position.set(1, 0.4, 0.5);
    this.scene.add(this.keyLight);
  }

  private buildBlackHoleBackground(): void {
    this.blackHoleMat = new THREE.ShaderMaterial({
      vertexShader: BLACKHOLE_VERT,
      fragmentShader: BLACKHOLE_FRAG,
      depthWrite: false,
      uniforms: {
        uRes: { value: new THREE.Vector2(this.rw, this.rh) },
        uCamPos: { value: new THREE.Vector3(30, 2, 0) },
        uCamRot: { value: new THREE.Matrix3() },
        uDiskToWorld: { value: new THREE.Matrix3() },
        uFovTan: { value: Math.tan(THREE.MathUtils.degToRad(32)) },
        uGStatic: { value: 1 },
        uTime: { value: 0 },
        uStep: { value: this.isSoftwareGl ? 0.19 : 0.14 },
        uDoppler: { value: 0.35 },
        uExposure: { value: 1 },
        uPixAng: { value: 0.003 },
        uStars: { value: 0.92 },
        uDetail: { value: 0 },
        uAtmoDim: { value: 0 },
        uWarpFlash: { value: 0 },
        uMaxIter: { value: this.isSoftwareGl ? 32 : 58 },
        uNoise: { value: this.noiseTarget.texture },
      },
    });
    this.blackHoleQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blackHoleMat);
    this.blackHoleQuad.frustumCulled = false;
    this.blackHoleQuad.renderOrder = -100;
    this.scene.add(this.blackHoleQuad);
  }

  private buildPlanets(): void {
    const low = this.perfPreset === 'smooth';
    const sphereGeo = new THREE.SphereGeometry(1, low ? 32 : 44, low ? 24 : 32);
    const atmoGeo = new THREE.SphereGeometry(1.045, low ? 24 : 32, low ? 18 : 24);

    for (const body of this.bodies) {
      const group = new THREE.Group();
      const def = body.def;

      const surfaceMat = new THREE.ShaderMaterial({
        vertexShader: PLANET_VERT,
        fragmentShader: PLANET_FRAG,
        uniforms: {
          uLightDir: { value: new THREE.Vector3(1, 0, 0) },
          uColorA: { value: new THREE.Vector3(...def.colorPrimary) },
          uColorB: { value: new THREE.Vector3(...def.colorSecondary) },
          uColorAccent: { value: new THREE.Vector3(...def.colorAccent) },
          uAtmoRim: { value: new THREE.Vector3(...def.atmoRimColor) },
          uSkyHorizon: { value: new THREE.Vector3(...def.skyHorizon) },
          uTime: { value: 0 },
          uIntensity: { value: 1.35 },
          uHaze: { value: 0 },
          uFlat: { value: 0 },
          uAtmoBlend: { value: 0 },
          uKind: { value: def.shaderKind },
          uOctaves: { value: low ? 3 : 5 },
        },
      });
      const surfaceMesh = new THREE.Mesh(sphereGeo, surfaceMat);
      group.add(surfaceMesh);

      const atmoMat = new THREE.ShaderMaterial({
        vertexShader: ATMO_LIMB_VERT,
        fragmentShader: ATMO_LIMB_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        uniforms: {
          uLightDir: { value: new THREE.Vector3(1, 0, 0) },
          uRimColor: { value: new THREE.Vector3(...def.atmoRimColor) },
          uIntensity: { value: 1.25 },
          uFade: { value: 1.0 },
        },
      });
      const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
      group.add(atmoMesh);

      let ringMesh: THREE.Mesh | undefined;
      let ringMat: THREE.ShaderMaterial | undefined;
      if (def.hasRings && def.ringInner && def.ringOuter && def.ringColorA && def.ringColorB) {
        const ringGeo = new THREE.RingGeometry(def.ringInner, def.ringOuter, 96, 1);
        ringMat = new THREE.ShaderMaterial({
          vertexShader: RING_VERT,
          fragmentShader: RING_FRAG,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: {
            uLightDir: { value: new THREE.Vector3(1, 0, 0) },
            uPlanetCenter: { value: new THREE.Vector3() },
            uPlanetRadius: { value: def.radius },
            uInner: { value: def.ringInner },
            uOuter: { value: def.ringOuter },
            uColorA: { value: new THREE.Vector3(...def.ringColorA) },
            uColorB: { value: new THREE.Vector3(...def.ringColorB) },
            uIntensity: { value: 1.3 },
          },
        });
        ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2 + 0.22;
        ringMesh.rotation.y = def.axialTilt;
        group.add(ringMesh);
      }

      this.scene.add(group);
      this.planetRigs.push({
        body,
        group,
        surfaceMesh,
        surfaceMat,
        atmoMesh,
        atmoMat,
        ringMesh,
        ringMat,
      });
    }
  }

  private buildAtmosphereRigs(): void {
    const low = this.perfPreset === 'smooth';
    const skyGeo = new THREE.SphereGeometry(26000, low ? 22 : 30, low ? 14 : 18);
    this.skyDomeMat = new THREE.ShaderMaterial({
      vertexShader: SKY_DOME_VERT,
      fragmentShader: SKY_DOME_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      uniforms: {
        uUp: { value: new THREE.Vector3(0, 1, 0) },
        uLightDir: { value: new THREE.Vector3(1, 0.3, 0) },
        uZenith: { value: new THREE.Color(0x030c09) },
        uHorizon: { value: new THREE.Color(0x184532) },
        uAtmoFactor: { value: 0 },
        uTime: { value: 0 },
        uLightning: { value: 0 },
        uKind: { value: 0 },
        uSkyOctaves: { value: low ? 2 : 4 },
        uCloudFog: { value: 0 },
        uCloudCol: { value: new THREE.Color(0.6, 0.7, 0.7) },
        uDustStorm: { value: 0 },
      },
    });
    this.skyDomeMesh = new THREE.Mesh(skyGeo, this.skyDomeMat);
    this.skyDomeMesh.frustumCulled = false;
    this.skyDomeMesh.renderOrder = -20;
    this.scene.add(this.skyDomeMesh);

    const segs = low ? 64 : 92;
    const half = 14000;
    const terrainGeo = new THREE.PlaneGeometry(half * 2, half * 2, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);
    this.localSurfaceMat = new THREE.ShaderMaterial({
      vertexShader: LOCAL_SURFACE_VERT,
      fragmentShader: LOCAL_SURFACE_FRAG,
      transparent: true,
      depthWrite: true,
      uniforms: {
        uTime: { value: 0 },
        uSeed: { value: new THREE.Vector3(10, 410, 910) },
        uKind: { value: 0 },
        uTerrainOctaves: { value: low ? 4 : 6 },
        uPlanetRadius: { value: 36000 },
        uAmplitude: { value: 520 },
        uHalf: { value: half },
        uSegs: { value: segs },
        uUp: { value: new THREE.Vector3(0, 1, 0) },
        uTangX: { value: new THREE.Vector3(1, 0, 0) },
        uTangZ: { value: new THREE.Vector3(0, 0, 1) },
        uLightDirW: { value: new THREE.Vector3(1, 0.4, 0) },
        uFogColor: { value: new THREE.Color(0.14, 0.32, 0.28) },
        uSkyHorizon: { value: new THREE.Color(0.18, 0.45, 0.32) },
        uSkyZenith: { value: new THREE.Color(0.02, 0.08, 0.06) },
        uOpacity: { value: 0 },
        uLightning: { value: 0 },
        uFogDensity: { value: 0.00018 },
        uCloudFog: { value: 0 },
        uSunI: { value: 1.2 },
        uDustStorm: { value: 0 },
      },
    });
    this.localSurfaceMesh = new THREE.Mesh(terrainGeo, this.localSurfaceMat);
    this.localSurfaceMesh.frustumCulled = false;
    this.localSurfaceMesh.visible = false;
    this.scene.add(this.localSurfaceMesh);

    const cloudHalf = 15000;
    const cloudGeo = new THREE.PlaneGeometry(cloudHalf * 2, cloudHalf * 2, low ? 16 : 22, low ? 16 : 22);
    cloudGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < CLOUD_LAYER_COUNT; i++) {
      const cMat = new THREE.ShaderMaterial({
        vertexShader: CLOUD_LAYER_VERT,
        fragmentShader: CLOUD_LAYER_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uPlanetRadius: { value: 36000 },
          uLayerAlt: { value: 2200 },
          uHalf: { value: cloudHalf },
          uUp: { value: new THREE.Vector3(0, 1, 0) },
          uTangX: { value: new THREE.Vector3(1, 0, 0) },
          uTangZ: { value: new THREE.Vector3(0, 0, 1) },
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uCoverage: { value: 0.5 },
          uSpeed: { value: 12 },
          uLightning: { value: 0 },
          uCamAbove: { value: 1 },
          uSunI: { value: 1.2 },
          uGlow: { value: 0 },
          uLightDirW: { value: new THREE.Vector3(1, 0.4, 0) },
          uCloudLit: { value: new THREE.Color(0.85, 0.9, 0.92) },
          uCloudDark: { value: new THREE.Color(0.32, 0.36, 0.4) },
          uGlowCol: { value: new THREE.Color(0.35, 0.95, 0.45) },
          uWind: { value: new THREE.Vector3(0.62, 0.15, 0.77) },
          uScale: { value: i === 0 ? 1850 : 1200 },
          uCloudOctaves: { value: low ? 3 : 5 },
        },
      });
      const cMesh = new THREE.Mesh(cloudGeo, cMat);
      cMesh.frustumCulled = false;
      cMesh.visible = false;
      cMesh.renderOrder = 3;
      this.scene.add(cMesh);
      this.cloudMeshes.push(cMesh);
      this.cloudMats.push(cMat);
    }
  }

  private buildAsteroidBelt(): void {
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    const posAttr = rockGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const n = 0.78 + 0.34 * Math.abs(Math.sin(vx * 4.3 + vy * 3.1 + vz * 2.7));
      posAttr.setXYZ(i, vx * n, vy * n * 0.82, vz * n);
    }
    rockGeo.computeVertexNormals();

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x746d66,
      roughness: 0.88,
      metalness: 0.16,
    });

    this.asteroidMesh = new THREE.InstancedMesh(rockGeo, rockMat, this.asteroidCount);
    this.asteroidMesh.frustumCulled = false;

    this.asteroidOffsets = new Float32Array(this.asteroidCount * 7);
    const inner = ASTEROID_BELT_INNER_RS * RS;
    const outer = ASTEROID_BELT_OUTER_RS * RS;
    for (let i = 0; i < this.asteroidCount; i++) {
      const idx = i * 7;
      const angle = (i / this.asteroidCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
      const radius = inner + Math.random() * (outer - inner);
      const yOff = (Math.random() - 0.5) * 2.2e6;
      const scale = 28 + Math.random() * 145;
      this.asteroidOffsets[idx + 0] = Math.cos(angle) * radius;
      this.asteroidOffsets[idx + 1] = yOff;
      this.asteroidOffsets[idx + 2] = Math.sin(angle) * radius;
      this.asteroidOffsets[idx + 3] = scale;
      this.asteroidOffsets[idx + 4] = Math.random() * Math.PI * 2;
      this.asteroidOffsets[idx + 5] = Math.random() * Math.PI * 2;
      this.asteroidOffsets[idx + 6] = 0.08 + Math.random() * 0.35;
    }
    this.scene.add(this.asteroidMesh);
  }

  private buildSpores(): void {
    const geo = new THREE.BufferGeometry();
    this.sporePositions = new Float32Array(this.sporeCount * 3);
    for (let i = 0; i < this.sporeCount; i++) {
      this.sporePositions[i * 3 + 0] = (Math.random() - 0.5) * 260;
      this.sporePositions[i * 3 + 1] = (Math.random() - 0.5) * 160;
      this.sporePositions[i * 3 + 2] = (Math.random() - 0.5) * 260;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.sporePositions, 3));

    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(210, 255, 232, 1)');
      g.addColorStop(0.45, 'rgba(130, 255, 195, 0.55)');
      g.addColorStop(1, 'rgba(80, 255, 160, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
    }
    const sporeTex = new THREE.CanvasTexture(c);

    const mat = new THREE.PointsMaterial({
      color: 0xa4ffd8,
      size: 4.5,
      map: sporeTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sporePoints = new THREE.Points(geo, mat);
    this.sporePoints.frustumCulled = false;
    this.sporePoints.visible = false;
    this.scene.add(this.sporePoints);
  }

  private buildShipAndGameplaySystems(): void {
    this.shipRig = createGuardiansStarship(this.isSoftwareGl || this.isMobile);
    this.iaVisual = createIaFieldVisual(8.4, 0xf59e0b, 0xffe49e);
    this.shipRig.group.add(this.iaVisual.mesh);
    this.scene.add(this.shipRig.group);

    this.combatPool = createCombatVisualPool();
    this.scene.add(this.combatPool.group);

    this.enemyManager = createEnemyManager();
    this.scene.add(this.enemyManager.group);

    this.worldHubs = createWorldHubsSystem(this.bodies, this.perfPreset === 'smooth');
    this.scene.add(this.worldHubs.group);

    this.warpPortal = createHexWarpPortal();
    this.scene.add(this.warpPortal.group);

    this.spaceDetails = createSpaceDetails();
    this.scene.add(this.spaceDetails.group);
  }

  // ---------------- Public Control & Terminal API ----------------

  public setHudDomRefs(refs: HudDomRefs): void {
    this.hudRefs = refs;
  }

  public setTouchInput(next: Partial<TouchControlState>): void {
    Object.assign(this.touchInput, next);
  }

  public setFiring(active: boolean): void {
    this.hudFireHeld = active;
  }

  public startGame(): void {
    this.audio.unlock();
    this.mode = 'playing';
    this.graceTimer = 3.5;
    this.onModeChange('playing');
    this.emitHudSnapshot();
  }

  public pauseGame(): void {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.keys.clear();
    this.hudFireHeld = false;
    this.onModeChange('paused');
    this.emitHudSnapshot();
  }

  public resumeGame(): void {
    if (this.mode !== 'paused' && this.mode !== 'docked') return;
    this.audio.unlock();
    this.dockedLocation = null;
    this.mode = 'playing';
    this.graceTimer = Math.max(this.graceTimer, 1.5);
    this.onModeChange('playing');
    this.emitHudSnapshot();
  }

  public respawnAfterGameOver(): void {
    this.audio.unlock();
    this.vitals = createShipVitals(this.progression.upgrades.hull, this.progression.upgrades.dustFilter);
    this.iaField = createIaFieldState(this.progression.upgrades.iaTimer);
    this.combatPool.clearAll();
    this.damageFlash = 0;
    this.cameraTrauma = 0;
    this.graceTimer = 4.5;
    this.spawnAtPlanet('adrian', false);
    this.mode = 'playing';
    this.pushAlert('HULL RECONSTRUCTED AT ADRIAN ORBITAL RING', 'success', 4.0);
    pushCommsMessage(
      this.progression,
      'SHIP OS',
      'SHIP',
      'Emergency hull reconstruction complete. Returned to Adrian Orbital Trade Ring approach.',
      this.simTime,
    );
    this.onModeChange('playing');
    this.emitHudSnapshot();
  }

  public toggleIaSystemEnabled(): void {
    this.iaSystemEnabled = !this.iaSystemEnabled;
    if (!this.iaSystemEnabled) {
      if (this.iaField.phase === 'active') {
        this.iaField.phase = 'ready';
        this.iaField.timeRemaining = this.iaField.maxDuration;
      }
      this.arrakisStorm.engineDamaging = false;
      this.arrakisStorm.commsJam = 0;
      this.pushAlert('IA FIELD SYSTEM OFF · FREE LANDING & COMBAT TEST MODE', 'info', 3.0);
    } else {
      this.pushAlert('IA FIELD SYSTEM ENABLED [E]', 'success', 2.4);
    }
    this.emitHudSnapshot();
  }

  public setPerfPreset(preset: PerfPreset): void {
    this.perfPreset = preset;
    this.renderScale = preset === 'smooth' ? 0.78 : preset === 'balanced' ? 0.92 : 1.0;
    const low = preset === 'smooth';
    this.skyDomeMat.uniforms.uSkyOctaves.value = low ? 2 : preset === 'balanced' ? 3 : 4;
    this.localSurfaceMat.uniforms.uTerrainOctaves.value = low ? 4 : preset === 'balanced' ? 5 : 6;
    for (const cm of this.cloudMats) {
      cm.uniforms.uCloudOctaves.value = low ? 3 : preset === 'balanced' ? 4 : 5;
    }
    for (const rig of this.planetRigs) {
      rig.surfaceMat.uniforms.uOctaves.value = low ? 3 : preset === 'balanced' ? 4 : 5;
    }
    this.applyRenderScale();
    this.pushAlert(`GRAPHICS MODE: ${preset.toUpperCase()}`, 'info', 2.0);
    this.emitHudSnapshot();
  }

  private getTargetDpr(): number {
    if (this.isSoftwareGl) return 1;
    const raw = window.devicePixelRatio || 1;
    if (this.perfPreset === 'smooth') return 1;
    if (this.perfPreset === 'balanced') return Math.min(raw, 1.35);
    return Math.min(raw, 1.75);
  }

  private applyRenderScale(): void {
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    const dpr = this.getTargetDpr();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    const nextW = Math.max(2, Math.floor(width * dpr * this.renderScale));
    const nextH = Math.max(2, Math.floor(height * dpr * this.renderScale));
    if (nextW !== this.rw || nextH !== this.rh) {
      this.rw = nextW;
      this.rh = nextH;
      this.renderTarget.setSize(this.rw, this.rh);
      this.blackHoleMat.uniforms.uRes.value.set(this.rw, this.rh);
    }
    this.postMat.uniforms.uRes.value.set(width, height);
  }

  public toggleIaFieldAction(): void {
    if (this.mode !== 'playing') return;
    if (!this.iaSystemEnabled) {
      this.pushAlert('IA FIELD SYSTEM IS OFF · PRESS [I] OR PAUSE TO RE-ENABLE', 'info', 2.2);
      this.emitHudSnapshot();
      return;
    }
    this.audio.unlock();
    const res = toggleIaField(this.iaField);
    if (res.event === 'activated') {
      this.audio.playIaActivate();
      this.pushAlert('ISOGONAL AEGIS FIELD ONLINE · SIGNAL BLOCKED', 'warning', 2.4);
    } else if (res.event === 'deactivated') {
      this.audio.playIaCollapse();
      this.pushAlert('IA FIELD DISENGAGED · RECHARGING', 'info', 2.0);
    } else {
      this.pushAlert(
        `IA CAPACITOR COOLING (${this.iaField.cooldownRemaining.toFixed(1)}s)`,
        'warning',
        1.6,
      );
    }
    this.emitHudSnapshot();
  }

  public liftOffFromSurface(): void {
    if (!this.surfaceLanded && !this.surfaceLandingActive) return;
    const body = this.bodies.find((b) => b.def.id === this.landedBodyId) ?? findNearestBody(this.shipPos, this.bodies).body;
    this.surfaceLanded = false;
    this.surfaceLandingActive = false;
    this.landedBodyId = null;
    this._localUp
      .set(this.shipPos.x - body.pos.x, this.shipPos.y - body.pos.y, this.shipPos.z - body.pos.z)
      .normalize();
    this.shipPos.addScaledVector(this._localUp, 45);
    this.shipVel.set(body.vel.x, body.vel.y, body.vel.z).addScaledVector(this._localUp, 190);
    this.audio.playDockComplete();
    this.pushAlert(`LIFTOFF FROM ${body.def.name.toUpperCase()}`, 'info', 2.2);
    this.emitHudSnapshot();
  }

  public engageLandOrDock(): void {
    if (this.mode !== 'playing') return;
    this.audio.unlock();

    if (this.surfaceLanded) {
      this.liftOffFromSurface();
      return;
    }

    const found = this.worldHubs.findNearestDockable(this.shipPos);
    if (found) {
      this.diveAutopilot.active = false;
      this.surfaceLandingActive = false;
      this.dockingTarget = found.dock;
      this.dockingTimer = 0;
      this.pushAlert(
        `${found.dock.kind === 'surface_outpost' ? 'LANDING' : 'DOCKING'} AUTOPILOT · ${found.dock.name.toUpperCase()}`,
        'success',
        2.2,
      );
      this.emitHudSnapshot();
      return;
    }

    // Free surface touchdown anywhere on landable planets when flying low!
    const near = findNearestBody(this.shipPos, this.bodies);
    if (near.body.def.hasPlanetaryBarrier) {
      this.pushAlert(
        `${near.body.def.name.toUpperCase()} PROTECTED BY FULL-TIME IA BARRIER · DOCK AT ${near.body.def.orbitalRingName?.toUpperCase() ?? 'ORBITAL RING'}`,
        'warning',
        3.2,
      );
      this.emitHudSnapshot();
      return;
    }

    if (near.body.def.isLandable && near.altitude < 2400) {
      this.diveAutopilot.active = false;
      this.dockingTarget = null;
      this.surfaceLandingActive = true;
      this.landedBodyId = near.body.def.id;
      this.dockingTimer = 0;
      this.pushAlert(`DESCENDING FOR SURFACE TOUCHDOWN ON ${near.body.def.name.toUpperCase()}`, 'success', 2.4);
      this.emitHudSnapshot();
      return;
    }

    if (near.body.def.isLandable) {
      this.pushAlert(`DESCEND BELOW 2.4 KM ON ${near.body.def.name.toUpperCase()} TO LAND [L]`, 'info', 2.6);
    } else {
      this.pushAlert('NO LANDABLE TERRAIN OR DOCKING HUB IN RANGE', 'info', 2.2);
    }
    this.emitHudSnapshot();
  }

  public undockFromTerminal(): void {
    if (this.mode !== 'docked') return;
    // Give clean outward drift away from pad/ring so player doesn't immediately clip
    if (this.dockedLocation) {
      this._fwd.set(0, 0, -1).applyQuaternion(this.shipQuat);
      this.shipPos.addScaledVector(this._fwd, 45);
      this.shipVel.copy(this.dockedLocation.worldVel).addScaledVector(this._fwd, 85);
    }
    this.dockedLocation = null;
    this.dockingTarget = null;
    this.mode = 'playing';
    this.graceTimer = 2.5;
    this.onModeChange('playing');
    this.emitHudSnapshot();
  }

  public buyUpgrade(trackId: UpgradeTrackId): boolean {
    const res = purchaseUpgrade(this.progression, trackId);
    if (!res.ok) return false;
    syncIaFieldUpgrades(this.iaField, this.progression.upgrades.iaTimer);
    const nextMaxHull = getMaxHull(this.progression.upgrades.hull);
    const nextMaxEngine = getMaxEngine(this.progression.upgrades.dustFilter);
    if (nextMaxHull > this.vitals.maxHull) {
      this.vitals.hull += nextMaxHull - this.vitals.maxHull;
      this.vitals.maxHull = nextMaxHull;
    }
    if (nextMaxEngine > this.vitals.maxEngine) {
      this.vitals.engine += nextMaxEngine - this.vitals.maxEngine;
      this.vitals.maxEngine = nextMaxEngine;
    }
    this.audio.playDockComplete();
    this.emitHudSnapshot();
    return true;
  }

  public repairShip(): boolean {
    const cost = computeRepairCost(
      this.vitals.hull,
      this.vitals.maxHull,
      this.vitals.engine,
      this.vitals.maxEngine,
    );
    if (cost <= 0 || this.progression.credits < cost) return false;
    this.progression.credits -= cost;
    this.vitals.hull = this.vitals.maxHull;
    this.vitals.engine = this.vitals.maxEngine;
    this.vitals.destroyed = false;
    this.audio.playDockComplete();
    this.emitHudSnapshot();
    return true;
  }

  public acceptContractAction(contractId: string): void {
    if (acceptContract(this.progression, contractId)) {
      this.audio.playDockComplete();
      this.emitHudSnapshot();
    }
  }

  public claimContractAction(contractId: string): void {
    const reward = claimContractReward(this.progression, contractId);
    if (reward > 0) {
      this.audio.playDockComplete();
      pushCommsMessage(
        this.progression,
        'DISPATCH',
        'RESEARCH',
        `Contract payout confirmed: +${reward} CR transferred via hull-seal ledger.`,
        this.simTime,
      );
      this.emitHudSnapshot();
    }
  }

  public toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
    this.emitHudSnapshot();
  }

  public toggleOrbitAssist(): void {
    this.orbitAssist = !this.orbitAssist;
    this.emitHudSnapshot();
  }

  public toggleCinemaMode(): void {
    this.cinemaMode = !this.cinemaMode;
    this.emitHudSnapshot();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHudSnapshot();
  }

  public triggerAtmosphereToggle(): void {
    const near = findNearestBody(this.shipPos, this.bodies);
    const atmo = computeAtmosphereState(near.altitude, near.body.def);

    if (near.body.def.hasPlanetaryBarrier && atmo.atmoFactor <= 0.35) {
      // Populated core world: deflect atmosphere descent and steer pilot toward Orbital Trade Ring
      const ring = this.worldHubs.dockables.find(
        (d) => d.kind === 'orbital_ring' && d.planetId === near.body.def.id,
      );
      this.audio.playBarrierBounce();
      this.pushAlert(
        `${near.body.def.name.toUpperCase()} IA BARRIER ACTIVE — DOCK AT ${ring?.name.toUpperCase() ?? 'ORBITAL RING'}`,
        'warning',
        3.6,
      );
      if (ring) {
        this._tmpA.copy(ring.worldPos).sub(this.shipPos);
        if (this._tmpA.length() > 120) {
          this._tmpA.normalize();
          this.shipVel.set(ring.worldVel.x, ring.worldVel.y, ring.worldVel.z).addScaledVector(this._tmpA, 480);
          this._matTmp.lookAt(this.shipPos, ring.worldPos, new THREE.Vector3(0, 1, 0));
          this.shipQuat.setFromRotationMatrix(this._matTmp);
        }
      }
      this.emitHudSnapshot();
      return;
    }

    if (atmo.atmoFactor > 0.35) {
      this.diveAutopilot = { active: true, bodyId: near.body.def.id, mode: 'exit', timer: 0 };
    } else {
      this.diveAutopilot = { active: true, bodyId: near.body.def.id, mode: 'enter', timer: 0 };
    }
    this.emitHudSnapshot();
  }

  public openWarpPortal(destId: string, intoAtmosphere = false): void {
    const dest = WARP_DESTINATIONS.find((d) => d.id === destId);
    if (!dest) return;

    // Never allow jumping directly inside a Planetary IA Barrier
    const safeIntoAtmo = dest.hasPlanetaryBarrier ? false : intoAtmosphere;

    this.audio.unlock();
    this.audio.playPortalOpen();
    this.diveAutopilot.active = false;
    this.dockingTarget = null;
    this.pendingWarpDest = destId;
    this.pendingWarpAtmo = safeIntoAtmo;
    this.portalGrace = 0.55;
    this.portalBraking = true;

    this._fwd.set(0, 0, -1).applyQuaternion(this.shipQuat);
    const portalWorldPos = this.shipPos.clone().addScaledVector(this._fwd, 520);
    this.warpPortal.openAt(portalWorldPos, this.shipPos, destId, dest.accentHex);

    if (this.mode === 'paused' || this.mode === 'docked') {
      this.dockedLocation = null;
      this.mode = 'playing';
      this.onModeChange('playing');
    }
    this.emitHudSnapshot();
  }

  public engagePortalAutopilot(): void {
    if (!this.warpPortal.isOpen) return;
    this.warpPortal.engaged = true;
    this.portalBraking = false;
    this.diveAutopilot.active = false;
    this.dockingTarget = null;
    this.audio.unlock();
    this.emitHudSnapshot();
  }

  public closeWarpPortal(): void {
    this.warpPortal.close();
    this.pendingWarpDest = null;
    this.portalBraking = false;
    this.emitHudSnapshot();
  }

  private pushAlert(
    text: string,
    kind: HudSnapshot['alertKind'] = 'info',
    duration = 3.0,
  ): void {
    this.alertText = text;
    this.alertKind = kind;
    this.alertTimer = duration;
  }

  public spawnAtPlanet(planetId: PlanetKind, intoAtmosphere: boolean): void {
    const body = this.bodies.find((b) => b.def.id === planetId) ?? this.bodies[0];
    this.surfaceLanded = false;
    this.surfaceLandingActive = false;
    this.landedBodyId = null;

    const safeAtmo = body.def.hasPlanetaryBarrier ? false : intoAtmosphere;
    const altMult = safeAtmo
      ? 1 + Math.max(body.def.flightFloorRatio * 1.85, body.def.atmosphereRatio * 0.14)
      : body.def.hasPlanetaryBarrier
        ? 2.28 // full-globe framing of Novara / Corvus Prime + glowing hexagonal IA Barrier halo + Trade Ring!
        : 1.82;
    const arrival = computePlanetArrivalPosition(body, altMult);

    this.shipPos.set(arrival.x, arrival.y, arrival.z);
    this.shipVel.set(body.vel.x, body.vel.y, body.vel.z);

    if (safeAtmo) {
      this._localUp.set(arrival.x - body.pos.x, arrival.y - body.pos.y, arrival.z - body.pos.z).normalize();
      const tangent = new THREE.Vector3().crossVectors(this._axisY, this._localUp).normalize();
      if (tangent.lengthSq() < 0.01) tangent.set(1, 0, 0);
      // Offset 650m back from the outpost along -tangent so the frontier outpost beacon & detailed terrain sit ahead!
      this.shipPos.addScaledVector(tangent, -650);
      this.shipVel.addScaledVector(tangent, 165);
      const lookDir = tangent.clone().addScaledVector(this._localUp, -0.18).normalize();
      this._matTmp.lookAt(this.shipPos, this._vecTmp1.copy(this.shipPos).add(lookDir), this._localUp);
      this.shipQuat.setFromRotationMatrix(this._matTmp);
    } else {
      const lookTarget = this._vecTmp1.set(body.pos.x, body.pos.y, body.pos.z);
      this._matTmp.lookAt(this.shipPos, lookTarget, this._axisY);
      this.shipQuat.setFromRotationMatrix(this._matTmp);
    }

    this._fwd.set(0, 0, -1).applyQuaternion(this.shipQuat);
    this._up.set(0, 1, 0).applyQuaternion(this.shipQuat);
    this.camQuat.copy(this.shipQuat);
    this.camWorldPos
      .copy(this.shipPos)
      .addScaledVector(this._fwd, -28)
      .addScaledVector(this._up, 6.2);

    this.prevShipPos.copy(this.shipPos);
    this.combatPool.clearAll();
    this.graceTimer = 3.0;
    this._frameVel.set(body.vel.x, body.vel.y, body.vel.z);
    this.enemyManager.repopulateSector(this.shipPos, this._frameVel, body, safeAtmo, planetId);
  }

  private warpToDestination(destId: string, intoAtmosphere: boolean): void {
    const dest = WARP_DESTINATIONS.find((d) => d.id === destId);
    if (!dest) return;

    this.warpPortal.close();
    this.pendingWarpDest = null;
    this.warpFlash = 1.0;
    this.audio.playWarpJump();
    this.combatPool.clearAll();
    this.graceTimer = 3.0;

    if (dest.type === 'planet' && dest.planetId) {
      this.spawnAtPlanet(dest.planetId, intoAtmosphere);
      if (dest.planetId === 'arrakis') {
        pushCommsMessage(
          this.progression,
          'RIG 04 RELAY',
          'ATC',
          'Arrakis approach confirmed. Watch for Kagomite sandstorms & native IA Mantas over the dunes.',
          this.simTime,
        );
      }
    } else if (dest.type === 'outlaw_hub') {
      const hub = this.worldHubs.outlawHub;
      // Arrive cleanly 880m in front of Kestrel Hollow's glowing hollowed maw (inside dockRadius!)
      this.shipPos.set(hub.worldPos.x, hub.worldPos.y + 45, hub.worldPos.z - 880);
      this.shipVel.set(0, 0, 35);
      this._matTmp.lookAt(this.shipPos, hub.worldPos, new THREE.Vector3(0, 1, 0));
      this.shipQuat.setFromRotationMatrix(this._matTmp);
      const near = findNearestBody(this.shipPos, this.bodies);
      this._frameVel.set(0, 0, 0);
      this.enemyManager.repopulateSector(this.shipPos, this._frameVel, near.body, false, 'outlaw_hub');
      pushCommsMessage(
        this.progression,
        'KESTREL HOLLOW',
        'KESTREL',
        'Freelancer transponder logged. Press [L] inside the beacon zone to dock at the scrap bay.',
        this.simTime,
      );
    } else if (dest.type === 'belt') {
      const midR = (ASTEROID_BELT_INNER_RS + ASTEROID_BELT_OUTER_RS) * 0.5 * RS;
      this.shipPos.set(midR * Math.cos(0.72), 1800, midR * Math.sin(0.72));
      this.shipVel.set(-Math.sin(0.72) * 320, 0, Math.cos(0.72) * 320);
      this._matTmp.lookAt(this.shipPos, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0));
      this.shipQuat.setFromRotationMatrix(this._matTmp);
      const near = findNearestBody(this.shipPos, this.bodies);
      this._frameVel.set(0, 0, 0);
      this.enemyManager.repopulateSector(this.shipPos, this._frameVel, near.body, false, 'belt');
    } else if (dest.type === 'station') {
      this.spaceDetails.update(this.simTime, this.camWorldPos, this.bodies);
      const st = this.spaceDetails.station;
      const offset = new THREE.Vector3(1450, 320, 1050);
      this.shipPos.copy(st.pos).add(offset);
      this.shipVel.copy(st.vel);
      this._matTmp.lookAt(this.shipPos, st.pos, new THREE.Vector3(0, 1, 0));
      this.shipQuat.setFromRotationMatrix(this._matTmp);
      const near = findNearestBody(this.shipPos, this.bodies);
      this.enemyManager.repopulateSector(this.shipPos, st.vel, near.body, false, 'station');
    } else if (dest.type === 'blackhole') {
      const r = 7.8 * RS;
      this.shipPos.set(r * 0.88, 1.35 * RS, r * 0.48);
      this.shipVel.set(-140, 0, 260);
      this._matTmp.lookAt(this.shipPos, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0));
      this.shipQuat.setFromRotationMatrix(this._matTmp);
      const near = findNearestBody(this.shipPos, this.bodies);
      this._frameVel.set(0, 0, 0);
      this.enemyManager.repopulateSector(this.shipPos, this._frameVel, near.body, false, 'blackhole');
    }

    this._fwd.set(0, 0, -1).applyQuaternion(this.shipQuat);
    this._up.set(0, 1, 0).applyQuaternion(this.shipQuat);
    this.camQuat.copy(this.shipQuat);
    this.camWorldPos
      .copy(this.shipPos)
      .addScaledVector(this._fwd, -30)
      .addScaledVector(this._up, 6.8);
    this.prevShipPos.copy(this.shipPos);
  }

  // ---------------- Input Handlers ----------------

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) &&
      this.mode === 'playing'
    ) {
      e.preventDefault();
    }

    if (this.mode === 'playing') {
      if (code === 'KeyE' && !e.repeat) this.toggleIaFieldAction();
      if (code === 'KeyI' && !e.repeat) this.toggleIaSystemEnabled();
      if (code === 'KeyL' && !e.repeat) this.engageLandOrDock();
      if (code === 'KeyV' && !e.repeat) this.toggleCameraMode();
      if (code === 'KeyO' && !e.repeat) this.toggleOrbitAssist();
      if (code === 'KeyH' && !e.repeat) this.toggleCinemaMode();
      if (code === 'KeyM' && !e.repeat) this.toggleMute();
      if (code === 'KeyF' && !e.repeat) this.triggerAtmosphereToggle();
      if (code === 'KeyP' && !e.repeat) this.pauseGame();
    }

    this.keys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.mode !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;
    this.audio.unlock();
    this.pointerDragging = true;
    this.pointerLastX = e.clientX;
    this.pointerLastY = e.clientY;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.pointerDragging || this.mode !== 'playing') return;
    this.pointerDeltaX += e.clientX - this.pointerLastX;
    this.pointerDeltaY += e.clientY - this.pointerLastY;
    this.pointerLastX = e.clientX;
    this.pointerLastY = e.clientY;
  }

  private handlePointerUp(): void {
    this.pointerDragging = false;
  }

  private handleResize(): void {
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.applyRenderScale();
  }

  // ---------------- Main Loop ----------------

  private tick = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.tick);

    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = clamp(rawDt, 0.001, 0.05);

    // Smooth adaptive dynamic resolution scaler for Android / mid-range GPUs
    if (!this.isSoftwareGl && rawDt > 0.001 && rawDt < 0.25) {
      this.emaFrameMs += (rawDt * 1000 - this.emaFrameMs) * 0.08;
      this.dynResCooldown -= dt;
      if (this.dynResCooldown <= 0) {
        const minScale = this.perfPreset === 'smooth' ? 0.48 : 0.68;
        const maxScale = this.perfPreset === 'smooth' ? 0.74 : this.perfPreset === 'balanced' ? 0.92 : 1.0;
        let nextScale = this.renderScale;
        if (this.emaFrameMs > 23.5) {
          nextScale = Math.max(minScale, this.renderScale - 0.08);
        } else if (this.emaFrameMs < 15.0) {
          nextScale = Math.min(maxScale, this.renderScale + 0.06);
        }
        if (Math.abs(nextScale - this.renderScale) >= 0.055) {
          this.renderScale = nextScale;
          this.applyRenderScale();
          this.dynResCooldown = 1.4;
        }
      }
    }

    if (this.mode === 'paused' || this.mode === 'docked' || this.mode === 'gameover') {
      this.renderFrame(0.0001);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.renderFrame(dt * 0.15);
      return;
    }

    this.simTime += dt;
    this.warpFlash = Math.max(0, this.warpFlash - dt * 1.65);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 10.5);
    this.vitals.hitFlash = Math.max(0, this.vitals.hitFlash - dt * 4.5);
    this.graceTimer = Math.max(0, this.graceTimer - dt);
    this.barrierWarningCooldown = Math.max(0, this.barrierWarningCooldown - dt);
    if (this.alertTimer > 0) {
      this.alertTimer -= dt;
      if (this.alertTimer <= 0) this.alertText = null;
    }

    advanceOrbitalBodies(this.bodies, dt);

    if (this.mode === 'title') {
      this.stepTitleCamera(dt);
    } else {
      this.stepGameplay(dt);
    }

    this.renderFrame(dt);

    this.hudThrottleAccum += dt;
    if (this.hudThrottleAccum >= 0.12) {
      this.hudThrottleAccum = 0;
      this.emitHudSnapshot();
    }
  };

  private stepTitleCamera(dt: number): void {
    this._titleOrbitAngle += dt * 0.055;
    const adrian = this.bodies[0];
    const r = adrian.def.radius * 2.55;
    const dirToHole = new THREE.Vector3(-adrian.pos.x, 0, -adrian.pos.z).normalize();
    const side = new THREE.Vector3(-dirToHole.z, 0, dirToHole.x);

    // Hero composition: Milano cruising outside Adrian's emerald barrier with Gargantua Prime blazing upper-right
    const angle = this._titleOrbitAngle;
    this.shipPos
      .set(adrian.pos.x, adrian.pos.y, adrian.pos.z)
      .addScaledVector(dirToHole, -Math.cos(angle) * r * 0.58 - r * 0.62)
      .addScaledVector(side, Math.sin(angle) * r * 0.72);
    this.shipPos.y += adrian.def.radius * 0.42;

    const lookAtTarget = new THREE.Vector3(adrian.pos.x, adrian.pos.y, adrian.pos.z)
      .addScaledVector(dirToHole, adrian.def.radius * 2.1);

    this._matTmp.lookAt(this.shipPos, lookAtTarget, new THREE.Vector3(0, 1, 0));
    this.shipQuat.setFromRotationMatrix(this._matTmp);
    this.camQuat.copy(this.shipQuat);

    this._fwd.set(0, 0, -1).applyQuaternion(this.shipQuat);
    this._up.set(0, 1, 0).applyQuaternion(this.shipQuat);
    this.camWorldPos
      .copy(this.shipPos)
      .addScaledVector(this._fwd, -28)
      .addScaledVector(this._up, 6.5);
    this.shipRig.updateVisuals(this.simTime, 0.55, false, Math.sin(this.simTime * 0.6) * 0.14, 0, 0);
  }

  private stepGameplay(dt: number): void {
    const nearBefore = findNearestBody(this.shipPos, this.bodies);
    const atmoBefore = computeAtmosphereState(nearBefore.altitude, nearBefore.body.def);

    // 1. Step IA Field countdown & cooldown (only when IA System is enabled)
    let playerIaActive = false;
    if (this.iaSystemEnabled) {
      const iaStep = stepIaField(this.iaField, dt);
      if (iaStep.collapsed) {
        this.audio.playIaCollapse();
        this.pushAlert('IA FIELD COLLAPSED · ENTERING COOLDOWN', 'danger', 2.8);
      } else if (iaStep.recharged) {
        this.pushAlert('ISOGONAL AEGIS CAPACITOR READY [E]', 'success', 2.0);
      }
      playerIaActive = this.iaField.phase === 'active';
    }

    // 2. Step Arrakis dynamic Kagomite Dust Storm (engine drain & jamming bypassed if IA System toggled OFF)
    const inArrakisAtmo = nearBefore.body.def.hasDustStorm && atmoBefore.atmoFactor > 0.22;
    const stormStep = stepArrakisStorm(
      this.arrakisStorm,
      dt,
      inArrakisAtmo,
      atmoBefore.atmoFactor,
      playerIaActive || !this.iaSystemEnabled,
      this.progression.upgrades.dustFilter,
      this.vitals,
    );
    if (!this.iaSystemEnabled) {
      this.arrakisStorm.commsJam = 0;
      this.arrakisStorm.engineDamaging = false;
    }
    if (stormStep.stormStarted && this.iaSystemEnabled) {
      this.pushAlert('KAGOMITE DUST STORM · ACTIVATE [E] IA FIELD TO PROTECT ENGINES', 'danger', 3.6);
    }
    if (this.vitals.destroyed) {
      this.triggerGameOver();
      return;
    }

    // 2b. Handle free surface landing glide & parked-on-ground state
    if (this.surfaceLanded && this.landedBodyId) {
      const body = this.bodies.find((b) => b.def.id === this.landedBodyId) ?? nearBefore.body;
      this.prevShipPos.copy(this.shipPos);
      this.shipPos.set(
        body.pos.x + this.landedRelDir.x * this.landedRadius,
        body.pos.y + this.landedRelDir.y * this.landedRadius,
        body.pos.z + this.landedRelDir.z * this.landedRadius,
      );
      this.shipVel.set(body.vel.x, body.vel.y, body.vel.z);

      // Carry camera rigidly with planet orbital motion so ship stays perfectly framed on ground!
      this.camWorldPos.add(this.shipPos).sub(this.prevShipPos);
      this._fwd.set(0, 0, -1).applyQuaternion(this.shipQuat);
      this._up.set(0, 1, 0).applyQuaternion(this.shipQuat);
      this._tmpC
        .copy(this.shipPos)
        .addScaledVector(this._fwd, -26)
        .addScaledVector(this._up, 7.2);
      this.camWorldPos.lerp(this._tmpC, 1 - Math.exp(-8 * dt));
      this.camQuat.slerp(this.shipQuat, 1 - Math.exp(-8 * dt));

      // Press W / thrust stick / boost to lift off smoothly!
      const wantsLiftOff =
        this.keys.has('KeyW') ||
        this.keys.has('ShiftLeft') ||
        this.keys.has('ShiftRight') ||
        this.touchInput.moveY < -0.35 ||
        this.touchInput.boost;
      if (wantsLiftOff) {
        this.liftOffFromSurface();
      }
      this.shipRig.updateVisuals(this.simTime, 0.08, false, 0, this.vitals.hitFlash, 0);
      this.iaVisual.update(this.simTime, this.iaField, false);
      return;
    }

    if (this.surfaceLandingActive && this.landedBodyId) {
      const body = this.bodies.find((b) => b.def.id === this.landedBodyId) ?? nearBefore.body;
      this.dockingTimer += dt;
      this.prevShipPos.copy(this.shipPos);
      this._localUp
        .set(this.shipPos.x - body.pos.x, this.shipPos.y - body.pos.y, this.shipPos.z - body.pos.z)
        .normalize();
      const touchR = body.def.radius + body.def.terrainAmplitude * 0.56 + 14;
      this._tmpA.set(
        body.pos.x + this._localUp.x * touchR,
        body.pos.y + this._localUp.y * touchR,
        body.pos.z + this._localUp.z * touchR,
      );
      this.shipPos.lerp(this._tmpA, 1 - Math.exp(-5.0 * dt));
      this.shipVel.set(body.vel.x, body.vel.y, body.vel.z);

      // Level the ship cleanly parallel to the local horizon!
      this._fwd.set(0, 0, -1).applyQuaternion(this.shipQuat);
      this._vecTmp1.copy(this._fwd).addScaledVector(this._localUp, -this._fwd.dot(this._localUp));
      if (this._vecTmp1.lengthSq() < 0.01) {
        this._vecTmp1.crossVectors(this._axisY, this._localUp);
      }
      this._vecTmp1.normalize();
      this._vecTmp2.copy(this.shipPos).add(this._vecTmp1);
      this._matTmp.lookAt(this.shipPos, this._vecTmp2, this._localUp);
      this._qTmp.setFromRotationMatrix(this._matTmp);
      this.shipQuat.slerp(this._qTmp, 1 - Math.exp(-7.0 * dt));

      this.camWorldPos.add(this.shipPos).sub(this.prevShipPos);
      this._fwd.set(0, 0, -1).applyQuaternion(this.shipQuat);
      this._up.set(0, 1, 0).applyQuaternion(this.shipQuat);
      this._tmpC
        .copy(this.shipPos)
        .addScaledVector(this._fwd, -26)
        .addScaledVector(this._up, 7.2);
      this.camWorldPos.lerp(this._tmpC, 1 - Math.exp(-9 * dt));
      this.camQuat.slerp(this.shipQuat, 1 - Math.exp(-9 * dt));

      if (this.shipPos.distanceTo(this._tmpA) < 30 || this.dockingTimer > 0.65) {
        this.surfaceLandingActive = false;
        this.surfaceLanded = true;
        this.landedRelDir.copy(this._localUp);
        this.landedRadius = touchR;
        this.shipPos.copy(this._tmpA);
        this.audio.playDockComplete();
        this.pushAlert(`TOUCHDOWN ON ${body.def.name.toUpperCase()} · PRESS [W] OR [L] TO LIFT OFF`, 'success', 4.0);
        this.emitHudSnapshot();
      }
      this.shipRig.updateVisuals(this.simTime, 0.25, false, 0, this.vitals.hitFlash, 0);
      this.iaVisual.update(this.simTime, this.iaField, false);
      return;
    }

    // 3. Handle docking autopilot glide if active (crisp ~0.35s glide so docking feels responsive at all FPS)
    if (this.dockingTarget) {
      this.dockingTimer += dt;
      const targetPos = this.dockingTarget.worldPos;
      const offsetY = this.dockingTarget.kind === 'surface_outpost' ? 42 : 0;
      this._tmpA.set(targetPos.x, targetPos.y + offsetY, targetPos.z);
      this.shipPos.lerp(this._tmpA, 1 - Math.exp(-5.8 * dt));
      this.shipVel.copy(this.dockingTarget.worldVel);

      if (this.shipPos.distanceTo(this._tmpA) < 260 || this.dockingTimer > 0.35) {
        const docked = this.dockingTarget;
        this.dockingTarget = null;
        this.dockedLocation = docked;
        this.mode = 'docked';
        this.keys.clear();
        this.hudFireHeld = false;
        this.audio.playDockComplete();
        const progRes = recordDockProgress(this.progression, docked.id);
        if (progRes.completedContract) {
          this.pushAlert(
            `CONTRACT READY TO CLAIM: ${progRes.completedContract.title.toUpperCase()}`,
            'success',
            4.0,
          );
        }
        this.onModeChange('docked');
        this.onDockOpen(docked);
        this.emitHudSnapshot();
        return;
      }
    }

    // 4. Read steering & thrust controls (note: Q/C roll so [E] cleanly triggers IA Field!)
    let yawInput = 0;
    let pitchInput = 0;
    let rollInput = 0;
    let thrustInput = 0;
    let strafeInput = 0;

    if (this.keys.has('ArrowLeft')) yawInput += 1;
    if (this.keys.has('ArrowRight')) yawInput -= 1;
    if (this.keys.has('ArrowUp')) pitchInput += 1;
    if (this.keys.has('ArrowDown')) pitchInput -= 1;
    if (this.keys.has('KeyQ')) rollInput += 1;
    if (this.keys.has('KeyC')) rollInput -= 1;

    if (this.keys.has('KeyW')) thrustInput += 1;
    if (this.keys.has('KeyS')) thrustInput -= 1;
    if (this.keys.has('KeyD')) strafeInput += 1;
    if (this.keys.has('KeyA')) strafeInput -= 1;

    yawInput -= this.pointerDeltaX * 0.0085;
    pitchInput -= this.pointerDeltaY * 0.0085;
    this.pointerDeltaX = 0;
    this.pointerDeltaY = 0;

    thrustInput += -this.touchInput.moveY;
    strafeInput += this.touchInput.moveX;
    yawInput += -this.touchInput.lookX * 1.15;
    pitchInput += -this.touchInput.lookY * 1.15;

    const boosting =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchInput.boost;
    const firing = this.keys.has('Space') || this.touchInput.fire || this.hudFireHeld;

    const hasManualInput =
      Math.abs(thrustInput) > 0.05 ||
      Math.abs(strafeInput) > 0.05 ||
      Math.abs(yawInput) > 0.05 ||
      Math.abs(pitchInput) > 0.05;
    if (hasManualInput && this.diveAutopilot.active) {
      this.diveAutopilot.active = false;
    }

    this.smoothedYawRate += (yawInput - this.smoothedYawRate) * (1 - Math.exp(-10 * dt));
    this.smoothedPitchRate += (pitchInput - this.smoothedPitchRate) * (1 - Math.exp(-10 * dt));

    const turnRate = 1.65;
    if (!this.dockingTarget) {
      this._qTmp.setFromAxisAngle(this._axisY, this.smoothedYawRate * turnRate * dt);
      this.shipQuat.multiply(this._qTmp);
      this._qTmp.setFromAxisAngle(this._axisX, this.smoothedPitchRate * turnRate * dt);
      this.shipQuat.multiply(this._qTmp);
      this._qTmp.setFromAxisAngle(this._axisZ, rollInput * 2.1 * dt);
      this.shipQuat.multiply(this._qTmp);
      this.shipQuat.normalize();
    }

    // Atmosphere dive / climb autopilot
    if (this.diveAutopilot.active) {
      const targetBody =
        this.bodies.find((b) => b.def.id === this.diveAutopilot.bodyId) ?? nearBefore.body;
      this.diveAutopilot.timer += dt;
      this._tmpA.set(
        this.shipPos.x - targetBody.pos.x,
        this.shipPos.y - targetBody.pos.y,
        this.shipPos.z - targetBody.pos.z,
      );
      const dist = this._tmpA.length() || 1;
      this._tmpA.divideScalar(dist);
      if (this.diveAutopilot.mode === 'enter') this._tmpA.negate();
      this._vecTmp1.copy(this.shipPos).addScaledVector(this._tmpA, 1000);
      this._matTmp.lookAt(this.shipPos, this._vecTmp1, this._axisY);
      this._qTmp.setFromRotationMatrix(this._matTmp);
      this.shipQuat.slerp(this._qTmp, 1 - Math.exp(-3.6 * dt));
      thrustInput = 1.0;

      const altRatio = (dist - targetBody.def.radius) / targetBody.def.radius;
      if (this.diveAutopilot.mode === 'enter' && altRatio < targetBody.def.atmosphereRatio * 0.30) {
        this.diveAutopilot.active = false;
      } else if (this.diveAutopilot.mode === 'exit' && altRatio > targetBody.def.atmosphereRatio * 1.4) {
        this.diveAutopilot.active = false;
      } else if (this.diveAutopilot.timer > 14) {
        this.diveAutopilot.active = false;
      }
    }

    // Portal braking-first & autopilot engagement (verbatim Round 3 fix)
    if (this.warpPortal.isOpen && this.portalBraking && !this.warpPortal.engaged) {
      if (hasManualInput) {
        this.portalBraking = false;
      } else {
        const frameVx = nearBefore.altitude < nearBefore.body.def.radius * 4.5 ? nearBefore.body.vel.x : 0;
        const frameVy = nearBefore.altitude < nearBefore.body.def.radius * 4.5 ? nearBefore.body.vel.y : 0;
        const frameVz = nearBefore.altitude < nearBefore.body.def.radius * 4.5 ? nearBefore.body.vel.z : 0;
        const brake = 1 - Math.exp(-5.5 * dt);
        this.shipVel.x += (frameVx - this.shipVel.x) * brake;
        this.shipVel.y += (frameVy - this.shipVel.y) * brake;
        this.shipVel.z += (frameVz - this.shipVel.z) * brake;
      }
    }
    if (this.warpPortal.isOpen && this.warpPortal.engaged) {
      this._tmpA.copy(this.warpPortal.worldPos).sub(this.shipPos);
      const dist = this._tmpA.length();
      if (dist > 1) {
        this._matTmp.lookAt(this.shipPos, this.warpPortal.worldPos, this._axisY);
        this._qTmp.setFromRotationMatrix(this._matTmp);
        this.shipQuat.slerp(this._qTmp, 1 - Math.exp(-8 * dt));
        const approachSpeed = Math.min(720, Math.max(280, dist * 1.8));
        this.shipVel.copy(this._tmpA.normalize().multiplyScalar(approachSpeed));
      }
    }

    this._fwd.set(0, 0, -1).applyQuaternion(this.shipQuat);
    this._right.set(1, 0, 0).applyQuaternion(this.shipQuat);
    this._up.set(0, 1, 0).applyQuaternion(this.shipQuat);

    // Engine damage scales down max thrust cleanly (gives Engine Integrity real gameplay impact!)
    const engineRatio = this.vitals.engine / Math.max(this.vitals.maxEngine, 1);
    const engineScale = 0.45 + 0.55 * engineRatio;
    const inAtmo = atmoBefore.atmoFactor > 0.12;
    const baseAccel = (inAtmo ? 420 : 620) * engineScale;
    const boostMult = boosting ? (inAtmo ? 2.4 : 4.2) : 1.0;

    if (!this.dockingTarget) {
      this.shipVel.addScaledVector(this._fwd, thrustInput * baseAccel * boostMult * dt);
      this.shipVel.addScaledVector(this._right, strafeInput * baseAccel * 0.55 * dt);

      const grav = computeGravityAcceleration(this.shipPos, this.bodies, this._grav);
      if (this.orbitAssist && nearBefore.altitude < nearBefore.body.def.radius * 4.5) {
        const pullScale = inAtmo ? 0.14 : 0.28;
        this.shipVel.x += grav.x * pullScale * dt;
        this.shipVel.y += grav.y * pullScale * dt;
        this.shipVel.z += grav.z * pullScale * dt;

        const targetVx = nearBefore.body.vel.x;
        const targetVy = nearBefore.body.vel.y;
        const targetVz = nearBefore.body.vel.z;
        const damp = inAtmo ? 1.55 : 0.72;
        const k = 1 - Math.exp(-damp * dt);
        if (Math.abs(thrustInput) < 0.05 && Math.abs(strafeInput) < 0.05) {
          this.shipVel.x += (targetVx - this.shipVel.x) * k * 0.85;
          this.shipVel.y += (targetVy - this.shipVel.y) * k * 0.85;
          this.shipVel.z += (targetVz - this.shipVel.z) * k * 0.85;
        } else {
          const relX = this.shipVel.x - targetVx;
          const relY = this.shipVel.y - targetVy;
          const relZ = this.shipVel.z - targetVz;
          const relSpeed = Math.sqrt(relX * relX + relY * relY + relZ * relZ);
          const maxRel = (inAtmo ? (boosting ? 1180 : 520) : boosting ? 6800 : 1750) * engineScale;
          if (relSpeed > maxRel) {
            const s = maxRel / relSpeed;
            this.shipVel.x = targetVx + relX * s;
            this.shipVel.y = targetVy + relY * s;
            this.shipVel.z = targetVz + relZ * s;
          }
        }
      } else {
        this.shipVel.x += grav.x * 0.55 * dt;
        this.shipVel.y += grav.y * 0.55 * dt;
        this.shipVel.z += grav.z * 0.55 * dt;
        const spd = this.shipVel.length();
        const maxSpd = (boosting ? 12000 : 3200) * engineScale;
        if (spd > maxSpd) this.shipVel.multiplyScalar(maxSpd / spd);
      }

      this.prevShipPos.copy(this.shipPos);
      this.shipPos.addScaledVector(this.shipVel, dt);
    }

    // 5. Enforce Planetary IA Barrier (populated worlds) and aerodynamic flight floor (relaxed over landing pads)
    const nearAfter = findNearestBody(this.shipPos, this.bodies);
    const barrierCheck = enforcePlanetaryBarrier(this.shipPos, this.shipVel, nearAfter.body);
    if (barrierCheck.deflected) {
      this.worldHubs.triggerBarrierImpact(nearAfter.body.def.id, barrierCheck.normal);
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.45);
      this.diveAutopilot.active = false;
      if (this.barrierWarningCooldown <= 0) {
        this.barrierWarningCooldown = 2.0;
        this.audio.playBarrierBounce();
        this.pushAlert(
          `${nearAfter.body.def.name.toUpperCase()} IA BARRIER DEFLECTION · DOCK AT ORBITAL TRADE RING`,
          'warning',
          3.4,
        );
      }
    }

    const padRelaxed =
      nearAfter.body.def.isLandable &&
      (this.worldHubs.isOverLandingPad(this.shipPos, nearAfter.body.def.id) || nearAfter.altitude < 1400);
    enforceFlightFloor(this.shipPos, this.shipVel, nearAfter.body, padRelaxed);

    // 6. Keep ship outside black hole event horizon
    const distHole = this.shipPos.length();
    if (distHole < RS * 1.48) {
      this.shipPos.multiplyScalar((RS * 1.48) / distHole);
      this._vecTmp1.copy(this.shipPos).normalize();
      this.shipVel.addScaledVector(this._vecTmp1, 850);
    }

    // 7. Pulse Cannons Firing (with lead-target aim assist!)
    this.cannonCooldown = Math.max(0, this.cannonCooldown - dt);
    if (firing && this.cannonCooldown <= 0 && !this.dockingTarget) {
      this.cannonCooldown = getCannonCooldown(this.progression.upgrades.cannons);
      const dmg = getCannonDamage(this.progression.upgrades.cannons);
      this.muzzleFlash = 1.0;

      const offset = this.shipRig.muzzleOffsets[this.fireSideToggle % 2];
      this.fireSideToggle++;
      this._muzzleWorld.copy(offset).applyQuaternion(this.shipQuat).add(this.shipPos);

      this._boltDir.copy(this._fwd);
      const locked = this.enemyManager.lockedTarget;
      if (locked && locked.active && !locked.dying) {
        const lead = computeLeadTarget(
          this.shipPos,
          this.shipVel,
          locked.pos,
          locked.vel,
          1750,
          this._leadPt,
        );
        this._tmpB.set(lead.x, lead.y, lead.z).sub(this._muzzleWorld).normalize();
        // Gentle aim-assist cone (up to ~18 degrees) so mobile & desktop gunplay feels crisp
        if (this._tmpB.dot(this._fwd) > 0.94) {
          this._boltDir.copy(this._tmpB);
        }
      }

      this.combatPool.spawnBolt(true, this._muzzleWorld, this._boltDir, this.shipVel, 1750, dmg, 1.55);
      this.audio.playLaserFire((Math.random() - 0.5) * 2);
    }

    // 8. Check swept Hexagonal Jump Portal traversal
    if (this.warpPortal.isOpen && this.pendingWarpDest) {
      this.portalGrace = Math.max(0, this.portalGrace - dt);
      const traverseR = this.warpPortal.radius * 1.45;
      const hitPoint = checkPortalTraversal(this.shipPos, this.warpPortal.worldPos, traverseR);
      const hitSwept = this.segmentHitsSphere(
        this.prevShipPos,
        this.shipPos,
        this.warpPortal.worldPos,
        traverseR,
      );
      if (
        (this.portalGrace <= 0 || this.warpPortal.engaged) &&
        this.warpPortal.openProgress > 0.4 &&
        (hitPoint || hitSwept)
      ) {
        this.warpToDestination(this.pendingWarpDest, this.pendingWarpAtmo);
        return;
      }
    }

    // 9. Update Enemies, Native Arrakis IA Creatures & Projectile Collisions
    const nearNow = findNearestBody(this.shipPos, this.bodies);
    const atmoNow = computeAtmosphereState(nearNow.altitude, nearNow.body.def);
    if (nearNow.altitude < nearNow.body.def.radius * 4.5) {
      this._frameVel.set(nearNow.body.vel.x, nearNow.body.vel.y, nearNow.body.vel.z);
    } else {
      this._frameVel.set(0, 0, 0);
    }

    this.enemyManager.update(
      dt,
      this.simTime,
      this.shipPos,
      this.shipVel,
      this._fwd,
      this.camWorldPos,
      this._frameVel,
      nearNow.body,
      atmoNow.atmoFactor,
      playerIaActive,
      this.progression.upgrades.iaTimer,
      this.graceTimer > 0,
      this.iaSystemEnabled,
      {
        onEnemyFire: (origin, dir, baseVel, speed, damage) => {
          this.combatPool.spawnBolt(false, origin, dir, baseVel, speed, damage, 1.85);
        },
        onShieldBreached: (actor: SpaceActor) => {
          this.progression.breaches += 1;
          this.hitstopTimer = 0.045;
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);
          this.audio.playShieldBreach();
          this.combatPool.spawnBurst(actor.pos, 26, 0xfbbf24, 180, 3.8);
          this.pushAlert(`${actor.label.toUpperCase()} IA FIELD BREACHED — OPEN FIRE!`, 'success', 2.6);
        },
        onActorKilled: (actor: SpaceActor) => {
          this.audio.playExplosion(actor.archetype !== 'scavenger');
          this.combatPool.spawnBurst(actor.pos, 32, 0xff8a3d, 220, 4.4);
          this.hitstopTimer = 0.04;
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.38);
          const prog = recordKillProgress(this.progression, {
            hasIaField: actor.hasIaField,
            archetype: actor.archetype,
            sectorTag: actor.sectorHint,
            bounty: actor.bounty,
          });
          this.pushAlert(
            `${actor.label.toUpperCase()} DESTROYED · +${actor.bounty} CR`,
            'success',
            2.4,
          );
          if (prog.completedContract) {
            pushCommsMessage(
              this.progression,
              prog.completedContract.client.toUpperCase(),
              'RESEARCH',
              `Contract "${prog.completedContract.title}" complete! Dock at any hub to claim +${prog.completedContract.reward} CR.`,
              this.simTime,
            );
          }
        },
      },
    );

    this.resolveProjectileCollisions(playerIaActive);

    // 10. Orbit-relative Chase / Cockpit camera positioning (carries camera by ship delta first so ship NEVER drifts ahead at 65 km/s orbital speed!)
    const relSpeedNow = this._tmpB
      .set(
        this.shipVel.x - this._frameVel.x,
        this.shipVel.y - this._frameVel.y,
        this.shipVel.z - this._frameVel.z,
      )
      .length();
    const speedNorm = clamp(relSpeedNow / 1800, 0, 1);

    const camParams = computeCinemaCameraParams(
      atmoNow.altitudeRatio,
      atmoNow.atmoFactor,
      speedNorm,
      this.cameraMode === 'cockpit',
    );

    const targetBank = clamp(-this.smoothedYawRate * 0.42 - strafeInput * 0.24, -0.58, 0.58);
    this.smoothedBank += (targetBank - this.smoothedBank) * (1 - Math.exp(-7 * dt));

    this.camera.fov += (camParams.fovDegrees - this.camera.fov) * (1 - Math.exp(-5 * dt));
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'cockpit') {
      this._tmpC.copy(this.shipPos).addScaledVector(this._up, 0.85).addScaledVector(this._fwd, 1.9);
      this.camWorldPos.copy(this._tmpC);
      this.camQuat.copy(this.shipQuat);
    } else {
      // Carry camera rigidly with ship displacement so orbital speed never causes chase-cam lag!
      this.camWorldPos.add(this.shipPos).sub(this.prevShipPos);
      this._tmpC
        .copy(this.shipPos)
        .addScaledVector(this._fwd, -camParams.chaseDistance)
        .addScaledVector(this._up, camParams.chaseElevation);
      this.camWorldPos.lerp(this._tmpC, 1 - Math.exp(-10.5 * dt));
      this.camQuat.slerp(this.shipQuat, 1 - Math.exp(-9.0 * dt));
    }

    if (this.cameraTrauma > 0.01) {
      const shake = this.cameraTrauma * this.cameraTrauma * 2.2;
      this.camWorldPos.x += Math.sin(this.simTime * 57) * shake;
      this.camWorldPos.y += Math.cos(this.simTime * 63) * shake;
    }

    this.shipRig.updateVisuals(
      this.simTime,
      Math.max(0, thrustInput),
      boosting,
      this.smoothedBank,
      this.vitals.hitFlash,
      this.muzzleFlash,
    );
    this.iaVisual.mesh.visible = this.iaSystemEnabled && this.iaField.phase === 'active';
    if (this.iaVisual.mesh.visible) {
      this.iaVisual.update(this.simTime, this.iaField, this.enemyManager.isNeutralizingAny);
    }

    this.audio.updateContinuous(
      Math.max(0, thrustInput),
      boosting,
      atmoNow.atmoFactor,
      nearNow.body.def.id === 'miller',
      speedNorm,
      playerIaActive,
      this.arrakisStorm.intensity,
    );

    if (nearNow.body.def.hasUpperStorm && atmoNow.upperCloudFactor > 0.35) {
      this.thunderAccum += dt;
      if (this.thunderAccum > 5.5) {
        this.thunderAccum = Math.random() * 2.5;
        this.lightningIntensity = 1.0;
        this.audio.playThunder();
      }
    }
    this.lightningIntensity = Math.max(0, this.lightningIntensity - dt * 2.8);
  }

  private resolveProjectileCollisions(playerIaActive: boolean): void {
    // Player bolts vs enemies
    const pBolts = this.combatPool.playerBolts;
    const actors = this.enemyManager.actors;
    for (let i = 0; i < pBolts.length; i++) {
      const b = pBolts[i];
      if (!b.active) continue;
      for (let j = 0; j < actors.length; j++) {
        const a = actors[j];
        if (!a.active || a.dying || !a.hostile) continue;
        const hitR = a.radius + 9;
        if (b.pos.distanceToSquared(a.pos) <= hitR * hitR) {
          b.active = false;
          const res = this.enemyManager.hitActor(a, b.damage, this.iaSystemEnabled);
          if (res.blockedByIa) {
            this.audio.playShieldDeflect();
            this.combatPool.spawnBurst(b.pos, 8, 0xfbbf24, 95, 2.2);
            if (!playerIaActive && !this.alertText) {
              this.pushAlert('ENEMY IA FIELD BLOCKED SHOT — PRESS [E] & CLOSE IN!', 'warning', 2.4);
            }
          } else {
            this.combatPool.spawnBurst(b.pos, 10, 0x38bdf8, 120, 2.4);
          }
          break;
        }
      }
    }

    // Enemy bolts vs player ship
    const eBolts = this.combatPool.enemyBolts;
    const playerHitR = playerIaActive ? 14 : 11;
    for (let i = 0; i < eBolts.length; i++) {
      const b = eBolts[i];
      if (!b.active) continue;
      if (b.pos.distanceToSquared(this.shipPos) <= playerHitR * playerHitR) {
        b.active = false;
        const dmgRes = applyShipDamage(this.vitals, b.damage, playerIaActive, 'hull');
        if (playerIaActive) {
          this.iaField.impactFlash = 1.0;
          this.audio.playShieldDeflect();
          this.combatPool.spawnBurst(b.pos, 10, 0xf59e0b, 95, 2.1);
        } else {
          this.damageFlash = Math.min(1, this.damageFlash + 0.72);
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.42);
          this.audio.playPlayerHit();
          this.combatPool.spawnBurst(b.pos, 12, 0xff5a36, 110, 2.4);
        }
        if (dmgRes.destroyedNow) {
          this.triggerGameOver();
          return;
        }
      }
    }
  }

  private triggerGameOver(): void {
    this.mode = 'gameover';
    this.keys.clear();
    this.hudFireHeld = false;
    this.dockingTarget = null;
    this.diveAutopilot.active = false;
    this.audio.playExplosion(true);
    this.combatPool.spawnBurst(this.shipPos, 40, 0xff6b35, 240, 5.0);
    this.onModeChange('gameover');
    this.emitHudSnapshot();
  }

  private segmentHitsSphere(
    a: THREE.Vector3,
    b: THREE.Vector3,
    center: THREE.Vector3,
    radius: number,
  ): boolean {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const ab2 = abx * abx + aby * aby + abz * abz;
    let t = 0;
    if (ab2 > 1e-6) {
      t = ((center.x - a.x) * abx + (center.y - a.y) * aby + (center.z - a.z) * abz) / ab2;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }
    const dx = a.x + abx * t - center.x;
    const dy = a.y + aby * t - center.y;
    const dz = a.z + abz * t - center.z;
    return dx * dx + dy * dy + dz * dz <= radius * radius;
  }

  private renderFrame(dt: number): void {
    this.camera.position.set(0, 0, 0);
    this.camera.quaternion.copy(this.camQuat);
    this.camera.updateMatrixWorld();

    this._fwd.set(0, 0, -1).applyQuaternion(this.camQuat);
    this._right.set(1, 0, 0).applyQuaternion(this.camQuat);
    this._up.set(0, 1, 0).applyQuaternion(this.camQuat);

    const near = findNearestBody(this.shipPos, this.bodies);
    const atmo = computeAtmosphereState(near.altitude, near.body.def);

    // 1. Update Round 3 Schwarzschild Relativistic Black Hole Skybox (skip raymarching completely when opaque sky dome covers sky!)
    const skipBlackHole = atmo.atmoFactor > 0.90 && this.warpFlash < 0.02;
    this.blackHoleQuad.visible = !skipBlackHole;
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const tanM = this.camera.aspect >= 1 ? tanV : tanV * this.camera.aspect;
    const rc = Math.max(this.camWorldPos.length() / RS, 1.05);
    if (!skipBlackHole) {
      const bhu = this.blackHoleMat.uniforms;
      bhu.uFovTan.value = tanM;
      bhu.uPixAng.value = (2 * tanM) / Math.min(this.rw, this.rh);
      {
        const cp = this.camWorldPos;
        const rr = Math.hypot(cp.x, cp.y, cp.z) || 1;
        const horiz = Math.hypot(cp.x, cp.z);
        const tilt = DISK_TILT * clamp((horiz / rr - 0.05) / 0.25, 0, 1);
        if (horiz > 1e-3 && tilt > 1e-4) {
          this._diskN.set(
            (cp.x / horiz) * Math.sin(tilt),
            Math.cos(tilt),
            (cp.z / horiz) * Math.sin(tilt),
          );
          this._diskAxis.crossVectors(this._diskN, this._worldUp).normalize();
          this._rdM4.makeRotationAxis(this._diskAxis, tilt);
        } else {
          this._rdM4.identity();
        }
        this._rdM3.setFromMatrix4(this._rdM4);
        bhu.uCamPos.value.copy(this.camWorldPos).divideScalar(RS).applyMatrix3(this._rdM3);
        this._camRot3.setFromMatrix4(this.camera.matrixWorld);
        bhu.uCamRot.value.multiplyMatrices(this._rdM3, this._camRot3);
        bhu.uDiskToWorld.value.copy(this._rdM3).transpose();
      }
      bhu.uTime.value = this.simTime;
      const gF = 1 / Math.sqrt(Math.max(1 - 1 / rc, 1e-4));
      bhu.uGStatic.value = gF;
      const farBoost = 1 + 1.7 * clamp((rc - 10) / 30, 0, 1);
      const targetExpo = clamp(
        Math.pow(gF, -2.1) *
          Math.min(1, Math.pow(rc / 10, 1.55)) *
          (0.62 + 0.38 * clamp((rc - 5) / 5, 0, 1)) *
          farBoost,
        0.04,
        2.2,
      );
      this.exposureSmooth =
        this.exposureSmooth < 0
          ? targetExpo
          : this.exposureSmooth + (targetExpo - this.exposureSmooth) * (1 - Math.exp(-3 * dt));
      bhu.uExposure.value = this.exposureSmooth;
      bhu.uDetail.value = 1 - clamp((rc - 6) / 8, 0, 1);
      bhu.uAtmoDim.value = atmo.atmoFactor;
      bhu.uWarpFlash.value = this.warpFlash;
      const nearBH = 1 - clamp((rc - 4) / 10, 0, 1);
      const smoothMode = this.perfPreset === 'smooth' || this.renderScale < 0.72;
      const baseIter = smoothMode ? 28 : this.perfPreset === 'balanced' ? 42 : 56;
      const atmoBudget = atmo.atmoFactor > 0.45 ? 0.65 : 1.0;
      bhu.uMaxIter.value = Math.max(18, Math.round(baseIter * (1 + 0.28 * nearBH) * atmoBudget));
      bhu.uStep.value = (smoothMode ? 0.19 : 0.14) * (1 - 0.18 * nearBH);
    }

    this._tmpA.set(-this.camWorldPos.x, -this.camWorldPos.y, -this.camWorldPos.z).normalize();
    this.keyLight.position.copy(this._tmpA).multiplyScalar(100);

    // 2. Update Planets
    for (const rig of this.planetRigs) {
      const b = rig.body;
      this._tmpB.set(
        b.pos.x - this.camWorldPos.x,
        b.pos.y - this.camWorldPos.y,
        b.pos.z - this.camWorldPos.z,
      );
      const dist = this._tmpB.length();
      let scaleFactor = 1.0;
      if (dist > COMPRESSION_START) {
        const compressedDist =
          COMPRESSION_START * (1 + 0.25 * Math.log(dist / COMPRESSION_START));
        scaleFactor = compressedDist / dist;
      }

      rig.group.position.copy(this._tmpB).multiplyScalar(scaleFactor);
      const visualRadius = b.def.radius * scaleFactor;
      rig.surfaceMesh.scale.setScalar(visualRadius);
      rig.atmoMesh.scale.setScalar(visualRadius);
      rig.surfaceMesh.rotation.y = this.simTime * b.def.rotationSpeed;

      const lightDir = this._tmpC.set(-b.pos.x, -b.pos.y, -b.pos.z).normalize();
      const rHoleP = Math.max(Math.hypot(b.pos.x, b.pos.y, b.pos.z) / RS, 6);
      const sunIp = Math.min(2.2, Math.pow(24 / rHoleP, 0.36));

      rig.surfaceMat.uniforms.uTime.value = this.simTime;
      rig.surfaceMat.uniforms.uLightDir.value.copy(lightDir);
      rig.surfaceMat.uniforms.uIntensity.value = sunIp * 1.15;
      rig.surfaceMat.uniforms.uAtmoBlend.value =
        b.def.id === near.body.def.id ? atmo.atmoFactor * 0.75 : 0;
      rig.atmoMat.uniforms.uLightDir.value.copy(lightDir);
      rig.atmoMat.uniforms.uIntensity.value = sunIp * 1.15;
      rig.atmoMat.uniforms.uFade.value =
        b.def.id === near.body.def.id ? 1 - atmo.atmoFactor * 0.9 : 1;

      if (rig.ringMesh && rig.ringMat) {
        rig.ringMesh.scale.setScalar(visualRadius);
        rig.ringMat.uniforms.uLightDir.value.copy(lightDir);
        rig.ringMat.uniforms.uPlanetCenter.value.copy(rig.group.position);
        rig.ringMat.uniforms.uPlanetRadius.value = visualRadius;
        rig.ringMat.uniforms.uIntensity.value = sunIp * 1.15;
      }

      const hideWholeSphere = b.def.id === near.body.def.id && atmo.surfaceDetailFactor > 0.72;
      rig.surfaceMesh.visible = !hideWholeSphere;
      rig.atmoMesh.visible = !(b.def.id === near.body.def.id && atmo.atmoFactor > 0.45);
    }

    // 3. Update Atmosphere Dome, Fixed Planet-Frame Terrain/Ocean & Cloud Decks (verbatim Round 3)
    const def = near.body.def;
    const atmoActive = atmo.atmoFactor > 0.005 || atmo.surfaceDetailFactor > 0.01;
    if (!atmoActive) {
      this.skyDomeMesh.visible = false;
      this.localSurfaceMesh.visible = false;
      for (const m of this.cloudMeshes) m.visible = false;
      this.cloudFog = 0;
      this.entryHeat = 0;
      this.surfBodyId = '';
      this.postMat.uniforms.uHeat.value = 0;
      this.postMat.uniforms.uVeil.value.w = 0;
    } else {
      const up = this.surfUp
        .set(
          this.camWorldPos.x - near.body.pos.x,
          this.camWorldPos.y - near.body.pos.y,
          this.camWorldPos.z - near.body.pos.z,
        )
        .normalize();
      if (this.surfBodyId !== def.id || this.surfTangX.lengthSq() < 0.5) {
        const ref = Math.abs(up.y) < 0.92 ? this._worldUp : this._tmpD.set(1, 0, 0);
        this.surfTangX.crossVectors(ref, up).normalize();
        this.surfBodyId = def.id;
      }
      this.surfTangX.addScaledVector(up, -this.surfTangX.dot(up));
      if (this.surfTangX.lengthSq() < 1e-6) {
        this.surfTangX.set(1, 0, 0).addScaledVector(up, -up.x);
      }
      this.surfTangX.normalize();
      const tangX = this.surfTangX;
      const tangZ = this.surfTangZ.crossVectors(tangX, up).normalize();
      const camAlt =
        Math.hypot(
          this.camWorldPos.x - near.body.pos.x,
          this.camWorldPos.y - near.body.pos.y,
          this.camWorldPos.z - near.body.pos.z,
        ) - def.radius;

      const lightning = def.hasUpperStorm ? this.lightningIntensity : 0;
      const rHole = Math.max(
        Math.hypot(near.body.pos.x, near.body.pos.y, near.body.pos.z) / RS,
        6,
      );
      const sunI = Math.min(2.2, Math.pow(24 / rHole, 0.36));

      let clear = 1;
      const layers = def.cloudLayers;
      for (let i = 0; i < layers.length; i++) {
        const L = layers[i];
        const alt = L.altRatio * def.radius;
        const z = (camAlt - alt) / L.thickness;
        clear *= 1 - Math.exp(-z * z) * L.coverage * 0.95;
      }
      this.cloudFog = 1 - clear;
      const fogCol = this._col.setRGB(...def.fogColor);
      const cloudLit = this._col2.setRGB(
        Math.min(1, fogCol.r * 2.6 + 0.05),
        Math.min(1, fogCol.g * 2.6 + 0.05),
        Math.min(1, fogCol.b * 2.6 + 0.05),
      );

      const relSpeed = Math.hypot(
        this.shipVel.x - near.body.vel.x,
        this.shipVel.y - near.body.vel.y,
        this.shipVel.z - near.body.vel.z,
      );
      const top = def.atmosphereRatio;
      const aR = atmo.altitudeRatio;
      const band =
        clamp((top * 1.35 - aR) / (top * 0.35), 0, 1) *
        clamp((aR - top * 0.3) / (top * 0.3), 0, 1);
      this.entryHeat += (band * clamp(relSpeed / 1500, 0, 1) - this.entryHeat) * 0.08;
      const pu = this.postMat.uniforms;
      pu.uHeat.value = this.entryHeat;
      pu.uHeatCol.value.set(def.accentHex).lerp(this._col3.setRGB(1, 0.7, 0.35), 0.45);
      pu.uVeil.value.set(
        1 - Math.exp(-cloudLit.r * 0.8),
        1 - Math.exp(-cloudLit.g * 0.8),
        1 - Math.exp(-cloudLit.b * 0.8),
        this.cloudFog * 0.8,
      );

      if (atmo.atmoFactor > 0.005) {
        this.skyDomeMesh.visible = true;
        this.skyDomeMesh.position.set(0, 0, 0);
        const su = this.skyDomeMat.uniforms;
        su.uUp.value.copy(up);
        su.uLightDir.value.copy(this._tmpA);
        su.uZenith.value.setRGB(...def.skyZenith);
        su.uHorizon.value.setRGB(...def.skyHorizon);
        su.uAtmoFactor.value = atmo.atmoFactor;
        su.uTime.value = this.simTime;
        su.uLightning.value = lightning;
        su.uKind.value = def.shaderKind;
        su.uCloudFog.value = this.cloudFog;
        su.uCloudCol.value.copy(cloudLit);
        su.uDustStorm.value = def.hasDustStorm ? this.arrakisStorm.intensity : 0;
      } else {
        this.skyDomeMesh.visible = false;
      }

      const deckOpacity = clamp((atmo.atmoFactor + atmo.surfaceDetailFactor) * 1.6, 0, 1);
      const maxDecks = this.perfPreset === 'smooth' ? 1 : this.cloudMeshes.length;
      for (let i = 0; i < this.cloudMeshes.length; i++) {
        const mesh = this.cloudMeshes[i];
        const L = layers[i];
        if (!L || deckOpacity < 0.02 || i >= maxDecks) {
          mesh.visible = false;
          continue;
        }
        mesh.visible = true;
        const alt = L.altRatio * def.radius;
        mesh.position.copy(up).multiplyScalar(-camAlt);
        this._basisM4.makeBasis(tangX, up, tangZ);
        mesh.quaternion.setFromRotationMatrix(this._basisM4);
        const cu = this.cloudMats[i].uniforms;
        cu.uTime.value = this.simTime;
        cu.uPlanetRadius.value = def.radius;
        cu.uLayerAlt.value = alt;
        cu.uUp.value.copy(up);
        cu.uTangX.value.copy(tangX);
        cu.uTangZ.value.copy(tangZ);
        cu.uOpacity.value = deckOpacity * (def.hasUpperStorm ? 0.97 : 0.88);
        cu.uCoverage.value = L.coverage;
        cu.uSpeed.value = L.speed;
        cu.uLightning.value = lightning;
        cu.uCamAbove.value = camAlt > alt ? 1 : 0;
        cu.uSunI.value = sunI;
        cu.uGlow.value = def.hasUpperStorm ? 0.55 : 0;
        cu.uLightDirW.value.copy(this._tmpA);
        cu.uCloudLit.value.copy(cloudLit);
        cu.uCloudDark.value.setRGB(fogCol.r * 0.9, fogCol.g * 0.9, fogCol.b * 0.9);
      }

      if (atmo.surfaceDetailFactor > 0.01) {
        this.localSurfaceMesh.visible = true;
        this.localSurfaceMesh.position.copy(up).multiplyScalar(-camAlt);
        this._basisM4.makeBasis(tangX, up, tangZ);
        this.localSurfaceMesh.quaternion.setFromRotationMatrix(this._basisM4);

        let h = 0;
        for (let i = 0; i < def.id.length; i++) h = (h * 31 + def.id.charCodeAt(i)) % 9973;
        const lu = this.localSurfaceMat.uniforms;
        lu.uTime.value = this.simTime;
        lu.uPlanetRadius.value = def.radius;
        lu.uAmplitude.value = def.terrainAmplitude;
        lu.uUp.value.copy(up);
        lu.uTangX.value.copy(tangX);
        lu.uTangZ.value.copy(tangZ);
        lu.uSeed.value.set(h * 3.1, h * 1.7 + 400, h * 2.3 + 900);
        lu.uKind.value = def.shaderKind;
        lu.uLightDirW.value.copy(this._tmpA);
        lu.uFogColor.value.setRGB(...def.fogColor);
        lu.uSkyHorizon.value.setRGB(...def.skyHorizon);
        lu.uSkyZenith.value.setRGB(...def.skyZenith);
        lu.uOpacity.value = atmo.surfaceDetailFactor;
        lu.uLightning.value = lightning;
        lu.uFogDensity.value = def.fogDensity;
        lu.uCloudFog.value = this.cloudFog;
        lu.uSunI.value = sunI;
        lu.uDustStorm.value = def.hasDustStorm ? this.arrakisStorm.intensity : 0;
      } else {
        this.localSurfaceMesh.visible = false;
      }
    }

    // 4. Update Asteroid Belt (zero GC Euler reuse)
    const rCamRs = Math.hypot(this.camWorldPos.x, this.camWorldPos.z) / RS;
    const nearBelt = rCamRs > ASTEROID_BELT_INNER_RS - 9 && rCamRs < ASTEROID_BELT_OUTER_RS + 9;
    this.asteroidMesh.visible = nearBelt;
    if (nearBelt) {
      for (let i = 0; i < this.asteroidCount; i++) {
        const idx = i * 7;
        const rx = this.asteroidOffsets[idx + 0] - this.camWorldPos.x;
        const ry = this.asteroidOffsets[idx + 1] - this.camWorldPos.y;
        const rz = this.asteroidOffsets[idx + 2] - this.camWorldPos.z;
        const d2 = rx * rx + ry * ry + rz * rz;
        if (d2 > 2.2e12) {
          this._scaleTmp.set(0, 0, 0);
          this._matTmp.compose(this._tmpD.set(0, 0, 0), this._qTmp.identity(), this._scaleTmp);
          this.asteroidMesh.setMatrixAt(i, this._matTmp);
          continue;
        }
        const dist = Math.sqrt(d2);
        let k = 1.0;
        if (dist > COMPRESSION_START) {
          k = (COMPRESSION_START * (1 + 0.25 * Math.log(dist / COMPRESSION_START))) / dist;
        }
        const sc = this.asteroidOffsets[idx + 3] * k;
        const spin = this.simTime * this.asteroidOffsets[idx + 6];
        this._eulerTmp.set(this.asteroidOffsets[idx + 4] + spin, this.asteroidOffsets[idx + 5] + spin * 0.6, 0);
        this._qTmp.setFromEuler(this._eulerTmp);
        this._tmpD.set(rx * k, ry * k, rz * k);
        this._scaleTmp.set(sc, sc, sc);
        this._matTmp.compose(this._tmpD, this._qTmp, this._scaleTmp);
        this.asteroidMesh.setMatrixAt(i, this._matTmp);
      }
      this.asteroidMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Update Adrian-ONLY luminous spores (preserved Round 3 decision)
    this.sporePoints.visible =
      near.body.def.id === 'adrian' &&
      (atmo.atmoFactor > 0.14 || near.altitude < near.body.def.radius * 0.95);
    if (this.sporePoints.visible) {
      const attr = this.sporePoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.sporeCount; i++) {
        let px = this.sporePositions[i * 3 + 0];
        let py = this.sporePositions[i * 3 + 1];
        let pz = this.sporePositions[i * 3 + 2];
        px += Math.sin(this.simTime * 0.8 + i) * dt * 2.5;
        py += Math.cos(this.simTime * 0.6 + i * 1.3) * dt * 1.8;
        if (px > 130) px -= 260;
        if (px < -130) px += 260;
        if (py > 80) py -= 160;
        if (py < -80) py += 160;
        this.sporePositions[i * 3 + 0] = px;
        this.sporePositions[i * 3 + 1] = py;
        this.sporePositions[i * 3 + 2] = pz;
      }
      attr.needsUpdate = true;
    }

    // 6. Update Ship, Hubs/Barriers/3D Terrain Scatter, Combat Pool, Warp Portal, Endurance Station
    this.enemyManager.group.visible = this.mode !== 'title';
    this.shipRig.group.visible = this.cameraMode === 'chase';
    this.shipRig.group.position.copy(this.shipPos).sub(this.camWorldPos);
    this.shipRig.group.quaternion.copy(this.shipQuat);

    // Near Gargantua Prime: ship shrink & tidal spaghettification stretch (preserved Round 3 effect)
    const rShipRs = this.shipPos.length() / RS;
    const nearHoleT = 1 - smoothstep(1.5, 9.5, rShipRs);
    const shrink = 1 - nearHoleT * 0.42;
    const stretch = 1 + nearHoleT * 0.55;
    this.shipRig.group.scale.set(shrink, shrink, shrink * stretch);

    this.worldHubs.update(
      dt,
      this.simTime,
      this.camWorldPos,
      this.shipPos,
      this.bodies,
      near.body,
      atmo.surfaceDetailFactor,
      near.altitude,
    );
    this.combatPool.updateVisuals(dt, this.camWorldPos);
    this.warpPortal.update(dt, this.simTime, this.camWorldPos);
    this.spaceDetails.update(this.simTime, this.camWorldPos, this.bodies);

    // 7. Render scene to offscreen target, then filmic bloom + storm static + damage flash post-pass
    this.renderer.setRenderTarget(this.renderTarget);
    this.renderer.render(this.scene, this.camera);

    this.postMat.uniforms.uBloom.value =
      0.72 *
      (0.55 + 0.45 * clamp((rc - 3) / 10, 0, 1)) *
      (1 + 0.9 * clamp((rc - 10) / 30, 0, 1)) *
      (1 - atmo.atmoFactor * 0.45);
    this.postMat.uniforms.uWarpFlash.value = this.warpFlash;
    this.postMat.uniforms.uStormStatic.value = this.arrakisStorm.commsJam;
    this.postMat.uniforms.uDamageFlash.value = this.damageFlash;
    this.postMat.uniforms.uTime.value = this.simTime;

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);

    // 8. Update 60fps direct HUD DOM refs
    this.updateDirectHudDom(atmo);

    // Software WebGL flush so headless Chromium screenshots always contain the complete frame
    if (this.isSoftwareGl) {
      this.renderer.getContext().finish();
    }
  }

  private updateDirectHudDom(atmo: AtmosphereState): void {
    const {
      reticleEl,
      horizonEl,
      waypointEl,
      waypointLabelEl,
      speedBarEl,
      atmoGlowEl,
      targetBracketEl,
      targetLeadEl,
      iaTimerEl,
      stormStaticEl,
    } = this.hudRefs;

    if (reticleEl) {
      const rx = clamp(-this.smoothedYawRate * 26, -34, 34);
      const ry = clamp(-this.smoothedPitchRate * 22, -28, 28);
      reticleEl.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;
    }

    if (horizonEl) {
      const rollDeg = THREE.MathUtils.radToDeg(this.smoothedBank);
      horizonEl.style.transform = `rotate(${rollDeg.toFixed(1)}deg)`;
      horizonEl.style.opacity = String(clamp(atmo.atmoFactor * 0.9, 0.12, 0.88));
    }

    if (atmoGlowEl) {
      atmoGlowEl.style.opacity = String((atmo.atmoFactor * 0.42).toFixed(3));
    }

    if (speedBarEl) {
      const spd = clamp(this.shipVel.length() / 2400, 0.04, 1);
      speedBarEl.style.transform = `scaleX(${spd.toFixed(3)})`;
    }

    if (iaTimerEl && this.iaField.phase === 'active') {
      iaTimerEl.textContent = formatIaCountdown(this.iaField.timeRemaining);
    }

    if (stormStaticEl) {
      stormStaticEl.style.opacity = String((this.arrakisStorm.commsJam * 0.42).toFixed(3));
    }

    // Project active Jump Portal OR nearest Dockable waypoint
    if (waypointEl) {
      let targetWorld: THREE.Vector3 | null = null;
      let labelText = '';
      if (this.warpPortal.isOpen) {
        targetWorld = this.warpPortal.worldPos;
        const dest = WARP_DESTINATIONS.find((d) => d.id === this.warpPortal.destinationId);
        labelText = `JUMP · ${dest?.name ?? 'PORTAL'}`;
      } else {
        const nearestDock = this.worldHubs.findNearestDockable(this.shipPos);
        if (nearestDock) {
          targetWorld = nearestDock.dock.worldPos;
          labelText = `[L] ${nearestDock.dock.kind === 'surface_outpost' ? 'LAND' : 'DOCK'} · ${nearestDock.dock.name}`;
        }
      }

      if (targetWorld) {
        this._tmpD.copy(targetWorld).sub(this.camWorldPos);
        const distM = this._tmpD.length();
        const forwardDot = this._tmpD.dot(this._fwd);
        this._tmpD.project(this.camera);
        if (forwardDot > 0 && Math.abs(this._tmpD.x) <= 0.94 && Math.abs(this._tmpD.y) <= 0.90) {
          const sx = (this._tmpD.x * 0.5 + 0.5) * 100;
          const sy = (-this._tmpD.y * 0.5 + 0.5) * 100;
          waypointEl.style.opacity = '1';
          waypointEl.style.left = `${sx.toFixed(2)}%`;
          waypointEl.style.top = `${sy.toFixed(2)}%`;
          if (waypointLabelEl) {
            waypointLabelEl.textContent = `${labelText} · ${Math.round(distM)}m`;
          }
        } else {
          waypointEl.style.opacity = '0';
        }
      } else {
        waypointEl.style.opacity = '0';
      }
    }

    // Project 3D Locked Enemy Bracket & Lead Reticle Pip
    const locked = this.enemyManager.lockedTarget;
    if (targetBracketEl) {
      if (locked && locked.active && !locked.dying && this.mode === 'playing') {
        this._tmpD.copy(locked.pos).sub(this.camWorldPos);
        const fwdDot = this._tmpD.dot(this._fwd);
        this._tmpD.project(this.camera);
        if (fwdDot > 0 && Math.abs(this._tmpD.x) <= 0.96 && Math.abs(this._tmpD.y) <= 0.94) {
          targetBracketEl.style.opacity = '1';
          targetBracketEl.style.left = `${((this._tmpD.x * 0.5 + 0.5) * 100).toFixed(2)}%`;
          targetBracketEl.style.top = `${((-this._tmpD.y * 0.5 + 0.5) * 100).toFixed(2)}%`;
        } else {
          targetBracketEl.style.opacity = '0';
        }
      } else {
        targetBracketEl.style.opacity = '0';
      }
    }

    if (targetLeadEl) {
      if (locked && locked.active && !locked.dying && this.mode === 'playing') {
        const lead = computeLeadTarget(
          this.shipPos,
          this.shipVel,
          locked.pos,
          locked.vel,
          1750,
          this._leadPt,
        );
        this._tmpD.set(lead.x, lead.y, lead.z).sub(this.camWorldPos);
        const fwdDot = this._tmpD.dot(this._fwd);
        this._tmpD.project(this.camera);
        if (fwdDot > 0 && Math.abs(this._tmpD.x) <= 0.95 && Math.abs(this._tmpD.y) <= 0.92) {
          targetLeadEl.style.opacity = '0.9';
          targetLeadEl.style.left = `${((this._tmpD.x * 0.5 + 0.5) * 100).toFixed(2)}%`;
          targetLeadEl.style.top = `${((-this._tmpD.y * 0.5 + 0.5) * 100).toFixed(2)}%`;
        } else {
          targetLeadEl.style.opacity = '0';
        }
      } else {
        targetLeadEl.style.opacity = '0';
      }
    }
  }

  private emitHudSnapshot(): void {
    const near = findNearestBody(this.shipPos, this.bodies);
    const atmo = computeAtmosphereState(near.altitude, near.body.def);
    const dest = this.warpPortal.destinationId
      ? WARP_DESTINATIONS.find((d) => d.id === this.warpPortal.destinationId)
      : null;

    const locked = this.enemyManager.lockedTarget;
    let lockedHud: LockedTargetHud | null = null;
    if (locked && locked.active && !locked.dying) {
      const dist = this.shipPos.distanceTo(locked.pos);
      const inRange = locked.hasIaField && dist <= locked.neutralizeRange;
      lockedHud = {
        label: locked.label,
        archetype: locked.archetype,
        distance: Math.round(dist),
        hpRatio: clamp(locked.hp / Math.max(locked.maxHp, 1), 0, 1),
        hasIaField: locked.hasIaField,
        iaShield: locked.iaShield,
        inNeutralizeRange: inRange,
        neutralizing: inRange && this.iaField.phase === 'active' && locked.iaShield > 0.01,
        telegraphing: locked.windupTimer > 0,
      };
    }

    const nearDock = this.worldHubs.findNearestDockable(this.shipPos);
    const activeContract =
      this.progression.contracts.find((c) => c.id === this.progression.activeContractId) ?? null;

    // Report planet-relative velocity when inside a planet's orbital frame (matches Round 3 HUD)
    const inPlanetFrame = near.altitude < near.body.def.radius * 4.5;
    const relVx = inPlanetFrame ? this.shipVel.x - near.body.vel.x : this.shipVel.x;
    const relVy = inPlanetFrame ? this.shipVel.y - near.body.vel.y : this.shipVel.y;
    const relVz = inPlanetFrame ? this.shipVel.z - near.body.vel.z : this.shipVel.z;
    const displaySpeed = Math.round(Math.hypot(relVx, relVy, relVz));

    this.onHudUpdate({
      speedMs: displaySpeed,
      altitudeKm: Number((Math.max(0, near.altitude) / 1000).toFixed(1)),
      zone: atmo.zone,
      nearestPlanetId: near.body.def.id,
      nearestPlanetName: near.body.def.name,
      nearestPlanetAccent: near.body.def.accentHex,
      nearestPlanetHasBarrier: near.body.def.hasPlanetaryBarrier,
      nearestPlanetIsLandable: near.body.def.isLandable,
      orbitalRingName: near.body.def.orbitalRingName ?? null,
      distanceToHoleRs: Number((this.shipPos.length() / RS).toFixed(1)),
      orbitAssist: this.orbitAssist,
      cameraMode: this.cameraMode,
      cinemaMode: this.cinemaMode,
      muted: this.audio.isMuted(),
      inAtmosphere: atmo.atmoFactor > 0.35,
      portalOpen: this.warpPortal.isOpen,
      portalTargetName: dest ? dest.name : null,
      portalDistanceM: this.warpPortal.isOpen
        ? Math.round(this.shipPos.distanceTo(this.warpPortal.worldPos))
        : null,
      portalEngaged: this.warpPortal.engaged,
      warpFlash: this.warpFlash,
      iaSystemEnabled: this.iaSystemEnabled,
      perfPreset: this.perfPreset,
      hull: Math.round(this.vitals.hull),
      maxHull: this.vitals.maxHull,
      engine: Math.round(this.vitals.engine),
      maxEngine: this.vitals.maxEngine,
      iaPhase: this.iaField.phase,
      iaTimeRemaining: this.iaField.timeRemaining,
      iaMaxDuration: this.iaField.maxDuration,
      iaCooldownRemaining: this.iaField.cooldownRemaining,
      iaMaxCooldown: this.iaField.maxCooldown,
      iaCountdownText:
        this.iaField.phase === 'cooldown'
          ? formatIaCountdown(this.iaField.cooldownRemaining)
          : formatIaCountdown(this.iaField.timeRemaining),
      signalBlocked: this.iaSystemEnabled && isSignalBlocked(this.iaField),
      isNeutralizing: this.iaSystemEnabled && this.enemyManager.isNeutralizingAny,
      lockedTarget: lockedHud,
      stormIntensity: this.arrakisStorm.intensity,
      stormCommsJam: this.iaSystemEnabled ? this.arrakisStorm.commsJam : 0,
      stormEngineDamaging: this.iaSystemEnabled && this.arrakisStorm.engineDamaging,
      stormPhase: this.arrakisStorm.phase,
      nearestDockable: nearDock
        ? {
            id: nearDock.dock.id,
            name: nearDock.dock.name,
            subtitle: nearDock.dock.subtitle,
            kind: nearDock.dock.kind,
            distance: Math.round(nearDock.distance),
            accentHex: nearDock.dock.accentHex,
          }
        : null,
      dockingActive: this.dockingTarget !== null || this.surfaceLandingActive,
      dockedLocation: this.dockedLocation
        ? {
            id: this.dockedLocation.id,
            name: this.dockedLocation.name,
            subtitle: this.dockedLocation.subtitle,
            kind: this.dockedLocation.kind,
            distance: 0,
            accentHex: this.dockedLocation.accentHex,
          }
        : null,
      surfaceLanded: this.surfaceLanded,
      canSurfaceLand:
        !this.surfaceLanded &&
        !this.surfaceLandingActive &&
        near.body.def.isLandable &&
        near.altitude < 2400,
      alertText: this.alertText,
      alertKind: this.alertKind,
      credits: this.progression.credits,
      kills: this.progression.kills,
      breaches: this.progression.breaches,
      upgrades: { ...this.progression.upgrades },
      repairCost: computeRepairCost(
        this.vitals.hull,
        this.vitals.maxHull,
        this.vitals.engine,
        this.vitals.maxEngine,
      ),
      activeContract: activeContract ? { ...activeContract } : null,
      contracts: this.progression.contracts.map((c) => ({ ...c })),
      commsLog: this.progression.commsLog.map((m) => ({ ...m })),
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('resize', this.boundResize);

    this.audio.dispose();
    this.shipRig.dispose();
    this.iaVisual.dispose();
    this.combatPool.dispose();
    this.enemyManager.dispose();
    this.worldHubs.dispose();
    this.warpPortal.dispose();
    this.spaceDetails.dispose();
    this.noiseTarget.dispose();
    this.renderTarget.dispose();
    this.postMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
