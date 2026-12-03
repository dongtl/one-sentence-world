import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldController } from '../app/swarm/controller.mjs';
import { captureMemory, createWorld, readWorld } from '../app/swarm/world.mjs';
import { simulatePlan } from '../app/swarm/plans.mjs';
import { SwarmRuntime } from '../app/swarm/runtime.mjs';
import { modelFromEnvironment } from '../app/server/provider.mjs';
import { runSwarmDemo, checkSwarmDemo, summarizeSwarmChecks } from '../scripts/swarm-core-demo.mjs';
import { fixtureProvider, WATER_PLAN, PUMP_PLAN, action, envelope } from './helpers/swarm-provider.mjs';

function propose(controller, plan = WATER_PLAN) {
  const result = controller.propose({ id: 'p', owner: 'author', goalVersion: controller.goalVersion, plan });
  assert.equal(result.ok, true);
  assert.equal(controller.review('p', { reviewer: 'peer', simulation: simulatePlan(controller.world, plan) }).ok, true);
  return result.candidate;
}
function ready() {
  const controller = new WorldController();
  const candidate = propose(controller);
  assert.equal(controller.approve('p', { commandId: 'approve', version: candidate.version }).ok, true);
  return controller;
}
function won() {
  const controller = ready();
  controller.executeNext({ commandId: 'r1' });
  controller.executeNext({ commandId: 'r2' });
  controller.reset(captureMemory(controller.world, 'water'), { commandId: 'reset' });
  controller.executeNext({ commandId: 'r3' });
  controller.executeNext({ commandId: 'r4' });
  assert.equal(controller.world.status, 'won');
  return controller;
}
test('review 1: construction results never expose committed world by reference', () => {
  const controller = ready();
  const result = controller.executeNext({ commandId: 'build' });
  const committed = controller.world;
  result.world.material = 3;
  result.world.pump = 0;
  assert.deepEqual(controller.world, committed);
});
test('review 1: reset results never expose the new committed world by reference', () => {
  const controller = ready();
  const result = controller.reset(captureMemory(controller.world, 'water'), { commandId: 'manual-reset' });
  const committed = controller.world;
  result.world.bloom = 1;
  assert.deepEqual(controller.world, committed);
});
test('review 2: approval binds the previewed version and its durable command identity', () => {
  const controller = new WorldController();
  const v1 = propose(controller);
  controller.approve('p', { commandId: 'approval', version: v1.version });
  const v2 = propose(controller, PUMP_PLAN);
  assert.equal(controller.approve('p', { commandId: 'old-preview', version: v1.version }).code, 'stale-plan-version');
  assert.equal(controller.approve('p', { commandId: 'approval', version: v2.version }).code, 'command-conflict');
  assert.equal(controller.approve('p', { commandId: 'missing-version' }).code, 'plan-version-required');
  assert.equal(controller.approve('p', { commandId: 'new-preview', version: v2.version }).ok, true);
  assert.equal(controller.approve('p', { commandId: 'new-preview', version: v2.version }).duplicate, true);
});
test('review 3: won worlds reject fresh proposals and approvals while keeping a restorable completion', () => {
  const controller = won();
  assert.equal(controller.propose({ id: 'finished', owner: 'author', goalVersion: controller.goalVersion, plan: { steps: [] } }).code, 'world-won');
  assert.equal(controller.approve('p', { commandId: 'new-approval', version: 1 }).code, 'world-won');
  assert.equal(WorldController.restore(controller.snapshot()).world.status, 'won');
  assert.equal(controller.rechallenge({ commandId: 'retry' }).world.status, 'active');
});
test('review 3: new directives on completed missions never consume model calls', async () => {
  const controller = won();
  let calls = 0;
  const version = controller.goalVersion;
  const runtime = new SwarmRuntime({ controller, provider: { mode: 'fixture', async agentTurn() { calls++; return envelope([], 'done'); } } });
  assert.equal((await runtime.runDirective({ text: 'again' })).status, 'world-closed');
  assert.equal(calls, 0);
  assert.equal(controller.goalVersion, version);
});
for (const fault of ['transport', 'malformed']) test(`review 4: a ${fault} retry preserves unacknowledged help instructions`, async () => {
  const marker = 'KEEP_THE_NEW_HELP_TASK';
  let faulted = false;
  let retained = false;
  const runtime = new SwarmRuntime({ controller: new WorldController(), limits: { maxCalls: 10 }, provider: { mode: 'fixture', async agentTurn(input) {
    if (input.agent.id === 'coordinator') {
      if (input.agent.attempt === 1) return envelope([action('delegate', { name: 'worker', task: 'Wait for explicit help instructions.' })]);
      return envelope([action('request_help', { to: 'worker', task: marker })], 'done');
    }
    if (!faulted && input.observation.inbox.some(message => message.task === marker)) {
      faulted = true;
      if (fault === 'transport') throw new Error('transient');
      return { invalid: true };
    }
    if (faulted) { retained = JSON.stringify(input.history).includes(marker); return envelope([], 'done'); }
    return envelope([], 'yield');
  } } });
  await runtime.runDirective({ text: 'dispatch' });
  assert.equal(faulted, true);
  assert.equal(retained, true);
});
test('review 5: a proposal revision can reuse verified operations without depending on its superseded self', async () => {
  const runtime = new SwarmRuntime({ controller: new WorldController(), provider: { mode: 'fixture', async agentTurn(input) {
    const own = kind => input.observation.materials.filter(item => item.kind === kind && item.owner === input.agent.id).at(-1);
    if (input.agent.id === 'coordinator') {
      if (input.agent.attempt === 1) return envelope([action('simulate', { plan: WATER_PLAN })]);
      if ([2, 4].includes(input.agent.attempt)) return envelope([action('propose', { id: 'p', title: { zh: `稿${input.agent.attempt}`, en: `Draft ${input.agent.attempt}` }, plan: WATER_PLAN, simulation: own('simulation').ref })]);
      if (input.agent.attempt === 3) return envelope([action('simulate', { ref: own('plan').ref })]);
      return envelope([action('delegate', { name: 'checker', task: 'Review the current revision.', materials: [own('plan').ref] })], 'yield');
    }
    const plan = input.observation.materials.find(item => item.kind === 'plan' && item.ref.version === 2);
    if (!own('simulation')) return envelope([action('simulate', { ref: plan.ref })]);
    return envelope([action('review', { ref: plan.ref, simulation: own('simulation').ref, approve: true, summary: { zh: '当前稿已验算', en: 'Current version simulated' } })], 'done');
  } } });
  const report = await runtime.runDirective({ text: 'revise the title only' });
  assert.equal(report.status, 'ready');
  assert.equal(report.proposals[0].version, 2);
  assert.equal(report.artifacts.find(item => item.kind === 'plan' && item.ref.version === 2).stale, false);
});
test('review 6: evidence requires one matching versioned human approval before construction', async () => {
  const report = await runSwarmDemo({ provider: fixtureProvider(), text: 'test' });
  const missing = structuredClone(report);
  missing.execution.commands = missing.execution.commands.filter(command => command.type !== 'approve');
  assert.equal(checkSwarmDemo(missing).passed, false);
  const wrong = structuredClone(report);
  wrong.execution.commands.find(command => command.type === 'approve').version = 999;
  assert.equal(checkSwarmDemo(wrong).passed, false);
});
test('review 6: fixture provenance cannot be promoted by changing an outer mode label', async () => {
  const results = [];
  for (const priority of ['backup-power', 'preserve-pump']) {
    const report = await runSwarmDemo({ provider: fixtureProvider(), priority, text: 'test' });
    report.mode = 'model'; results.push(report);
  }
  assert.equal(summarizeSwarmChecks(results, { requireModel: true }).passed, false);
});
test('review 6: strategy diversity only counts reports of the requested evidence mode', async () => {
  const backup = await runSwarmDemo({ provider: fixtureProvider(), priority: 'backup-power', text: 'test' });
  backup.mode = 'model'; backup.collaboration.mode = 'model'; // synthetic evidence-mode unit case, never a live run
  const pump = await runSwarmDemo({ provider: fixtureProvider(), priority: 'preserve-pump', text: 'test' });
  assert.equal(summarizeSwarmChecks([backup, pump], { requireModel: true }).differentStrategies, false);
});
test('review 7: snapshot loader rejects detectable impossible victories and malformed review metadata', () => {
  const controller = new WorldController();
  const forged = controller.snapshot(); forged.world.bloom = 1; forged.world.status = 'won';
  assert.throws(() => WorldController.restore(forged), /world/);
  assert.throws(() => readWorld({ ...createWorld(), revision: 3 }), /world/);
  controller.propose({ id: 'p', owner: 'author', goalVersion: 0, plan: WATER_PLAN });
  const fakeReview = controller.snapshot();
  fakeReview.plans[0][1].status = 'reviewed'; fakeReview.plans[0][1].reviewedVersion = 1;
  assert.throws(() => WorldController.restore(fakeReview), /world/);
  fakeReview.plans[0][1].reviewer = 'author';
  assert.throws(() => WorldController.restore(fakeReview), /world/);
  fakeReview.plans[0][1].reviewer = 'peer'; fakeReview.plans[0][1].dependencies = null;
  assert.throws(() => WorldController.restore(fakeReview), /world/);
});
test('review 8: pre-aborted replacement preserves a previous ready plan and its goal version', async () => {
  const controller = new WorldController();
  const runtime = new SwarmRuntime({ controller, provider: fixtureProvider() });
  const first = await runtime.runDirective({ text: 'first' });
  const snapshot = JSON.stringify(controller.snapshot());
  const aborted = await runtime.runDirective({ text: 'cancelled replacement', signal: AbortSignal.abort() });
  assert.equal(aborted.status, 'cancelled');
  assert.equal(JSON.stringify(controller.snapshot()) === snapshot, true);
  assert.equal(runtime.inspect().jobId, first.jobId);
});
test('review 8: invalid replacement intent does not cancel a running directive', async () => {
  const runtime = new SwarmRuntime({ controller: new WorldController(), provider: { mode: 'fixture', agentTurn() { return new Promise(() => {}); } } });
  const pending = runtime.runDirective({ text: 'running' });
  try {
    await assert.rejects(runtime.runDirective({ text: 'invalid', priority: 'no-such-goal' }), /priority/);
    assert.equal(runtime.inspect().status, 'running');
  } finally { runtime.cancel(); await pending; }
});
test('review 9: event cursors are strictly monotonic and receipt ordinals stay separate', async () => {
  const report = await new SwarmRuntime({ controller: new WorldController(), provider: fixtureProvider() }).runDirective({ text: 'events' });
  assert.deepEqual(report.events.map(event => event.sequence), report.events.map((_, index) => index + 1));
  assert.deepEqual(report.events.filter(event => event.type === 'tool-receipt').map(event => event.receiptSequence), report.receipts.map(receipt => receipt.sequence));
});
test('review compatibility: irrelevant swarm configuration cannot break classic model startup', async () => {
  let calls = 0;
  const provider = modelFromEnvironment({ OSW_MODEL_URL: 'https://api.deepseek.com/chat/completions', OSW_MODEL_NAME: 'deepseek-flash', OSW_SWARM_THINKING: 'invalid' }, async () => {
    calls++; return new Response(JSON.stringify({ choices: [{ message: { content: '{"field":"water","value":3}' } }] }));
  });
  assert.deepEqual(await provider.parse('满水', { water: 3, power: 0 }), { field: 'water', value: 3 });
  await assert.rejects(provider.agentTurn({ agent: { id: 'a' }, tools: [], history: [{ role: 'user', content: 'JSON' }] }), /OSW_SWARM_THINKING/);
  assert.equal(calls, 1);
});
