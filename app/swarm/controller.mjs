import { createWorld, readWorld, captureMemory, resetWorld, applyRound, exactKeys, ACTIONS, MEMORY_FIELDS, BASE_VALUES } from './world.mjs';
import { simulatePlan, dependenciesMatch, validatePlan } from './plans.mjs';

export const PRIORITIES = Object.freeze(['bloom', 'backup-power', 'preserve-pump']);
const identity = value => typeof value === 'string' && /^[\w:-]{1,100}$/.test(value);
function proofKey(proof) { return JSON.stringify([proof.plan, proof.dependencies, proof.cost, proof.score]); }
function fulfills(proof, priority) { return proof.score.won && (priority === 'bloom' || (priority === 'backup-power' ? proof.score.backupPower : proof.score.preservedPump)); }
const worldId = value => typeof value === 'string' && value.length > 0 && value.length <= 100;
const batch = value => Array.isArray(value) && value.length > 0 && value.length <= 2 && new Set(value).size === value.length
  && value.every(id => typeof id === 'string' && Object.hasOwn(ACTIONS, id)) && !(value.includes('wait') && value.length > 1);
const factShape = fact => exactKeys(fact, ['worldId', 'revision', 'field', 'value']) && worldId(fact.worldId)
  && Number.isInteger(fact.revision) && fact.revision >= 0 && fact.revision <= 8 && MEMORY_FIELDS.includes(fact.field)
  && Number.isInteger(fact.value) && (['water', 'power'].includes(fact.field) ? fact.value >= 0 && fact.value <= 3 : [0, 1].includes(fact.value));
function validReceipt(receipt) {
  if (!exactKeys(receipt, ['key', 'result']) || typeof receipt.key !== 'string') return false;
  let pair; try { pair = JSON.parse(receipt.key); } catch { return false; }
  if (!Array.isArray(pair) || pair.length !== 2) return false;
  const [type, args] = pair, result = receipt.result;
  if (result?.ok !== true) return false;
  if (type === 'approve') return exactKeys(args, ['id', 'version']) && identity(args.id) && Number.isSafeInteger(args.version) && args.version > 0
    && exactKeys(result, ['ok', 'planId', 'planVersion']) && result.planId === args.id && result.planVersion === args.version;
  if (type === 'rechallenge') return args === null && exactKeys(result, ['ok']);
  if (type === 'reset') return factShape(args) && exactKeys(result, ['ok', 'fact', 'advantage', 'continuingPlan']) && factShape(result.fact)
    && Object.keys(args).every(key => result.fact[key] === args[key]) && result.advantage === (args.value !== BASE_VALUES[args.field]) && typeof result.continuingPlan === 'boolean';
  if (type !== 'execute' && type !== 'manual') return false;
  if (type === 'execute' ? args !== null : !exactKeys(args, ['operations', 'worldId', 'revision']) || !batch(args.operations) || !worldId(args.worldId) || !Number.isInteger(args.revision) || args.revision < 0 || args.revision >= 8) return false;
  if (!exactKeys(result, ['ok', 'operations', 'cost', 'score'], type === 'execute' ? ['awaitingReset'] : []) || !batch(result.operations)
    || (type === 'execute' && typeof result.awaitingReset !== 'boolean')
    || (type === 'manual' && JSON.stringify(result.operations) !== JSON.stringify(args.operations))
    || !exactKeys(result.cost, ['material', 'power']) || !exactKeys(result.score, ['won', 'backupPower', 'preservedPump'])
    || Object.values(result.score).some(value => typeof value !== 'boolean')) return false;
  return ['material', 'power'].every(field => Number.isInteger(result.cost[field]) && result.cost[field] >= 0 && result.cost[field] <= 3
    && result.cost[field] === result.operations.reduce((sum, operation) => sum + (ACTIONS[operation].cost[field] ?? 0), 0));
}
function validDependencies(dependencies) {
  const allowed = ['turn', 'status', 'material', 'power', 'water', 'pump', 'lamp', 'bloom'];
  return exactKeys(dependencies, ['worldId', 'values']) && typeof dependencies.worldId === 'string' && dependencies.worldId.length > 0 && dependencies.worldId.length <= 100
    && exactKeys(dependencies.values, ['turn', 'status'], allowed)
    && Object.entries(dependencies.values).every(([key, value]) => key === 'status' ? ['active', 'failed', 'won'].includes(value)
      : Number.isInteger(value) && value >= 0 && value <= (key === 'turn' ? 8 : ['pump', 'lamp', 'bloom'].includes(key) ? 1 : 3));
}

