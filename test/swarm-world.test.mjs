import test from 'node:test';
import assert from 'node:assert/strict';
// Dynamic imports make the initial missing feature a test assertion, not a loader error.
const worldAPI = await import('../app/swarm/world.mjs').catch(() => ({}));
const planAPI = await import('../app/swarm/plans.mjs').catch(() => ({}));
const controllerAPI = await import('../app/swarm/controller.mjs').catch(() => ({}));
const { createWorld, readWorld, applyRound, captureMemory, resetWorld, solveWorld, scoreWorld } = worldAPI;
const { simulatePlan } = planAPI;
const { WorldController } = controllerAPI;
const waterPlan = { steps: [['repair_pump'], ['fill']], memory: 'water', afterReset: [['repair_lamp'], ['grow']] };
const pumpPlan = { steps: [['repair_pump']], memory: 'pump', afterReset: [['repair_lamp', 'fill'], ['grow']] };
const round = (world, ops) => applyRound(world, ops, { worldId: world.id, revision: world.revision });

test('swarm construction core exposes authoritative world, plan and controller APIs', () => {
  for (const fn of [createWorld, readWorld, applyRound, captureMemory, resetWorld, solveWorld, scoreWorld, simulatePlan, WorldController]) assert.equal(typeof fn, 'function');
});

test('two genuine one-fact routes win with mutually exclusive bonuses; simulation is immutable', () => {
  const world = createWorld({ id: 'routes' });
  const before = JSON.stringify(world);
  const water = simulatePlan(world, waterPlan);
  const pump = simulatePlan(world, pumpPlan);
  assert.equal(water.ok, true);
  assert.equal(pump.ok, true);
  assert.deepEqual(water.score, { won: true, backupPower: true, preservedPump: false });
  assert.deepEqual(pump.score, { won: true, backupPower: false, preservedPump: true });
  assert.equal(water.final.power, 1);
  assert.equal(pump.final.power, 0);
  assert.equal(water.reset.fact.field, 'water');
  assert.equal(water.reset.fact.value, 3);
  assert.equal(water.trace.filter(t => t.type === 'round').length, 4);
  assert.equal(JSON.stringify(world) === before, true);
});

test('bounded exhaustive solver proves no reset is impossible, finds a reset route and labels search caps', () => {
  const world = createWorld();
  const noReset = solveWorld(world, { allowReset: false });
  assert.equal(noReset.status, 'unsolved');
  assert.equal(noReset.exhaustive, true);
  const reset = solveWorld(world, { allowReset: true });
  assert.equal(reset.status, 'solved');
  assert.equal(reset.path.some(step => step.type === 'reset'), true);
  assert.equal(solveWorld(world, { allowReset: true, maxStates: 1 }).status, 'budget');
});

test('round operations share start-state requirements and settle costs atomically', () => {
  const world = createWorld();
  const overspend = round(world, ['repair_pump', 'repair_lamp']);
  assert.equal(overspend.ok, false);
  assert.equal(overspend.code, 'insufficient-material');
  assert.deepEqual(overspend.world, world);
  assert.equal(round(world, ['repair_pump', 'fill']).code, 'precondition');
  assert.equal(round(world, ['fill']).ok, false);
  assert.equal(round(world, ['repair_pump', 'repair_pump']).ok, false);
  assert.equal(round(world, [{ action: 'repair_pump', cost: 0 }]).ok, false);
  assert.equal(round(world, ['setWon']).ok, false);
  assert.equal(round(world, ['wait', 'repair_pump', 'repair_lamp']).ok, false);
  assert.equal(world.turn, 0);
  assert.equal(world.material, 3);
  const repaired = round(world, ['repair_pump']);
  assert.equal(repaired.ok, true);
  assert.equal(repaired.world.pump, 1);
  assert.equal(repaired.world.material, 1);
  assert.equal(repaired.world.turn, 1);
  assert.equal(applyRound(repaired.world, ['fill'], { worldId: world.id, revision: 0 }).code, 'stale-world');
});

