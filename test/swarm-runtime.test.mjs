import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldController } from '../app/swarm/controller.mjs';
import { captureMemory } from '../app/swarm/world.mjs';
import { fixtureProvider, WATER_PLAN, PUMP_PLAN, action, envelope } from './helpers/swarm-provider.mjs';
import { ArtifactStore } from '../app/swarm/tools.mjs';
import { createWorld } from '../app/swarm/world.mjs';
const { SwarmRuntime } = await import('../app/swarm/runtime.mjs').catch(() => ({}));
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('game-scoped swarm runtime exposes a bounded real tool loop', () => assert.equal(typeof SwarmRuntime, 'function'));

test('dynamic delegation, private histories, failed simulation/local repair, explicit handoff and peer review produce a player proposal', async () => {
  const controller = new WorldController();
  const provider = fixtureProvider({ repair: true });
  const events = [];
  const runtime = new SwarmRuntime({ controller, provider, onEvent: event => events.push(event) });
  const before = JSON.stringify(controller.world);
  const report = await runtime.runDirective({ text: 'RAW_PRIVATE_DIRECTIVE', priority: 'backup-power' });
  assert.equal(report.status, 'ready');
  assert.equal(report.mode, 'fixture');
  assert.equal(report.agents.length, 3);
  assert.equal(report.calls <= 12, true);
  assert.equal(report.receipts.some(item => item.tool === 'simulate' && item.code === 'insufficient-material'), true);
  assert.equal(report.receipts.filter(item => item.tool === 'simulate' && item.ok).length >= 2, true);
  assert.equal(report.receipts.some(item => item.tool === 'request_help' && item.ok), true);
  assert.equal(report.receipts.some(item => item.tool === 'review' && item.ok), true);
  assert.equal(report.experiments.some(item => item.plan.steps[0].length === 2 && item.result.code === 'insufficient-material'), true);
  assert.equal(JSON.stringify(controller.world) === before, true);
  assert.equal(controller.plans.find(plan => plan.status === 'reviewed')?.owner, 'builder');
  assert.equal(controller.approve(report.readyPlans[0], { commandId: 'human-approved', version: report.proposals.find(plan => plan.id === report.readyPlans[0]).version }).ok, true);
  for (const call of provider.calls.filter(call => call.agent.id !== 'builder')) assert.equal(JSON.stringify(call.history).includes('PRIVATE_BUILDER'), false);
  assert.equal(provider.calls.filter(call => call.agent.id === 'builder').at(-1).history.length > 1, true);
  assert.equal(JSON.stringify(runtime.inspect()).includes('RAW_PRIVATE_DIRECTIVE'), false);
  assert.equal(JSON.stringify(runtime.inspect()).includes('PRIVATE_BUILDER'), false);
  assert.equal(JSON.stringify(events).includes('RAW_PRIVATE_DIRECTIVE'), false);
  const receipt = report.receipts.at(-1);
  for (const key of ['worldId', 'worldRevision', 'goalVersion', 'taskVersion', 'attempt', 'agentId']) assert.notEqual(receipt[key], undefined);
});

test('scoped artifacts cannot be read without explicit sharing; members cannot self-review or execute world tools', async () => {
  let note;
  let sim;
  let candidate;
  const controller = new WorldController();
  const runtime = new SwarmRuntime({ controller, provider: { mode: 'fixture', async agentTurn(input) {
    const last = input.observation.results.at(-1);
    if (input.agent.id === 'coordinator') {
      const n = input.agent.attempt;
      if (n === 1) return envelope([action('publish', { kind: 'note', content: 'private note' })]);
      if (n === 2) { note = last.ref; return envelope([action('delegate', { name: 'intruder', task: 'Try an unshared ref.' }), action('simulate', { plan: WATER_PLAN })]); }
      if (n === 3) { sim = last.ref; return envelope([action('propose', { id: 'p', title: { zh: '方案', en: 'Plan' }, plan: WATER_PLAN, simulation: sim })]); }
      if (n === 4) { candidate = last.ref; return envelope([action('review', { ref: candidate, simulation: sim, approve: true, summary: { zh: '自审', en: 'Self review' } })]); }
      return envelope([action('execute', {}), action('observe', { secret: true })], 'done');
    }
    return envelope([action('inspect_artifact', { ref: note })], 'done');
  } } });
  const report = await runtime.runDirective({ text: 'test', priority: 'backup-power' });
  assert.equal(report.receipts.some(item => item.code === 'artifact-forbidden'), true);
  assert.equal(report.receipts.some(item => item.code === 'self-review'), true);
  assert.equal(report.receipts.some(item => item.code === 'unknown-tool'), true);
  assert.equal(report.receipts.some(item => item.code === 'invalid-tool-args'), true);
  assert.equal(controller.world.turn, 0);
  assert.equal(report.readyPlans.length, 0);
});

