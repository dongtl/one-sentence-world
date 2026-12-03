// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import { WorldController, PRIORITIES } from '../swarm/controller.mjs';
import { SwarmRuntime } from '../swarm/runtime.mjs';
import { exactKeys } from '../swarm/world.mjs';
import { publicSwarmEvent, publicSwarmReport } from '../swarm/public.mjs';

export const swarmError = (code, status = 400) => Object.assign(new Error(code), { code, status });
const aborted = () => Object.assign(new Error('cancelled'), { name: 'AbortError' });
function requestGate(capacity) {
  let active = 0;
  const queue = [];
  function drain() {
    while (active < capacity && queue.length) {
      const entry = queue.shift();
      if (entry.signal?.aborted) { entry.reject(aborted()); continue; }
      entry.started = true;
      entry.signal?.removeEventListener('abort', entry.cancel);
      active++;
      // Keep admission until the actual provider promise settles, not merely logical cancellation.
      Promise.resolve().then(entry.operation).then(entry.resolve, entry.reject).finally(() => { active--; drain(); });
    }
  }
  return {
    get active() { return active; }, get queued() { return queue.length; },
    run(operation, signal) {
      return new Promise((resolve, reject) => {
        const entry = { operation, signal, resolve, reject, started: false };
        entry.cancel = () => {
          if (entry.started) return;
          const index = queue.indexOf(entry); if (index >= 0) queue.splice(index, 1);
          signal?.removeEventListener('abort', entry.cancel); reject(aborted());
        };
        if (signal?.aborted) return reject(aborted());
        signal?.addEventListener('abort', entry.cancel, { once: true });
        queue.push(entry); drain();
      });
    },
  };
}
export function createSwarmService({ provider = null, maxJobs = 2, limits = {} } = {}) {
  if (!Number.isInteger(maxJobs) || maxJobs < 1 || maxJobs > 2) throw new Error('invalid-swarm-job-limit');
  const gate = requestGate(2);
  let activeJobs = 0;
  const mode = typeof provider?.agentTurn !== 'function' ? 'offline' : ['model', 'fixture'].includes(provider.mode) ? provider.mode : 'custom';
  const budgets = { maxAgents: 5, maxConcurrent: 2, maxCalls: 12, budgetMs: 90000, ...limits };
  return {
    status() { return { mode, maxJobs, activeJobs, activeRequests: gate.active, queuedRequests: gate.queued, limits: { ...budgets } }; },
    async plan({ protocolVersion = 1, snapshot, text, priority = 'bloom', signal, onEvent = () => {} } = {}) {
      if (protocolVersion !== 1 || typeof text !== 'string' || !text.trim() || text.length > 4000 || !PRIORITIES.includes(priority)) throw swarmError('INVALID_INPUT');
      let controller;
      try {
        controller = WorldController.restore(snapshot);
        // This endpoint is a planning DTO, not an upload of old receipts or active player authority.
        if (snapshot.plans.length || snapshot.receipts.length || snapshot.active !== null) throw new Error('noncompact');
      } catch { throw swarmError('INVALID_SNAPSHOT'); }
      if (controller.world.status === 'won') throw swarmError('WORLD_CLOSED', 409);
      if (mode === 'offline') throw swarmError('MODEL_UNAVAILABLE', 503);
      if (signal?.aborted) throw swarmError('CANCELLED', 499);
      if (activeJobs >= maxJobs) throw swarmError('SWARM_BUSY', 429);
      activeJobs++;
      const scopedProvider = { mode: provider.mode, admissionControlled: true, agentTurn: (input, abort, started) => gate.run(() => {
        if (abort.aborted) throw aborted();
        started(); return provider.agentTurn(input, abort);
      }, abort) };
      try {
        const runtime = new SwarmRuntime({ controller, provider: scopedProvider, limits: budgets, onEvent: event => onEvent(publicSwarmEvent(event)) });
        const report = publicSwarmReport(await runtime.runDirective({ text, priority, signal }));
        return { protocolVersion: 1, report, snapshot: controller.snapshot() };
      } finally { activeJobs--; }
    },
  };
}
export function validateSwarmBody(body) {
  if (!exactKeys(body, ['protocolVersion', 'snapshot', 'text', 'priority'])) throw swarmError('INVALID_INPUT');
  return body;
}