test('eighth round victory precedes cycle failure, failures allow truth selection and reset', () => {
  let world = createWorld();
  world = round(world, ['repair_pump']).world;
  world = round(world, ['fill']).world;
  world = resetWorld(world, captureMemory(world, 'water')).world;
  world = round(world, ['repair_lamp']).world;
  for (let i = 0; i < 6; i++) world = round(world, ['wait']).world;
  const win = round(world, ['grow']);
  assert.equal(win.world.turn, 8);
  assert.equal(win.world.status, 'won');
  assert.equal(round(win.world, ['wait']).code, 'world-closed');
  assert.equal(resetWorld(win.world, captureMemory(win.world, 'bloom')).code, 'world-won');
  let failed = createWorld();
  for (let i = 0; i < 8; i++) failed = round(failed, ['wait']).world;
  assert.equal(failed.status, 'failed');
  assert.equal(round(failed, ['wait']).ok, false);
  assert.equal(resetWorld(failed, captureMemory(failed, 'water')).world.status, 'active');
});

test('only one currently true atomic fact survives; material, combined, stale and forged facts fail', () => {
  let world = createWorld();
  const stale = captureMemory(world, 'pump');
  world = round(world, ['repair_pump']).world;
  assert.equal(resetWorld(world, stale).code, 'stale-memory');
  const fact = captureMemory(world, 'pump');
  assert.equal(resetWorld(world, { ...fact, value: 0 }).code, 'false-memory');
  assert.throws(() => captureMemory(world, 'material'), /memory-field/);
  assert.equal(resetWorld(world, { ...fact, other: { field: 'water', value: 3 } }).ok, false);
  assert.equal(resetWorld(world, [fact, captureMemory(world, 'power')]).ok, false);
  const next = resetWorld(world, fact, { id: 'after-reset' }).world;
  assert.equal(next.id, 'after-reset');
  assert.equal(next.cycle, 2);
  assert.equal(next.material, 3);
  assert.equal(next.power, 3);
  assert.equal(next.pump, 1);
  assert.equal(next.lamp, 0);
  assert.equal(next.water, 0);
  assert.equal(next.turn, 0);
  const pointless = resetWorld(createWorld(), captureMemory(createWorld({ id: 'different' }), 'water'));
  assert.equal(pointless.ok, false);
  const origin = createWorld();
  const preview = resetWorld(origin, captureMemory(origin, 'water'));
  assert.equal(preview.advantage, false);
  assert.equal(solveWorld(preview.world, { allowReset: true }).status, 'solved');
});

test('plan simulation derives blockers, costs and memory truth from real actions', () => {
  const world = createWorld();
  assert.equal(simulatePlan(world, { steps: [['repair_pump', 'repair_lamp']] }).code, 'insufficient-material');
  assert.equal(simulatePlan(world, { steps: [['repair_pump']], memory: 'water', afterReset: [['repair_lamp'], ['grow']] }).ok, false);
  assert.equal(simulatePlan(world, { ...waterPlan, cost: 0 }).ok, false);
  const proof = simulatePlan(world, waterPlan);
  assert.equal(proof.cost.material, 4);
  assert.equal(proof.cost.power, 3);
  assert.equal(proof.dependencies.worldId, world.id);
  assert.equal(proof.dependencies.values.material, 3);
});

function offer(controller, plan = waterPlan) {
  const candidate = controller.propose({ id: 'plan', owner: 'builder', goalVersion: controller.goalVersion, plan });
  assert.equal(candidate.ok, true);
  assert.equal(controller.review('plan', { reviewer: 'checker', simulation: simulatePlan(controller.world, plan) }).ok, true);
}
const approve = (controller, id, options) => controller.approve(id, { version: controller.plans.find(candidate => candidate.id === id)?.version ?? 1, ...options });

