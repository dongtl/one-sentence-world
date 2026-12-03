import { exactKeys } from './world.mjs';
import { dependenciesMatch, validatePlan } from './plans.mjs';

const refSchema = { type: 'object', properties: { id: { type: 'string' }, version: { type: 'integer' } }, required: ['id', 'version'], additionalProperties: false };
const textSchema = { type: 'object', properties: { zh: { type: 'string' }, en: { type: 'string' } }, required: ['zh', 'en'], additionalProperties: false };
const planSchema = { type: 'object', description: 'Exact keys: steps:string[][] (0..8 rounds, 1..2 action IDs each), optional memory:water|power|pump|lamp|bloom plus afterReset:string[][]. Max one reset; no costs or state writes.' };
const definition = (name, description, properties, required = []) => ({ name, description, parameters: { type: 'object', properties, required, additionalProperties: false } });
export const TOOL_DEFINITIONS = [
  definition('observe', 'Read current truthful world, optionally named fields. Does not advance game time.', { fields: { type: 'array', items: { type: 'string' } } }),
  definition('catalogue', 'Read the authoritative registered action costs, prerequisites and memory rules.', {}),
  definition('delegate', 'Coordinator: create a member with an independent conversation. Explicitly grant listed artifact versions. Max 5 members including coordinator.', { name: { type: 'string' }, task: { type: 'string' }, materials: { type: 'array', items: refSchema } }, ['name', 'task']),
  definition('publish', 'Publish a private versioned note/blueprint. Sharing is a separate explicit action.', { kind: { enum: ['note', 'blueprint'] }, content: { type: 'string' } }, ['kind', 'content']),
  definition('inspect_artifact', 'Read only an owned or explicitly shared artifact VERSION.', { ref: refSchema }, ['ref']),
  definition('share', 'Explicitly share one authorized artifact version with an existing member.', { ref: refSchema, to: { type: 'string' } }, ['ref', 'to']),
  definition('request_help', 'Ask an existing member/coordinator for work or review. Pass explicit material versions. Wakes that member.', { to: { type: 'string' }, task: { type: 'string' }, materials: { type: 'array', items: refSchema } }, ['to', 'task']),
  definition('simulate', 'Actually test a plan on a clone. Supply plan OR a shared plan ref, not both. Returns a simulation artifact with blockers/score. No real construction/reset.', { plan: planSchema, ref: refSchema }),
  definition('propose', 'Submit/revise your plan AFTER your own successful simulation. Supply the simulation ref and the exact plan tested. An unchanged id creates a new immutable version. Must meet player priority.', { id: { type: 'string' }, title: textSchema, plan: planSchema, simulation: refSchema }, ['id', 'title', 'plan', 'simulation']),
  definition('review', 'Independently review a shared candidate, citing YOUR own fresh simulation ref. You cannot review your own plan. approve publishes a review; only player can approve construction/reset.', { ref: refSchema, simulation: refSchema, approve: { type: 'boolean' }, summary: textSchema }, ['ref', 'simulation', 'approve', 'summary']),
];
const known = new Map(TOOL_DEFINITIONS.map(def => [def.name, def]));
const short = (value, max = 1000) => typeof value === 'string' && value.length > 0 && value.length <= max;
const identity = value => short(value, 40) && /^[A-Za-z][\w-]*$/.test(value);
export const validRef = value => exactKeys(value, ['id', 'version']) && short(value.id, 150) && Number.isInteger(value.version) && value.version >= 1;
const bilingual = value => exactKeys(value, ['zh', 'en']) && short(value.zh, 500) && short(value.en, 1000);
export function envelopeValid(value) {
  try {
    return exactKeys(value, ['actions', 'status']) && ['continue', 'yield', 'done'].includes(value.status)
      && Array.isArray(value.actions) && value.actions.length <= 6 && JSON.stringify(value).length <= 24000
      && value.actions.every(action => exactKeys(action, ['tool', 'args']) && short(action.tool, 60) && exactKeys(action.args, [], Object.keys(action.args ?? {})));
  } catch { return false; }
}
export function validateTool(tool, args) {
  const def = known.get(tool);
  if (!def) return 'unknown-tool';
  if (!exactKeys(args, def.parameters.required, Object.keys(def.parameters.properties))) return 'invalid-tool-args';
  const refs = args.materials ?? [];
  if ((args.ref !== undefined && !validRef(args.ref)) || (args.simulation !== undefined && !validRef(args.simulation))
    || !Array.isArray(refs) || refs.length > 8 || !refs.every(validRef)) return 'invalid-tool-args';
  if (args.name !== undefined && !identity(args.name)) return 'invalid-tool-args';
  if (args.id !== undefined && !identity(args.id)) return 'invalid-tool-args';
  if (args.task !== undefined && !short(args.task, 1500)) return 'invalid-tool-args';
  if (args.to !== undefined && !identity(args.to)) return 'invalid-tool-args';
  if (args.title !== undefined && !bilingual(args.title)) return 'invalid-tool-args';
  if (args.summary !== undefined && !bilingual(args.summary)) return 'invalid-tool-args';
  if (tool === 'publish' && (!['note', 'blueprint'].includes(args.kind) || !short(args.content, 2000))) return 'invalid-tool-args';
  if (tool === 'observe' && args.fields !== undefined && (!Array.isArray(args.fields) || args.fields.length > 9 || !args.fields.every(field => ['material', 'power', 'water', 'pump', 'lamp', 'bloom', 'turn', 'status', 'cycle'].includes(field)))) return 'invalid-tool-args';
  if (tool === 'simulate' && (Object.hasOwn(args, 'plan') === Object.hasOwn(args, 'ref'))) return 'invalid-tool-args';
  if (tool === 'review' && typeof args.approve !== 'boolean') return 'invalid-tool-args';
  return null;
}
export function planKey(plan) { return JSON.stringify([plan?.steps, plan?.memory ?? null, plan?.afterReset ?? null]); }

