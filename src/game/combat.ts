import * as THREE from 'three';
import type { Vec3 } from './physics';

/**
 * Combat Core:
 * - Ship Hull Integrity & Engine Integrity vitals + damage mitigation
 * - Arrakis dynamic Kagomite Dust Storm hazard (jams HUD/comms, drains engine integrity unless IA Field active or filtered)
 * - Lead-target intercept math for HUD reticle
 * - Zero-GC pooled InstancedMesh projectiles (player + enemy bolts) & explosion/impact sparks
 */

export interface ShipVitals {
  hull: number;
  maxHull: number;
  engine: number;
  maxEngine: number;
  hitFlash: number;
  destroyed: boolean;
}

export interface ArrakisStormState {
  cycleTime: number;
  intensity: number; // 0..1 current dust storm density
  commsJam: number; // 0..1 comms/HUD static (0 when IA Field active)
  engineDamaging: boolean;
  phase: 'clear' | 'building' | 'storm' | 'subsiding';
}

const HULL_BY_LEVEL = [100, 130, 165, 205, 250] as const;
const ENGINE_BY_LEVEL = [100, 120, 145, 175, 210] as const;
const DUST_RESIST_BY_LEVEL = [0, 0.25, 0.5, 0.7, 0.85] as const;
const CANNON_DAMAGE_BY_LEVEL = [22, 30, 40, 52, 66] as const;
const CANNON_COOLDOWN_BY_LEVEL = [0.16, 0.145, 0.13, 0.115, 0.10] as const;

export function getMaxHull(hullLevel: number): number {
  return HULL_BY_LEVEL[Math.max(0, Math.min(HULL_BY_LEVEL.length - 1, Math.floor(hullLevel)))];
}

export function getMaxEngine(dustFilterLevel: number): number {
  return ENGINE_BY_LEVEL[
    Math.max(0, Math.min(ENGINE_BY_LEVEL.length - 1, Math.floor(dustFilterLevel)))
  ];
}

export function getDustFilterResistance(dustFilterLevel: number): number {
  return DUST_RESIST_BY_LEVEL[
    Math.max(0, Math.min(DUST_RESIST_BY_LEVEL.length - 1, Math.floor(dustFilterLevel)))
  ];
}

export function getCannonDamage(cannonLevel: number): number {
  return CANNON_DAMAGE_BY_LEVEL[
    Math.max(0, Math.min(CANNON_DAMAGE_BY_LEVEL.length - 1, Math.floor(cannonLevel)))
  ];
}

export function getCannonCooldown(cannonLevel: number): number {
  return CANNON_COOLDOWN_BY_LEVEL[
    Math.max(0, Math.min(CANNON_COOLDOWN_BY_LEVEL.length - 1, Math.floor(cannonLevel)))
  ];
}

export function createShipVitals(hullLevel = 0, dustFilterLevel = 0): ShipVitals {
  const maxHull = getMaxHull(hullLevel);
  const maxEngine = getMaxEngine(dustFilterLevel);
  return {
    hull: maxHull,
    maxHull,
    engine: maxEngine,
    maxEngine,
    hitFlash: 0,
    destroyed: false,
  };
}

export function createArrakisStormState(): ArrakisStormState {
  return {
    cycleTime: 18, // starts approaching a storm shortly after entering Arrakis so players experience it
    intensity: 0,
    commsJam: 0,
    engineDamaging: false,
    phase: 'clear',
  };
}

/**
 * Apply incoming combat damage to the player's ship.
 * Active IA Field reduces incoming damage by 65% (high durability).
 * Hull reaching 0 sets `destroyed = true` (true loss reachability — never clamped to 1).
 */
