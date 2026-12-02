import { GM_BLACKHOLE, ORBIT_SCALE, PLANETS, PlanetDefinition, RS } from './planets';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface OrbitalBodyState {
  def: PlanetDefinition;
  orbitMeters: number;
  angularVelocity: number;
  gm: number;
  phase: number;
  pos: Vec3;
  vel: Vec3;
}

export interface AtmosphereState {
  atmoFactor: number;
  upperCloudFactor: number;
  surfaceDetailFactor: number;
  altitude: number;
  altitudeRatio: number;
  zone: 'Deep Space' | 'Low Orbit' | 'Upper Atmosphere' | 'Lower Atmosphere';
}

export interface CinemaCameraParams {
  chaseDistance: number;
  chaseElevation: number;
  fovDegrees: number;
  shipVisualScale: number;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function createOrbitalBodies(): OrbitalBodyState[] {
  return PLANETS.map((def) => {
    const orbitMeters = def.orbitRs * ORBIT_SCALE * RS;
    const angularVelocity = Math.sqrt(
      GM_BLACKHOLE / (orbitMeters * (orbitMeters - RS) * (orbitMeters - RS)),
    );
    const gm = def.surfaceGravity * def.radius * def.radius * 4.5;
    const state: OrbitalBodyState = {
      def,
      orbitMeters,
      angularVelocity,
      gm,
      phase: def.initialPhase,
      pos: { x: 0, y: 0, z: 0 },
      vel: { x: 0, y: 0, z: 0 },
    };
    updateBodyPosition(state);
    return state;
  });
}

function updateBodyPosition(body: OrbitalBodyState): void {
  const c = Math.cos(body.phase);
  const s = Math.sin(body.phase);
  const speed = body.angularVelocity * body.orbitMeters;
  body.pos.x = c * body.orbitMeters;
  body.pos.y = 0;
  body.pos.z = s * body.orbitMeters;
  body.vel.x = -s * speed;
  body.vel.y = 0;
  body.vel.z = c * speed;
}

export function advanceOrbitalBodies(bodies: OrbitalBodyState[], dt: number): void {
  for (let i = 0; i < bodies.length; i++) {
    bodies[i].phase += bodies[i].angularVelocity * dt;
    updateBodyPosition(bodies[i]);
  }
}

/**
 * Pull of the black hole (m/s^2) using the Paczynski-Wiita pseudo-Newtonian potential, a = GM / (r - Rs)^2.
 */
export function blackHolePull(rh: number): number {
  const d = Math.max(rh - RS, 0.08 * RS);
  return GM_BLACKHOLE / (d * d);
}

export function computeGravityAcceleration(
  shipPos: Vec3,
  bodies: OrbitalBodyState[],
  out: Vec3 = { x: 0, y: 0, z: 0 },
): Vec3 {
  out.x = 0;
  out.y = 0;
  out.z = 0;

  const r2h = shipPos.x * shipPos.x + shipPos.y * shipPos.y + shipPos.z * shipPos.z;
  const rh = Math.sqrt(r2h);
  if (rh > RS * 1.05) {
    const inv = blackHolePull(rh) / rh;
    out.x -= shipPos.x * inv;
    out.y -= shipPos.y * inv;
    out.z -= shipPos.z * inv;
  }

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    const dx = b.pos.x - shipPos.x;
    const dy = b.pos.y - shipPos.y;
    const dz = b.pos.z - shipPos.z;
    const r2 = dx * dx + dy * dy + dz * dz;
    const minR = b.def.radius * 0.95;
    const clampedR2 = r2 < minR * minR ? minR * minR : r2;
    const inv = b.gm / (clampedR2 * Math.sqrt(clampedR2));
    out.x += dx * inv;
    out.y += dy * inv;
    out.z += dz * inv;
  }

  return out;
}