export class ArtifactStore {
  #items = new Map();
  #counter = 0;
  constructor(prefix) { this.prefix = prefix; }
  put({ owner, kind, data, dependencies, parents = [], provenance = [], id }) {
    id ??= `${this.prefix}:artifact-${++this.#counter}`;
    const versions = this.#items.get(id) ?? [];
    if (versions.length && versions[0].owner !== owner) throw new Error('artifact-not-owner');
    const item = { ref: { id, version: versions.length + 1 }, owner, kind, data: structuredClone(data), dependencies: structuredClone(dependencies), parents: structuredClone(parents), provenance: structuredClone(provenance), access: new Set([owner]) };
    this.#items.set(id, [...versions, item]);
    return item;
  }
  read(agent, ref) {
    if (!validRef(ref)) throw new Error('invalid-tool-args');
    const item = this.#items.get(ref.id)?.[ref.version - 1];
    if (!item) throw new Error('unknown-artifact');
    if (!item.access.has(agent)) throw new Error('artifact-forbidden');
    return item;
  }
  share(agent, ref, to) { const item = this.read(agent, ref); item.access.add(to); return item; }
  latest(ref) { return this.#items.get(ref.id)?.at(-1)?.ref.version === ref.version; }
  stale(ref, world, seen = new Set()) {
    const key = `${ref.id}@${ref.version}`;
    const item = this.#items.get(ref.id)?.[ref.version - 1];
    if (!item || !this.latest(ref) || seen.has(key)) return true;
    if (item.dependencies && !dependenciesMatch(world, item.dependencies)) return true;
    const visited = new Set([...seen, key]);
    return item.parents.some(parent => this.stale(parent, world, visited));
  }
  list(agent) { return [...this.#items.values()].flat().filter(item => item.access.has(agent)); }
  experiments() {
    return [...this.#items.values()].flat().filter(item => item.kind === 'simulation').map(item => ({
      ref: structuredClone(item.ref), owner: item.owner,
      plan: validatePlan(item.data.plan) ? structuredClone(item.data.plan) : null,
      result: materialView(item).data.result,
    }));
  }
  metadata(world) {
    return [...this.#items.values()].flat().map(item => ({ ref: item.ref, owner: item.owner, kind: item.kind,
      sharedWith: [...item.access].filter(id => id !== item.owner), current: this.latest(item.ref), parents: item.parents, provenance: item.provenance,
      stale: this.stale(item.ref, world) }));
  }
}
export function materialView(item) {
  let data = item.data;
  if (item.kind === 'simulation') {
    const r = data.result;
    data = { plan: data.plan, result: { ok: r.ok, code: r.code, phase: r.phase, index: r.index,
      blocker: r.blocker && { code: r.blocker.code, field: r.blocker.field, action: r.blocker.action, need: r.blocker.need, actual: r.blocker.actual, world: r.blocker.world },
      cost: r.cost, score: r.score, final: r.final, reset: r.reset && { field: r.reset.fact.field, value: r.reset.fact.value, requiresPlayer: true } } };
  }
  return structuredClone({ ref: item.ref, owner: item.owner, kind: item.kind, data });
}
