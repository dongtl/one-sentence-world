// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import { WorldController, PRIORITIES } from '../swarm/controller.mjs';
import { MEMORY_FIELDS, createWorldId, captureMemory, resetWorld } from '../swarm/world.mjs';
import { dependenciesMatch, simulatePlan } from '../swarm/plans.mjs';
import { publicSwarmEvent, publicSwarmReport } from '../swarm/public.mjs';
import { requestSwarmPlan, swarmClientError } from './swarm-network.mjs';
import { readSwarmSave, writeSwarmSave, publicSwarmJob, serializeSwarmSave, SWARM_SAVE_KEY } from './swarm-saves.mjs';

const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const equal = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
function abortable(promise, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => { clean(); reject(swarmClientError('CANCELLED')); };
    const clean = () => signal.removeEventListener('abort', stop);
    if (signal.aborted) return stop();
    signal.addEventListener('abort', stop, { once: true });
    promise.then(value => { clean(); resolve(value); }, error => { clean(); reject(error); });
  });
}
export function createSwarmSession({ storage, request = requestSwarmPlan, onChange = () => {} } = {}) {
  if (storage === undefined) { try { storage = globalThis.localStorage; } catch {} }
  const loaded = readSwarmSave(storage);
  let controller = loaded.controller ?? new WorldController();
  let job = loaded.job ?? publicSwarmJob();
  if (job.status === 'running') job = { ...job, status: 'interrupted', error: 'INTERRUPTED' };
  let save = { status: loaded.status, hasBackup: Boolean(loaded.backup) };
  let corruptRaw = loaded.status === 'corrupt' ? loaded.raw : null;
  let expectedRaw = loaded.raw ?? null;
  let epoch = 0;
  let activeRequest = null;
  let actionError = null;
  function available() {
    return controller.plans.filter(plan => plan.status === 'reviewed' && plan.goalVersion === controller.goalVersion && dependenciesMatch(controller.world, plan.dependencies));
  }
  function inspect() {
    const snapshot = controller.snapshot();
    const world = controller.world;
    const phase = world.status === 'won' ? 'won' : job.status === 'running' ? 'planning' : snapshot.active?.phase === 'reset' ? 'reset'
      : snapshot.active ? 'execute' : world.status === 'failed' ? 'failed' : available().length ? 'review' : 'command';
    const visibleJob = publicSwarmJob(job);
    if (visibleJob.status === 'running') visibleJob.elapsedMs = Math.max(0, Math.min(90000, Date.now() - visibleJob.startedAt));
    return structuredClone({ world, phase, goalVersion: controller.goalVersion, priority: controller.priority, active: snapshot.active,
      plans: controller.plans, availablePlans: available(), job: visibleJob, save, error: actionError });
  }
  function emit() { try { onChange(inspect()); } catch { /* A view callback cannot undo committed rules. */ } }
  function checkpointFresh({ allowCorrupt = false } = {}) {
    if (save.status === 'conflict' || !allowCorrupt && save.status === 'corrupt') return false;
    try {
      if (storage?.getItem && storage.getItem(SWARM_SAVE_KEY) !== expectedRaw) {
        epoch++; activeRequest?.abort(); activeRequest = null;
        job = { ...job, status: job.status === 'running' ? 'interrupted' : job.status, error: 'SAVE_CONFLICT' };
        save = { ...save, status: 'conflict' }; actionError = 'SAVE_CONFLICT'; return false;
      }
    } catch { /* Blocked storage permits explicitly warned in-memory play. */ }
    return true;
  }
  function persist() {
    if (save.status === 'corrupt' || save.status === 'conflict' || !checkpointFresh()) return;
    const written = writeSwarmSave(storage, controller.snapshot(), job, { expectedRaw });
    if (written.ok) expectedRaw = written.raw;
    save = { status: written.status, hasBackup: Boolean(readSwarmSave(storage).backup) };
    if (written.status === 'conflict') {
      epoch++; activeRequest?.abort(); activeRequest = null; actionError = 'SAVE_CONFLICT';
      job = { ...job, status: job.status === 'running' ? 'interrupted' : job.status, error: 'SAVE_CONFLICT' };
    }
  }
  function stop({ cancelApproval = true, persistState = true } = {}) {
    epoch++;
    if (activeRequest) { activeRequest.abort(); activeRequest = null; }
    if (cancelApproval) controller.cancel();
    if (job.status === 'running' || cancelApproval) job = { ...job, status: 'cancelled', elapsedMs: Math.min(90000, Date.now() - (job.startedAt || Date.now())) };
    if (persistState) persist();
  }
  function command(operation, { cancelsModel = true } = {}) {
    if (!checkpointFresh()) { emit(); return { ok: false, code: save.status === 'conflict' ? 'SAVE_CONFLICT' : 'CORRUPT_SAVE' }; }
    let result;
    try { result = operation(); } catch { result = { ok: false, code: 'invalid-action' }; }
    if (result.ok) {
      if (cancelsModel && activeRequest) stop({ cancelApproval: false, persistState: false });
      actionError = null; persist();
    } else actionError = result.code;
    emit(); return result;
  }
  const api = {
    inspect,
    async runDirective({ text, priority = 'bloom', signal } = {}) {
      if (typeof text !== 'string' || !text.trim() || text.length > 4000 || !PRIORITIES.includes(priority)) return { ok: false, code: 'INVALID_INPUT' };
      if (signal?.aborted) return { ok: false, code: 'CANCELLED' };
      if (!checkpointFresh()) { emit(); return { ok: false, code: 'SAVE_CONFLICT' }; }
      if (controller.world.status === 'won') return { ok: false, code: 'WORLD_CLOSED' };
      stop({ persistState: false });
      const mine = epoch;
      const start = controller.snapshot();
      const compact = { ...start, plans: [], receipts: [], active: null };
      const abort = new AbortController(); activeRequest = abort;
      const externalStop = () => { if (epoch === mine) api.cancelDirective(); };
      signal?.addEventListener('abort', externalStop, { once: true });
      job = { ...publicSwarmJob(), status: 'running', startedAt: Date.now(), priority };
      actionError = null; persist(); emit();
      const fresh = () => epoch === mine && !abort.signal.aborted && equal(controller.world, start.world) && controller.goalVersion === start.goalVersion && checkpointFresh();
      try {
        if (!fresh()) { emit(); return { ok: false, code: 'SAVE_CONFLICT' }; }
        const physical = Promise.resolve().then(() => request({ protocolVersion: 1, snapshot: compact, text, priority, signal: abort.signal, onEvent(event) {
          if (!fresh()) { emit(); return; }
          try { job.events.push(publicSwarmEvent(event)); if (job.events.length > 512) throw new Error(); job.elapsedMs = Date.now() - job.startedAt; persist(); emit(); } catch {}
        } }));
        const result = await abortable(physical, abort.signal);
        if (!fresh()) return { ok: false, code: 'CANCELLED' };
        const report = publicSwarmReport(result.report);
        const planned = WorldController.restore(result.snapshot).snapshot();
        if (result.protocolVersion !== 1 || !equal(planned.world, start.world) || report.worldId !== start.world.id || report.worldRevision !== start.world.revision
          || planned.goalVersion !== start.goalVersion + 1 || report.goalVersion !== planned.goalVersion || planned.priority !== priority
          || planned.active !== null || planned.receipts.length || planned.plans.some(([, plan]) => !plan.id.startsWith(report.jobId + ':'))) throw swarmClientError('MALFORMED_RESULT');
        const current = controller.snapshot();
        const ids = new Set(current.plans.map(([id]) => id));
        if (planned.plans.some(([id]) => ids.has(id))) throw swarmClientError('MALFORMED_RESULT');
        const reviewedIds = planned.plans.filter(([, plan]) => plan.status === 'reviewed').map(([id]) => id).sort();
        if (!equal([...report.readyPlans].sort(), reviewedIds) || report.proposals.length !== planned.plans.length
          || planned.plans.some(([id, candidate]) => !equal(candidate, report.proposals.find(plan => plan.id === id)))) throw swarmClientError('MALFORMED_RESULT');
        for (const [, candidate] of planned.plans) if (candidate.status === 'reviewed') {
          const proof = simulatePlan(start.world, candidate.plan);
          if (!proof.ok || !proof.score.won || (priority === 'backup-power' && !proof.score.backupPower) || (priority === 'preserve-pump' && !proof.score.preservedPump)
            || !report.receipts.some(receipt => receipt.ok && receipt.tool === 'review' && receipt.agentId === candidate.reviewer)
            || !report.receipts.some(receipt => receipt.ok && receipt.tool === 'simulate' && receipt.agentId === candidate.reviewer)) throw swarmClientError('MALFORMED_RESULT');
        }
        controller = WorldController.restore({ ...current, goalVersion: planned.goalVersion, priority, plans: [...current.plans, ...planned.plans], active: null });
        job = { ...job, status: report.status === 'ready' ? 'ready' : report.status === 'cancelled' ? 'cancelled' : 'failed', report,
          events: report.events, error: report.status === 'ready' ? null : report.status, elapsedMs: Date.now() - job.startedAt };
        persist(); emit();
        return { ok: report.status === 'ready' && available().length > 0, code: report.status, report };
      } catch (error) {
        if (!fresh()) return { ok: false, code: 'CANCELLED' };
        job = { ...job, status: 'failed', error: /^[A-Za-z0-9_-]{1,80}$/.test(error.code ?? '') ? error.code : 'NETWORK_ERROR', elapsedMs: Date.now() - job.startedAt };
        persist(); emit(); return { ok: false, code: job.error };
      } finally {
        signal?.removeEventListener('abort', externalStop);
        if (epoch === mine) activeRequest = null;
      }
    },
    cancelDirective() { if (!checkpointFresh()) { emit(); return { ok: false, code: 'SAVE_CONFLICT' }; } stop(); actionError = null; emit(); return { ok: true, world: controller.world }; },
    checkStorage() { const ok = checkpointFresh(); emit(); return ok; },
    setPriority(priority) {
      if (!PRIORITIES.includes(priority) || controller.world.status === 'won' || controller.snapshot().active || available().length || activeRequest) return { ok: false, code: 'DRAFT_PRIORITY' };
      return command(() => { if (controller.priority !== priority) controller.setGoal({ priority }); return { ok: true, world: controller.world }; });
    },
    previewPlan(id, version) {
      const candidate = available().find(plan => plan.id === id && plan.version === version);
      return candidate ? { ...simulatePlan(controller.world, candidate.plan), candidate } : { ok: false, code: 'stale-plan-version' };
    },
    approvePlan(id, version) { return command(() => controller.approve(id, { commandId: 'approve-' + createWorldId(), version }), { cancelsModel: false }); },
    executeRound() { return command(() => controller.executeNext({ commandId: 'round-' + createWorldId() })); },
    manualRound(operations, { priority = controller.priority } = {}) {
      const world = controller.world;
      if (!PRIORITIES.includes(priority)) return { ok: false, code: 'INVALID_INPUT' };
      return command(() => {
        const result = controller.manualRound(operations, { commandId: 'manual-' + createWorldId(), worldId: world.id, revision: world.revision });
        if (result.ok && priority !== controller.priority) controller.setGoal({ priority });
        return result;
      });
    },
    memoryOptions() { return MEMORY_FIELDS.map(field => ({ fact: captureMemory(controller.world, field), preview: resetWorld(controller.world, captureMemory(controller.world, field)) })); },
    previewMemory(field) {
      try { const fact = captureMemory(controller.world, field); return { ...resetWorld(controller.world, fact), fact }; }
      catch { return { ok: false, code: 'invalid-memory' }; }
    },
    reset(fact) { return command(() => controller.reset(fact, { commandId: 'reset-' + createWorldId() })); },
    rechallenge() {
      if (!checkpointFresh()) { emit(); return { ok: false, code: 'SAVE_CONFLICT' }; }
      stop({ persistState: false });
      const result = controller.rechallenge({ commandId: 'rechallenge-' + createWorldId() });
      if (result.ok && controller.priority !== 'bloom') controller.setGoal({ priority: 'bloom' });
      job = publicSwarmJob(); actionError = null; persist(); emit(); return result;
    },
    exportSave() { return serializeSwarmSave(controller.snapshot(), job); },
    history() { return controller.snapshot(); },
    exportSharedSave() { try { return storage?.getItem(SWARM_SAVE_KEY) ?? 'null'; } catch { return 'null'; } },
    exportRawSave() { return corruptRaw ?? serializeSwarmSave(controller.snapshot(), job); },
    discardBrokenSave({ confirmed = false } = {}) {
      if (!confirmed || save.status !== 'corrupt' || !checkpointFresh({ allowCorrupt: true })) { emit(); return { ok: false, code: 'not-confirmed' }; }
      stop({ persistState: false }); controller = new WorldController(); job = publicSwarmJob();
      save = { status: 'new', hasBackup: false }; corruptRaw = null; actionError = null; persist(); emit(); return { ok: true };
    },
    recoverBackup({ confirmed = false } = {}) {
      const backup = readSwarmSave(storage).backup;
      if (!confirmed || !backup || !checkpointFresh({ allowCorrupt: true })) { emit(); return { ok: false, code: 'not-confirmed' }; }
      stop({ persistState: false }); controller = backup.controller; job = backup.job;
      if (job.status === 'running') job = { ...job, status: 'interrupted', error: 'INTERRUPTED' };
      save = { status: 'saved', hasBackup: true }; corruptRaw = null; persist(); emit(); return { ok: true };
    },
    dispose() { if (activeRequest) { stop({ cancelApproval: false }); emit(); } },
  };
  return api;
}
