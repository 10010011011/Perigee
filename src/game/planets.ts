export type PlanetKind =
  | 'adrian'
  | 'miller'
  | 'arrakis'
  | 'pyros'
  | 'aurelia'
  | 'cryos'
  | 'novara'
  | 'corvus';

export interface CloudLayerDef {
  altRatio: number;
  thickness: number;
  coverage: number;
  speed: number;
}

export interface PlanetDefinition {
  id: PlanetKind;
  /** 0: adrian, 1: miller, 2: arrakis, 3: pyros, 4: aurelia, 5: cryos, 6: novara (Xandar), 7: corvus (Coruscant) */
  shaderKind: number;
  name: string;
  subtitle: string;
  classification: string;
  radius: number;
  orbitRs: number;
  initialPhase: number;
  axialTilt: number;
  rotationSpeed: number;
  surfaceGravity: number;
  atmosphereRatio: number;
  flightFloorRatio: number;
  /** Full-time populated sci-fi core worlds protected by a Planetary IA Barrier; no landing option */
  hasPlanetaryBarrier: boolean;
  barrierAltRatio: number;
  orbitalRingName?: string;
  /** Solid worlds supporting surface landing & accessible outposts */
  isLandable: boolean;
  outpostName?: string;
  /** Arrakis dynamic Kagomite dust storm hazard */
  hasDustStorm: boolean;
  hasRings?: boolean;
  ringInner?: number;
  ringOuter?: number;
  ringColorA?: [number, number, number];
  ringColorB?: [number, number, number];
  colorPrimary: [number, number, number];
  colorSecondary: [number, number, number];
  colorAccent: [number, number, number];
  atmoRimColor: [number, number, number];
  skyZenith: [number, number, number];
  skyHorizon: [number, number, number];
  fogColor: [number, number, number];
  hasUpperStorm: boolean;
  hasMegawaves: boolean;
  terrainAmplitude: number;
  fogDensity: number;
  cloudLayers: CloudLayerDef[];
  accentHex: string;
  /** Biome rock scatter tint for low-altitude 3D terrain detail */
  rockTintHex: string;
}

export interface WarpDestination {
  id: string;
  name: string;
  subtitle: string;
  tag: string;
  badge?: string;
  accentHex: string;
  type: 'planet' | 'belt' | 'blackhole' | 'station' | 'outlaw_hub';
  planetId?: PlanetKind;
  hasPlanetaryBarrier?: boolean;
  isLandable?: boolean;
}

/** Black hole Schwarzschild radius in meters (20,000 km) */
export const RS = 2.0e7;
/** Central black hole GM (m^3/s^2) driving realistic Keplerian orbits */
export const GM_BLACKHOLE = 1.9e18;

/** Planets (and the belt) orbit closer in Schwarzschild radii so the black hole looms large in every sky */
export const ORBIT_SCALE = 0.8;

/** Accretion disk tilt toward the viewer so it never collapses to an edge-on line */
export const DISK_TILT = (7 * Math.PI) / 180;
export const ASTEROID_BELT_INNER_RS = 38.5 * ORBIT_SCALE;
export const ASTEROID_BELT_OUTER_RS = 45.5 * ORBIT_SCALE;

