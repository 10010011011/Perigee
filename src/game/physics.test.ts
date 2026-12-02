import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceOrbitalBodies,
  blackHolePull,
  checkPortalTraversal,
  computeAtmosphereState,
  computeGravityAcceleration,
  computePlanetArrivalPosition,
  createOrbitalBodies,
  enforceFlightFloor,
  enforcePlanetaryBarrier,
  findNearestBody,
} from './physics';
import { RS } from './planets';

test('orbital bodies initialize and advance cleanly without NaN', () => {
  const bodies = createOrbitalBodies();
  assert.equal(bodies.length, 8);
  const novara = bodies.find((b) => b.def.id === 'novara')!;
  const corvus = bodies.find((b) => b.def.id === 'corvus')!;
  assert.ok(novara && corvus, 'Novara and Corvus Prime must exist in the orbital roster');
  const prevPhase = novara.phase;
  advanceOrbitalBodies(bodies, 1.5);
  assert.ok(novara.phase > prevPhase);
  assert.ok(Number.isFinite(novara.pos.x) && Number.isFinite(novara.pos.z));
});

test('Paczynski-Wiita black hole gravity accelerates monotonically near Rs', () => {
  const farPull = blackHolePull(30 * RS);
  const nearPull = blackHolePull(5 * RS);
  assert.ok(nearPull > farPull * 10);

  const bodies = createOrbitalBodies();
  const accel = computeGravityAcceleration({ x: 10 * RS, y: 0, z: 0 }, bodies);
  assert.ok(accel.x < 0, 'gravity should pull inward toward black hole at origin');
});

test('Full-time Planetary IA Barriers deflect unauthorized ships on Novara & Corvus Prime, not on Adrian or Arrakis', () => {
  const bodies = createOrbitalBodies();
  const novara = bodies.find((b) => b.def.id === 'novara')!;
  const corvus = bodies.find((b) => b.def.id === 'corvus')!;
  const adrian = bodies.find((b) => b.def.id === 'adrian')!;
  const arrakis = bodies.find((b) => b.def.id === 'arrakis')!;

  assert.equal(novara.def.hasPlanetaryBarrier, true);
  assert.equal(novara.def.isLandable, false);
  assert.equal(corvus.def.hasPlanetaryBarrier, true);
  assert.equal(corvus.def.isLandable, false);
  assert.equal(adrian.def.hasPlanetaryBarrier, false);
  assert.equal(adrian.def.isLandable, true);
  assert.equal(arrakis.def.hasPlanetaryBarrier, false);
  assert.equal(arrakis.def.isLandable, true);

  // Place ship inside Novara's barrier moving inward
  const barrierR = novara.def.radius * (1 + novara.def.barrierAltRatio);
  const shipPos = { x: novara.pos.x + barrierR - 500, y: novara.pos.y, z: novara.pos.z };
  const shipVel = { x: novara.vel.x - 400, y: novara.vel.y, z: novara.vel.z };

  const res = enforcePlanetaryBarrier(shipPos, shipVel, novara);
  assert.equal(res.deflected, true);
  const newDist = Math.hypot(
    shipPos.x - novara.pos.x,
    shipPos.y - novara.pos.y,
    shipPos.z - novara.pos.z,
  );
  assert.ok(newDist >= barrierR, 'ship must be pushed outside Novara barrier radius');
  assert.ok(shipVel.x > novara.vel.x, 'inward radial velocity must bounce outward');

  // Corvus Prime must also deflect unauthorized ships
  const corvusBarrierR = corvus.def.radius * (1 + corvus.def.barrierAltRatio);
  const corvusPos = { x: corvus.pos.x + corvusBarrierR - 400, y: corvus.pos.y, z: corvus.pos.z };
  const corvusVel = { x: corvus.vel.x - 350, y: corvus.vel.y, z: corvus.vel.z };
  assert.equal(enforcePlanetaryBarrier(corvusPos, corvusVel, corvus).deflected, true);

  // Arrakis should never deflect via planetary barrier
  const arrPos = { x: arrakis.pos.x + arrakis.def.radius * 1.1, y: arrakis.pos.y, z: arrakis.pos.z };
  const arrVel = { x: arrakis.vel.x - 200, y: 0, z: 0 };
  const arrRes = enforcePlanetaryBarrier(arrPos, arrVel, arrakis);
  assert.equal(arrRes.deflected, false);
});

test('flight floor relaxes over frontier landing pads (Arrakis/Pyros/Cryos/Adrian/Aurelia)', () => {
  const bodies = createOrbitalBodies();
  const arrakis = bodies.find((b) => b.def.id === 'arrakis')!;
  assert.equal(arrakis.def.isLandable, true);

  const normalPos = { x: arrakis.pos.x + arrakis.def.radius * 1.005, y: 0, z: arrakis.pos.z };
  const normalVel = { x: arrakis.vel.x - 100, y: 0, z: 0 };
  const normalRes = enforceFlightFloor(normalPos, normalVel, arrakis, false);

  const padPos = { x: arrakis.pos.x + arrakis.def.radius * 1.005, y: 0, z: arrakis.pos.z };
  const padVel = { x: arrakis.vel.x - 100, y: 0, z: 0 };
  const padRes = enforceFlightFloor(padPos, padVel, arrakis, true);

  assert.equal(normalRes.clamped, true);
  assert.ok(padRes.floorRadius < normalRes.floorRadius, 'landing pad should relax flight floor');
});

test('atmosphere state, arrival helper, nearest body, and portal traversal behave accurately', () => {
  const bodies = createOrbitalBodies();
  const arrakis = bodies.find((b) => b.def.id === 'arrakis')!;
  const arrival = computePlanetArrivalPosition(arrakis, 1.8);
  const nearest = findNearestBody(arrival, bodies);
  assert.equal(nearest.body.def.id, 'arrakis');

  const atmoLow = computeAtmosphereState(arrakis.def.radius * 0.05, arrakis.def);
  assert.equal(atmoLow.zone, 'Lower Atmosphere');
  assert.ok(atmoLow.atmoFactor > 0.7);

  assert.equal(checkPortalTraversal({ x: 10, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 50), true);
  assert.equal(checkPortalTraversal({ x: 100, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 50), false);
});