export function applyShipDamage(
  vitals: ShipVitals,
  rawDamage: number,
  iaActive: boolean,
  target: 'hull' | 'engine' = 'hull',
): { actualDamage: number; destroyedNow: boolean } {
  if (vitals.destroyed || rawDamage <= 0) {
    return { actualDamage: 0, destroyedNow: false };
  }
  const mitigation = iaActive ? 0.35 : 1.0;
  const actualDamage = rawDamage * mitigation;

  if (target === 'engine') {
    vitals.engine = Math.max(0, vitals.engine - actualDamage);
    // Once engines fail completely, thermal backfire bleeds into hull
    if (vitals.engine <= 0) {
      vitals.hull = Math.max(0, vitals.hull - actualDamage * 0.55);
    }
  } else {
    vitals.hull = Math.max(0, vitals.hull - actualDamage);
    // Heavy hull hits knock a small fraction off engine integrity too
    vitals.engine = Math.max(0, vitals.engine - actualDamage * 0.22);
  }

  vitals.hitFlash = Math.min(1, vitals.hitFlash + (iaActive ? 0.35 : 0.85));
  const destroyedNow = vitals.hull <= 0;
  if (destroyedNow) {
    vitals.destroyed = true;
  }
  return { actualDamage, destroyedNow };
}

/**
 * Step Arrakis dynamic Kagomite Dust Storm cycle.
 * 72s cycle: 0..22s clear, 22..32s building, 32..56s raging storm, 56..72s subsiding.
 * When inside Arrakis atmosphere during a storm:
 * - Unprotected ship suffers steady Engine Integrity drain (reduced by Dust Filter upgrade).
 * - Comms / HUD telemetry jams into amber static.
 * - Activating player IA Field completely blocks dust engine damage and stabilizes HUD sensors!
 */
export function stepArrakisStorm(
  storm: ArrakisStormState,
  dt: number,
  inArrakisAtmo: boolean,
  atmoFactor: number,
  iaActive: boolean,
  dustFilterLevel: number,
  vitals: ShipVitals,
): { stormStarted: boolean; engineDrain: number } {
  const prevPhase = storm.phase;
  if (!inArrakisAtmo || atmoFactor < 0.22) {
    storm.intensity = Math.max(0, storm.intensity - dt * 1.4);
    storm.commsJam = Math.max(0, storm.commsJam - dt * 2.0);
    storm.engineDamaging = false;
    storm.phase = 'clear';
    return { stormStarted: false, engineDrain: 0 };
  }

  storm.cycleTime = (storm.cycleTime + dt) % 72;
  const t = storm.cycleTime;
  let rawIntensity = 0;
  if (t < 22) {
    storm.phase = 'clear';
    rawIntensity = 0.08;
  } else if (t < 32) {
    storm.phase = 'building';
    rawIntensity = 0.08 + ((t - 22) / 10) * 0.82;
  } else if (t < 56) {
    storm.phase = 'storm';
    rawIntensity = 0.9 + 0.1 * Math.sin(t * 1.7);
  } else {
    storm.phase = 'subsiding';
    rawIntensity = 0.9 * (1 - (t - 56) / 16);
  }

  const envWeight = Math.min(1, (atmoFactor - 0.22) / 0.45);
  storm.intensity = rawIntensity * envWeight;

  // IA Field shields sensors & engines from microscopic Kagomite dust
  const targetJam = iaActive ? storm.intensity * 0.08 : storm.intensity * 0.95;
  storm.commsJam += (targetJam - storm.commsJam) * (1 - Math.exp(-5 * dt));

  let engineDrain = 0;
  if (storm.intensity > 0.35 && !iaActive && !vitals.destroyed) {
    const resist = getDustFilterResistance(dustFilterLevel);
    const drainPerSec = 5.4 * storm.intensity * (1 - resist);
    engineDrain = drainPerSec * dt;
    vitals.engine = Math.max(0, vitals.engine - engineDrain);
    if (vitals.engine <= 0) {
      // Clogged/overheated engines start stressing hull
      vitals.hull = Math.max(0, vitals.hull - engineDrain * 0.45);
      if (vitals.hull <= 0) vitals.destroyed = true;
    }
    storm.engineDamaging = true;
  } else {
    storm.engineDamaging = false;
  }

  const stormStarted = prevPhase !== 'storm' && storm.phase === 'storm';
  return { stormStarted, engineDrain };
}

/**
 * First-order intercept lead-point calculation for gunnery aim assist reticle.
 */
