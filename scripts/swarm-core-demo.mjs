// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyRound, resetWorld, captureMemory, scoreWorld, solveWorld, readWorld } from '../app/swarm/world.mjs';
import { simulatePlan } from '../app/swarm/plans.mjs';
import { WorldController } from '../app/swarm/controller.mjs';
import { SwarmRuntime } from '../app/swarm/runtime.mjs';
import { fixtureProvider } from './fixtures/swarm-provider.mjs';
import { modelFromEnvironment } from '../app/server/provider.mjs';

const priorities = ['backup-power', 'preserve-pump'];
const directives = {
  'backup-power': '指挥队伍修复温室，让幼苗开花。优先目标：通关时至少剩余 1 格备用电力。请用真实试运行比较并提出跨轮方案，让另一位成员独立检查；施工与重置由我决定。',
  'preserve-pump': '指挥队伍修复温室，让幼苗开花。优先目标：通关时水泵仍处于修复状态；可以耗尽电力。请自行组织队伍、试运行并交接方案给独立成员检查；施工与重置由我决定。',
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const physical = world => ['cycle', 'turn', 'status', 'material', 'power', 'water', 'pump', 'lamp', 'bloom'].map(key => world[key]);

export function checkSwarmDemo(report) {
  const checks = { provenance: false, proposal: false, delegation: false, handoff: false, peerReview: false, playerApproval: false, won: false, priority: false, oneFactReset: false, exactExecution: false, saveRestore: false };
  try {
    const c = report.collaboration;
    checks.provenance = ['fixture', 'model', 'custom'].includes(report.mode) && report.mode === c.mode;
    checks.delegation = c.agents.length >= 2 && c.receipts.some(r => r.tool === 'delegate' && r.ok);
    const candidate = c.proposals.find(p => p.id === c.readyPlans[0]);
    checks.proposal = c.status === 'ready' && Boolean(candidate);
    checks.peerReview = Boolean(candidate?.reviewer && candidate.reviewer !== candidate.owner
      && c.receipts.some(r => r.tool === 'review' && r.ok && r.agentId === candidate.reviewer)
      && c.receipts.some(r => r.tool === 'simulate' && r.ok && r.agentId === candidate.reviewer));
    checks.handoff = c.artifacts.some(a => a.kind === 'plan' && a.owner === candidate?.owner && a.sharedWith.includes(candidate?.reviewer));
    if (!report.execution) return { passed: false, checks };
    const { plan, commands, snapshot } = report.execution;
    const proof = simulatePlan(report.initialWorld, plan);
    if (!proof.ok || !candidate || !same(plan, candidate.plan)) return { passed: false, checks };
    const approvals = commands.filter(command => command.type === 'approve');
    checks.playerApproval = approvals.length === 1 && commands[0] === approvals[0]
      && approvals[0].planId === candidate.id && approvals[0].version === candidate.version
      && candidate.reviewedVersion === candidate.version && candidate.reviewer !== candidate.owner;
    let replay = readWorld(report.initialWorld);
    let resets = 0;
    let valid = checks.playerApproval;
    const commandIds = new Set();
    for (const command of commands) {
      if (command.actor !== 'demo-player' || !command.ok || typeof command.commandId !== 'string' || !command.commandId.length || commandIds.has(command.commandId)) { valid = false; break; }
      commandIds.add(command.commandId);
      if (command.type === 'approve') continue;
      const result = command.type === 'round' ? applyRound(replay, command.operations, { worldId: replay.id, revision: replay.revision })
        : command.type === 'reset' ? resetWorld(replay, command.fact, { id: command.world.id }) : { ok: false };
      if (!result.ok || !same(result.world, command.world)) { valid = false; break; }
      replay = result.world;
      if (command.type === 'reset') resets++;
    }
    const actualOperations = commands.filter(c => c.type === 'round').map(c => c.operations);
    const expectedOperations = [...plan.steps, ...(plan.afterReset ?? [])];
    const resetCommand = commands.find(c => c.type === 'reset');
    checks.oneFactReset = resets === 1 && resetCommand.fact.field === plan.memory && resetCommand.fact.value === proof.reset?.fact.value;
    checks.exactExecution = valid && same(actualOperations, expectedOperations) && same(physical(replay), physical(proof.final)) && same(replay, report.finalWorld);
    checks.won = checks.exactExecution && replay.status === 'won';
    const score = scoreWorld(replay);
    checks.priority = score.won && (report.priority === 'backup-power' ? score.backupPower : report.priority === 'preserve-pump' ? score.preservedPump : true);
    checks.saveRestore = same(WorldController.restore(snapshot).world, replay);
  } catch { /* An invalid witness is a failed check, never a recovery route. */ }
  return { passed: Object.values(checks).every(Boolean), checks };
}
export function summarizeSwarmChecks(results, { requireModel = true } = {}) {
  const eligible = results.filter(report => priorities.includes(report.priority) && (!requireModel || report.mode === 'model') && checkSwarmDemo(report).passed);
  const missing = priorities.filter(priority => !eligible.some(report => report.priority === priority));
  const memories = new Set(eligible.map(report => report.execution.plan.memory));
  return { passed: !missing.length && memories.size >= 2, missing, differentStrategies: memories.size >= 2, requireModel };
}
export function executeReviewedPlan(controller, candidate) {
    const commands = [];
    const record = (type, result, extra = {}) => {
      if (!result.ok) throw new Error(`demo-player:${type}:${result.code}`);
      commands.push({ actor: 'demo-player', type, ok: true, world: result.world, ...extra });
    };
    record('approve', controller.approve(candidate.id, { commandId: 'demo-approve', version: candidate.version }), { planId: candidate.id, version: candidate.version, commandId: 'demo-approve' });
    let index = 0;
    for (const operations of candidate.plan.steps) {
      const commandId = `demo-round-${++index}`;
      record('round', controller.executeNext({ commandId }), { operations, commandId });
    }
    // Restore committed state and approval; private/in-flight model turns are never restored.
    controller = WorldController.restore(JSON.parse(JSON.stringify(controller.snapshot())));
    if (candidate.plan.memory !== undefined) {
      const fact = captureMemory(controller.world, candidate.plan.memory);
      record('reset', controller.reset(fact, { commandId: 'demo-reset' }), { fact, commandId: 'demo-reset' });
      for (const operations of candidate.plan.afterReset) {
        const commandId = `demo-round-${++index}`;
        record('round', controller.executeNext({ commandId }), { operations, commandId });
      }
    }
    const execution = { planId: candidate.id, plan: candidate.plan, commands, score: scoreWorld(controller.world), snapshot: controller.snapshot() };
    return { controller, execution };
}
export async function runSwarmDemo({ provider = fixtureProvider(), priority = 'backup-power', text = directives[priority], signal, onEvent = () => {} } = {}) {
  let controller = new WorldController();
  const initialWorld = controller.world;
  const started = performance.now();
  const runtime = new SwarmRuntime({ controller, provider, onEvent });
  const collaboration = await runtime.runDirective({ text, priority, signal });
  let execution = null;
  if (collaboration.status === 'ready') {
    const candidate = controller.plans.find(p => p.id === collaboration.readyPlans[0]);
    ({ controller, execution } = executeReviewedPlan(controller, candidate));
  }
  const noReset = solveWorld(initialWorld, { allowReset: false });
  const report = { schema: 2, mode: collaboration.mode, model: provider.modelName ?? null, modelSettings: provider.swarmSettings ?? null, priority, elapsedMs: Math.round(performance.now() - started),
    validation: { kind: collaboration.mode === 'model' ? 'live-model-run' : 'fixture-run', freshModelTurns: collaboration.mode === 'model' ? collaboration.calls : 0 },
    initialWorld, finalWorld: controller.world, proof: { noReset }, collaboration, execution };
  return { ...report, ...checkSwarmDemo(report) };
}
export function configuredSwarmProvider() {
  const envPath = process.env.OSW_MODEL_ENV_FILE ?? fileURLToPath(new URL('../.env', import.meta.url));
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const provider = modelFromEnvironment(process.env);
  if (!provider) throw new Error('Configure the game .env: OSW_MODEL_URL / OSW_MODEL_NAME / OSW_MODEL_API_KEY.');
  return provider;
}
export async function runSwarmCLI({ model = false, priority = 'both', language = 'zh' } = {}) {
  if (!['both', ...priorities].includes(priority) || !['zh', 'en'].includes(language)) throw new Error('Use --priority both|backup-power|preserve-pump and --lang zh|en');
  const cases = priority === 'both' ? priorities : [priority];
  const provider = model ? configuredSwarmProvider() : fixtureProvider();
  const directory = resolve('work', `swarm-core-${model ? 'model' : 'fixture'}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  await mkdir(directory, { recursive: true });
  const results = [];
  console.log(language === 'zh' ? `${model ? '真实模型' : '脚本样例（不调用模型）'} | ${cases.length} 条指令 | 每条最多 12 次请求、90 秒` : `${model ? 'Real model' : 'Scripted fixture (no model calls)'} | ${cases.length} directives | max 12 calls / 90s each`);
  for (const current of cases) {
    const report = await runSwarmDemo({ provider, priority: current, onEvent: event => {
      if (model && ['model-start', 'job-finished'].includes(event.type)) console.log(JSON.stringify(event));
    } });
    results.push(report);
    await writeFile(resolve(directory, `${current}.json`), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify({ priority: current, mode: report.mode, status: report.collaboration.status, passed: report.passed, calls: report.collaboration.calls,
      agents: report.collaboration.agents.map(a => a.id), memory: report.execution?.plan.memory ?? null, score: report.execution?.score ?? null, elapsedMs: report.elapsedMs }));
  }
  const summary = priority === 'both' ? summarizeSwarmChecks(results, { requireModel: model }) : { passed: results.every(r => r.passed) };
  await writeFile(resolve(directory, 'summary.json'), JSON.stringify({ ...summary, mode: model ? 'model' : 'fixture', reports: results.map(r => ({ priority: r.priority, passed: r.passed, calls: r.collaboration.calls, elapsedMs: r.elapsedMs })) }, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ ...summary, directory }));
  if (!summary.passed) process.exitCode = 1;
  return { results, summary, directory };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const value = flag => process.argv[process.argv.indexOf(flag) + 1];
  await runSwarmCLI({ model: process.argv.includes('--model'), priority: process.argv.includes('--priority') ? value('--priority') : 'both', language: process.argv.includes('--lang') ? value('--lang') : 'zh' });
}
