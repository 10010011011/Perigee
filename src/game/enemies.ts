import * as THREE from 'three';
import { computeNeutralizationRate } from './iaField';
import type { OrbitalBodyState } from './physics';
import { ASTEROID_BELT_INNER_RS, ASTEROID_BELT_OUTER_RS, RS } from './planets';

/**
 * Shootable Enemies Everywhere + Ambient Neutral Traffic + Arrakis Native IA Creatures.
 * - Low-poly composite procedural meshes (4-7 distinct parts, varied roughness/metalness, zero single-primitive placeholders)
 * - 4 distinct hostile AI policies (Chaser/Swarmer, Orbiter/Strafe, Line-of-Sight Charger, Low-Alt Desert Manta)
 * - Enemy IA Fields block long-range gunfire until player activates IA Field & closes inside attack range to breach them
 * - Attack token pool (max 3 simultaneous shooters) + visible firing windup telegraph + 0.35s KO tumble/dissolve
 */

export type ActorArchetype = 'scavenger' | 'gunship' | 'aegis' | 'creature' | 'neutral';

export interface SpaceActor {
  id: number;
  archetype: ActorArchetype;
  label: string;
  hostile: boolean;
  hasIaField: boolean;
  active: boolean;
  dying: boolean;
  deathTimer: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  quat: THREE.Quaternion;
  hp: number;
  maxHp: number;
  /** 0..1 current enemy IA shield strength. Shots bounce off while > 0.01 */
  iaShield: number;
  /** Range player must enter with IA Field active to neutralize this enemy's shield */
  neutralizeRange: number;
  /** Range at which enemy opens fire (wider than neutralizeRange so player must fly INTO attack range!) */
  attackRange: number;
  radius: number;
  bounty: number;
  hitFlash: number;
  shieldFlash: number;
  /** Telegraph charge timer before releasing a burst */
  windupTimer: number;
  fireCooldown: number;
  orbitDir: number;
  orbitSeed: number;
  chargePhase: number;
  sectorHint: string;
  // Visual handles
  group: THREE.Group;
  shieldMesh?: THREE.Mesh;
  shieldMat?: THREE.ShaderMaterial;
  telegraphMesh?: THREE.Mesh;
  wingLeft?: THREE.Object3D;
  wingRight?: THREE.Object3D;
  bodyMat: THREE.MeshStandardMaterial;
}

