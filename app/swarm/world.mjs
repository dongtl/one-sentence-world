// Copyright Dong. See LICENSE. Pure rules for the independent rebuilding mode.
export const MAX_ROUNDS = 8;
export const MEMORY_FIELDS = Object.freeze(['water', 'power', 'pump', 'lamp', 'bloom']);
export const BASE_VALUES = Object.freeze({ material: 3, power: 3, water: 0, pump: 0, lamp: 0, bloom: 0 });
const fields = Object.keys(BASE_VALUES);
let fallbackId = 0;
export function createWorldId(source = globalThis.crypto) {
  if (typeof source?.randomUUID === 'function') return source.randomUUID();
  if (typeof source?.getRandomValues === 'function') {
    const bytes = source.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
    const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  }
  // Instance/version identity, never an authentication token. Last-resort old-browser fallback.
  return `world-${Date.now().toString(36)}-${++fallbackId}-${Math.random().toString(36).slice(2, 12)}`;
}
const rules = {
  repair_pump: { title: { zh: '修水泵', en: 'Repair pump' }, cost: { material: 2 }, require: [['pump', '=', 0]], set: { pump: 1 } },
  repair_lamp: { title: { zh: '修育苗灯', en: 'Repair grow lamp' }, cost: { material: 2 }, require: [['lamp', '=', 0]], set: { lamp: 1 } },
  fill: { title: { zh: '灌满水箱', en: 'Fill tank' }, cost: { power: 1 }, require: [['pump', '=', 1]], set: { water: 3 } },
  grow: { title: { zh: '点灯育苗', en: 'Grow flower' }, cost: { power: 2 }, require: [['lamp', '=', 1], ['water', '=', 3]], set: { bloom: 1 } },
  wait: { title: { zh: '等待一回合', en: 'Wait one round' }, cost: {}, require: [], set: {} },
};
function freezeTree(value) {
  if (value && typeof value === 'object') { for (const child of Object.values(value)) freezeTree(child); Object.freeze(value); }
  return value;
}
export const ACTIONS = freezeTree(rules);
export function catalogue() { return structuredClone({ mission: 'greenhouse', initial: BASE_VALUES, maxRounds: MAX_ROUNDS, maxOperations: 2, actions: ACTIONS, memoryFields: MEMORY_FIELDS }); }
export function exactKeys(object, required, optional = []) {
  return object !== null && typeof object === 'object' && !Array.isArray(object)
    && required.every(key => Object.hasOwn(object, key))
    && Object.keys(object).every(key => required.includes(key) || optional.includes(key));
}
export function createWorld({ id = createWorldId() } = {}) {
  return readWorld({ schema: 1, mission: 'greenhouse', id, cycle: 1, revision: 0, turn: 0, status: 'active', ...BASE_VALUES });
}
export function readWorld(data) {
  if (!exactKeys(data, ['schema', 'mission', 'id', 'cycle', 'revision', 'turn', 'status', ...fields])
    || data.schema !== 1 || data.mission !== 'greenhouse' || typeof data.id !== 'string' || !data.id.length || data.id.length > 100
    || !Number.isSafeInteger(data.cycle) || data.cycle < 1 || !Number.isSafeInteger(data.revision) || data.revision < 0
    || !Number.isInteger(data.turn) || data.turn < 0 || data.turn > MAX_ROUNDS
    || fields.some(key => !Number.isInteger(data[key]) || data[key] < 0 || data[key] > (['pump', 'lamp', 'bloom'].includes(key) ? 1 : 3))
    || data.status !== (data.bloom ? 'won' : data.turn === MAX_ROUNDS ? 'failed' : 'active')) throw new Error('invalid-world');
  const bad = () => { throw new Error('invalid-world-invariants'); };
  if (data.revision !== data.turn || ![1, 3].includes(data.material) || ![0, 3].includes(data.water)) bad();
  if (data.bloom && (data.cycle < 2 || data.turn < 1 || !data.lamp || data.water !== 3 || data.material !== 1 || data.power !== (data.pump ? 0 : 1))) bad();
  if (data.cycle === 1) {
    if (data.bloom || (data.material === 3 && (data.pump || data.lamp || data.water || data.power !== 3))
      || (data.material === 1 && data.pump + data.lamp !== 1)
      || (data.lamp && (data.water || data.power !== 3))
      || (data.pump && (data.water === 0 ? data.power !== 3 : data.power > 2))) bad();
  }
  if (data.turn === 0 && (data.material !== 3 || data.bloom || MEMORY_FIELDS.filter(field => data[field] !== BASE_VALUES[field]).length > 1)) bad();
  if (data.material === 1 && !data.pump && !data.lamp) bad();
  if (data.material === 3 && data.lamp && (data.pump || data.water || data.power !== 3)) bad();
  if (data.pump && data.lamp && (data.water === 0 ? data.power !== 3 : data.power > 2)) bad();
  return structuredClone(data);
}
export function scoreWorld(world) {
  return { won: world.status === 'won', backupPower: world.status === 'won' && world.power >= 1, preservedPump: world.status === 'won' && world.pump === 1 };
}
function failure(world, code, details = {}) { return { ok: false, code, world: structuredClone(world), ...details }; }
export function applyRound(input, operations, expected = {}) {
  const world = readWorld(input);
  if (expected.worldId !== world.id || expected.revision !== world.revision) return failure(world, 'stale-world');
  if (world.status !== 'active') return failure(world, 'world-closed');
  if (!Array.isArray(operations) || !operations.length || operations.length > 2 || operations.some(id => typeof id !== 'string' || !Object.hasOwn(ACTIONS, id))) return failure(world, 'invalid-operations');
  if (new Set(operations).size !== operations.length || (operations.includes('wait') && operations.length > 1)) return failure(world, 'conflicting-operations');
  const cost = { material: 0, power: 0 };
  const writes = new Set();
  for (const id of operations) {
    const rule = ACTIONS[id];
    for (const [field, , value] of rule.require) if (world[field] !== value) return failure(world, 'precondition', { action: id, field, need: value, actual: world[field] });
    for (const field of Object.keys(rule.set)) {
      if (writes.has(field)) return failure(world, 'conflicting-operations');
      writes.add(field);
    }
    for (const [field, amount] of Object.entries(rule.cost)) cost[field] += amount;
  }
  for (const [field, amount] of Object.entries(cost)) if (world[field] < amount) return failure(world, `insufficient-${field}`, { need: amount, actual: world[field] });
  const next = { ...world, turn: world.turn + 1, revision: world.revision + 1 };
  for (const [field, amount] of Object.entries(cost)) next[field] -= amount;
  for (const id of operations) Object.assign(next, ACTIONS[id].set);
  next.status = next.bloom ? 'won' : next.turn === MAX_ROUNDS ? 'failed' : 'active';
  return { ok: true, world: readWorld(next), cost, operations: [...operations], score: scoreWorld(next) };
}
export function captureMemory(input, field) {
  const world = readWorld(input);
  if (!MEMORY_FIELDS.includes(field)) throw new Error('memory-field');
  return { worldId: world.id, revision: world.revision, field, value: world[field] };
}
export function resetWorld(input, fact, { id = createWorldId() } = {}) {
  const world = readWorld(input);
  if (world.status === 'won') return failure(world, 'world-won');
  if (!exactKeys(fact, ['worldId', 'revision', 'field', 'value']) || !MEMORY_FIELDS.includes(fact.field)) return failure(world, 'invalid-memory');
  if (fact.worldId !== world.id || fact.revision !== world.revision) return failure(world, 'stale-memory');
  if (fact.value !== world[fact.field]) return failure(world, 'false-memory');
  if (id === world.id) return failure(world, 'same-world-id');
  const next = createWorld({ id });
  next[fact.field] = fact.value;
  next.cycle = world.cycle + 1;
  next.status = next.bloom ? 'won' : 'active';
  return { ok: true, world: readWorld(next), fact: structuredClone(fact), advantage: fact.value !== BASE_VALUES[fact.field] };
}
function stateKey(world) { return JSON.stringify([world.turn, ...fields.map(key => world[key])]); }
export function solveWorld(input, { allowReset = false, maxStates = 20000 } = {}) {
  if (!Number.isInteger(maxStates) || maxStates < 1 || maxStates > 100000) throw new Error('search-budget');
  const start = readWorld(input);
  const queue = [{ world: start, path: [] }];
  const seen = new Set([stateKey(start)]);
  const ids = Object.keys(ACTIONS);
  const batches = [...ids.map(id => [id]), ...ids.flatMap((id, i) => ids.slice(i + 1).map(other => [id, other]))];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const { world, path } = queue[cursor];
    if (world.status === 'won') return { status: 'solved', exhaustive: false, path, world, visited: seen.size };
    const candidates = [];
    if (world.status === 'active') for (const operations of batches) {
      const result = applyRound(world, operations, { worldId: world.id, revision: world.revision });
      if (result.ok) candidates.push({ world: result.world, step: { type: 'round', operations } });
    }
    if (allowReset) for (const field of MEMORY_FIELDS) {
      const result = resetWorld(world, captureMemory(world, field));
      if (result.ok) candidates.push({ world: result.world, step: { type: 'reset', field, value: world[field] } });
    }
    for (const candidate of candidates) {
      const key = stateKey(candidate.world);
      if (seen.has(key)) continue;
      if (seen.size >= maxStates) return { status: 'budget', exhaustive: false, visited: seen.size };
      seen.add(key);
      queue.push({ world: candidate.world, path: [...path, candidate.step] });
    }
  }
  return { status: 'unsolved', exhaustive: true, visited: seen.size };
}