export function findNearestBody(
  shipPos: Vec3,
  bodies: OrbitalBodyState[],
): { body: OrbitalBodyState; distance: number; altitude: number } {
  let nearest = bodies[0];
  let bestAlt = Infinity;
  let bestDist = Infinity;

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    const dx = shipPos.x - b.pos.x;
    const dy = shipPos.y - b.pos.y;
    const dz = shipPos.z - b.pos.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const alt = dist - b.def.radius;
    if (alt < bestAlt) {
      bestAlt = alt;
      bestDist = dist;
      nearest = b;
    }
  }

  return { body: nearest, distance: bestDist, altitude: bestAlt };
}

export function computeAtmosphereState(
  altitude: number,
  planet: PlanetDefinition,
): AtmosphereState {
  const safeAlt = Math.max(0, altitude);
  const altRatio = safeAlt / planet.radius;
  const top = planet.atmosphereRatio;
  const floor = planet.flightFloorRatio;

  const atmoFactor = 1 - smoothstep(floor * 1.8, top, altRatio);
  const cloudIn = smoothstep(top * 0.95, top * 0.55, altRatio);
  const cloudOut = smoothstep(floor * 1.4, top * 0.35, altRatio);
  const upperCloudFactor = clamp(cloudIn * (0.35 + 0.65 * cloudOut), 0, 1);
  const surfaceDetailFactor = 1 - smoothstep(floor * 2.2, top * 0.78, altRatio);

  let zone: AtmosphereState['zone'] = 'Deep Space';
  if (altRatio < top * 0.45) {
    zone = 'Lower Atmosphere';
  } else if (altRatio < top) {
    zone = 'Upper Atmosphere';
  } else if (altRatio < 2.6) {
    zone = 'Low Orbit';
  }

  return {
    atmoFactor,
    upperCloudFactor,
    surfaceDetailFactor,
    altitude: safeAlt,
    altitudeRatio: altRatio,
    zone,
  };
}

export function computeCinemaCameraParams(
  altitudeRatio: number,
  atmoFactor: number,
  speedNormalized: number,
  isCockpit: boolean,
): CinemaCameraParams {
  if (isCockpit) {
    return {
      chaseDistance: 0.4,
      chaseElevation: 0.35,
      fovDegrees: clamp(72 + speedNormalized * 9 + atmoFactor * 4, 62, 86),
      shipVisualScale: 1,
    };
  }

  const orbitalScaleCue = 1 - smoothstep(0.35, 3.2, altitudeRatio);
  const chaseDistance =
    22 + orbitalScaleCue * 34 * (1 - atmoFactor * 0.52) + speedNormalized * 10;
  const chaseElevation = chaseDistance * (0.20 + atmoFactor * 0.04);
  const fovDegrees = clamp(
    68 - orbitalScaleCue * 12 * (1 - atmoFactor * 0.65) + speedNormalized * 8 + atmoFactor * 7,
    54,
    84,
  );

  return {
    chaseDistance,
    chaseElevation,
    fovDegrees,
    shipVisualScale: 1,
  };
}

/**
 * Enforce translucent Planetary IA Barrier on populated core worlds (e.g., Adrian, Aurelia).
 * Unauthorized ships attempting to cross the civilian protection shell are smoothly deflected outward.
 */