export const PLANETS: PlanetDefinition[] = [
  {
    id: 'adrian',
    shaderKind: 0,
    name: 'Adrian',
    subtitle: 'Emerald bio-storm super-Earth · Luminous spores & landable research ridges',
    classification: 'Bio-Storm · 2.1 G',
    radius: 36000,
    orbitRs: 30.0,
    initialPhase: 0.35,
    axialTilt: 0.18,
    rotationSpeed: 0.0022,
    surfaceGravity: 20.6,
    atmosphereRatio: 0.30,
    flightFloorRatio: 0.022,
    hasPlanetaryBarrier: false,
    barrierAltRatio: 0,
    isLandable: true,
    outpostName: 'Adrian Bio-Dome Outpost',
    hasDustStorm: false,
    colorPrimary: [0.05, 0.42, 0.06],
    colorSecondary: [0.32, 0.88, 0.10],
    colorAccent: [0.96, 0.48, 0.06],
    atmoRimColor: [0.46, 1.0, 0.22],
    skyZenith: [0.004, 0.030, 0.014],
    skyHorizon: [0.024, 0.105, 0.045],
    fogColor: [0.03, 0.125, 0.055],
    hasUpperStorm: true,
    hasMegawaves: false,
    terrainAmplitude: 520,
    fogDensity: 0.00028,
    cloudLayers: [
      { altRatio: 0.088, thickness: 700, coverage: 0.90, speed: 14 },
      { altRatio: 0.05, thickness: 420, coverage: 0.72, speed: 9 },
    ],
    accentHex: '#4ade80',
    rockTintHex: '#2f4f3c',
  },
  {
    id: 'novara',
    shaderKind: 6,
    name: 'Novara',
    subtitle: 'Radiant coastal sci-fi megacity world · Full-time Planetary IA Barrier & Spire Ring',
    classification: 'Core Metropolis · 1.1 G',
    radius: 40000,
    orbitRs: 36.0,
    initialPhase: 3.55,
    axialTilt: 0.14,
    rotationSpeed: 0.0016,
    surfaceGravity: 11.2,
    atmosphereRatio: 0.32,
    flightFloorRatio: 0.024,
    hasPlanetaryBarrier: true,
    barrierAltRatio: 0.15,
    orbitalRingName: 'Novara Spire Ring',
    isLandable: false,
    hasDustStorm: false,
    colorPrimary: [0.05, 0.40, 0.62],
    colorSecondary: [0.90, 0.89, 0.84],
    colorAccent: [0.18, 0.92, 0.84],
    atmoRimColor: [0.32, 0.88, 1.0],
    skyZenith: [0.05, 0.26, 0.56],
    skyHorizon: [0.46, 0.84, 0.94],
    fogColor: [0.38, 0.72, 0.86],
    hasUpperStorm: false,
    hasMegawaves: false,
    terrainAmplitude: 420,
    fogDensity: 0.00009,
    cloudLayers: [{ altRatio: 0.12, thickness: 420, coverage: 0.28, speed: 10 }],
    accentHex: '#2dd4bf',
    rockTintHex: '#cbd5e1',
  },
  {
    id: 'corvus',
    shaderKind: 7,
    name: 'Corvus Prime',
    subtitle: 'Planet-wide chrome ecumenopolis · Full-time Planetary IA Barrier & Citadel Ring',
    classification: 'Ecumenopolis · 1.4 G',
    radius: 46000,
    orbitRs: 49.0,
    initialPhase: 5.05,
    axialTilt: 0.20,
    rotationSpeed: 0.0013,
    surfaceGravity: 13.8,
    atmosphereRatio: 0.30,
    flightFloorRatio: 0.024,
    hasPlanetaryBarrier: true,
    barrierAltRatio: 0.15,
    orbitalRingName: 'Corvus Citadel Ring',
    isLandable: false,
    hasDustStorm: false,
    colorPrimary: [0.16, 0.19, 0.25],
    colorSecondary: [0.48, 0.44, 0.42],
    colorAccent: [1.0, 0.72, 0.26],
    atmoRimColor: [0.98, 0.72, 0.38],
    skyZenith: [0.08, 0.10, 0.18],
    skyHorizon: [0.76, 0.50, 0.28],
    fogColor: [0.44, 0.32, 0.24],
    hasUpperStorm: false,
    hasMegawaves: false,
    terrainAmplitude: 560,
    fogDensity: 0.00010,
    cloudLayers: [{ altRatio: 0.11, thickness: 480, coverage: 0.34, speed: 12 }],
    accentHex: '#f59e0b',
    rockTintHex: '#64748b',
  },
  {
    id: 'miller',
    shaderKind: 1,
    name: "Miller's World",
    subtitle: 'Unclaimed tidal ocean world of colossal grey-steel megawaves',
    classification: 'Oceanic · 1.3 G',
    radius: 28000,
    orbitRs: 15.5,
    initialPhase: 1.95,
    axialTilt: 0.09,
    rotationSpeed: 0.0018,
    surfaceGravity: 12.8,
    atmosphereRatio: 0.27,
    flightFloorRatio: 0.022,
    hasPlanetaryBarrier: false,
    barrierAltRatio: 0,
    isLandable: false,
    hasDustStorm: false,
    colorPrimary: [0.07, 0.20, 0.42],
    colorSecondary: [0.24, 0.46, 0.72],
    colorAccent: [0.88, 0.93, 0.98],
    atmoRimColor: [0.48, 0.72, 1.0],
    skyZenith: [0.05, 0.065, 0.08],
    skyHorizon: [0.27, 0.31, 0.33],
    fogColor: [0.34, 0.39, 0.42],
    hasUpperStorm: false,
    hasMegawaves: true,
    terrainAmplitude: 394,
    fogDensity: 0.00011,
    cloudLayers: [
      { altRatio: 0.075, thickness: 520, coverage: 0.82, speed: 9 },
      { altRatio: 0.17, thickness: 700, coverage: 0.5, speed: 14 },
    ],
    accentHex: '#60a5fa',
    rockTintHex: '#475569',
  },
  {
    id: 'arrakis',
    shaderKind: 2,
    name: 'Arrakis',
    subtitle: 'Kagomite dust-sea desert · Native IA fauna, sandstorms & landable rig',
    classification: 'Frontier · 0.9 G',
    radius: 31000,
    orbitRs: 22.0,
    initialPhase: 4.35,
    axialTilt: 0.26,
    rotationSpeed: 0.0020,
    surfaceGravity: 8.9,
    atmosphereRatio: 0.25,
    flightFloorRatio: 0.020,
    hasPlanetaryBarrier: false,
    barrierAltRatio: 0,
    isLandable: true,
    outpostName: 'Kagomite Extraction Rig 04',
    hasDustStorm: true,
    colorPrimary: [0.62, 0.25, 0.08],
    colorSecondary: [0.95, 0.58, 0.24],
    colorAccent: [0.18, 0.08, 0.05],
    atmoRimColor: [1.0, 0.80, 0.54],
    skyZenith: [0.28, 0.44, 0.62],
    skyHorizon: [0.92, 0.66, 0.38],
    fogColor: [0.78, 0.52, 0.28],
    hasUpperStorm: false,
    hasMegawaves: false,
    terrainAmplitude: 410,
    fogDensity: 0.00013,
    cloudLayers: [{ altRatio: 0.14, thickness: 500, coverage: 0.3, speed: 20 }],
    accentHex: '#f59e0b',
    rockTintHex: '#8a522c',
  },
  {
    id: 'pyros',
    shaderKind: 3,
    name: 'Pyros',
    subtitle: 'Volcanic obsidian frontier · Landable thermal research outpost',
    classification: 'Frontier · 1.5 G',
    radius: 22000,
    orbitRs: 10.5,
    initialPhase: 5.55,
    axialTilt: 0.12,
    rotationSpeed: 0.0026,
    surfaceGravity: 14.7,
    atmosphereRatio: 0.26,
    flightFloorRatio: 0.022,
    hasPlanetaryBarrier: false,
    barrierAltRatio: 0,
    isLandable: true,
    outpostName: 'Caldera Thermal Outpost',
    hasDustStorm: false,
    colorPrimary: [0.06, 0.04, 0.04],
    colorSecondary: [0.24, 0.11, 0.07],
    colorAccent: [1.0, 0.34, 0.04],
    atmoRimColor: [1.0, 0.44, 0.14],
    skyZenith: [0.12, 0.05, 0.03],
    skyHorizon: [0.58, 0.20, 0.07],
    fogColor: [0.34, 0.12, 0.05],
    hasUpperStorm: false,
    hasMegawaves: false,
    terrainAmplitude: 330,
    fogDensity: 0.00026,
    cloudLayers: [{ altRatio: 0.07, thickness: 420, coverage: 0.62, speed: 12 }],
    accentHex: '#fb7185',
    rockTintHex: '#332422',
  },
  {
    id: 'aurelia',
    shaderKind: 4,
    name: 'Aurelia',
    subtitle: 'Ringed terraced canyon world · Open atmosphere & landable mesa relay',
    classification: 'Ringed · 1.8 G',
    radius: 52000,
    orbitRs: 60.0,
    initialPhase: 2.65,
    axialTilt: 0.38,
    rotationSpeed: 0.0014,
    surfaceGravity: 17.6,
    atmosphereRatio: 0.28,
    flightFloorRatio: 0.020,
    hasPlanetaryBarrier: false,
    barrierAltRatio: 0,
    isLandable: true,
    outpostName: 'Aurelia Canyon Relay',
    hasDustStorm: false,
    hasRings: true,
    ringInner: 1.38,
    ringOuter: 2.48,
    ringColorA: [0.92, 0.78, 0.56],
    ringColorB: [0.58, 0.48, 0.86],
    colorPrimary: [0.19, 0.12, 0.42],
    colorSecondary: [0.88, 0.66, 0.34],
    colorAccent: [0.28, 0.82, 0.78],
    atmoRimColor: [0.74, 0.58, 1.0],
    skyZenith: [0.10, 0.07, 0.26],
    skyHorizon: [0.74, 0.48, 0.38],
    fogColor: [0.36, 0.24, 0.38],
    hasUpperStorm: false,
    hasMegawaves: false,
    terrainAmplitude: 690,
    fogDensity: 0.00012,
    cloudLayers: [{ altRatio: 0.06, thickness: 700, coverage: 0.42, speed: 12 }],
    accentHex: '#c084fc',
    rockTintHex: '#6d5478',
  },
  {
    id: 'cryos',
    shaderKind: 5,
    name: 'Cryos',
    subtitle: 'Outer frost-line glacial spires · Landable Research Dept relay',
    classification: 'Frontier · 0.8 G',
    radius: 26000,
    orbitRs: 86.0,
    initialPhase: 0.95,
    axialTilt: 0.30,
    rotationSpeed: 0.0016,
    surfaceGravity: 7.9,
    atmosphereRatio: 0.24,
    flightFloorRatio: 0.022,
    hasPlanetaryBarrier: false,
    barrierAltRatio: 0,
    isLandable: true,
    outpostName: 'Cryos Glacial Research Lab',
    hasDustStorm: false,
    hasRings: true,
    ringInner: 1.48,
    ringOuter: 1.92,
    ringColorA: [0.68, 0.88, 1.0],
    ringColorB: [0.42, 0.64, 0.92],
    colorPrimary: [0.55, 0.76, 0.92],
    colorSecondary: [0.92, 0.97, 1.0],
    colorAccent: [0.14, 0.36, 0.64],
    atmoRimColor: [0.58, 0.86, 1.0],
    skyZenith: [0.06, 0.14, 0.28],
    skyHorizon: [0.56, 0.76, 0.90],
    fogColor: [0.42, 0.60, 0.76],
    hasUpperStorm: false,
    hasMegawaves: false,
    terrainAmplitude: 375,
    fogDensity: 0.00011,
    cloudLayers: [{ altRatio: 0.1, thickness: 500, coverage: 0.32, speed: 10 }],
    accentHex: '#38bdf8',
    rockTintHex: '#9bd2f2',
  },
];

