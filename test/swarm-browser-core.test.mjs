import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldController } from '../app/swarm/controller.mjs';
import * as world from '../app/swarm/world.mjs';

test('manual rounds are player-only atomic, versioned and durable commands', () => {
  const controller = new WorldController();
  assert.equal(typeof controller.manualRound, 'function');
  const start = controller.world;
  const invalid = controller.manualRound(['repair_pump', 'repair_lamp'], { commandId: 'conflict', worldId: start.id, revision: start.revision });
  assert.equal(invalid.ok, false);
  assert.deepEqual(controller.world, start);
  const valid = controller.manualRound(['repair_pump'], { commandId: 'build', worldId: start.id, revision: start.revision });
  assert.equal(valid.ok, true);
  assert.equal(controller.world.material, 1);
  const restored = WorldController.restore(controller.snapshot());
  assert.equal(restored.manualRound(['repair_pump'], { commandId: 'build', worldId: start.id, revision: start.revision }).duplicate, true);
  assert.equal(restored.manualRound(['fill'], { commandId: 'stale', worldId: start.id, revision: 0 }).code, 'stale-world');
});
test('plain HTTP browser identifiers use available random bytes without requiring randomUUID', () => {
  assert.equal(typeof world.createWorldId, 'function');
  const a = world.createWorldId({ getRandomValues(array) { array.fill(10); return array; } });
  assert.match(a, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
  assert.notEqual(world.createWorldId(null), world.createWorldId(null));
});
test('controller snapshots reject unexpected candidate fields before they enter browser diagnostics', () => {
  const controller = new WorldController();
  controller.propose({ id: 'p', owner: 'a', goalVersion: 0, plan: { steps: [['repair_pump'], ['fill']], memory: 'water', afterReset: [['repair_lamp'], ['grow']] } });
  const snapshot = controller.snapshot();
  snapshot.plans[0][1].privateHistory = ['NOT_PUBLIC'];
  assert.throws(() => WorldController.restore(snapshot), /snapshot/);
});