export function computeLeadTarget(
  shooterPos: Vec3,
  shooterVel: Vec3,
  targetPos: Vec3,
  targetVel: Vec3,
  projectileSpeed: number,
  out: Vec3 = { x: 0, y: 0, z: 0 },
): Vec3 {
  const dx = targetPos.x - shooterPos.x;
  const dy = targetPos.y - shooterPos.y;
  const dz = targetPos.z - shooterPos.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const t = Math.min(dist / Math.max(projectileSpeed, 1), 1.6);
  out.x = targetPos.x + (targetVel.x - shooterVel.x) * t;
  out.y = targetPos.y + (targetVel.y - shooterVel.y) * t;
  out.z = targetPos.z + (targetVel.z - shooterVel.z) * t;
  return out;
}

// ---------------- Zero-GC Pooled Projectiles & Explosion Particles ----------------

export interface ProjectileSlot {
  active: boolean;
  fromPlayer: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  damage: number;
}

interface SparkSlot {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

export interface CombatVisualPool {
  group: THREE.Group;
  playerBolts: ProjectileSlot[];
  enemyBolts: ProjectileSlot[];
  spawnBolt: (
    fromPlayer: boolean,
    pos: THREE.Vector3,
    dir: THREE.Vector3,
    baseVel: THREE.Vector3,
    speed: number,
    damage: number,
    maxLife?: number,
  ) => void;
  spawnBurst: (pos: THREE.Vector3, count: number, colorHex: number, speed: number, size?: number) => void;
  updateVisuals: (dt: number, camPos: THREE.Vector3) => void;
  clearAll: () => void;
  dispose: () => void;
}

const MAX_PLAYER_BOLTS = 56;
const MAX_ENEMY_BOLTS = 56;
const MAX_SPARKS = 160;

export function createCombatVisualPool(): CombatVisualPool {
  const group = new THREE.Group();

  const boltGeo = new THREE.CylinderGeometry(0.24, 0.24, 14, 6);
  boltGeo.rotateX(Math.PI / 2);

  const playerBoltMat = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const enemyBoltMat = new THREE.MeshBasicMaterial({
    color: 0xff5a36,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const playerMesh = new THREE.InstancedMesh(boltGeo, playerBoltMat, MAX_PLAYER_BOLTS);
  playerMesh.frustumCulled = false;
  playerMesh.renderOrder = 6;
  const enemyMesh = new THREE.InstancedMesh(boltGeo, enemyBoltMat, MAX_ENEMY_BOLTS);
  enemyMesh.frustumCulled = false;
  enemyMesh.renderOrder = 6;

  const sparkGeo = new THREE.OctahedronGeometry(1, 0);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
  sparkMesh.frustumCulled = false;
  sparkMesh.renderOrder = 6;

  group.add(playerMesh, enemyMesh, sparkMesh);

  const makeBoltPool = (count: number, fromPlayer: boolean): ProjectileSlot[] =>
    Array.from({ length: count }, () => ({
      active: false,
      fromPlayer,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 1.5,
      damage: 20,
    }));

  const playerBolts = makeBoltPool(MAX_PLAYER_BOLTS, true);
  const enemyBolts = makeBoltPool(MAX_ENEMY_BOLTS, false);
  const sparks: SparkSlot[] = Array.from({ length: MAX_SPARKS }, () => ({
    active: false,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    life: 0,
    maxLife: 0.6,
    size: 2,
    color: new THREE.Color(0xffaa33),
  }));

  let playerCursor = 0;
  let enemyCursor = 0;
  let sparkCursor = 0;

  const _dummy = new THREE.Object3D();
  const _dir = new THREE.Vector3();
  const _zAxis = new THREE.Vector3(0, 0, 1);
  const _zeroScale = new THREE.Matrix4().makeScale(0, 0, 0);

  // Initialize hidden transforms
  for (let i = 0; i < MAX_PLAYER_BOLTS; i++) playerMesh.setMatrixAt(i, _zeroScale);
  for (let i = 0; i < MAX_ENEMY_BOLTS; i++) enemyMesh.setMatrixAt(i, _zeroScale);
  for (let i = 0; i < MAX_SPARKS; i++) sparkMesh.setMatrixAt(i, _zeroScale);
  playerMesh.instanceMatrix.needsUpdate = true;
  enemyMesh.instanceMatrix.needsUpdate = true;
  sparkMesh.instanceMatrix.needsUpdate = true;

  const spawnBolt = (
    fromPlayer: boolean,
    pos: THREE.Vector3,
    dir: THREE.Vector3,
    baseVel: THREE.Vector3,
    speed: number,
    damage: number,
    maxLife = 1.65,
  ): void => {
    const pool = fromPlayer ? playerBolts : enemyBolts;
    const idx = fromPlayer
      ? (playerCursor = (playerCursor + 1) % MAX_PLAYER_BOLTS)
      : (enemyCursor = (enemyCursor + 1) % MAX_ENEMY_BOLTS);
    const slot = pool[idx];
    slot.active = true;
    slot.fromPlayer = fromPlayer;
    slot.pos.copy(pos);
    slot.vel.copy(baseVel).addScaledVector(dir, speed);
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.damage = damage;
  };

  const spawnBurst = (
    pos: THREE.Vector3,
    count: number,
    colorHex: number,
    speed: number,
    size = 2.6,
  ): void => {
    for (let i = 0; i < count; i++) {
      sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
      const s = sparks[sparkCursor];
      s.active = true;
      s.pos.copy(pos);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = speed * (0.35 + Math.random() * 0.9);
      s.vel.set(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.cos(phi) * spd,
        Math.sin(phi) * Math.sin(theta) * spd,
      );
      s.maxLife = 0.28 + Math.random() * 0.42;
      s.life = s.maxLife;
      s.size = size * (0.65 + Math.random() * 0.85);
      s.color.setHex(colorHex);
    }
  };

  const updateBoltMesh = (
    pool: ProjectileSlot[],
    mesh: THREE.InstancedMesh,
    dt: number,
    camPos: THREE.Vector3,
  ): void => {
    for (let i = 0; i < pool.length; i++) {
      const b = pool[i];
      if (!b.active) {
        mesh.setMatrixAt(i, _zeroScale);
        continue;
      }
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        mesh.setMatrixAt(i, _zeroScale);
        continue;
      }
      b.pos.addScaledVector(b.vel, dt);
      _dummy.position.copy(b.pos).sub(camPos);
      if (_dummy.position.lengthSq() > 1.2e8) {
        mesh.setMatrixAt(i, _zeroScale);
        continue;
      }
      _dir.copy(b.vel);
      if (_dir.lengthSq() > 1) {
        _dir.normalize();
        _dummy.quaternion.setFromUnitVectors(_zAxis, _dir);
      }
      _dummy.scale.set(1, 1, 1.35);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  const updateVisuals = (dt: number, camPos: THREE.Vector3): void => {
    updateBoltMesh(playerBolts, playerMesh, dt, camPos);
    updateBoltMesh(enemyBolts, enemyMesh, dt, camPos);

    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = sparks[i];
      if (!s.active) {
        sparkMesh.setMatrixAt(i, _zeroScale);
        continue;
      }
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        sparkMesh.setMatrixAt(i, _zeroScale);
        continue;
      }
      s.pos.addScaledVector(s.vel, dt);
      s.vel.multiplyScalar(1 - Math.min(0.95, dt * 1.8));
      const t = s.life / s.maxLife;
      _dummy.position.copy(s.pos).sub(camPos);
      _dummy.rotation.set(s.life * 6, s.life * 4, 0);
      _dummy.scale.setScalar(s.size * t);
      _dummy.updateMatrix();
      sparkMesh.setMatrixAt(i, _dummy.matrix);
      sparkMesh.setColorAt(i, s.color);
    }
    sparkMesh.instanceMatrix.needsUpdate = true;
    if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
  };

  const clearAll = (): void => {
    for (const b of playerBolts) b.active = false;
    for (const b of enemyBolts) b.active = false;
    for (const s of sparks) s.active = false;
  };

  const dispose = (): void => {
    boltGeo.dispose();
    playerBoltMat.dispose();
    enemyBoltMat.dispose();
    sparkGeo.dispose();
    sparkMat.dispose();
  };

  return {
    group,
    playerBolts,
    enemyBolts,
    spawnBolt,
    spawnBurst,
    updateVisuals,
    clearAll,
    dispose,
  };
}
