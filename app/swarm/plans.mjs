import { ACTIONS, MEMORY_FIELDS, MAX_ROUNDS, readWorld, exactKeys, applyRound, captureMemory, resetWorld, scoreWorld } from './world.mjs';

export function validatePlan(plan) {
  if (!exactKeys(plan, ['steps'], ['memory', 'afterReset']) || !Array.isArray(plan.steps) || plan.steps.length > MAX_ROUNDS
    || (plan.memory !== undefined && !MEMORY_FIELDS.includes(plan.memory))
    || (plan.afterReset !== undefined && (!plan.memory || !Array.isArray(plan.afterReset) || plan.afterReset.length > MAX_ROUNDS))
    || (plan.memory !== undefined && !Array.isArray(plan.afterReset))) return false;
  return [...plan.steps, ...(plan.afterReset ?? [])].every(batch => Array.isArray(batch) && batch.length > 0 && batch.length <= 2 && batch.every(id => typeof id === 'string' && Object.hasOwn(ACTIONS, id)));
}
export function dependencyValues(world, plan) {
  const keys = new Set(['turn', 'status']);
  // Only values actually read or modified by the proposal are inputs.
  for (const batch of plan.steps) for (const id of batch) {
    const rule = ACTIONS[id];
    for (const field of [...Object.keys(rule.cost), ...rule.require.map(item => item[0]), ...Object.keys(rule.set)]) keys.add(field);
  }
  if (plan.memory) keys.add(plan.memory);
  return { worldId: world.id, values: Object.fromEntries([...keys].sort().map(key => [key, world[key]])) };
}
export function dependenciesMatch(world, dependencies) {
  return world.id === dependencies.worldId && Object.entries(dependencies.values).every(([key, value]) => world[key] === value);
}
export function simulatePlan(input, plan) {
  let world = readWorld(input);
  if (!validatePlan(plan)) return { ok: false, code: 'invalid-plan', trace: [] };
  const dependencies = dependencyValues(world, plan);
  const trace = [];
  const cost = { material: 0, power: 0 };
  let reset;
  function run(steps, phase) {
    for (let index = 0; index < steps.length; index++) {
      const result = applyRound(world, steps[index], { worldId: world.id, revision: world.revision });
      if (!result.ok) return { ok: false, code: result.code, phase, index, blocker: result, trace, dependencies };
      world = result.world;
      for (const field of Object.keys(cost)) cost[field] += result.cost[field];
      trace.push({ type: 'round', phase, index, operations: [...steps[index]], cost: result.cost, world: structuredClone(world) });
    }
  }
  const blocked = run(plan.steps, 'before-reset');
  if (blocked) return blocked;
  if (plan.memory !== undefined) {
    const fact = captureMemory(world, plan.memory);
    const result = resetWorld(world, fact);
    if (!result.ok) return { ok: false, code: result.code, trace, dependencies };
    reset = { fact, advantage: result.advantage, requiresPlayer: true };
    world = result.world;
    trace.push({ type: 'reset-preview', fact, world: structuredClone(world) });
    const blockedAfter = run(plan.afterReset, 'after-reset');
    if (blockedAfter) return blockedAfter;
  }
  return { ok: true, plan: structuredClone(plan), trace, cost, reset, final: world, score: scoreWorld(world), dependencies };
}
