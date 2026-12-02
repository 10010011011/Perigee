import * as THREE from 'three';
import type { OrbitalBodyState } from './physics';
import { ASTEROID_BELT_INNER_RS, ASTEROID_BELT_OUTER_RS, PlanetKind, RS } from './planets';

/**
 * World Expansion & Landing Detail:
 * 1. Translucent Hexagonal Planetary IA Barriers wrapping Novara (Xandar-inspired) & Corvus Prime (Coruscant-inspired) full-time.
 * 2. 3D Sci-Fi Ecumenopolis Spire Crowns visible inside Novara & Corvus Prime's atmospheres beneath the IA Barrier.
 * 3. Orbital Trade Rings hovering above Novara & Corvus Prime's IA Barriers (dockable).
 * 4. Outlaw Hub ("Kestrel Hollow") — Knowhere-style hollowed megastructure asteroid in the Shattered Belt (dockable).
 * 5. Accessible Frontier Surface Outposts & Illuminated Landing Pads on Adrian, Arrakis, Pyros, Aurelia, and Cryos.
 * 6. 1-Draw-Call Instanced 3D Surface Terrain Rocks/Outcrops around low-altitude ships for tactile landing parallax.
 */

export type DockKind = 'orbital_ring' | 'outlaw_hub' | 'surface_outpost';

export interface DockableLocation {
  id: string;
  name: string;
  subtitle: string;
  kind: DockKind;
  planetId?: PlanetKind;
  worldPos: THREE.Vector3;
  worldVel: THREE.Vector3;
  dockRadius: number; // proximity within which [L] Land / Dock activates
  accentHex: string;
}

const BARRIER_VERT = /* glsl */ `
varying vec3 vWorldN;
varying vec3 vWorldPos;
varying vec3 vLocalDir;

void main() {
  vLocalDir = normalize(position);
  vWorldN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const BARRIER_FRAG = /* glsl */ `
uniform float uTime;
uniform float uImpact;
uniform vec3 uImpactDir;
uniform vec3 uColor;
uniform float uVisibility;

varying vec3 vWorldN;
varying vec3 vWorldPos;
varying vec3 vLocalDir;

const vec2 HR = vec2(1.0, 1.7320508);

float hexEdge(vec2 p) {
  vec2 h = HR * 0.5;
  vec2 a = mod(p, HR) - h;
  vec2 b = mod(p - h, HR) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  vec2 q = abs(gv);
  return smoothstep(0.86, 0.96, max(dot(q, vec2(0.5, 0.8660254)), q.x) / 0.5);
}

