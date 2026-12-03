// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Shared public DTOs; never serialize private runtime conversations.
import { readWorld, exactKeys } from './world.mjs';
import { validatePlan } from './plans.mjs';

const pick = (value, keys) => Object.fromEntries(keys.filter(key => value && Object.hasOwn(value, key)).map(key => [key, structuredClone(value[key])]));
function primitives(value, keys) {
  const result = pick(value, keys);
  if (Object.values(result).some(item => item !== null && !(typeof item === 'boolean' || typeof item === 'string' && item.length <= 200 || typeof item === 'number' && Number.isSafeInteger(item)))) throw new Error('invalid-public-primitive');
  return result;
}
const ref = value => {
  if (!exactKeys(value, ['id', 'version']) || typeof value.id !== 'string' || value.id.length > 150 || !Number.isSafeInteger(value.version) || value.version < 1) throw new Error('invalid-public-report');
  return { id: value.id, version: value.version };
};
const list = (value, limit = 512) => { if (!Array.isArray(value) || value.length > limit) throw new Error('invalid-public-report'); return value; };
export function publicSwarmEvent(value) {
  if (!value || typeof value !== 'object' || !Number.isSafeInteger(value.sequence) || value.sequence < 1 || typeof value.type !== 'string' || value.type.length > 60) throw new Error('invalid-public-event');
  const event = primitives(value, ['sequence', 'jobId', 'type', 'agentId', 'parent', 'attempt', 'taskVersion', 'call', 'status', 'calls', 'from', 'to', 'worldId', 'worldRevision', 'goalVersion', 'tool', 'ok', 'code', 'receiptSequence']);
  if (value.ref) event.ref = ref(value.ref);
  if (value.materials) event.materials = list(value.materials, 8).map(ref);
  return event;
}
function publicExperiment(value) {
  const result = pick(value.result, ['ok', 'code', 'phase', 'index', 'cost', 'score']);
  if (value.result?.blocker) {
    result.blocker = pick(value.result.blocker, ['code', 'field', 'action', 'need', 'actual']);
    if (value.result.blocker.world) result.blocker.world = readWorld(value.result.blocker.world);
  }
  if (value.result?.final) result.final = readWorld(value.result.final);
  if (value.result?.reset) result.reset = pick(value.result.reset, ['field', 'value', 'requiresPlayer']);
  return { ref: ref(value.ref), owner: value.owner, plan: validatePlan(value.plan) ? structuredClone(value.plan) : null, result };
}
export function publicSwarmReport(value) {
  if (!value || value.schema !== 1 || !['model', 'fixture', 'custom'].includes(value.mode) || typeof value.jobId !== 'string' || typeof value.status !== 'string') throw new Error('invalid-public-report');
  const report = primitives(value, ['schema', 'mode', 'jobId', 'status', 'goalVersion', 'priority', 'worldId', 'worldRevision', 'stale', 'calls', 'reservedCalls', 'peakConcurrent']);
  report.limits = pick(value.limits, ['maxAgents', 'maxConcurrent', 'maxCalls', 'budgetMs']);
  report.agents = list(value.agents, 5).map(agent => primitives(agent, ['id', 'parent', 'taskVersion', 'attempt', 'status']));
  report.events = list(value.events, 512).map(publicSwarmEvent);
  report.receipts = list(value.receipts, 128).map(item => ({ ...primitives(item, ['sequence', 'jobId', 'worldId', 'worldRevision', 'goalVersion', 'agentId', 'taskVersion', 'attempt', 'tool', 'ok', 'code']), ...(item.ref && { ref: ref(item.ref) }) }));
  report.artifacts = list(value.artifacts, 256).map(item => ({ ...pick(item, ['owner', 'kind', 'sharedWith', 'current', 'stale']), ref: ref(item.ref), parents: list(item.parents ?? [], 8).map(ref), provenance: list(item.provenance ?? [], 8).map(ref) }));
  report.experiments = list(value.experiments, 72).map(publicExperiment);
  report.readyPlans = list(value.readyPlans, 24).map(id => { if (typeof id !== 'string' || id.length > 100) throw new Error('invalid-public-report'); return id; });
  report.proposals = list(value.proposals, 72).map(item => pick(item, ['id', 'owner', 'goalVersion', 'version', 'plan', 'dependencies', 'status', 'reviewer', 'reviewedVersion']));
  if (JSON.stringify(report).length > 500000) throw new Error('public-report-too-large');
  return report;
}