export const WARP_DESTINATIONS: WarpDestination[] = [
  ...PLANETS.map((p) => ({
    id: p.id,
    name: p.name,
    subtitle: p.subtitle,
    tag: p.classification,
    badge: p.hasPlanetaryBarrier
      ? 'IA BARRIER · NO LANDING'
      : p.isLandable
        ? 'LANDABLE SURFACE'
        : 'OPEN ATMOSPHERE',
    accentHex: p.accentHex,
    type: 'planet' as const,
    planetId: p.id,
    hasPlanetaryBarrier: p.hasPlanetaryBarrier,
    isLandable: p.isLandable,
  })),
  {
    id: 'outlaw_hub',
    name: 'Kestrel Hollow',
    subtitle: 'Hollowed-asteroid outlaw scrap hub inside the Shattered Belt — upgrades & bounties',
    tag: 'Outlaw Hub · 42 Rs',
    badge: 'DOCKABLE HUB',
    accentHex: '#fb923c',
    type: 'outlaw_hub',
  },
  {
    id: 'belt',
    name: 'Shattered Belt',
    subtitle: 'Dense orbital debris & pirate hunting ground between Adrian & Corvus Prime',
    tag: 'Asteroid Field · 42 Rs',
    badge: 'HOSTILE ZONE',
    accentHex: '#94a3b8',
    type: 'belt',
  },
  {
    id: 'station',
    name: 'Endurance Station',
    subtitle: 'Derelict ring habitat circling Aurelia, wreckage & scavengers drifting around it',
    tag: 'Wreck · Aurelia orbit',
    badge: 'SALVAGE SECTOR',
    accentHex: '#67e8f9',
    type: 'station',
  },
  {
    id: 'blackhole',
    name: 'Gargantua Prime',
    subtitle: 'Relativistic accretion disk & origin site of Kagomite',
    tag: 'Singularity · 7.8 Rs',
    badge: 'KAGOMITE ORIGIN',
    accentHex: '#fbbf24',
    type: 'blackhole',
  },
];

export function getPlanetById(id: PlanetKind): PlanetDefinition {
  return PLANETS.find((p) => p.id === id) ?? PLANETS[0];
}