// This is the trusted player boundary. No method here is exposed as an agent tool.
export class WorldController {
  #world;
  #goalVersion = 0;
  #priority = 'bloom';
  #plans = new Map();
  #receipts = new Map();
  #active = null;
  constructor({ world = createWorld() } = {}) { this.#world = readWorld(world); }
  get world() { return structuredClone(this.#world); }
  get goalVersion() { return this.#goalVersion; }
  get priority() { return this.#priority; }
  get plans() { return structuredClone([...this.#plans.values()]); }
  #fail(code) { return { ok: false, code, world: this.world }; }
  setGoal({ priority = 'bloom' } = {}) {
    if (!PRIORITIES.includes(priority)) throw new Error('invalid-priority');
    this.cancel();
    this.#priority = priority;
    this.#goalVersion++;
    return { version: this.#goalVersion, priority };
  }
  propose({ id, owner, goalVersion, plan }) {
    if (this.#world.status === 'won') return this.#fail('world-won');
    if (!identity(id) || !identity(owner)) return this.#fail('invalid-identity');
    if (goalVersion !== this.#goalVersion) return this.#fail('stale-goal');
    const previous = this.#plans.get(id);
    if (previous && previous.owner !== owner) return this.#fail('not-owner');
    const proof = simulatePlan(this.#world, plan);
    if (!proof.ok) return this.#fail(proof.code);
    if (!fulfills(proof, this.#priority)) return this.#fail('goal-conflict');
    const candidate = { id, owner, goalVersion, version: (previous?.version ?? 0) + 1, plan: structuredClone(plan), dependencies: proof.dependencies, status: 'candidate' };
    this.#plans.set(id, candidate);
    if (this.#active?.id === id) this.#active = null;
    return { ok: true, candidate: structuredClone(candidate), proof };
  }
  review(id, { reviewer, simulation }) {
    const candidate = this.#plans.get(id);
    if (!candidate) return this.#fail('unknown-plan');
    if (!['candidate', 'reviewed'].includes(candidate.status)) return this.#fail('plan-closed');
    if (!identity(reviewer) || reviewer === candidate.owner) return this.#fail('self-review');
    if (candidate.goalVersion !== this.#goalVersion || !dependenciesMatch(this.#world, candidate.dependencies)) return this.#fail('stale-plan');
    const actual = simulatePlan(this.#world, candidate.plan);
    if (!simulation?.ok || !actual.ok || proofKey(simulation) !== proofKey(actual)) return this.#fail('invalid-review-proof');
    candidate.status = 'reviewed';
    candidate.reviewer = reviewer;
    candidate.reviewedVersion = candidate.version;
    return { ok: true, candidate: structuredClone(candidate) };
  }
  #command(type, commandId, args, action) {
    if (!identity(commandId)) return this.#fail('command-id-required');
    const key = JSON.stringify([type, args]);
    const previous = this.#receipts.get(commandId);
    if (previous) {
      if (previous.key !== key) return this.#fail('command-conflict');
      return { ...structuredClone(previous.result), duplicate: true, world: this.world };
    }
    const result = action();
    // Failed requests can be corrected and retried. Only committed commands are durable receipts.
    if (result.ok) {
      const { world, ...receipt } = result;
      this.#receipts.set(commandId, { key, result: structuredClone(receipt) });
    }
    return structuredClone(result);
  }
  approve(id, { commandId, version } = {}) {
    return this.#command('approve', commandId, { id, version }, () => {
      if (this.#world.status === 'won') return this.#fail('world-won');
      if (!Number.isSafeInteger(version) || version < 1) return this.#fail('plan-version-required');
      const candidate = this.#plans.get(id);
      if (candidate && candidate.version !== version) return this.#fail('stale-plan-version');
      if (!candidate || candidate.status !== 'reviewed' || candidate.reviewedVersion !== candidate.version) return this.#fail('not-reviewed');
      if (candidate.goalVersion !== this.#goalVersion || !dependenciesMatch(this.#world, candidate.dependencies)) return this.#fail('stale-plan');
      const proof = simulatePlan(this.#world, candidate.plan);
      if (!proof.ok || !fulfills(proof, this.#priority)) return this.#fail('invalid-plan');
      candidate.status = 'approved';
      this.#active = { id, version: candidate.version, phase: candidate.plan.steps.length ? 'before-reset' : 'reset', index: 0, worldId: this.#world.id, revision: this.#world.revision };
      return { ok: true, world: this.world, planId: id, planVersion: version };
    });
  }
  executeNext({ commandId } = {}) {
    return this.#command('execute', commandId, null, () => {
      const active = this.#active;
      if (!active) return this.#fail('not-approved');
      const candidate = this.#plans.get(active.id);
      if (!candidate || candidate.version !== active.version || candidate.goalVersion !== this.#goalVersion) return this.#fail('stale-plan');
      if (active.phase === 'reset') return this.#fail('human-reset-required');
      const steps = active.phase === 'before-reset' ? candidate.plan.steps : candidate.plan.afterReset;
      if (active.index >= steps.length) return this.#fail('plan-finished');
      const result = applyRound(this.#world, steps[active.index], { worldId: active.worldId, revision: active.revision });
      if (!result.ok) return result;
      this.#world = result.world;
      active.index++;
      active.worldId = this.#world.id;
      active.revision = this.#world.revision;
      if (active.index === steps.length && active.phase === 'before-reset' && candidate.plan.memory) active.phase = 'reset';
      if (this.#world.status === 'won' || (active.index === steps.length && active.phase !== 'reset')) {
        candidate.status = 'executed';
        this.#active = null;
      }
      return { ...result, awaitingReset: active.phase === 'reset' };
    });
  }
  manualRound(operations, { commandId, worldId, revision } = {}) {
    return this.#command('manual', commandId, { operations, worldId, revision }, () => {
      const result = applyRound(this.#world, operations, { worldId, revision });
      if (!result.ok) return result;
      this.cancel();
      this.#world = result.world;
      return result;
    });
  }
  reset(fact, { commandId } = {}) {
    return this.#command('reset', commandId, fact, () => {
      const result = resetWorld(this.#world, fact);
      if (!result.ok) return result;
      const active = this.#active;
      const candidate = active && this.#plans.get(active.id);
      const continuation = active?.phase === 'reset' && candidate?.plan.memory === fact.field
        && fact.value === captureMemory(this.#world, candidate.plan.memory).value;
      this.#world = result.world;
      // Cross-world continuation is a newly simulated player-approved suffix, not a late agent write.
      if (continuation && simulatePlan(this.#world, { steps: candidate.plan.afterReset }).ok) {
        Object.assign(active, { phase: 'after-reset', index: 0, worldId: this.#world.id, revision: this.#world.revision });
      } else this.cancel();
      return { ...result, continuingPlan: Boolean(continuation) };
    });
  }
  cancel() {
    this.#active = null;
    for (const candidate of this.#plans.values()) if (!['executed', 'cancelled'].includes(candidate.status)) candidate.status = 'cancelled';
    return { ok: true, world: this.world };
  }
  rechallenge({ commandId } = {}) {
    return this.#command('rechallenge', commandId, null, () => {
      this.cancel();
      this.#goalVersion++;
      this.#world = createWorld();
      return { ok: true, world: this.world };
    });
  }
  snapshot() {
    return structuredClone({ schema: 1, mode: 'swarm-rebuild', world: this.#world, goalVersion: this.#goalVersion, priority: this.#priority, plans: [...this.#plans], receipts: [...this.#receipts], active: this.#active });
  }
  static restore(data) {
    if (!exactKeys(data, ['schema', 'mode', 'world', 'goalVersion', 'priority', 'plans', 'receipts', 'active']) || data.schema !== 1 || data.mode !== 'swarm-rebuild'
      || !Number.isSafeInteger(data.goalVersion) || data.goalVersion < 0 || !PRIORITIES.includes(data.priority) || !Array.isArray(data.plans) || !Array.isArray(data.receipts)) throw new Error('invalid-world-snapshot');
    const controller = new WorldController({ world: data.world });
    controller.#goalVersion = data.goalVersion;
    controller.#priority = data.priority;
    for (const entry of data.plans) {
      if (!Array.isArray(entry) || entry.length !== 2) throw new Error('invalid-world-snapshot');
      const [id, candidate] = entry;
      if (!exactKeys(candidate, ['id', 'owner', 'goalVersion', 'version', 'plan', 'dependencies', 'status'], ['reviewer', 'reviewedVersion'])
        || !identity(id) || candidate?.id !== id || !identity(candidate.owner) || !Number.isSafeInteger(candidate.version) || candidate.version < 1
        || !Number.isSafeInteger(candidate.goalVersion) || candidate.goalVersion < 0 || candidate.goalVersion > data.goalVersion
        || !['candidate', 'reviewed', 'approved', 'executed', 'cancelled'].includes(candidate.status)
        || !validatePlan(candidate.plan) || !validDependencies(candidate.dependencies)) throw new Error('invalid-world-snapshot');
      const reviewed = ['reviewed', 'approved', 'executed'].includes(candidate.status) || Object.hasOwn(candidate, 'reviewer') || Object.hasOwn(candidate, 'reviewedVersion');
      if (reviewed && (!identity(candidate.reviewer) || candidate.reviewer === candidate.owner || candidate.reviewedVersion !== candidate.version)) throw new Error('invalid-world-snapshot');
      if (controller.#plans.has(id)) throw new Error('invalid-world-snapshot');
      controller.#plans.set(id, structuredClone(candidate));
    }
    for (const entry of data.receipts) {
      if (!Array.isArray(entry) || entry.length !== 2 || !identity(entry[0]) || controller.#receipts.has(entry[0]) || !validReceipt(entry[1])) throw new Error('invalid-world-snapshot');
      controller.#receipts.set(entry[0], structuredClone(entry[1]));
    }
    if (data.active !== null) {
      const active = data.active;
      if (!exactKeys(active, ['id', 'version', 'phase', 'index', 'worldId', 'revision'])) throw new Error('invalid-world-snapshot');
      const candidate = controller.#plans.get(active.id);
      if (!candidate || candidate.status !== 'approved' || candidate.version !== active.version || candidate.goalVersion !== data.goalVersion
        || active.worldId !== data.world.id || active.revision !== data.world.revision || !['before-reset', 'reset', 'after-reset'].includes(active.phase)
        || !Number.isInteger(active.index) || active.index < 0) throw new Error('invalid-world-snapshot');
      const steps = active.phase === 'after-reset' ? candidate.plan.afterReset : candidate.plan.steps;
      if (!steps || active.index > steps.length || (active.phase !== 'reset' && active.index >= steps.length)
        || (active.phase === 'reset' && (!candidate.plan.memory || active.index !== steps.length))) throw new Error('invalid-world-snapshot');
      const remainder = active.phase === 'reset'
        ? { steps: [], memory: candidate.plan.memory, afterReset: candidate.plan.afterReset }
        : active.phase === 'after-reset' ? { steps: steps.slice(active.index) }
          : { ...candidate.plan, steps: steps.slice(active.index) };
      const proof = simulatePlan(controller.world, remainder);
      if (!proof.ok || !fulfills(proof, controller.priority)) throw new Error('invalid-world-snapshot');
      controller.#active = structuredClone(active);
    }
    return controller;
  }
}
