import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldController } from '../app/swarm/controller.mjs';
import { captureMemory } from '../app/swarm/world.mjs';
import { fixtureProvider, PUMP_PLAN } from './helpers/swarm-provider.mjs';
import { simulatePlan } from '../app/swarm/plans.mjs';
const { createSwarmSession } = await import('../app/web/swarm-session.mjs').catch(() => ({}));
const { SWARM_SAVE_KEY, readSwarmSave } = await import('../app/web/swarm-saves.mjs').catch(() => ({}));
const { createSwarmService } = await import('../app/server/swarm-service.mjs').catch(() => ({}));
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
function memoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return { writes: 0, getItem: key => map.get(key) ?? null, setItem(key, value) { this.writes++; map.set(key, value); }, removeItem: key => map.delete(key), map };
}
function connected(options = {}) {
  const service = createSwarmService({ provider: fixtureProvider() });
  return createSwarmSession({ storage: memoryStorage(), request: args => service.plan(args), ...options });
}

test('browser swarm exposes a durable session and separate save schema', () => {
  assert.equal(typeof createSwarmSession, 'function');
  assert.equal(typeof readSwarmSave, 'function');
  assert.equal(typeof SWARM_SAVE_KEY, 'string');
  assert.notEqual(SWARM_SAVE_KEY, 'one-sentence-world/run/1');
});
test('browser player explicitly approves a version, executes rounds, reloads, chooses one fact and wins', async () => {
  const storage = memoryStorage({ 'one-sentence-world/run/1': 'CLASSIC_UNTOUCHED' });
  const changes = [];
  const session = connected({ storage, onChange: state => changes.push(state) });
  assert.equal(storage.writes, 0, 'reading/creating a session must not rewrite saves');
  const original = session.inspect().world;
  assert.equal((await session.runDirective({ text: 'DO_NOT_SAVE_MY_RAW_DIRECTIVE', priority: 'backup-power' })).ok, true);
  assert.deepEqual(session.inspect().world, original);
  assert.equal(session.inspect().phase, 'review');
  const plan = session.inspect().plans.find(plan => plan.status === 'reviewed');
  assert.equal(session.approvePlan(plan.id, plan.version + 1).ok, false);
  assert.equal(session.approvePlan(plan.id, plan.version).ok, true);
  session.executeRound(); session.executeRound();
  assert.equal(session.inspect().phase, 'reset');
  const restored = connected({ storage });
  assert.equal(restored.inspect().phase, 'reset');
  const preview = restored.previewMemory('water');
  assert.equal(preview.fact.value, 3);
  assert.equal(restored.reset(preview.fact).ok, true);
  restored.executeRound(); restored.executeRound();
  assert.equal(restored.inspect().world.status, 'won');
  assert.equal(restored.inspect().world.power, 1);
  assert.equal(storage.getItem('one-sentence-world/run/1'), 'CLASSIC_UNTOUCHED');
  assert.equal(JSON.stringify(changes).includes('DO_NOT_SAVE_MY_RAW_DIRECTIVE'), false);
  assert.equal(storage.getItem(SWARM_SAVE_KEY).includes('DO_NOT_SAVE_MY_RAW_DIRECTIVE'), false);
  assert.equal(restored.exportSave().includes('DO_NOT_SAVE_MY_RAW_DIRECTIVE'), false);
  let calls = 0;
  const complete = createSwarmSession({ storage, request: async () => { calls++; throw new Error('must not request'); } });
  assert.equal((await complete.runDirective({ text: 'again' })).ok, false);
  assert.equal(calls, 0);
});
test('manual practice uses actual costs; invalid operations do not spend or revoke work, and returned worlds are detached', () => {
  const session = connected();
  const before = session.inspect().world;
  assert.equal(session.manualRound(['fill']).ok, false);
  assert.deepEqual(session.inspect().world, before);
  const result = session.manualRound(['repair_pump']);
  assert.equal(result.ok, true);
  result.world.material = 3;
  assert.equal(session.inspect().world.material, 1);
  session.manualRound(['fill']);
  session.reset(session.previewMemory('water').fact);
  session.manualRound(['repair_lamp']); session.manualRound(['grow']);
  assert.equal(session.inspect().world.status, 'won');
});
test('late results after manual construction/cancellation cannot roll back or overwrite a saved world', async () => {
  let pending;
  const service = createSwarmService({ provider: fixtureProvider() });
  const storage = memoryStorage();
  const session = createSwarmSession({ storage, request: args => new Promise(resolve => { pending = { args, resolve }; }) });
  const run = session.runDirective({ text: 'old plan', priority: 'backup-power' });
  await tick();
  session.manualRound(['repair_pump']);
  const snapshot = JSON.stringify(session.inspect().world);
  const saved = storage.getItem(SWARM_SAVE_KEY);
  const late = await service.plan({ ...pending.args, signal: undefined });
  pending.resolve(late);
  assert.equal((await run).ok, false);
  assert.equal(JSON.stringify(session.inspect().world), snapshot);
  assert.equal(storage.getItem(SWARM_SAVE_KEY), saved);
});
test('latest directive wins while older results and invalid replacement intents leave it intact', async () => {
  const pending = [];
  const service = createSwarmService({ provider: fixtureProvider() });
  const session = createSwarmSession({ storage: memoryStorage(), request: args => new Promise(resolve => pending.push({ args, resolve })) });
  const first = session.runDirective({ text: 'first', priority: 'backup-power' });
  await tick();
  assert.equal((await session.runDirective({ text: 'invalid', priority: 'other' })).ok, false);
  assert.equal(session.inspect().job.status, 'running');
  const second = session.runDirective({ text: 'second', priority: 'preserve-pump' });
  await tick();
  pending[1].resolve(await service.plan({ ...pending[1].args, signal: undefined }));
  assert.equal((await second).ok, true);
  pending[0].resolve(await service.plan({ ...pending[0].args, signal: undefined }));
  assert.equal((await first).ok, false);
  assert.equal(session.inspect().priority, 'preserve-pump');
  assert.equal(session.inspect().plans.find(plan => plan.status === 'reviewed').plan.memory, 'pump');
});
test('a valid older-round fact cannot reset a newer world, and choosing another true fact cancels only the approved suffix', async () => {
  const session = connected();
  await session.runDirective({ text: 'water route', priority: 'backup-power' });
  const plan = session.inspect().plans.find(plan => plan.status === 'reviewed');
  session.approvePlan(plan.id, plan.version);
  const stale = captureMemory(session.inspect().world, 'water');
  session.executeRound(); session.executeRound();
  assert.equal(session.reset(stale).ok, false);
  assert.equal(session.reset(session.previewMemory('pump').fact).ok, true);
  assert.equal(session.inspect().active, null);
  assert.equal(session.inspect().world.pump, 1);
  assert.equal(session.inspect().world.water, 0);
});
test('corrupt saves are preserved without automatic overwrite; explicit discard affects only new mode', () => {
  const storage = memoryStorage({ [SWARM_SAVE_KEY]: '{BROKEN', 'one-sentence-world/run/1': 'KEEP_CLASSIC' });
  const session = connected({ storage });
  assert.equal(session.inspect().save.status, 'corrupt');
  session.manualRound(['repair_pump']);
  assert.equal(storage.getItem(SWARM_SAVE_KEY), '{BROKEN');
  assert.equal(session.exportRawSave(), '{BROKEN');
  assert.equal(session.discardBrokenSave({ confirmed: false }).ok, false);
  assert.equal(session.discardBrokenSave({ confirmed: true }).ok, true);
  assert.equal(readSwarmSave(storage).status, 'saved');
  assert.equal(storage.getItem('one-sentence-world/run/1'), 'KEEP_CLASSIC');
});
test('blocked/full storage keeps the live game playable and exposes unsaved status', () => {
  const storage = memoryStorage();
  storage.setItem = () => { throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); };
  const session = connected({ storage });
  assert.equal(session.manualRound(['repair_pump']).ok, true);
  assert.equal(session.inspect().save.status, 'quota');
  assert.equal(session.inspect().world.material, 1);
  const blocked = connected({ storage: { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } } });
  assert.equal(blocked.inspect().save.status, 'unavailable');
  assert.equal(blocked.manualRound(['repair_pump']).ok, true);
});
test('reload never resumes an unfinished model directive and does not rewrite its saved bytes on read', async () => {
  const storage = memoryStorage();
  const session = createSwarmSession({ storage, request: () => new Promise(() => {}) });
  void session.runDirective({ text: 'in flight' });
  await tick();
  const original = storage.getItem(SWARM_SAVE_KEY);
  const reads = storage.writes;
  const restored = connected({ storage });
  assert.equal(restored.inspect().job.status, 'interrupted');
  assert.equal(storage.getItem(SWARM_SAVE_KEY), original);
  assert.equal(storage.writes, reads);
  session.cancelDirective();
});
test('a planning result cannot replace local receipt history or submit a mutated world', async () => {
  const service = createSwarmService({ provider: fixtureProvider() });
  const session = createSwarmSession({ storage: memoryStorage(), request: async args => {
    assert.equal(args.snapshot.receipts.length, 0, 'wire snapshot must remain compact');
    const result = await service.plan(args);
    result.snapshot.world.material = 3;
    result.snapshot.world.revision++;
    return result;
  } });
  session.manualRound(['wait']);
  const before = session.inspect().world;
  assert.equal((await session.runDirective({ text: 'remaining work' })).ok, false);
  assert.deepEqual(session.inspect().world, before);
  assert.equal(JSON.parse(session.exportSave()).controller.receipts.length, 1);
});
test('last valid committed save can recover a damaged current save only after explicit action', () => {
  const storage = memoryStorage();
  const session = connected({ storage });
  session.manualRound(['repair_pump']);
  const previous = session.inspect().world;
  session.manualRound(['fill']);
  storage.setItem(SWARM_SAVE_KEY, '{DAMAGED_CURRENT');
  const restored = connected({ storage });
  assert.equal(restored.inspect().save.hasBackup, true);
  assert.equal(restored.recoverBackup({ confirmed: false }).ok, false);
  assert.equal(storage.getItem(SWARM_SAVE_KEY), '{DAMAGED_CURRENT');
  assert.equal(restored.recoverBackup({ confirmed: true }).ok, true);
  assert.deepEqual(restored.inspect().world, previous);
});
test('valid JSON key order differences do not make an unchanged world stale', async () => {
  const service = createSwarmService({ provider: fixtureProvider() });
  const session = createSwarmSession({ storage: memoryStorage(), request: async args => {
    const result = await service.plan(args);
    result.snapshot.world = Object.fromEntries(Object.entries(result.snapshot.world).reverse());
    return result;
  } });
  assert.equal((await session.runDirective({ text: 'same world' })).ok, true);
});
for (const damage of ['wrong-priority', 'wrong-ready-id']) test('ready results reject ' + damage, async () => {
    const service = createSwarmService({ provider: fixtureProvider() });
    const session = createSwarmSession({ storage: memoryStorage(), request: async args => {
      const result = await service.plan(args);
      if (damage === 'wrong-ready-id') result.report.readyPlans = ['not-a-real-plan'];
      else {
        const candidate = result.snapshot.plans[0][1];
        candidate.plan = structuredClone(PUMP_PLAN);
        candidate.dependencies = simulatePlan(args.snapshot.world, PUMP_PLAN).dependencies;
        result.report.proposals = [structuredClone(candidate)];
      }
      return result;
    } });
    assert.equal((await session.runDirective({ text: 'need backup', priority: 'backup-power' })).ok, false, damage);
    assert.equal(session.inspect().world.turn, 0);
});
