// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Domain-specific collaboration; no HiveScope runtime dependency.
import { catalogue } from './world.mjs';
import { simulatePlan } from './plans.mjs';
import { dependenciesMatch } from './plans.mjs';
import { PRIORITIES } from './controller.mjs';
import { ArtifactStore, TOOL_DEFINITIONS, envelopeValid, validateTool, materialView, planKey } from './tools.mjs';

const DEFAULT_LIMITS = Object.freeze({ maxAgents: 5, maxConcurrent: 2, maxCalls: 12, budgetMs: 90000 });
function abortable(promise, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => { cleanup(); reject(new Error('cancelled')); };
    const cleanup = () => signal.removeEventListener('abort', stop);
    if (signal.aborted) return stop();
    signal.addEventListener('abort', stop, { once: true });
    promise.then(value => { cleanup(); resolve(value); }, error => { cleanup(); reject(error); });
  });
}
export class SwarmRuntime {
  #controller;
  #provider;
  #limits;
  #onEvent;
  #current;
  #physical = new Set();
  #wakers = new Set();
  constructor({ controller, provider, limits = {}, onEvent = () => {} }) {
    if (!controller || typeof provider?.agentTurn !== 'function') throw new Error('swarm-provider-required');
    if (Object.keys(limits).some(key => !Object.hasOwn(DEFAULT_LIMITS, key))) throw new Error('invalid-limits');
    this.#limits = { ...DEFAULT_LIMITS, ...limits };
    for (const [key, value] of Object.entries(this.#limits)) if (!Number.isInteger(value) || value < 1 || value > DEFAULT_LIMITS[key]) throw new Error('invalid-limits');
    this.#controller = controller;
    this.#provider = provider;
    this.#onEvent = onEvent;
  }
  #wake() { for (const wake of [...this.#wakers]) wake(); }
  #wait(signal) {
    return new Promise(resolve => {
      const wake = () => { this.#wakers.delete(wake); signal.removeEventListener('abort', wake); resolve(); };
      this.#wakers.add(wake);
      if (signal.aborted) wake(); else signal.addEventListener('abort', wake, { once: true });
    });
  }
  #event(job, type, details = {}) {
    const event = { ...details, sequence: job.events.length + 1, jobId: job.id, type };
    job.events.push(event);
    try { this.#onEvent(structuredClone(event)); } catch { /* Telemetry cannot change game semantics. */ }
  }
  #fresh(job) {
    if (job.abort.signal.aborted || this.#current !== job) return false;
    const world = this.#controller.world;
    if (world.id !== job.world.id || world.revision !== job.world.revision) {
      job.stopReason = 'stale-world'; job.abort.abort(); return false;
    }
    if (this.#controller.goalVersion !== job.goal.version) {
      job.stopReason = 'stale-goal'; job.abort.abort(); return false;
    }
    return true;
  }
  #member(job, id, task, parent = null) {
    const member = { id, task, parent, taskVersion: 1, attempt: 0, status: 'runnable', history: [], inbox: [], results: [] };
    job.agents.set(id, member);
    this.#event(job, 'member-created', { agentId: id, parent });
    return member;
  }
  #notify(job, member, message) {
    member.inbox.push(message);
    member.taskVersion++;
    if (member.status !== 'working') member.status = 'runnable';
    this.#wake();
  }
  #receipt(job, agent, tool, result, taskVersion) {
    const receipt = { sequence: job.receipts.length + 1, jobId: job.id, worldId: job.world.id, worldRevision: job.world.revision,
      goalVersion: job.goal.version, agentId: agent.id, taskVersion, attempt: agent.attempt, tool,
      ok: result.ok, ...(result.code && { code: result.code }), ...(result.ref && { ref: result.ref }) };
    job.receipts.push(receipt);
    const { sequence, ...details } = receipt;
    this.#event(job, 'tool-receipt', { ...details, receiptSequence: sequence });
  }
  #observation(job, agent) {
    const materials = job.store.list(agent.id).map(materialView);
    return { world: this.#controller.world, catalogue: catalogue(), materials,
      agents: [...job.agents.values()].map(({ id, parent, status }) => ({ id, parent, status })),
      inbox: structuredClone(agent.inbox), results: structuredClone(agent.results),
      budget: { callsRemaining: this.#limits.maxCalls - job.calls, maxMembers: this.#limits.maxAgents, maxConcurrent: this.#limits.maxConcurrent } };
  }
  #tool(job, agent, name, args) {
    const invalid = validateTool(name, args);
    if (invalid) return { ok: false, code: invalid };
    const store = job.store;
    const current = this.#controller.world;
    const read = ref => store.read(agent.id, ref);
    const put = (kind, data, options = {}) => store.put({ owner: agent.id, kind, data, ...options });
    const returned = item => ({ ok: true, ref: item.ref, material: materialView(item) });
    if (name === 'observe') {
      const fields = args.fields ?? ['material', 'power', 'water', 'pump', 'lamp', 'bloom', 'turn', 'status', 'cycle'];
      const values = Object.fromEntries(fields.map(key => [key, current[key]]));
      return returned(put('observation', { worldId: current.id, revision: current.revision, values }, { dependencies: { worldId: current.id, values } }));
    }
    if (name === 'catalogue') return { ok: true, catalogue: catalogue() };
    if (name === 'publish') return returned(put(args.kind, { content: args.content }));
    if (name === 'inspect_artifact') return returned(read(args.ref));
    if (name === 'delegate') {
      if (agent.id !== 'coordinator') return { ok: false, code: 'coordinator-only' };
      if (job.agents.has(args.name)) return { ok: false, code: 'member-exists' };
      if (job.agents.size >= this.#limits.maxAgents) return { ok: false, code: 'agent-limit' };
      for (const ref of args.materials ?? []) read(ref);
      const member = this.#member(job, args.name, args.task, agent.id);
      for (const ref of args.materials ?? []) store.share(agent.id, ref, member.id);
      return { ok: true, agentId: member.id };
    }
    if (name === 'share' || name === 'request_help') {
      const target = job.agents.get(args.to);
      if (!target) return { ok: false, code: 'unknown-member' };
      if (target.id === agent.id) return { ok: false, code: 'self-help' };
      const refs = name === 'share' ? [args.ref] : args.materials ?? [];
      for (const ref of refs) read(ref);
      for (const ref of refs) store.share(agent.id, ref, target.id);
      this.#notify(job, target, { from: agent.id, type: name, ...(name === 'request_help' && { task: args.task }), materials: refs });
      this.#event(job, 'handoff', { from: agent.id, to: target.id, materials: refs });
      return { ok: true, shared: refs, to: target.id };
    }
    if (name === 'simulate') {
      let plan = args.plan;
      const parents = [];
      if (args.ref) {
        const proposal = read(args.ref);
        if (proposal.kind !== 'plan') return { ok: false, code: 'not-plan-artifact' };
        plan = proposal.data.plan;
        parents.push(args.ref);
      }
      const result = simulatePlan(current, plan);
      const item = put('simulation', { plan, result }, { dependencies: result.dependencies ?? { worldId: current.id, values: {} }, parents });
      return { ok: result.ok, ...(result.code && { code: result.code }), ref: item.ref, material: materialView(item) };
    }
    if (name === 'propose') {
      const simulation = read(args.simulation);
      if (simulation.kind !== 'simulation' || simulation.owner !== agent.id || !simulation.data.result.ok
        || planKey(simulation.data.plan) !== planKey(args.plan) || !dependenciesMatch(current, simulation.dependencies)) return { ok: false, code: 'simulation-required' };
      const controllerId = `${job.id}:${args.id}`;
      const result = this.#controller.propose({ id: controllerId, owner: agent.id, goalVersion: job.goal.version, plan: args.plan });
      if (!result.ok) return { ok: false, code: result.code };
      const item = put('plan', { controllerId, candidateVersion: result.candidate.version, title: args.title, plan: args.plan },
        { id: `${job.id}:plan:${args.id}`, dependencies: result.proof.dependencies, provenance: [args.simulation] });
      return returned(item);
    }
    if (name === 'review') {
      const proposal = read(args.ref);
      const simulation = read(args.simulation);
      if (proposal.kind !== 'plan') return { ok: false, code: 'not-plan-artifact' };
      if (proposal.owner === agent.id) return { ok: false, code: 'self-review' };
      if (store.stale(args.ref, current)) return { ok: false, code: 'stale-artifact' };
      if (simulation.kind !== 'simulation' || simulation.owner !== agent.id || store.stale(args.simulation, current)
        || planKey(simulation.data.plan) !== planKey(proposal.data.plan)) return { ok: false, code: 'independent-simulation-required' };
      if (args.approve) {
        const result = this.#controller.review(proposal.data.controllerId, { reviewer: agent.id, simulation: simulation.data.result });
        if (!result.ok) return { ok: false, code: result.code };
        job.readyPlans.add(proposal.data.controllerId);
      }
      return returned(put('review', { proposal: args.ref, approved: args.approve, summary: args.summary }, { dependencies: proposal.dependencies, parents: [args.ref, args.simulation] }));
    }
    return { ok: false, code: 'unknown-tool' };
  }
  async #turn(job, agent) {
    agent.status = 'working';
    agent.attempt++;
    job.reservedCalls++;
    const version = agent.taskVersion;
    const includedMessages = agent.inbox.slice();
    const observation = this.#observation(job, agent);
    const historyLength = agent.history.length;
    agent.history.push({ role: 'user', content: JSON.stringify({ goal: { ...job.goal, text: job.text }, task: agent.task, observation }) });
    const input = { agent: { id: agent.id, parent: agent.parent, task: agent.task, taskVersion: version, attempt: agent.attempt },
      goal: { ...job.goal, text: job.text }, history: structuredClone(agent.history), observation,
      tools: structuredClone(TOOL_DEFINITIONS.filter(tool => agent.id === 'coordinator' || tool.name !== 'delegate')) };
    // Physical capacity is released only when the provider REALLY settles, even after cancellation.
    let admitted = false;
    const started = () => {
      if (admitted) return;
      admitted = true; job.calls++; job.activeCalls++;
      job.peakConcurrent = Math.max(job.peakConcurrent, job.activeCalls);
      this.#event(job, 'model-start', { agentId: agent.id, attempt: agent.attempt, taskVersion: version, call: job.calls });
    };
    if (this.#provider.admissionControlled) this.#event(job, 'model-queued', { agentId: agent.id, attempt: agent.attempt, taskVersion: version });
    const physical = Promise.resolve().then(() => {
      if (job.abort.signal.aborted) throw new Error('cancelled');
      if (!this.#provider.admissionControlled) started();
      return this.#provider.agentTurn(input, job.abort.signal, started);
    });
    this.#physical.add(physical);
    physical.finally(() => { if (admitted) job.activeCalls--; this.#physical.delete(physical); this.#wake(); }).catch(() => {});
    try {
      const output = await abortable(physical, job.abort.signal);
      if (!this.#fresh(job)) return;
      if (agent.taskVersion !== version) {
        agent.history.length = historyLength;
        const failure = { ok: false, code: 'stale-task' };
        this.#receipt(job, agent, 'turn', failure, version);
        agent.results.push(failure);
        agent.status = 'runnable'; return;
      }
      if (!envelopeValid(output)) {
        agent.history.length = historyLength;
        const failure = { ok: false, code: 'invalid-envelope' };
        this.#receipt(job, agent, 'turn', failure, version);
        agent.results.push(failure); agent.status = 'runnable'; return;
      }
      agent.history.push({ role: 'assistant', content: JSON.stringify(output) });
      // Only an accepted response acknowledges the exact messages included in its input.
      // New arrivals and requests interrupted by transport/schema/staleness remain pending.
      agent.inbox = agent.inbox.filter(message => !includedMessages.includes(message));
      agent.results = [];
      for (const action of output.actions) {
        if (!this.#fresh(job)) return;
        let result;
        try { result = this.#tool(job, agent, action.tool, action.args); }
        catch (error) { result = { ok: false, code: ['artifact-forbidden', 'unknown-artifact', 'invalid-tool-args', 'artifact-not-owner'].includes(error.message) ? error.message : 'tool-failed' }; }
        this.#receipt(job, agent, action.tool, result, version);
        agent.results.push({ tool: action.tool, ...result });
      }
      const failed = agent.results.some(result => !result.ok);
      agent.status = failed || output.status === 'continue' ? 'runnable' : output.status === 'yield' ? 'waiting' : 'done';
    } catch (error) {
      if (!this.#fresh(job)) return;
      // No accepted assistant response exists for this request. Keep prior complete pairs,
      // then send the actual failure/new inputs in the next user turn; never fabricate a reply.
      agent.history.length = historyLength;
      const failure = { ok: false, code: ['invalid-envelope', 'invalid-history', 'model-json', 'model-truncated'].includes(error.code) ? error.code : 'provider-unavailable' };
      this.#receipt(job, agent, 'turn', failure, version);
      agent.results.push(failure); agent.status = 'runnable';
    } finally { this.#wake(); }
  }
  #newJob(text, goal, status = 'running') {
    const job = { id: `swarm-${crypto.randomUUID()}`, text, goal, world: this.#controller.world, calls: 0, reservedCalls: 0, activeCalls: 0, peakConcurrent: 0,
      store: null, agents: new Map(), pending: new Map(), receipts: [], events: [], readyPlans: new Set(), completionFeedback: 0, status, abort: new AbortController() };
    job.store = new ArtifactStore(job.id);
    return job;
  }
  async runDirective({ text, priority = 'bloom', signal } = {}) {
    if (typeof text !== 'string' || !text.trim() || text.length > 4000) throw new Error('invalid-directive');
    if (!PRIORITIES.includes(priority)) throw new Error('invalid-priority');
    if (signal?.aborted || this.#controller.world.status === 'won') {
      const job = this.#newJob(text, { version: this.#controller.goalVersion, priority }, signal?.aborted ? 'cancelled' : 'world-closed');
      this.#event(job, 'job-finished', { status: job.status, calls: 0 });
      return this.#project(job);
    }
    if (this.#current?.status === 'running') this.cancel('superseded');
    const goal = this.#controller.setGoal({ priority });
    const job = this.#newJob(text, goal);
    this.#current = job;
    this.#member(job, 'coordinator', 'Organize only needed collaborators; propose a feasible plan meeting the player priority and obtain independent simulation/review. Do not execute or reset the world.');
    const stop = reason => { job.stopReason = reason; job.abort.abort(); this.#wake(); };
    const timeout = setTimeout(() => stop('timeout'), this.#limits.budgetMs);
    const externalStop = () => stop('cancelled');
    if (signal?.aborted) externalStop(); else signal?.addEventListener('abort', externalStop, { once: true });
    try {
      while (this.#fresh(job)) {
        if (job.readyPlans.size) { job.status = 'ready'; break; }
        if (job.reservedCalls >= this.#limits.maxCalls && !job.pending.size) { job.status = 'budget'; break; }
        for (const agent of job.agents.values()) {
          if (this.#physical.size >= this.#limits.maxConcurrent || job.reservedCalls >= this.#limits.maxCalls) break;
          if (agent.status !== 'runnable' || job.pending.has(agent.id)) continue;
          const running = this.#turn(job, agent).finally(() => { job.pending.delete(agent.id); this.#wake(); });
          job.pending.set(agent.id, running);
        }
        if (!job.pending.size && ![...job.agents.values()].some(agent => agent.status === 'runnable')) {
          const unreviewed = this.#controller.plans.filter(plan => plan.id.startsWith(`${job.id}:`) && plan.status === 'candidate');
          if (unreviewed.length && job.completionFeedback++ < 2 && job.reservedCalls < this.#limits.maxCalls) {
            const coordinator = job.agents.get('coordinator');
            coordinator.results.push({ ok: false, code: 'independent-review-required', planIds: unreviewed.map(plan => plan.id),
              message: 'A proposed plan is not complete work: share the exact version and ask a different member to simulate and review. The engine will not invent a reviewer or claim success.' });
            coordinator.status = 'runnable';
            continue;
          }
          job.status = 'stalled'; break;
        }
        await this.#wait(job.abort.signal);
      }
      if (job.status === 'running') job.status = job.stopReason ?? 'cancelled';
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', externalStop);
      job.abort.abort();
      await Promise.allSettled([...job.pending.values()]);
      for (const agent of job.agents.values()) if (['working', 'runnable', 'waiting'].includes(agent.status)) agent.status = 'stopped';
      this.#event(job, 'job-finished', { status: job.status, calls: job.calls });
    }
    return this.#project(job);
  }
  revise(options) { return this.runDirective(options); }
  cancel(reason = 'cancelled') {
    const job = this.#current;
    if (job?.status === 'running') { job.stopReason = reason; job.abort.abort(); this.#wake(); }
    if (job) {
      job.readyPlans.clear();
      if (job.status === 'ready') { job.status = 'cancelled'; this.#event(job, 'job-cancelled'); }
    }
    this.#controller.cancel();
  }
  #project(job) {
    const world = this.#controller.world;
    return structuredClone({ schema: 1, mode: ['fixture', 'model'].includes(this.#provider.mode) ? this.#provider.mode : 'custom', jobId: job.id,
      status: job.status, goalVersion: job.goal.version, priority: job.goal.priority, worldId: job.world.id, worldRevision: job.world.revision,
      stale: world.id !== job.world.id || world.revision !== job.world.revision || this.#controller.goalVersion !== job.goal.version,
      calls: job.calls, reservedCalls: job.reservedCalls, peakConcurrent: job.peakConcurrent, limits: this.#limits,
      agents: [...job.agents.values()].map(({ id, parent, taskVersion, attempt, status }) => ({ id, parent, taskVersion, attempt, status })),
      receipts: job.receipts, events: job.events, artifacts: job.store.metadata(world), experiments: job.store.experiments(), readyPlans: [...job.readyPlans],
      proposals: this.#controller.plans.filter(candidate => candidate.id.startsWith(`${job.id}:`)).map(candidate => ({ ...candidate })) });
  }
  inspect() { return this.#current ? this.#project(this.#current) : { schema: 1, status: 'idle' }; }
}