test('player approval, round execution and explicit human reset are distinct durable transactions', () => {
  const controller = new WorldController();
  controller.setGoal({ priority: 'backup-power' });
  offer(controller);
  assert.equal(controller.executeNext({ commandId: 'early' }).code, 'not-approved');
  assert.equal(approve(controller, 'plan', { commandId: 'approve' }).ok, true);
  assert.equal(controller.executeNext({ commandId: 'round-1' }).world.turn, 1);
  assert.equal(controller.executeNext({ commandId: 'round-2' }).awaitingReset, true);
  assert.equal(controller.world.water, 3);
  assert.equal(controller.world.cycle, 1);
  assert.equal(controller.executeNext({ commandId: 'no-auto-reset' }).code, 'human-reset-required');
  const restored = WorldController.restore(controller.snapshot());
  const before = JSON.stringify(restored.world);
  assert.equal(restored.executeNext({ commandId: 'round-1' }).duplicate, true);
  assert.equal(JSON.stringify(restored.world) === before, true);
  const fact = captureMemory(restored.world, 'water');
  assert.equal(restored.reset(fact, { commandId: 'reset' }).ok, true);
  assert.equal(restored.world.cycle, 2);
  assert.equal(restored.executeNext({ commandId: 'round-3' }).ok, true);
  assert.equal(restored.executeNext({ commandId: 'round-4' }).world.status, 'won');
  assert.deepEqual(scoreWorld(restored.world), { won: true, backupPower: true, preservedPump: false });
  const completed = WorldController.restore(restored.snapshot());
  assert.equal(completed.world.status, 'won');
  assert.equal(completed.rechallenge({ commandId: 'again' }).world.cycle, 1);
});

test('stale intent/world plans and self reviews cannot get player approval; cancellation preserves committed rounds', () => {
  const controller = new WorldController();
  controller.setGoal({ priority: 'backup-power' });
  assert.equal(controller.propose({ id: 'p', owner: 'a', goalVersion: 0, plan: waterPlan }).code, 'stale-goal');
  controller.propose({ id: 'p', owner: 'a', goalVersion: controller.goalVersion, plan: waterPlan });
  assert.equal(controller.review('p', { reviewer: 'a', simulation: simulatePlan(controller.world, waterPlan) }).code, 'self-review');
  assert.equal(approve(controller, 'p', { commandId: 'unreviewed' }).code, 'not-reviewed');
  offer(controller);
  controller.setGoal({ priority: 'preserve-pump' });
  assert.equal(approve(controller, 'plan', { commandId: 'stale' }).ok, false);
  offer(controller, pumpPlan);
  approve(controller, 'plan', { commandId: 'approve' });
  controller.executeNext({ commandId: 'built' });
  const before = JSON.stringify(controller.world);
  controller.cancel();
  assert.equal(JSON.stringify(controller.world) === before, true);
  assert.equal(controller.executeNext({ commandId: 'cancelled' }).ok, false);
  const snapshot = controller.snapshot();
  snapshot.world.material = 99;
  assert.throws(() => WorldController.restore(snapshot), /world/);
});

test('a plan authored in a retained world survives save/load and resumes from its actual current state', () => {
  let world = createWorld();
  world = round(round(world, ['repair_pump']).world, ['fill']).world;
  world = resetWorld(world, captureMemory(world, 'water')).world;
  const controller = new WorldController({ world });
  controller.setGoal({ priority: 'backup-power' });
  offer(controller, { steps: [['repair_lamp'], ['grow']] });
  approve(controller, 'plan', { commandId: 'approve' });
  controller.executeNext({ commandId: 'lamp' });
  const restored = WorldController.restore(controller.snapshot());
  assert.equal(restored.executeNext({ commandId: 'bloom' }).world.status, 'won');
});

test('an already useful memory can be approved with an immediate explicit reset; cancelled reviews stay cancelled', () => {
  let world = round(createWorld(), ['repair_pump']).world;
  const controller = new WorldController({ world });
  controller.setGoal({ priority: 'preserve-pump' });
  offer(controller, { steps: [], memory: 'pump', afterReset: [['repair_lamp', 'fill'], ['grow']] });
  approve(controller, 'plan', { commandId: 'approve' });
  assert.equal(controller.executeNext({ commandId: 'must-reset' }).code, 'human-reset-required');
  assert.equal(controller.reset(captureMemory(world, 'pump'), { commandId: 'reset' }).ok, true);
  controller.executeNext({ commandId: 'build' });
  assert.equal(controller.executeNext({ commandId: 'grow' }).world.status, 'won');
  const fresh = new WorldController();
  offer(fresh);
  fresh.cancel();
  assert.equal(fresh.review('plan', { reviewer: 'checker', simulation: simulatePlan(fresh.world, waterPlan) }).ok, false);
});

test('registered action costs cannot be mutated through exported rule references', () => {
  assert.throws(() => { worldAPI.ACTIONS.repair_pump.cost.material = 0; }, TypeError);
  assert.equal(round(createWorld(), ['repair_pump']).world.material, 1);
});