void main() {
  if (uVisibility < 0.01) discard;
  vec3 N = normalize(vWorldN);
  vec3 V = normalize(-vWorldPos);
  float fres = pow(1.0 - abs(dot(N, V)), 2.5);

  vec2 uv = vec2(atan(vLocalDir.z, vLocalDir.x) * 16.0, acos(clamp(vLocalDir.y, -1.0, 1.0)) * 32.0);
  float hex = hexEdge(uv + vec2(uTime * 0.05, 0.0));

  float impactSpot = pow(max(dot(normalize(vLocalDir), normalize(uImpactDir)), 0.0), 18.0) * uImpact;
  float ripple = sin(acos(clamp(dot(normalize(vLocalDir), normalize(uImpactDir)), -1.0, 1.0)) * 42.0 - uTime * 16.0) * 0.5 + 0.5;

  // Glass-clear center so Novara & Corvus Prime's modern sci-fi architecture shines cleanly through, with a crisp glowing hexagonal rim!
  vec3 col = mix(uColor, vec3(1.0, 0.88, 0.45), impactSpot * 0.85);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8);
  float baseAlpha = (rim * 0.42 + hex * (0.012 + rim * 0.26)) * uVisibility;
  float impactAlpha = impactSpot * (0.60 + 0.35 * ripple);
  float alpha = clamp(baseAlpha + impactAlpha, 0.0, 0.78);
  if (alpha < 0.008) discard;
  gl_FragColor = vec4(col * (1.05 + impactSpot * 2.2), alpha);
}
`;

export interface WorldHubsSystem {
  group: THREE.Group;
  dockables: DockableLocation[];
  outlawHub: DockableLocation;
  triggerBarrierImpact: (planetId: PlanetKind, normal: { x: number; y: number; z: number }) => void;
  findNearestDockable: (shipPos: THREE.Vector3) => { dock: DockableLocation; distance: number } | null;
  isOverLandingPad: (shipPos: THREE.Vector3, planetId: PlanetKind) => boolean;
  update: (
    dt: number,
    time: number,
    camPos: THREE.Vector3,
    shipPos: THREE.Vector3,
    bodies: OrbitalBodyState[],
    nearBody: OrbitalBodyState,
    surfaceDetailFactor: number,
    altitude: number,
  ) => void;
  dispose: () => void;
}

function compress(rel: THREE.Vector3): number {
  const d = rel.length();
  if (d <= 1e6) return 1;
  return (1e6 * (1 + 0.25 * Math.log(d / 1e6))) / d;
}

function buildOrbitalTradeRing(
  accentHex: number,
  disposables: { dispose: () => void }[],
): { group: THREE.Group; spinner: THREE.Group } {
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const group = new THREE.Group();
  const spinner = new THREE.Group();
  group.add(spinner);

  const hullMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.36, metalness: 0.78 }));
  const darkMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.38 }));
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.45,
      roughness: 0.25,
    }),
  );

  const ring = new THREE.Mesh(track(new THREE.TorusGeometry(195, 16, 8, 30)), hullMat);
  spinner.add(ring);

  const beaconRing = new THREE.Mesh(track(new THREE.TorusGeometry(195, 3.4, 6, 30)), accentMat);
  beaconRing.position.z = 18;
  spinner.add(beaconRing);

  const spokeGeo = track(new THREE.BoxGeometry(12, 370, 12));
  const pierGeo = track(new THREE.BoxGeometry(36, 22, 48));
  for (let i = 0; i < 2; i++) {
    const spoke = new THREE.Mesh(spokeGeo, darkMat);
    spoke.rotation.z = (i * Math.PI) / 2;
    spinner.add(spoke);
  }
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const pier = new THREE.Mesh(pierGeo, hullMat);
    pier.position.set(Math.cos(ang) * 195, Math.sin(ang) * 195, 0);
    pier.rotation.z = ang;
    spinner.add(pier);
  }

  const hubGeo = track(new THREE.CylinderGeometry(32, 38, 120, 10));
  hubGeo.rotateX(Math.PI / 2);
  group.add(new THREE.Mesh(hubGeo, darkMat));

  const dockLight = new THREE.Mesh(track(new THREE.CylinderGeometry(18, 18, 8, 10)), accentMat);
  dockLight.rotation.x = Math.PI / 2;
  dockLight.position.z = -62;
  group.add(dockLight);

  return { group, spinner };
}

/**
 * Gleaming 3D modern sci-fi tower skyline cluster placed right under Novara & Corvus Prime's IA Barrier
 * so approaching pilots look through the translucent barrier and see architectural spires & traffic beacons!
 */
function buildSciFiCityCrown(
  isNovara: boolean,
  disposables: { dispose: () => void }[],
): THREE.Group {
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const group = new THREE.Group();
  const count = 42;
  const towerGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const towerMat = track(
    new THREE.MeshStandardMaterial({
      color: isNovara ? 0xf1f5f9 : 0x64748b,
      emissive: isNovara ? 0x14b8a6 : 0xf59e0b,
      emissiveIntensity: isNovara ? 0.65 : 0.85,
      roughness: 0.28,
      metalness: 0.72,
    }),
  );
  const inst = new THREE.InstancedMesh(towerGeo, towerMat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const ring = i === 0 ? 0 : i < 14 ? 1 : i < 28 ? 2 : 3;
    const angle = (i * 2.39996) % (Math.PI * 2);
    const radius = ring === 0 ? 0 : ring * 1450 + (i % 4) * 260;
    const h =
      ring === 0
        ? isNovara
          ? 2400
          : 2900
        : (isNovara ? 1450 : 1950) * (1.28 - ring * 0.24) * (0.68 + ((i * 37) % 10) * 0.06);
    const w = ring === 0 ? 480 : 185 + (i % 4) * 75;
    dummy.position.set(Math.cos(angle) * radius, h * 0.45, Math.sin(angle) * radius);
    dummy.scale.set(w, h, w);
    dummy.rotation.set(0, angle, 0);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.frustumCulled = false;
  group.add(inst);

  // Sleek glowing sci-fi orbital sky-ring circling the central citadel spire beneath the IA barrier
  const haloMat = track(
    new THREE.MeshBasicMaterial({
      color: isNovara ? 0x2dd4bf : 0xfbbf24,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const halo = new THREE.Mesh(track(new THREE.TorusGeometry(2800, 32, 6, 40)), haloMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = isNovara ? 1350 : 1750;
  group.add(halo);

  return group;
}

function buildOutlawHubMesh(disposables: { dispose: () => void }[]): {
  group: THREE.Group;
  ring: THREE.Mesh;
} {
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const group = new THREE.Group();

  const rockGeo = track(new THREE.DodecahedronGeometry(340, 2));
  const pos = rockGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const carve = z < -110 && Math.hypot(x, y) < 210 ? 0.42 : 1.0;
    const jag = 0.84 + 0.30 * Math.abs(Math.sin(x * 0.025 + y * 0.031 + z * 0.019));
    pos.setXYZ(i, x * jag, y * jag * 0.86, z * jag * carve);
  }
  rockGeo.computeVertexNormals();

  const rockMat = track(new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.92, metalness: 0.14 }));
  const steelMat = track(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.72 }));
  const neonOrangeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xf97316,
      emissiveIntensity: 1.9,
      roughness: 0.25,
    }),
  );
  const neonCyanMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.6,
      roughness: 0.25,
    }),
  );

  group.add(new THREE.Mesh(rockGeo, rockMat));

  const ring = new THREE.Mesh(track(new THREE.TorusGeometry(135, 11, 8, 22)), steelMat);
  ring.position.set(0, 0, -245);
  group.add(ring);

  const neonRim = new THREE.Mesh(track(new THREE.TorusGeometry(118, 4.5, 6, 22)), neonOrangeMat);
  neonRim.position.set(0, 0, -250);
  group.add(neonRim);

  const spireGeo = track(new THREE.CylinderGeometry(5, 14, 180, 6));
  const beaconGeo = track(new THREE.OctahedronGeometry(14, 0));
  const spireOffsets: [number, number, number, number][] = [
    [-190, 170, -60, 0.35],
    [210, 150, -40, -0.4],
    [0, -220, -110, 0.0],
  ];
  for (const [sx, sy, sz, rz] of spireOffsets) {
    const sp = new THREE.Mesh(spireGeo, steelMat);
    sp.position.set(sx, sy, sz);
    sp.rotation.z = rz;
    group.add(sp);
    const bc = new THREE.Mesh(beaconGeo, sy > 0 ? neonCyanMat : neonOrangeMat);
    bc.position.set(sx, sy + (sy > 0 ? 95 : -95), sz);
    group.add(bc);
  }

  return { group, ring };
}

function buildSurfaceOutpostMesh(
  accentHex: number,
  disposables: { dispose: () => void }[],
): THREE.Group {
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const group = new THREE.Group();

  const concreteMat = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, metalness: 0.18 }));
  const domeMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.42, metalness: 0.55 }));
  const panelMat = track(new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.3, metalness: 0.82 }));
  const glowMat = track(
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  // Elevated hexagonal landing pad deck & armored skirt
  const padBase = new THREE.Mesh(track(new THREE.CylinderGeometry(64, 78, 14, 6)), concreteMat);
  padBase.position.y = 7;
  group.add(padBase);

  const padRim = new THREE.Mesh(track(new THREE.TorusGeometry(56, 2.4, 6, 6)), glowMat);
  padRim.rotation.x = Math.PI / 2;
  padRim.position.y = 14.6;
  group.add(padRim);

  // 6 corner landing guide pylons with glowing caps
  const pylonGeo = track(new THREE.CylinderGeometry(1.6, 2.6, 22, 6));
  const capGeo = track(new THREE.OctahedronGeometry(3.2, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * 62;
    const pz = Math.sin(a) * 62;
    const pylon = new THREE.Mesh(pylonGeo, concreteMat);
    pylon.position.set(px, 11, pz);
    group.add(pylon);
    const cap = new THREE.Mesh(capGeo, glowMat);
    cap.position.set(px, 23.5, pz);
    group.add(cap);
  }

  // Tall holographic landing beacon column
  const guideBeam = new THREE.Mesh(track(new THREE.CylinderGeometry(10, 34, 520, 8, 1, true)), beamMat);
  guideBeam.position.y = 272;
  group.add(guideBeam);

  // Pressurized Research Dept geodesic dome, hab block, solar array & comms spire
  const dome = new THREE.Mesh(track(new THREE.SphereGeometry(30, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)), domeMat);
  dome.position.set(90, 0, -28);
  group.add(dome);

  const hab = new THREE.Mesh(track(new THREE.BoxGeometry(50, 20, 24)), concreteMat);
  hab.position.set(-84, 10, 24);
  group.add(hab);

  const solar = new THREE.Mesh(track(new THREE.BoxGeometry(46, 1.8, 16)), panelMat);
  solar.position.set(-84, 24, 24);
  solar.rotation.x = 0.28;
  group.add(solar);

  const tower = new THREE.Mesh(track(new THREE.CylinderGeometry(2.4, 5.2, 86, 6)), concreteMat);
  tower.position.set(104, 43, 28);
  group.add(tower);

  const towerLight = new THREE.Mesh(track(new THREE.SphereGeometry(5, 8, 8)), glowMat);
  towerLight.position.set(104, 88, 28);
  group.add(towerLight);

  return group;
}

export function createWorldHubsSystem(
  bodies: OrbitalBodyState[],
  isLowPerf = false,
): WorldHubsSystem {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const dockables: DockableLocation[] = [];

  // 1. Planetary IA Barriers & Sci-Fi Skyline Crowns for Novara & Corvus Prime (full-time protected!)
  const barrierGeo = new THREE.SphereGeometry(1, isLowPerf ? 28 : 36, isLowPerf ? 18 : 24);
  disposables.push(barrierGeo);

  const barriers: {
    planetId: PlanetKind;
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    cityCrown: THREE.Group;
    impact: number;
  }[] = [];

  // 2. Orbital Trade Rings above populated worlds' IA Barriers
  const orbitalRings: {
    planetId: PlanetKind;
    dock: DockableLocation;
    meshGroup: THREE.Group;
    spinner: THREE.Group;
  }[] = [];

  for (const body of bodies) {
    if (body.def.hasPlanetaryBarrier) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: BARRIER_VERT,
        fragmentShader: BARRIER_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        uniforms: {
          uTime: { value: 0 },
          uImpact: { value: 0 },
          uImpactDir: { value: new THREE.Vector3(0, 1, 0) },
          uColor: { value: new THREE.Color(body.def.accentHex) },
          uVisibility: { value: 1 },
        },
      });
      disposables.push(mat);
      const mesh = new THREE.Mesh(barrierGeo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      group.add(mesh);

      const cityCrown = buildSciFiCityCrown(body.def.id === 'novara', disposables);
      cityCrown.visible = false;
      group.add(cityCrown);

      barriers.push({ planetId: body.def.id, mesh, mat, cityCrown, impact: 0 });

      const builtRing = buildOrbitalTradeRing(
        new THREE.Color(body.def.accentHex).getHex(),
        disposables,
      );
      builtRing.group.frustumCulled = false;
      group.add(builtRing.group);

      const dock: DockableLocation = {
        id: `ring_${body.def.id}`,
        name: body.def.orbitalRingName ?? `${body.def.name} Trade Ring`,
        subtitle: `Orbital commerce hub above ${body.def.name}'s full-time Planetary IA Barrier`,
        kind: 'orbital_ring',
        planetId: body.def.id,
        worldPos: new THREE.Vector3(),
        worldVel: new THREE.Vector3(),
        dockRadius: 1700,
        accentHex: body.def.accentHex,
      };
      dockables.push(dock);
      orbitalRings.push({
        planetId: body.def.id,
        dock,
        meshGroup: builtRing.group,
        spinner: builtRing.spinner,
      });
    }
  }

  // 3. Knowhere-style Outlaw Hub ("Kestrel Hollow") in the Shattered Belt
  const outlawBuilt = buildOutlawHubMesh(disposables);
  outlawBuilt.group.frustumCulled = false;
  group.add(outlawBuilt.group);

  const beltMidR = (ASTEROID_BELT_INNER_RS + ASTEROID_BELT_OUTER_RS) * 0.5 * RS;
  const outlawAngle = 1.15;
  const outlawHub: DockableLocation = {
    id: 'outlaw_hub',
    name: 'Kestrel Hollow',
    subtitle: 'Shattered Belt outlaw scrap hub — unlicensed upgrades, bounties & shady runs',
    kind: 'outlaw_hub',
    worldPos: new THREE.Vector3(Math.cos(outlawAngle) * beltMidR, 120, Math.sin(outlawAngle) * beltMidR),
    worldVel: new THREE.Vector3(0, 0, 0),
    dockRadius: 1700,
    accentHex: '#fb923c',
  };
  dockables.push(outlawHub);

  // 4. Frontier Surface Outposts & Landing Pads (Adrian, Arrakis, Pyros, Aurelia, Cryos)
  const outposts: {
    planetId: PlanetKind;
    dock: DockableLocation;
    meshGroup: THREE.Group;
    surfaceDir: THREE.Vector3;
  }[] = [];

  for (const body of bodies) {
    if (body.def.isLandable) {
      const built = buildSurfaceOutpostMesh(
        new THREE.Color(body.def.accentHex).getHex(),
        disposables,
      );
      built.visible = false;
      group.add(built);

      const bx = body.pos.x;
      const bz = body.pos.z;
      const len = Math.sqrt(bx * bx + bz * bz) || 1;
      const toSunX = -bx / len;
      const toSunZ = -bz / len;
      const tangX = -toSunZ;
      const tangZ = toSunX;
      const surfaceDir = new THREE.Vector3(
        toSunX * 0.16 + tangX * 0.91,
        0.35,
        toSunZ * 0.16 + tangZ * 0.91,
      ).normalize();

      const dock: DockableLocation = {
        id: `outpost_${body.def.id}`,
        name: body.def.outpostName ?? `${body.def.name} Surface Outpost`,
        subtitle: `Accessible surface landing pad & Research Dept relay on ${body.def.name}`,
        kind: 'surface_outpost',
        planetId: body.def.id,
        worldPos: new THREE.Vector3(),
        worldVel: new THREE.Vector3(),
        dockRadius: 1900,
        accentHex: body.def.accentHex,
      };
      dockables.push(dock);
      outposts.push({ planetId: body.def.id, dock, meshGroup: built, surfaceDir });
    }
  }

  // 5. 1-Draw-Call Instanced 3D Surface Rock & Outcrop Scatter for rich close-range landing detail!
  const scatterCount = isLowPerf ? 84 : 148;
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rPos = rockGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const scaleY = vy > 0 ? 1.45 : 0.72;
    const jitter = 0.8 + 0.35 * Math.abs(Math.sin(vx * 4.3 + vz * 3.1));
    rPos.setXYZ(i, vx * jitter, vy * scaleY, vz * jitter);
  }
  rockGeo.computeVertexNormals();
  disposables.push(rockGeo);

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x8a522c,
    roughness: 0.9,
    metalness: 0.12,
  });
  disposables.push(rockMat);

  const scatterMesh = new THREE.InstancedMesh(rockGeo, rockMat, scatterCount);
  scatterMesh.frustumCulled = false;
  scatterMesh.visible = false;
  group.add(scatterMesh);

  // Precompute deterministic rock grid offsets around the local tangent plane
  const rockSeeds = new Float32Array(scatterCount * 5);
  for (let i = 0; i < scatterCount; i++) {
    const h1 = Math.abs(Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(i * 269.5 + 183.3) * 43758.5453) % 1;
    const h3 = Math.abs(Math.sin(i * 419.2 + 97.1) * 43758.5453) % 1;
    const angle = h1 * Math.PI * 2;
    const dist = 75 + Math.pow(h2, 0.78) * 1850;
    rockSeeds[i * 5 + 0] = Math.cos(angle) * dist;
    rockSeeds[i * 5 + 1] = Math.sin(angle) * dist;
    rockSeeds[i * 5 + 2] = 6 + h3 * 22; // base horizontal radius
    rockSeeds[i * 5 + 3] = 5 + (1 - h3 * 0.5) * 28; // height
    rockSeeds[i * 5 + 4] = h1 * Math.PI * 2; // yaw
  }

  let scatterPlanetId = '';
  const _rel = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _qAlign = new THREE.Quaternion();
  const _qYaw = new THREE.Quaternion();
  const _localUp = new THREE.Vector3();
  const _tangX = new THREE.Vector3();
  const _tangZ = new THREE.Vector3();
  const _surfCenter = new THREE.Vector3();
  const _rockPos = new THREE.Vector3();
  const _rockScale = new THREE.Vector3();
  const _rockMat4 = new THREE.Matrix4();
  const _refAxis = new THREE.Vector3();

  const system: WorldHubsSystem = {
    group,
    dockables,
    outlawHub,

    triggerBarrierImpact(planetId, normal) {
      const b = barriers.find((item) => item.planetId === planetId);
      if (b) {
        b.impact = 1.0;
        b.mat.uniforms.uImpactDir.value.set(normal.x, normal.y, normal.z).normalize();
      }
    },

    findNearestDockable(shipPos) {
      let best: DockableLocation | null = null;
      let bestDist = Infinity;
      for (const d of dockables) {
        const dist = shipPos.distanceTo(d.worldPos);
        if (dist < d.dockRadius && dist < bestDist) {
          bestDist = dist;
          best = d;
        }
      }
      return best ? { dock: best, distance: bestDist } : null;
    },

    isOverLandingPad(shipPos, planetId) {
      const op = outposts.find((o) => o.planetId === planetId);
      if (!op) return false;
      return shipPos.distanceTo(op.dock.worldPos) < 2200;
    },

    update(dt, time, camPos, shipPos, allBodies, nearBody, surfaceDetailFactor, altitude) {
      // 1. Update Full-Time Planetary IA Barriers & 3D Sci-Fi City Crowns (Novara & Corvus Prime)
      for (const b of barriers) {
        const body = allBodies.find((item) => item.def.id === b.planetId);
        if (!body) continue;
        b.impact = Math.max(0, b.impact - dt * 1.4);
        _rel.set(body.pos.x, body.pos.y, body.pos.z).sub(camPos);
        const dist = _rel.length();
        const k = compress(_rel);
        const barrierR = body.def.radius * (1 + body.def.barrierAltRatio);

        b.mesh.visible = dist < body.def.radius * 9.0;
        if (b.mesh.visible) {
          b.mesh.position.copy(_rel).multiplyScalar(k);
          b.mesh.scale.setScalar(barrierR * k);
          const proximityVis = Math.max(
            0.30,
            1 - Math.max(0, dist - body.def.radius * 2.2) / (body.def.radius * 6.5),
          );
          b.mat.uniforms.uTime.value = time;
          b.mat.uniforms.uImpact.value = b.impact;
          b.mat.uniforms.uVisibility.value = proximityVis;
        }

        // Show 3D sci-fi tower skyline beneath the barrier whenever approaching Novara or Corvus Prime!
        const showCrown = nearBody.def.id === b.planetId && dist < body.def.radius * 2.6;
        b.cityCrown.visible = showCrown;
        if (showCrown) {
          _localUp
            .set(shipPos.x - body.pos.x, shipPos.y - body.pos.y, shipPos.z - body.pos.z)
            .normalize();
          const crownR = body.def.radius + 80;
          _surfCenter
            .set(
              body.pos.x + _localUp.x * crownR,
              body.pos.y + _localUp.y * crownR,
              body.pos.z + _localUp.z * crownR,
            )
            .sub(camPos);
          b.cityCrown.position.copy(_surfCenter);
          _qAlign.setFromUnitVectors(_up, _localUp);
          b.cityCrown.quaternion.copy(_qAlign);
        }
      }

      // 2. Update Orbital Trade Rings (above Novara & Corvus Prime's IA Barriers)
      for (const r of orbitalRings) {
        const body = allBodies.find((item) => item.def.id === r.planetId);
        if (!body) continue;
        const bx = body.pos.x;
        const bz = body.pos.z;
        const len = Math.sqrt(bx * bx + bz * bz) || 1;
        const toSunX = -bx / len;
        const toSunZ = -bz / len;
        const tangX = -toSunZ;
        const tangZ = toSunX;
        const ringAltMult = 1 + body.def.barrierAltRatio + 0.28;
        const dirX = toSunX * 0.20 + tangX * 0.90;
        const dirY = 0.36;
        const dirZ = toSunZ * 0.20 + tangZ * 0.90;
        const dLen = Math.sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ) || 1;
        const distFromCenter = body.def.radius * ringAltMult;

        r.dock.worldPos.set(
          body.pos.x + (dirX / dLen) * distFromCenter,
          body.pos.y + (dirY / dLen) * distFromCenter,
          body.pos.z + (dirZ / dLen) * distFromCenter,
        );
        r.dock.worldVel.set(body.vel.x, body.vel.y, body.vel.z);

        _rel.copy(r.dock.worldPos).sub(camPos);
        const dCam = _rel.length();
        const k = compress(_rel);
        r.meshGroup.visible = dCam < 3.5e6;
        if (r.meshGroup.visible) {
          r.meshGroup.position.copy(_rel).multiplyScalar(k);
          r.meshGroup.scale.setScalar(k);
          r.meshGroup.lookAt(
            (body.pos.x - camPos.x) * k,
            (body.pos.y - camPos.y) * k,
            (body.pos.z - camPos.z) * k,
          );
          r.spinner.rotation.z = time * 0.14;
        }
      }

      // 3. Update Kestrel Hollow Outlaw Hub in Shattered Belt
      _rel.copy(outlawHub.worldPos).sub(camPos);
      const dOutlaw = _rel.length();
      const kOut = compress(_rel);
      outlawBuilt.group.visible = dOutlaw < 4.5e6;
      if (outlawBuilt.group.visible) {
        outlawBuilt.group.position.copy(_rel).multiplyScalar(kOut);
        outlawBuilt.group.scale.setScalar(kOut);
        outlawBuilt.ring.rotation.z = time * 0.22;
      }

      // 4. Update Accessible Frontier Surface Outposts
      for (const op of outposts) {
        const body = allBodies.find((item) => item.def.id === op.planetId);
        if (!body) continue;
        const padRadius = body.def.radius + body.def.terrainAmplitude * 0.50;
        op.dock.worldPos.set(
          body.pos.x + op.surfaceDir.x * padRadius,
          body.pos.y + op.surfaceDir.y * padRadius,
          body.pos.z + op.surfaceDir.z * padRadius,
        );
        op.dock.worldVel.set(body.vel.x, body.vel.y, body.vel.z);

        const isNearPlanet = nearBody.def.id === op.planetId;
        const dShip = shipPos.distanceTo(op.dock.worldPos);
        op.meshGroup.visible = isNearPlanet && (surfaceDetailFactor > 0.06 || dShip < 18000);
        if (op.meshGroup.visible) {
          _rel.copy(op.dock.worldPos).sub(camPos);
          op.meshGroup.position.copy(_rel);
          _qAlign.setFromUnitVectors(_up, op.surfaceDir);
          op.meshGroup.quaternion.copy(_qAlign);
        }
      }

      // 5. Update Low-Altitude 3D Terrain Rock & Outcrop Scatter on landable worlds (1 single draw call!)
      const showScatter = nearBody.def.isLandable && altitude < 3000 && surfaceDetailFactor > 0.22;
      scatterMesh.visible = showScatter;
      if (showScatter) {
        if (scatterPlanetId !== nearBody.def.id) {
          scatterPlanetId = nearBody.def.id;
          rockMat.color.set(nearBody.def.rockTintHex);
        }
        _localUp
          .set(shipPos.x - nearBody.pos.x, shipPos.y - nearBody.pos.y, shipPos.z - nearBody.pos.z)
          .normalize();
        // Snap anchor to a coarse planet-fixed angular grid (~1600m) so rocks stay anchored to ground as you fly!
        const gridStep = 1600 / nearBody.def.radius;
        const theta = Math.round(Math.atan2(_localUp.z, _localUp.x) / gridStep) * gridStep;
        const phi = Math.round(Math.asin(Math.max(-0.98, Math.min(0.98, _localUp.y))) / gridStep) * gridStep;
        const cosP = Math.cos(phi);
        _localUp.set(Math.cos(theta) * cosP, Math.sin(phi), Math.sin(theta) * cosP).normalize();

        _refAxis.set(Math.abs(_localUp.y) < 0.9 ? 0 : 1, Math.abs(_localUp.y) < 0.9 ? 1 : 0, 0);
        _tangX.crossVectors(_refAxis, _localUp).normalize();
        _tangZ.crossVectors(_localUp, _tangX).normalize();
        _qAlign.setFromUnitVectors(_up, _localUp);

        const baseR = nearBody.def.radius + nearBody.def.terrainAmplitude * 0.44;
        const fadeScale = Math.min(1, Math.max(0.25, (3000 - altitude) / 1400));

        for (let i = 0; i < scatterCount; i++) {
          const ox = rockSeeds[i * 5 + 0];
          const oz = rockSeeds[i * 5 + 1];
          const rw = rockSeeds[i * 5 + 2] * fadeScale;
          const rh = rockSeeds[i * 5 + 3] * fadeScale;
          const yaw = rockSeeds[i * 5 + 4];

          // Project point onto sphere curvature so distant outcrops sit solidly in the ground
          _surfCenter
            .copy(_localUp)
            .multiplyScalar(baseR)
            .addScaledVector(_tangX, ox)
            .addScaledVector(_tangZ, oz)
            .normalize()
            .multiplyScalar(baseR + rh * 0.15);

          _rockPos.set(
            nearBody.pos.x + _surfCenter.x - camPos.x,
            nearBody.pos.y + _surfCenter.y - camPos.y,
            nearBody.pos.z + _surfCenter.z - camPos.z,
          );
          _qYaw.setFromAxisAngle(_up, yaw);
          _qYaw.premultiply(_qAlign);
          _rockScale.set(rw, rh, rw * 0.9);
          _rockMat4.compose(_rockPos, _qYaw, _rockScale);
          scatterMesh.setMatrixAt(i, _rockMat4);
        }
        scatterMesh.instanceMatrix.needsUpdate = true;
      }
    },

    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };

  return system;
}
