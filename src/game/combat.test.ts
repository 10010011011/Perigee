import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyShipDamage,
  computeLeadTarget,
  createArrakisStormState,
  createShipVitals,
  stepArrakisStorm,
} from './combat';
import {
  computeNeutralizationRate,
  createIaFieldState,
  formatIaCountdown,
  isSignalBlocked,
  stepIaField,
  syncIaFieldUpgrades,
  toggleIaField,
} from './iaField';
import {
  acceptContract,
  claimContractReward,
  computeRepairCost,
  createInitialProgression,
  purchaseUpgrade,
  recordDockProgress,
  recordKillProgress,
} from './progression';

test('IA Field Evangelion countdown, collapse, cooldown, and upgrade scaling', () => {
  const ia = createIaFieldState(0);
  assert.equal(ia.phase, 'ready');
  assert.equal(ia.maxDuration, 50);
  assert.equal(formatIaCountdown(ia.timeRemaining), '00:50.0');
  assert.equal(isSignalBlocked(ia), false);

  const act = toggleIaField(ia);
  assert.equal(act.event, 'activated');
  assert.equal(ia.phase, 'active');
  assert.equal(isSignalBlocked(ia), true);

  // Step 49s -> still active with 1.0s left
  let res = stepIaField(ia, 49);
  assert.equal(res.collapsed, false);
  assert.equal(ia.phase, 'active');
  assert.equal(formatIaCountdown(ia.timeRemaining), '00:01.0');

  // Step 1.5s -> collapses into cooldown
  res = stepIaField(ia, 1.5);
  assert.equal(res.collapsed, true);
  assert.equal(ia.phase, 'cooldown');
  assert.equal(isSignalBlocked(ia), false);

  // Cannot reactivate during cooldown
  const blocked = toggleIaField(ia);
  assert.equal(blocked.event, 'blocked_cooldown');

  // Complete cooldown -> ready again
  res = stepIaField(ia, ia.maxCooldown + 0.5);
  assert.equal(res.recharged, true);
  assert.equal(ia.phase, 'ready');

  // Max upgrade extends duration to 120s (02:00.0)
  syncIaFieldUpgrades(ia, 4);
  assert.equal(ia.maxDuration, 120);
  assert.equal(formatIaCountdown(ia.timeRemaining), '02:00.0');
});

test('close-range IA Field neutralization requires both active IA Field and close proximity', () => {
  assert.equal(computeNeutralizationRate(150, 300, false, 0), 0, 'inactive IA cannot breach');
  assert.equal(computeNeutralizationRate(360, 300, true, 0), 0, 'too far cannot breach');
  const edgeRate = computeNeutralizationRate(290, 300, true, 0);
  const closeRate = computeNeutralizationRate(60, 300, true, 0);
  assert.ok(edgeRate > 0);
  assert.ok(closeRate > edgeRate, 'closer range must erode enemy IA Field faster');
});

test('ship vitals enforce 65% IA damage mitigation and true Hull 0 loss reachability', () => {
  const vitals = createShipVitals(0, 0);
  const iaHit = applyShipDamage(vitals, 40, true, 'hull');
  assert.ok(Math.abs(iaHit.actualDamage - 14) < 0.01, 'IA Field reduces incoming damage by 65%');
  assert.equal(vitals.destroyed, false);

  const lethal = applyShipDamage(vitals, 200, false, 'hull');
  assert.equal(lethal.destroyedNow, true);
  assert.equal(vitals.hull, 0);
  assert.equal(vitals.destroyed, true);
});

test('Arrakis dynamic Kagomite Dust Storm drains unprotected engines and is blocked by IA Field', () => {
  const storm = createArrakisStormState();
  storm.cycleTime = 35; // active storm peak
  const vitals = createShipVitals(0, 0);

  // Without IA Field: engines drain and comms jam
  const unprotected = stepArrakisStorm(storm, 2.0, true, 0.85, false, 0, vitals);
  assert.ok(unprotected.engineDrain > 0, 'dust storm must drain engine integrity');
  assert.ok(vitals.engine < vitals.maxEngine);
  assert.equal(storm.engineDamaging, true);
  assert.ok(storm.commsJam > 0.3);

  // With IA Field active: zero engine drain and comms clear
  const engineBefore = vitals.engine;
  const protectedStep = stepArrakisStorm(storm, 2.0, true, 0.85, true, 0, vitals);
  assert.equal(protectedStep.engineDrain, 0);
  assert.equal(vitals.engine, engineBefore);
  assert.equal(storm.engineDamaging, false);
});

test('lead target intercept projects ahead of moving enemy velocity', () => {
  const lead = computeLeadTarget(
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: -1000 },
    { x: 200, y: 0, z: 0 },
    1000,
  );
  assert.ok(lead.x > 180 && lead.x <= 200.1);
});

test('progression upgrades, repair cost, kill/dock contracts, and credit payouts', () => {
  const prog = createInitialProgression();
  const startCr = prog.credits;

  const buy = purchaseUpgrade(prog, 'iaTimer');
  assert.equal(buy.ok, true);
  assert.equal(buy.newLevel, 1);
  assert.equal(prog.credits, startCr - buy.cost);

  // Repair cost is 0 at full health and >0 when damaged
  assert.equal(computeRepairCost(100, 100, 100, 100), 0);
  assert.ok(computeRepairCost(50, 100, 70, 100) >= 25);

  // Complete starter kill contract (3 kills)
  recordKillProgress(prog, { hasIaField: false, archetype: 'scavenger', sectorTag: 'adrian', bounty: 95 });
  recordKillProgress(prog, { hasIaField: false, archetype: 'scavenger', sectorTag: 'adrian', bounty: 95 });
  const third = recordKillProgress(prog, {
    hasIaField: false,
    archetype: 'scavenger',
    sectorTag: 'adrian',
    bounty: 95,
  });
  assert.ok(third.completedContract);
  const creditsBeforeClaim = prog.credits;
  const payout = claimContractReward(prog, third.completedContract!.id);
  assert.equal(payout, 380);
  assert.equal(prog.credits, creditsBeforeClaim + 380);

  // Accept Kestrel Hollow courier contract and complete via docking
  assert.equal(acceptContract(prog, 'c_hub_courier'), true);
  const docked = recordDockProgress(prog, 'outlaw_hub');
  assert.equal(docked.completedContract?.id, 'c_hub_courier');
});