test('member cardinality, actual concurrency and total model turns are hard limits', async () => {
  let active = 0;
  let peak = 0;
  const runtime = new SwarmRuntime({ controller: new WorldController(), limits: { maxCalls: 8 }, provider: { mode: 'fixture', async agentTurn(input, signal) {
    active++;
    peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 5));
    active--;
    if (input.agent.id === 'coordinator') return envelope(Array.from({ length: 6 }, (_, i) => action('delegate', { name: `member${i}`, task: 'Observe and wait.' })), 'yield');
    return envelope([action('observe')]);
  } } });
  const report = await runtime.runDirective({ text: 'test' });
  assert.equal(report.status, 'budget');
  assert.equal(report.calls, 8);
  assert.equal(report.agents.length, 5);
  assert.equal(peak, 2);
  assert.equal(report.receipts.some(item => item.code === 'agent-limit'), true);
});

test('cancel returns promptly even if a provider ignores abort; late results cannot publish and physical permits stay held', async () => {
  const pending = [];
  let active = 0;
  let peak = 0;
  const controller = new WorldController();
  const runtime = new SwarmRuntime({ controller, provider: { mode: 'fixture', agentTurn() {
    active++;
    peak = Math.max(peak, active);
    return new Promise(resolve => pending.push(output => { active--; resolve(output); }));
  } } });
  const first = runtime.runDirective({ text: 'old' });
  await tick();
  runtime.cancel();
  assert.equal((await first).status, 'cancelled');
  const second = runtime.runDirective({ text: 'new' });
  await tick();
  assert.equal(pending.length, 2);
  runtime.cancel();
  assert.equal((await second).status, 'cancelled');
  const third = runtime.runDirective({ text: 'third' });
  await tick();
  assert.equal(pending.length, 2, 'unconfirmed stop must not release the physical model slot');
  pending.shift()(envelope([action('publish', { kind: 'note', content: 'LATE_OLD' })], 'done'));
  await tick();
  assert.equal(pending.length, 2);
  assert.equal(peak, 2);
  pending.shift()(envelope([], 'done'));
  pending.shift()(envelope([], 'done'));
  assert.equal((await third).status, 'stalled');
  assert.equal(JSON.stringify(runtime.inspect()).includes('LATE_OLD'), false);
  assert.equal(controller.world.turn, 0);
});

test('a changed goal or reset rejects in-flight work instead of accepting it in a new world', async () => {
  let resolve;
  const controller = new WorldController();
  const runtime = new SwarmRuntime({ controller, provider: { mode: 'fixture', agentTurn() { return new Promise(done => { resolve = done; }); } } });
  const first = runtime.runDirective({ text: 'old' });
  await tick();
  controller.reset(captureMemory(controller.world, 'water'), { commandId: 'manual-reset' });
  resolve(envelope([action('publish', { kind: 'note', content: 'stale' })], 'done'));
  const report = await first;
  assert.equal(report.status, 'stale-world');
  assert.equal(report.receipts.some(item => item.ok && item.tool === 'publish'), false);
  const second = runtime.runDirective({ text: 'priority change' });
  await tick();
  controller.setGoal({ priority: 'preserve-pump' });
  resolve(envelope([action('publish', { kind: 'note', content: 'stale goal' })], 'done'));
  assert.equal((await second).status, 'stale-goal');
});

test('deadline and malformed provider envelopes stop within the job budget without spending game rounds', async () => {
  const controller = new WorldController();
  const runtime = new SwarmRuntime({ controller, limits: { budgetMs: 25 }, provider: { mode: 'fixture', agentTurn() { return new Promise(() => {}); } } });
  assert.equal((await runtime.runDirective({ text: 'timeout' })).status, 'timeout');
  const bad = new SwarmRuntime({ controller, limits: { maxCalls: 2 }, provider: { mode: 'fixture', async agentTurn() { return { actions: [], status: 'done', unexpected: true }; } } });
  const result = await bad.runDirective({ text: 'bad JSON' });
  assert.equal(result.status, 'budget');
  assert.equal(result.receipts.some(item => item.code === 'invalid-envelope'), true);
  assert.equal(controller.world.turn, 0);
});

test('revised inputs invalidate dependent artifacts while unrelated accepted material remains current', () => {
  const store = new ArtifactStore('test');
  const first = store.put({ id: 'blueprint', owner: 'a', kind: 'blueprint', data: { lamp: 0 } });
  const dependent = store.put({ owner: 'a', kind: 'note', data: { checked: true }, parents: [first.ref] });
  const unrelated = store.put({ owner: 'a', kind: 'note', data: { note: 'keep' } });
  store.put({ id: 'blueprint', owner: 'a', kind: 'blueprint', data: { lamp: 1 } });
  const metadata = store.metadata(createWorld());
  assert.equal(metadata.find(item => item.ref.id === dependent.ref.id).stale, true);
  assert.equal(metadata.find(item => item.ref.id === unrelated.ref.id).stale, false);
  assert.deepEqual(store.read('a', first.ref).data, { lamp: 0 });
  assert.throws(() => store.read('b', first.ref), /forbidden/);
});

