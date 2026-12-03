import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldController } from '../app/swarm/controller.mjs';
import { createSwarmSession } from '../app/web/swarm-session.mjs';
import { SWARM_SAVE_KEY } from '../app/web/swarm-saves.mjs';
import { publicSwarmEvent } from '../app/swarm/public.mjs';
import { createSwarmService } from '../app/server/swarm-service.mjs';
import { fixtureProvider, envelope } from './helpers/swarm-provider.mjs';
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
function store(seed = {}) { const values = new Map(Object.entries(seed)); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }; }
test('public events reject nonprimitive tool and status payloads', () => {
  assert.throws(() => publicSwarmEvent({ sequence: 1, type: 'tool-receipt', tool: { html: 'unexpected' } }), /public/);
  assert.throws(() => publicSwarmEvent({ sequence: 1, type: 'job-finished', status: ['unexpected'] }), /public/);
});
test('a stale same-origin session cannot overwrite another tab or new corrupt bytes; both versions can be exported', () => {
  const storage = store(), a = createSwarmSession({ storage }), b = createSwarmSession({ storage });
  a.manualRound(['repair_pump']); const current = storage.getItem(SWARM_SAVE_KEY);
  assert.equal(b.manualRound(['wait']).ok, false);
  assert.equal(b.inspect().save.status, 'conflict'); assert.equal(storage.getItem(SWARM_SAVE_KEY), current);
  assert.equal(JSON.parse(b.exportSave()).controller.world.pump, 0);
  assert.equal(b.exportSharedSave(), current);
  storage.setItem(SWARM_SAVE_KEY, 'NEW_CORRUPT_BYTES');
  assert.equal(a.manualRound(['fill']).ok, false);
  assert.equal(a.rechallenge().ok, false);
  assert.equal(storage.getItem(SWARM_SAVE_KEY), 'NEW_CORRUPT_BYTES');
});
test('a stale planning event cannot write over a newer checkpoint', async () => {
  const storage = store(); let pending;
  const a = createSwarmSession({ storage, request: args => new Promise(resolve => { pending = { args, resolve }; }) });
  const run = a.runDirective({ text: 'wait' }); await tick();
  const b = createSwarmSession({ storage }); b.manualRound(['repair_pump']);
  const saved = storage.getItem(SWARM_SAVE_KEY);
  pending.args.onEvent({ sequence: 1, type: 'member-created', agentId: 'late' });
  assert.equal(storage.getItem(SWARM_SAVE_KEY), saved); assert.equal(a.inspect().save.status, 'conflict');
  assert.equal((await run).ok, false);
});
test('a checkpoint changed during planning setup stops before calling the model', async () => {
  const backing = store(); let reads = 0, calls = 0;
  const storage = { getItem(key) { if (key === SWARM_SAVE_KEY && ++reads === 4) backing.setItem(key, 'EXTERNALLY_CHANGED'); return backing.getItem(key); }, setItem: backing.setItem };
  const session = createSwarmSession({ storage, request: async () => { calls++; throw new Error('must not call'); } });
  assert.equal((await session.runDirective({ text: 'stop before model' })).ok, false);
  assert.equal(calls, 0); assert.notEqual(session.inspect().phase, 'planning');
  assert.equal(backing.getItem(SWARM_SAVE_KEY), 'EXTERNALLY_CHANGED');
});
test('inconsistent active indices and malformed successful receipts enter damaged-save recovery', async () => {
  const service = createSwarmService({ provider: fixtureProvider() });
  const session = createSwarmSession({ storage: store(), request: args => service.plan(args) });
  await session.runDirective({ text: 'build', priority: 'backup-power' });
  const plan = session.inspect().availablePlans[0]; session.approvePlan(plan.id, plan.version); session.executeRound(); session.executeRound();
  const raw = JSON.parse(session.exportSave());
  const altered = structuredClone(raw); altered.controller.active.phase = 'before-reset';
  assert.throws(() => WorldController.restore(altered.controller), /snapshot/);
  for (const damage of ['not JSON', '["unknown",null]', '["manual",{}]']) {
    const copy = structuredClone(raw); copy.controller.receipts[0][1].key = damage;
    const damaged = createSwarmSession({ storage: store({ [SWARM_SAVE_KEY]: JSON.stringify(copy) }) });
    assert.equal(damaged.inspect().save.status, 'corrupt');
  }
  const copy = structuredClone(raw); copy.controller.receipts[1][1].result.cost.material = '<unsafe>';
  assert.throws(() => WorldController.restore(copy.controller), /snapshot/);
});
test('manual preferences are committed and restored, with correct final scoring target', () => {
  const storage = store(), session = createSwarmSession({ storage });
  assert.equal(session.setPriority('preserve-pump').ok, true);
  assert.equal(createSwarmSession({ storage }).inspect().priority, 'preserve-pump');
  session.manualRound(['repair_pump']); session.manualRound(['fill']); session.reset(session.previewMemory('water').fact);
  session.manualRound(['repair_lamp']); session.manualRound(['grow']);
  assert.equal(session.inspect().priority, 'preserve-pump'); assert.equal(session.inspect().world.pump, 0);
  session.rechallenge(); assert.equal(session.inspect().priority, 'bloom');
});
test('a job cancelled before physical admission reports zero actual provider starts', async () => {
  const pending = []; let count = 0;
  const service = createSwarmService({ provider: { mode: 'fixture', agentTurn() { count++; return new Promise(resolve => pending.push(resolve)); } }, limits: { maxCalls: 1, budgetMs: 1000 } });
  const input = () => ({ snapshot: new WorldController().snapshot(), text: 'hold', priority: 'bloom' });
  for (let i = 0; i < 2; i++) { const abort = new AbortController(); const run = service.plan({ ...input(), signal: abort.signal }); await tick(); abort.abort(); await run; }
  const abort = new AbortController(), run = service.plan({ ...input(), signal: abort.signal }); await tick(); abort.abort();
  const result = await run;
  assert.equal(count, 2); assert.equal(result.report.calls, 0); assert.equal(result.report.reservedCalls, 1);
  assert.equal(result.report.events.filter(event => event.type === 'model-start').length, 0);
  for (const resolve of pending) resolve(envelope([], 'done')); await tick();
});
test('an oversized in-memory history remains exportable and inspectable when autosave hits its cap', () => {
  const controller = new WorldController(); const w = controller.world;
  controller.manualRound(['wait'], { commandId: 'seed', worldId: w.id, revision: w.revision });
  const snapshot = controller.snapshot(), receipt = snapshot.receipts[0][1]; snapshot.receipts = [];
  const data = { schema: 1, controller: snapshot, job: {} }, target = 1499950;
  const entryLength = JSON.stringify(['r000000', receipt]).length;
  const emptyLength = JSON.stringify(data).length;
  const n = Math.floor((target - emptyLength + 1) / (entryLength + 1));
  snapshot.receipts = Array.from({ length: n }, (_, i) => ['r' + String(i).padStart(6, '0'), structuredClone(receipt)]);
  let extra = target - JSON.stringify(data).length;
  for (let i = 0; extra > 0; i++) { const add = Math.min(90, extra); snapshot.receipts[i][0] += 'x'.repeat(add); extra -= add; }
  const storage = store({ [SWARM_SAVE_KEY]: JSON.stringify(data) });
  const session = createSwarmSession({ storage }); assert.equal(session.inspect().save.status, 'saved');
  assert.equal(session.manualRound(['wait']).ok, true); assert.equal(session.inspect().save.status, 'invalid');
  assert(session.exportSave().length > 1500000);
  assert.equal(session.history().receipts.length, n + 1);
});
