import test from 'node:test';
import assert from 'node:assert/strict';
import { fixtureProvider } from './helpers/swarm-provider.mjs';
const { runSwarmDemo, checkSwarmDemo, summarizeSwarmChecks } = await import('../scripts/swarm-core-demo.mjs').catch(() => ({}));

test('swarm demo and evidence checker are importable without launching a model or server', () => {
  for (const fn of [runSwarmDemo, checkSwarmDemo, summarizeSwarmChecks]) assert.equal(typeof fn, 'function');
});

test('fixture demo executes the authored plan through human approval/reset and survives save/load', async () => {
  const results = [];
  for (const priority of ['backup-power', 'preserve-pump']) {
    const report = await runSwarmDemo({ provider: fixtureProvider(), priority, text: 'PRIVATE_RAW_COMMAND' });
    assert.equal(report.mode, 'fixture');
    assert.equal(report.passed, true);
    assert.equal(report.execution.commands.every(command => command.actor === 'demo-player'), true);
    assert.equal(report.execution.commands.filter(command => command.type === 'reset').length, 1);
    assert.equal(report.checks.saveRestore, true);
    assert.equal(report.proof.noReset.status, 'unsolved');
    assert.equal(report.proof.noReset.exhaustive, true);
    assert.equal(JSON.stringify(report).includes('PRIVATE_RAW_COMMAND'), false);
    results.push(report);
  }
  assert.notEqual(results[0].execution.plan.memory, results[1].execution.plan.memory);
  assert.deepEqual(results[0].execution.score, { won: true, backupPower: true, preservedPump: false });
  assert.deepEqual(results[1].execution.score, { won: true, backupPower: false, preservedPump: true });
  assert.equal(summarizeSwarmChecks(results, { requireModel: false }).passed, true);
  assert.equal(summarizeSwarmChecks(results, { requireModel: true }).passed, false);
});

test('evidence checker recomputes rules rather than trusting a success label or modified plan', async () => {
  const report = await runSwarmDemo({ provider: fixtureProvider(), priority: 'backup-power', text: 'check' });
  const forged = structuredClone(report);
  forged.execution.plan.steps = [['repair_pump', 'repair_lamp']];
  forged.passed = true;
  assert.equal(checkSwarmDemo(forged).passed, false);
  const noReview = structuredClone(report);
  noReview.collaboration.receipts = noReview.collaboration.receipts.filter(item => item.tool !== 'review');
  assert.equal(checkSwarmDemo(noReview).passed, false);
});

test('a failed model/fixture job stays a failure with no deterministic replacement', async () => {
  const report = await runSwarmDemo({ provider: { mode: 'fixture', async agentTurn() { return { actions: [], status: 'done' }; } }, text: 'try' });
  assert.equal(report.passed, false);
  assert.equal(report.collaboration.status, 'stalled');
  assert.equal(report.execution, null);
  assert.equal(report.finalWorld.turn, 0);
  assert.equal(report.checks.won, false);
});