test('late review of a locally revised plan is rejected and independent material is preserved', async () => {
  let oldRef;
  let oldSimulation;
  let releaseChecker;
  const controller = new WorldController();
  const provider = { mode: 'fixture', async agentTurn(input) {
    const own = kind => input.observation.materials.filter(item => item.kind === kind && item.owner === input.agent.id).at(-1);
    if (input.agent.id === 'coordinator') {
      if (input.agent.attempt === 1) return envelope([action('publish', { kind: 'note', content: 'UNRELATED' }), action('simulate', { plan: WATER_PLAN })]);
      if (input.agent.attempt === 2) return envelope([action('propose', { id: 'garden', title: { zh: '首稿', en: 'Draft' }, plan: WATER_PLAN, simulation: own('simulation').ref })]);
      if (input.agent.attempt === 3) {
        oldRef = own('plan').ref;
        return envelope([action('delegate', { name: 'checker', task: 'Review exact version 1.', materials: [oldRef] }), action('simulate', { plan: PUMP_PLAN })]);
      }
      if (input.agent.attempt === 4) return envelope([action('propose', { id: 'garden', title: { zh: '修订', en: 'Revision' }, plan: PUMP_PLAN, simulation: own('simulation').ref })]);
      releaseChecker();
      return envelope([], 'done');
    }
    if (input.agent.attempt === 1) { await new Promise(resolve => { releaseChecker = resolve; }); return envelope([action('simulate', { ref: oldRef })]); }
    if (input.agent.attempt === 2) {
      oldSimulation = own('simulation').ref;
      return envelope([action('review', { ref: oldRef, simulation: oldSimulation, approve: true, summary: { zh: '旧稿', en: 'Old draft' } })]);
    }
    return envelope([], 'done');
  } };
  const runtime = new SwarmRuntime({ controller, provider, limits: { budgetMs: 1000 } });
  const report = await runtime.runDirective({ text: 'test' });
  assert.equal(report.status, 'stalled');
  assert.equal(report.receipts.some(item => item.code === 'stale-artifact'), true);
  assert.equal(report.readyPlans.length, 0);
  assert.equal(report.artifacts.filter(item => item.kind === 'note' && !item.stale).length, 1);
  assert.equal(controller.plans[0].version, 2);
  assert.deepEqual(controller.plans[0].plan, PUMP_PLAN);
});

test('new runtime instances use globally distinct job/plan identities after loading committed state', async () => {
  const controller = new WorldController();
  const first = await new SwarmRuntime({ controller, provider: fixtureProvider() }).runDirective({ text: 'first' });
  const restored = WorldController.restore(controller.snapshot());
  const second = await new SwarmRuntime({ controller: restored, provider: fixtureProvider() }).runDirective({ text: 'second' });
  assert.notEqual(first.jobId, second.jobId);
  assert.equal(restored.plans.length, 2);
});

test('an unfinished candidate gets explicit peer-review feedback instead of silently ending a successful planning turn', async () => {
  let receivedMissingReview = false;
  const runtime = new SwarmRuntime({ controller: new WorldController(), provider: { mode: 'fixture', async agentTurn(input) {
    const own = kind => input.observation.materials.filter(item => item.kind === kind && item.owner === input.agent.id).at(-1);
    if (input.agent.id === 'coordinator') {
      if (input.agent.attempt === 1) return envelope([action('simulate', { plan: WATER_PLAN })]);
      if (input.agent.attempt === 2) return envelope([action('propose', { id: 'p', title: { zh: '草案', en: 'Draft' }, plan: WATER_PLAN, simulation: own('simulation').ref })], 'done');
      receivedMissingReview = input.observation.results.some(result => result.code === 'independent-review-required');
      return envelope([action('delegate', { name: 'checker', task: 'Review this exact candidate.', materials: [own('plan').ref] })], 'yield');
    }
    const plan = input.observation.materials.find(item => item.kind === 'plan');
    if (!own('simulation')) return envelope([action('simulate', { ref: plan.ref })]);
    return envelope([action('review', { ref: plan.ref, simulation: own('simulation').ref, approve: true, summary: { zh: '独立验算', en: 'Independently simulated' } })], 'done');
  } } });
  const report = await runtime.runDirective({ text: 'draft is not reviewed', priority: 'backup-power' });
  assert.equal(report.status, 'ready');
  assert.equal(receivedMissingReview, true);
});

test('cancelling a completed planning job revokes its public ready proposal and never changes committed world', async () => {
  const controller = new WorldController();
  const runtime = new SwarmRuntime({ controller, provider: fixtureProvider() });
  const ready = await runtime.runDirective({ text: 'plan' });
  assert.equal(ready.status, 'ready');
  runtime.cancel();
  assert.equal(runtime.inspect().status, 'cancelled');
  assert.equal(runtime.inspect().readyPlans.length, 0);
  assert.equal(controller.world.turn, 0);
});

test('a custom unlabeled provider cannot silently become real-model evidence', async () => {
  const runtime = new SwarmRuntime({ controller: new WorldController(), provider: { async agentTurn() { return envelope([], 'done'); } } });
  assert.equal((await runtime.runDirective({ text: 'custom' })).mode, 'custom');
});