export function enforcePlanetaryBarrier(
  shipPos: Vec3,
  shipVel: Vec3,
  body: OrbitalBodyState,
): { deflected: boolean; barrierRadius: number; normal: Vec3 } {
  const normal: Vec3 = { x: 0, y: 1, z: 0 };
  if (!body.def.hasPlanetaryBarrier || body.def.barrierAltRatio <= 0) {
    return { deflected: false, barrierRadius: 0, normal };
  }

  const barrierRadius = body.def.radius * (1 + body.def.barrierAltRatio);
  const dx = shipPos.x - body.pos.x;
  const dy = shipPos.y - body.pos.y;
  const dz = shipPos.z - body.pos.z;
  const r = Math.sqrt(dx * dx + dy * dy + dz * dz);

  if (r < barrierRadius && r > 1e-3) {
    const nx = dx / r;
    const ny = dy / r;
    const nz = dz / r;
    normal.x = nx;
    normal.y = ny;
    normal.z = nz;

    // Push ship cleanly outside the barrier shell
    const safeR = barrierRadius + 24;
    shipPos.x = body.pos.x + nx * safeR;
    shipPos.y = body.pos.y + ny * safeR;
    shipPos.z = body.pos.z + nz * safeR;

    // Deflect inward relative velocity strongly outward
    const rvx = shipVel.x - body.vel.x;
    const rvy = shipVel.y - body.vel.y;
    const rvz = shipVel.z - body.vel.z;
    const vn = rvx * nx + rvy * ny + rvz * nz;
    if (vn < 180) {
      const pushOut = Math.max(-vn * 1.45, 220);
      shipVel.x += nx * pushOut;
      shipVel.y += ny * pushOut;
      shipVel.z += nz * pushOut;
    }

    return { deflected: true, barrierRadius, normal };
  }

  return { deflected: false, barrierRadius, normal };
}

/**
 * Enforce aerodynamic flight floor above a planet.
 * When `padRelaxed` is true over a frontier landing pad, lowers the floor gently so the ship can descend and dock.
 */
export function enforceFlightFloor(
  shipPos: Vec3,
  shipVel: Vec3,
  body: OrbitalBodyState,
  padRelaxed = false,
): { clamped: boolean; floorRadius: number } {
  const ratio =
    padRelaxed && body.def.isLandable
      ? Math.max((body.def.terrainAmplitude * 0.56) / body.def.radius, body.def.flightFloorRatio * 0.34)
      : body.def.flightFloorRatio;
  const floorRadius = body.def.radius * (1 + ratio);
  const dx = shipPos.x - body.pos.x;
  const dy = shipPos.y - body.pos.y;
  const dz = shipPos.z - body.pos.z;
  const r = Math.sqrt(dx * dx + dy * dy + dz * dz);

  if (r < floorRadius && r > 1e-3) {
    const nx = dx / r;
    const ny = dy / r;
    const nz = dz / r;
    shipPos.x = body.pos.x + nx * floorRadius;
    shipPos.y = body.pos.y + ny * floorRadius;
    shipPos.z = body.pos.z + nz * floorRadius;

    const rvx = shipVel.x - body.vel.x;
    const rvy = shipVel.y - body.vel.y;
    const rvz = shipVel.z - body.vel.z;
    const vn = rvx * nx + rvy * ny + rvz * nz;
    if (vn < 0) {
      shipVel.x -= nx * vn * 1.12;
      shipVel.y -= ny * vn * 1.12;
      shipVel.z -= nz * vn * 1.12;
    }
    return { clamped: true, floorRadius };
  }

  return { clamped: false, floorRadius };
}

export function computePlanetArrivalPosition(
  body: OrbitalBodyState,
  altitudeMultiplier = 1.65,
): Vec3 {
  const bx = body.pos.x;
  const bz = body.pos.z;
  const len = Math.sqrt(bx * bx + bz * bz) || 1;
  const toSunX = -bx / len;
  const toSunZ = -bz / len;
  const tangX = -toSunZ;
  const tangZ = toSunX;

  const dist = body.def.radius * altitudeMultiplier;
  const dirX = toSunX * 0.14 + tangX * 0.92;
  const dirY = 0.36;
  const dirZ = toSunZ * 0.14 + tangZ * 0.92;
  const dLen = Math.sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ) || 1;

  return {
    x: body.pos.x + (dirX / dLen) * dist,
    y: body.pos.y + (dirY / dLen) * dist,
    z: body.pos.z + (dirZ / dLen) * dist,
  };
}

export function checkPortalTraversal(
  shipPos: Vec3,
  portalPos: Vec3,
  portalRadius: number,
): boolean {
  const dx = shipPos.x - portalPos.x;
  const dy = shipPos.y - portalPos.y;
  const dz = shipPos.z - portalPos.z;
  return dx * dx + dy * dy + dz * dz <= portalRadius * portalRadius;
}