const ENEMY_SHIELD_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
void main() {
  vP = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const ENEMY_SHIELD_FRAG = /* glsl */ `
uniform float uTime;
uniform float uStrength; // 0..1
uniform float uFlash;
uniform vec3 uColor;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;

const vec2 HR = vec2(1.0, 1.7320508);
float hexEdge(vec2 p) {
  vec2 h = HR * 0.5;
  vec2 a = mod(p, HR) - h;
  vec2 b = mod(p - h, HR) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  vec2 q = abs(gv);
  return smoothstep(0.80, 0.95, max(dot(q, vec2(0.5, 0.8660254)), q.x) / 0.5);
}

void main() {
  if (uStrength <= 0.01) discard;
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.9);
  vec2 uv = vec2(atan(vP.z, vP.x) * 2.4, acos(clamp(vP.y, -1.0, 1.0)) * 4.4);
  float hex = hexEdge(uv + vec2(0.0, -uTime * 0.35));
  float erodeFlicker = uStrength < 0.45 ? (0.55 + 0.45 * sin(uTime * 24.0 + vP.y * 8.0)) : 1.0;
  vec3 col = mix(uColor, vec3(1.0, 0.95, 0.82), uFlash * 0.75 + hex * 0.35);
  float alpha = clamp((fres * 0.48 + hex * 0.30 + uFlash * 0.42) * (0.35 + 0.65 * uStrength) * erodeFlicker, 0.0, 0.85);
  gl_FragColor = vec4(col * (0.9 + uFlash * 1.4), alpha);
}
`;

export interface ActorSystemCallbacks {
  onEnemyFire: (origin: THREE.Vector3, dir: THREE.Vector3, baseVel: THREE.Vector3, speed: number, damage: number) => void;
  onShieldBreached: (actor: SpaceActor) => void;
  onActorKilled: (actor: SpaceActor) => void;
}

export interface EnemyManager {
  group: THREE.Group;
  actors: SpaceActor[];
  lockedTarget: SpaceActor | null;
  isNeutralizingAny: boolean;
  repopulateSector: (
    shipPos: THREE.Vector3,
    frameVel: THREE.Vector3,
    nearBody: OrbitalBodyState,
    inAtmo: boolean,
    sectorTag: string,
  ) => void;
  update: (
    dt: number,
    time: number,
    shipPos: THREE.Vector3,
    shipVel: THREE.Vector3,
    shipFwd: THREE.Vector3,
    camPos: THREE.Vector3,
    frameVel: THREE.Vector3,
    nearBody: OrbitalBodyState,
    atmoFactor: number,
    playerIaActive: boolean,
    iaUpgradeLevel: number,
    graceActive: boolean,
    iaSystemEnabled: boolean,
    callbacks: ActorSystemCallbacks,
  ) => void;
  hitActor: (
    actor: SpaceActor,
    damage: number,
    iaSystemEnabled?: boolean,
  ) => { blockedByIa: boolean; killed: boolean };
  dispose: () => void;
}

function buildCompositeMesh(
  archetype: ActorArchetype,
  disposables: { dispose: () => void }[],
): {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  shieldMesh?: THREE.Mesh;
  shieldMat?: THREE.ShaderMaterial;
  telegraphMesh?: THREE.Mesh;
  wingLeft?: THREE.Object3D;
  wingRight?: THREE.Object3D;
} {
  const group = new THREE.Group();
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const darkTrimMat = track(new THREE.MeshStandardMaterial({ color: 0x1e242e, roughness: 0.72, metalness: 0.35 }));
  const alloyMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.82 }));
  let bodyMat: THREE.MeshStandardMaterial;
  let wingLeft: THREE.Object3D | undefined;
  let wingRight: THREE.Object3D | undefined;
  let shieldMesh: THREE.Mesh | undefined;
  let shieldMat: THREE.ShaderMaterial | undefined;
  let telegraphMesh: THREE.Mesh | undefined;

  if (archetype === 'scavenger') {
    // Nimble rust-red pirate raider (5 composite parts)
    bodyMat = track(new THREE.MeshStandardMaterial({ color: 0xb9382c, roughness: 0.58, metalness: 0.32 }));
    const core = new THREE.Mesh(track(new THREE.ConeGeometry(2.1, 8.2, 5)), bodyMat);
    core.rotation.x = -Math.PI / 2;
    group.add(core);
    const cockpit = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.7, 1.0, 2.8)),
      track(new THREE.MeshStandardMaterial({ color: 0x111927, roughness: 0.14, metalness: 0.2 })),
    );
    cockpit.position.set(0, 0.8, -0.5);
    group.add(cockpit);
    const wingGeo = track(new THREE.BoxGeometry(7.8, 0.28, 2.2));
    const wings = new THREE.Mesh(wingGeo, darkTrimMat);
    wings.position.set(0, -0.1, 0.9);
    group.add(wings);
    const podGeo = track(new THREE.CylinderGeometry(0.45, 0.55, 3.6, 8));
    podGeo.rotateX(Math.PI / 2);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(podGeo, alloyMat);
      p.position.set(s * 3.4, -0.1, 0.4);
      group.add(p);
    }
    const glow = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.75, 8, 8)),
      track(new THREE.MeshBasicMaterial({ color: 0xff7b39 })),
    );
    glow.position.set(0, 0, 4.1);
    group.add(glow);
  } else if (archetype === 'gunship') {
    // Cartel IA-shielded twin-boom gunship (6 composite parts)
    bodyMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2c59, roughness: 0.45, metalness: 0.55 }));
    const hull = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 2.2, 9.2)), bodyMat);
    group.add(hull);
    const prow = new THREE.Mesh(track(new THREE.ConeGeometry(2.5, 4.4, 6)), alloyMat);
    prow.rotation.x = -Math.PI / 2;
    prow.position.set(0, 0, -6.5);
    group.add(prow);
    const boomGeo = track(new THREE.BoxGeometry(1.5, 1.3, 10.5));
    for (const s of [-1, 1]) {
      const boom = new THREE.Mesh(boomGeo, darkTrimMat);
      boom.position.set(s * 4.2, -0.2, 0.4);
      group.add(boom);
    }
    const bridge = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.8, 1.1, 3.2)),
      track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.8, roughness: 0.2 })),
    );
    bridge.position.set(0, 1.5, -1.2);
    group.add(bridge);
    const engine = new THREE.Mesh(
      track(new THREE.BoxGeometry(3.4, 1.1, 0.6)),
      track(new THREE.MeshBasicMaterial({ color: 0xc084fc })),
    );
    engine.position.set(0, 0, 4.8);
    group.add(engine);
  } else if (archetype === 'aegis') {
    // Heavy Aegis Interceptor — angular gold-obsidian delta cruiser (6 composite parts)
    bodyMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.72 }));
    const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.78 }));
    const main = new THREE.Mesh(track(new THREE.OctahedronGeometry(4.4, 0)), bodyMat);
    main.scale.set(1.3, 0.52, 2.4);
    group.add(main);
    const bladeGeo = track(new THREE.BoxGeometry(12.5, 0.4, 3.4));
    const blades = new THREE.Mesh(bladeGeo, goldMat);
    blades.position.set(0, 0, 1.4);
    group.add(blades);
    const finGeo = track(new THREE.BoxGeometry(0.45, 4.2, 5.2));
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(finGeo, darkTrimMat);
      fin.position.set(s * 3.8, 1.2, 2.2);
      fin.rotation.z = s * -0.35;
      group.add(fin);
    }
    const coreEye = new THREE.Mesh(
      track(new THREE.SphereGeometry(1.1, 10, 10)),
      track(new THREE.MeshBasicMaterial({ color: 0xfbbf24 })),
    );
    coreEye.position.set(0, 0.4, -7.8);
    group.add(coreEye);
  } else if (archetype === 'creature') {
    // Arrakis Native IA Creature ("Kagomite Manta") — undulating desert sky-leviathan (7 composite parts)
    bodyMat = track(new THREE.MeshStandardMaterial({ color: 0x7c4a1c, roughness: 0.78, metalness: 0.14 }));
    const carapaceMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xd99430,
        emissive: 0xb45309,
        emissiveIntensity: 0.55,
        roughness: 0.32,
        metalness: 0.42,
      }),
    );
    const torso = new THREE.Mesh(track(new THREE.ConeGeometry(4.2, 16.0, 6)), bodyMat);
    torso.rotation.x = -Math.PI / 2;
    torso.scale.set(1.25, 0.45, 1.0);
    group.add(torso);

    const head = new THREE.Mesh(track(new THREE.DodecahedronGeometry(3.2, 0)), carapaceMat);
    head.scale.set(1.15, 0.55, 1.3);
    head.position.set(0, 0.2, -6.8);
    group.add(head);

    const wingGeo = track(new THREE.ConeGeometry(6.5, 14.0, 4));
    wingGeo.rotateZ(Math.PI / 2);
    wingGeo.scale(1.0, 0.18, 0.85);

    const leftPivot = new THREE.Group();
    leftPivot.position.set(-2.4, 0, -0.6);
    const lw = new THREE.Mesh(wingGeo, bodyMat);
    lw.position.set(-6.4, 0, 1.2);
    leftPivot.add(lw);
    group.add(leftPivot);
    wingLeft = leftPivot;

    const rightPivot = new THREE.Group();
    rightPivot.position.set(2.4, 0, -0.6);
    const rw = new THREE.Mesh(wingGeo, bodyMat);
    rw.rotation.y = Math.PI;
    rw.position.set(6.4, 0, 1.2);
    rightPivot.add(rw);
    group.add(rightPivot);
    wingRight = rightPivot;

    // Glowing Kagomite-gold dorsal crystal spines
    const spineGeo = track(new THREE.OctahedronGeometry(1.1, 0));
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(spineGeo, carapaceMat);
      sp.position.set(0, 1.4 - i * 0.2, -3.5 + i * 3.8);
      group.add(sp);
    }
    const tail = new THREE.Mesh(track(new THREE.ConeGeometry(1.0, 11.0, 5)), darkTrimMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, -0.2, 11.5);
    group.add(tail);
  } else {
    // Ambient Neutral Freighter / Shuttle (5 composite parts, calm white-cyan livery)
    bodyMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.48, metalness: 0.42 }));
    const cargo = new THREE.Mesh(track(new THREE.BoxGeometry(5.5, 4.2, 16.0)), bodyMat);
    group.add(cargo);
    const podMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.4 }));
    const podGeo = track(new THREE.BoxGeometry(2.6, 2.8, 4.8));
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(podGeo, podMat);
      c.position.set(s * 4.2, -0.4, 1.5);
      group.add(c);
    }
    const prow = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 2.4, 4.0)), alloyMat);
    prow.position.set(0, 0.8, -9.5);
    group.add(prow);
    const nav = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.95, 8, 8)),
      track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 })),
    );
    nav.position.set(0, 2.6, -9.8);
    group.add(nav);
  }

  // Translucent hexagonal enemy IA Field shell for shielded archetypes
  if (archetype === 'gunship' || archetype === 'aegis' || archetype === 'creature') {
    const shieldRadius = archetype === 'creature' ? 18.5 : archetype === 'aegis' ? 12.8 : 11.2;
    const shieldHexColor =
      archetype === 'creature' ? 0xf59e0b : archetype === 'aegis' ? 0xf97316 : 0xa855f7;
    shieldMat = track(
      new THREE.ShaderMaterial({
        vertexShader: ENEMY_SHIELD_VERT,
        fragmentShader: ENEMY_SHIELD_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uStrength: { value: 1 },
          uFlash: { value: 0 },
          uColor: { value: new THREE.Color(shieldHexColor) },
        },
      }),
    );
    shieldMesh = new THREE.Mesh(track(new THREE.IcosahedronGeometry(shieldRadius, 1)), shieldMat);
    shieldMesh.renderOrder = 6;
    group.add(shieldMesh);
  }

  // Visible firing windup telegraph orb on nose for hostile actors
  if (archetype !== 'neutral') {
    telegraphMesh = new THREE.Mesh(
      track(new THREE.SphereGeometry(1.4, 8, 8)),
      track(
        new THREE.MeshBasicMaterial({
          color: archetype === 'creature' ? 0xfbbf24 : 0xff4d2e,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    telegraphMesh.position.set(0, 0, archetype === 'creature' ? -9.5 : -6.2);
    telegraphMesh.visible = false;
    group.add(telegraphMesh);
  }

  return { group, bodyMat, shieldMesh, shieldMat, telegraphMesh, wingLeft, wingRight };
}

function getArchetypeSpec(archetype: ActorArchetype) {
  switch (archetype) {
    case 'scavenger':
      return {
        label: 'Scavenger Raider',
        hostile: true,
        hasIaField: false,
        hp: 44,
        radius: 11,
        neutralizeRange: 0,
        attackRange: 540,
        bounty: 95,
      };
    case 'gunship':
      return {
        label: 'Cartel IA Gunship',
        hostile: true,
        hasIaField: true,
        hp: 78,
        radius: 15,
        neutralizeRange: 300,
        attackRange: 520,
        bounty: 210,
      };
    case 'aegis':
      return {
        label: 'Aegis Interceptor',
        hostile: true,
        hasIaField: true,
        hp: 105,
        radius: 16,
        neutralizeRange: 320,
        attackRange: 580,
        bounty: 310,
      };
    case 'creature':
      return {
        label: 'Arrakis Kagomite Manta',
        hostile: true,
        hasIaField: true,
        hp: 95,
        radius: 22,
        neutralizeRange: 360,
        attackRange: 560,
        bounty: 340,
      };
    case 'neutral':
    default:
      return {
        label: 'Orbital Freighter',
        hostile: false,
        hasIaField: false,
        hp: 200,
        radius: 18,
        neutralizeRange: 0,
        attackRange: 0,
        bounty: 0,
      };
  }
}

export function createEnemyManager(): EnemyManager {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const actors: SpaceActor[] = [];

  // Fixed pre-allocated pool (14 total actors: 4 scavengers, 3 gunships, 2 aegis, 3 arrakis creatures, 2 neutral shuttles)
  const poolLayout: ActorArchetype[] = [
    'scavenger',
    'scavenger',
    'scavenger',
    'scavenger',
    'gunship',
    'gunship',
    'gunship',
    'aegis',
    'aegis',
    'creature',
    'creature',
    'creature',
    'neutral',
    'neutral',
  ];

  poolLayout.forEach((archetype, idx) => {
    const spec = getArchetypeSpec(archetype);
    const built = buildCompositeMesh(archetype, disposables);
    built.group.visible = false;
    group.add(built.group);

    actors.push({
      id: idx + 1,
      archetype,
      label: spec.label,
      hostile: spec.hostile,
      hasIaField: spec.hasIaField,
      active: false,
      dying: false,
      deathTimer: 0,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      hp: spec.hp,
      maxHp: spec.hp,
      iaShield: spec.hasIaField ? 1 : 0,
      neutralizeRange: spec.neutralizeRange,
      attackRange: spec.attackRange,
      radius: spec.radius,
      bounty: spec.bounty,
      hitFlash: 0,
      shieldFlash: 0,
      windupTimer: 0,
      fireCooldown: 1.8 + idx * 0.4,
      orbitDir: idx % 2 === 0 ? 1 : -1,
      orbitSeed: idx * 1.37,
      chargePhase: 0,
      sectorHint: 'adrian',
      ...built,
    });
  });

  const _toPlayer = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _localUp = new THREE.Vector3();
  const _desiredVel = new THREE.Vector3();
  const _lookMat = new THREE.Matrix4();
  const _targetPos = new THREE.Vector3();
  const _fireDir = new THREE.Vector3();

  let respawnCheckAccum = 0;

  const spawnActorNear = (
    actor: SpaceActor,
    anchorPos: THREE.Vector3,
    frameVel: THREE.Vector3,
    minDist: number,
    maxDist: number,
    sectorHint: string,
    nearBody?: OrbitalBodyState,
    lowAltSurface = false,
  ): void => {
    const spec = getArchetypeSpec(actor.archetype);
    actor.active = true;
    actor.dying = false;
    actor.deathTimer = 0;
    actor.hp = spec.hp;
    actor.maxHp = spec.hp;
    actor.iaShield = spec.hasIaField ? 1 : 0;
    actor.hitFlash = 0;
    actor.shieldFlash = 0;
    actor.windupTimer = 0;
    actor.fireCooldown = 1.6 + Math.random() * 2.2;
    actor.sectorHint = sectorHint;

    const dist = minDist + Math.random() * (maxDist - minDist);
    const angle = Math.random() * Math.PI * 2;
    if (lowAltSurface && nearBody) {
      _localUp.copy(anchorPos).sub(nearBody.pos as unknown as THREE.Vector3).normalize();
      _right.crossVectors(_localUp, Math.abs(_localUp.y) < 0.9 ? _up : new THREE.Vector3(1, 0, 0)).normalize();
      const tangZ = _targetPos.crossVectors(_right, _localUp).normalize();
      const alt = nearBody.def.radius * (1 + nearBody.def.flightFloorRatio) + 180 + Math.random() * 480;
      actor.pos
        .copy(anchorPos)
        .addScaledVector(_right, Math.cos(angle) * dist)
        .addScaledVector(tangZ, Math.sin(angle) * dist);
      // Project onto low-altitude desert shell above dunes
      actor.pos
        .sub(nearBody.pos as unknown as THREE.Vector3)
        .normalize()
        .multiplyScalar(alt)
        .add(nearBody.pos as unknown as THREE.Vector3);
    } else {
      const elev = (Math.random() - 0.5) * 0.45;
      actor.pos.set(
        anchorPos.x + Math.cos(angle) * dist,
        anchorPos.y + Math.sin(elev) * dist * 0.5,
        anchorPos.z + Math.sin(angle) * dist,
      );
    }

    actor.vel.copy(frameVel);
    actor.group.scale.setScalar(1);
    actor.group.visible = true;
  };

  const manager: EnemyManager = {
    group,
    actors,
    lockedTarget: null,
    isNeutralizingAny: false,

    repopulateSector(shipPos, frameVel, nearBody, inAtmo, sectorTag) {
      const isArrakisAtmo = nearBody.def.id === 'arrakis' && inAtmo;
      const isBelt = sectorTag === 'belt' || sectorTag === 'outlaw_hub';

      for (const a of actors) {
        a.active = false;
        a.dying = false;
        a.group.visible = false;
      }

      if (isArrakisAtmo) {
        // Arrakis low-altitude desert: spawn native Kagomite IA Creatures!
        let spawnedCreatures = 0;
        for (const a of actors) {
          if (a.archetype === 'creature' && spawnedCreatures < 3) {
            spawnActorNear(a, shipPos, frameVel, 420, 820, 'arrakis', nearBody, true);
            spawnedCreatures++;
          }
        }
      } else {
        // Orbital / Belt / Station space: mix of unshielded Scavengers, IA Gunships, Aegis Interceptors, and Neutral Shuttles
        let scav = 0;
        let gun = 0;
        let aeg = 0;
        let neu = 0;
        const maxScav = isBelt ? 4 : 2;
        const maxGun = isBelt ? 3 : 2;
        const maxAeg = isBelt ? 2 : 1;
        const maxNeu = inAtmo ? 0 : 2;

        for (const a of actors) {
          if (a.archetype === 'scavenger' && scav < maxScav) {
            spawnActorNear(a, shipPos, frameVel, 520, 1250, sectorTag);
            scav++;
          } else if (a.archetype === 'gunship' && gun < maxGun) {
            spawnActorNear(a, shipPos, frameVel, 620, 1450, sectorTag);
            gun++;
          } else if (a.archetype === 'aegis' && aeg < maxAeg) {
            spawnActorNear(a, shipPos, frameVel, 820, 1650, sectorTag);
            aeg++;
          } else if (a.archetype === 'neutral' && neu < maxNeu) {
            spawnActorNear(a, shipPos, frameVel, 450, 1300, sectorTag);
            neu++;
          }
        }
      }
    },

    hitActor(actor, damage, iaSystemEnabled = true) {
      if (!actor.active || actor.dying) {
        return { blockedByIa: false, killed: false };
      }
      if (iaSystemEnabled && actor.hasIaField && actor.iaShield > 0.01) {
        // Blocked by enemy IA Field! Shots ricochet with flash until player closes in with IA Field active
        actor.shieldFlash = 1.0;
        return { blockedByIa: true, killed: false };
      }
      actor.hp -= damage;
      actor.hitFlash = 1.0;
      if (actor.hp <= 0) {
        actor.hp = 0;
        actor.dying = true;
        actor.deathTimer = 0.36;
        return { blockedByIa: false, killed: true };
      }
      return { blockedByIa: false, killed: false };
    },

    update(
      dt,
      time,
      shipPos,
      shipVel,
      shipFwd,
      camPos,
      frameVel,
      nearBody,
      atmoFactor,
      playerIaActive,
      iaUpgradeLevel,
      graceActive,
      iaSystemEnabled,
      callbacks,
    ) {
      // Determine current sector & gently maintain ambient enemy presence
      const rCamRs = Math.hypot(shipPos.x, shipPos.z) / RS;
      const inBelt = rCamRs > ASTEROID_BELT_INNER_RS - 5 && rCamRs < ASTEROID_BELT_OUTER_RS + 5;
      const isArrakisAtmo = nearBody.def.id === 'arrakis' && atmoFactor > 0.25;
      const sectorTag = inBelt ? 'belt' : nearBody.def.id;

      respawnCheckAccum += dt;
      if (respawnCheckAccum >= 2.2) {
        respawnCheckAccum = 0;
        let activeHostiles = 0;
        for (const a of actors) {
          if (a.active && a.hostile && !a.dying) {
            if (a.pos.distanceTo(shipPos) > 4200) {
              a.active = false;
              a.group.visible = false;
            } else {
              activeHostiles++;
            }
          }
        }
        if (activeHostiles < 3) {
          if (isArrakisAtmo) {
            const slot = actors.find((a) => !a.active && a.archetype === 'creature');
            if (slot) spawnActorNear(slot, shipPos, frameVel, 520, 960, 'arrakis', nearBody, true);
          } else if (atmoFactor < 0.35) {
            const wantPool: ActorArchetype[] = ['scavenger', 'gunship', 'aegis'];
            const pick = wantPool[Math.floor(Math.random() * wantPool.length)];
            const slot = actors.find((a) => !a.active && a.archetype === pick);
            if (slot) spawnActorNear(slot, shipPos, frameVel, 680, 1550, sectorTag);
          }
        }
      }

      let bestTarget: SpaceActor | null = null;
      let bestScore = -Infinity;
      let activeShooters = 0;
      let neutralizingAny = false;

      // Count currently winding-up attackers for the crowd attack token pool (max 3)
      for (const a of actors) {
        if (a.active && !a.dying && a.windupTimer > 0) activeShooters++;
      }

      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (!a.active) continue;

        if (a.dying) {
          a.deathTimer -= dt;
          a.pos.addScaledVector(a.vel, dt);
          a.group.position.copy(a.pos).sub(camPos);
          a.group.rotation.x += dt * 7.5;
          a.group.rotation.z += dt * 5.2;
          const sc = Math.max(0.01, a.deathTimer / 0.36);
          a.group.scale.setScalar(sc);
          if (a.deathTimer <= 0) {
            a.active = false;
            a.dying = false;
            a.group.visible = false;
            callbacks.onActorKilled(a);
          }
          continue;
        }

        _toPlayer.copy(shipPos).sub(a.pos);
        const dist = _toPlayer.length() || 1;
        const dirToPlayer = _toPlayer.divideScalar(dist);

        // Close-range IA Field neutralization check!
        if (a.hostile && a.hasIaField && a.iaShield > 0.01) {
          const erodeRate = computeNeutralizationRate(
            dist,
            a.neutralizeRange,
            playerIaActive,
            iaUpgradeLevel,
          );
          if (erodeRate > 0) {
            neutralizingAny = true;
            const prevShield = a.iaShield;
            a.iaShield = Math.max(0, a.iaShield - erodeRate * dt);
            a.shieldFlash = Math.max(a.shieldFlash, 0.55);
            if (prevShield > 0.01 && a.iaShield <= 0.01) {
              a.iaShield = 0;
              callbacks.onShieldBreached(a);
            }
          }
        }

        // Distinct AI movement policy per archetype
        if (!a.hostile) {
          // Neutral orbital freighter: steady tangential cruise
          const cruiseAngle = time * 0.08 + a.orbitSeed;
          _desiredVel
            .set(Math.cos(cruiseAngle) * 145, Math.sin(cruiseAngle * 0.4) * 18, Math.sin(cruiseAngle) * 145)
            .add(frameVel);
        } else if (a.archetype === 'scavenger') {
          // Policy 1: Swarmer / Chaser — aggressive flanking weave toward player
          _right.crossVectors(dirToPlayer, _up);
          if (_right.lengthSq() < 0.01) _right.set(1, 0, 0);
          _right.normalize();
          const weave = Math.sin(time * 2.1 + a.orbitSeed) * 120;
          const closing = dist > 230 ? 290 : dist < 130 ? -120 : 80;
          _desiredVel
            .copy(frameVel)
            .addScaledVector(dirToPlayer, closing)
            .addScaledVector(_right, weave * a.orbitDir);
        } else if (a.archetype === 'gunship') {
          // Policy 2: Orbiter / Strafe — holds 260-380m ring around player forcing player to close in
          _right.crossVectors(dirToPlayer, _up);
          if (_right.lengthSq() < 0.01) _right.set(1, 0, 0);
          _right.normalize();
          const radialPush = dist > 380 ? 220 : dist < 240 ? -130 : 20;
          _desiredVel
            .copy(frameVel)
            .addScaledVector(dirToPlayer, radialPush)
            .addScaledVector(_right, 195 * a.orbitDir);
          _desiredVel.y += Math.sin(time * 1.1 + a.orbitSeed) * 45;
        } else if (a.archetype === 'aegis') {
          // Policy 3: Line-of-Sight Charger — cycles between standoff & high-speed dash pass
          a.chargePhase = (a.chargePhase + dt * 0.28) % 1;
          _right.crossVectors(dirToPlayer, _up);
          if (_right.lengthSq() < 0.01) _right.set(1, 0, 0);
          _right.normalize();
          if (a.chargePhase < 0.42) {
            _desiredVel.copy(frameVel).addScaledVector(dirToPlayer, 360);
          } else {
            _desiredVel
              .copy(frameVel)
              .addScaledVector(_right, 260 * a.orbitDir)
              .addScaledVector(dirToPlayer, dist > 560 ? 160 : -110);
          }
        } else {
          // Policy 4: Arrakis Native IA Creature — low-altitude desert manta sweeping over dunes
          _localUp.copy(a.pos).sub(nearBody.pos as unknown as THREE.Vector3).normalize();
          _right.crossVectors(dirToPlayer, _localUp);
          if (_right.lengthSq() < 0.01) _right.set(1, 0, 0);
          _right.normalize();
          const sweep = dist > 340 ? 240 : dist < 170 ? -90 : 50;
          _desiredVel
            .copy(frameVel)
            .addScaledVector(dirToPlayer, sweep)
            .addScaledVector(_right, 165 * a.orbitDir);
          // Keep riding low above Arrakis sand dunes
          const curAlt = a.pos.distanceTo(nearBody.pos as unknown as THREE.Vector3) - nearBody.def.radius;
          const targetAlt = nearBody.def.radius * nearBody.def.flightFloorRatio + 280 + Math.sin(time * 0.9 + a.orbitSeed) * 90;
          _desiredVel.addScaledVector(_localUp, (targetAlt - curAlt) * 0.9);
        }

        a.vel.lerp(_desiredVel, 1 - Math.exp(-2.4 * dt));
        a.pos.addScaledVector(a.vel, dt);

        // Keep actors outside planetary IA barriers and above planet surface floors
        const dPlanet = a.pos.distanceTo(nearBody.pos as unknown as THREE.Vector3);
        const minR = nearBody.def.hasPlanetaryBarrier
          ? nearBody.def.radius * (1 + nearBody.def.barrierAltRatio + 0.03)
          : nearBody.def.radius * (1 + nearBody.def.flightFloorRatio + 0.004);
        if (dPlanet < minR) {
          _localUp.copy(a.pos).sub(nearBody.pos as unknown as THREE.Vector3).normalize();
          a.pos.copy(nearBody.pos as unknown as THREE.Vector3).addScaledVector(_localUp, minR);
        }

        // Orient mesh toward velocity or player (zero GC allocation)
        if (a.hostile && dist < a.attackRange * 1.2) {
          _targetPos.copy(a.pos).add(dirToPlayer);
        } else {
          _targetPos.copy(a.pos).add(a.vel).sub(frameVel);
        }
        if (_targetPos.distanceToSquared(a.pos) > 0.01) {
          _lookMat.lookAt(a.pos, _targetPos, _up);
          a.quat.setFromRotationMatrix(_lookMat);
        }

        // Telegraph + Fire logic (respects crowd token pool & player IA signal-blocking stealth!)
        if (a.hostile && !graceActive && dist < a.attackRange) {
          a.fireCooldown -= dt;
          if (a.windupTimer > 0) {
            a.windupTimer -= dt;
            if (a.windupTimer <= 0) {
              // Release burst; player IA signal blocking scrambles enemy aim accuracy!
              const spread = playerIaActive ? 0.16 : 0.045;
              _fireDir
                .copy(dirToPlayer)
                .addScaledVector(_right, (Math.random() - 0.5) * spread)
                .addScaledVector(_up, (Math.random() - 0.5) * spread)
                .normalize();
              const dmg = a.archetype === 'aegis' ? 14 : a.archetype === 'creature' ? 12 : 9;
              callbacks.onEnemyFire(a.pos, _fireDir, frameVel, 920, dmg);
              a.fireCooldown = (playerIaActive ? 2.6 : 1.75) + Math.random() * 1.2;
            }
          } else if (a.fireCooldown <= 0 && activeShooters < 3) {
            // Start 0.45s visible attack telegraph
            a.windupTimer = 0.45;
            activeShooters++;
          }
        } else {
          a.windupTimer = 0;
        }

        // Target-lock selection (prefer hostile targets inside player forward aim cone)
        if (a.hostile && dist < 2400) {
          const toActorDot = -dirToPlayer.dot(shipFwd);
          if (toActorDot > 0.72) {
            const score = toActorDot * 2.5 - dist / 1400;
            if (score > bestScore) {
              bestScore = score;
              bestTarget = a;
            }
          }
        }

        // Update 3D floating-origin transforms & visual states
        a.group.position.copy(a.pos).sub(camPos);
        a.group.quaternion.copy(a.quat);
        a.group.visible = a.group.position.lengthSq() < 2.5e7;

        // Animate creature manta wing undulation
        if (a.wingLeft && a.wingRight) {
          const flap = Math.sin(time * 3.4 + a.orbitSeed) * 0.34;
          a.wingLeft.rotation.z = flap;
          a.wingRight.rotation.z = -flap;
        }

        a.hitFlash = Math.max(0, a.hitFlash - dt * 6.5);
        a.shieldFlash = Math.max(0, a.shieldFlash - dt * 4.0);
        if (a.hitFlash > 0.01) {
          a.bodyMat.emissive.setHex(0xffffff);
          a.bodyMat.emissiveIntensity = a.hitFlash * 1.8;
        } else {
          a.bodyMat.emissiveIntensity = 0;
        }

        if (a.shieldMesh && a.shieldMat) {
          a.shieldMesh.visible = iaSystemEnabled && a.hasIaField && a.iaShield > 0.01;
          if (a.shieldMesh.visible) {
            a.shieldMat.uniforms.uTime.value = time;
            a.shieldMat.uniforms.uStrength.value = a.iaShield;
            a.shieldMat.uniforms.uFlash.value = a.shieldFlash;
          }
        }

        if (a.telegraphMesh) {
          a.telegraphMesh.visible = a.windupTimer > 0;
          if (a.telegraphMesh.visible) {
            const tScale = 0.7 + (1 - a.windupTimer / 0.45) * 1.4;
            a.telegraphMesh.scale.setScalar(tScale);
          }
        }
      }

      manager.lockedTarget = bestTarget;
      manager.isNeutralizingAny = neutralizingAny;
    },

    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };

  return manager;
}
