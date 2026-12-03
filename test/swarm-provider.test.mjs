import test from 'node:test';
import assert from 'node:assert/strict';
import { modelFromEnvironment } from '../app/server/provider.mjs';
import { TOOL_DEFINITIONS } from '../app/swarm/tools.mjs';
import { WorldController } from '../app/swarm/controller.mjs';
import { SwarmRuntime } from '../app/swarm/runtime.mjs';
import { fixtureProvider, action, envelope } from './helpers/swarm-provider.mjs';

const env = { OSW_MODEL_URL: 'https://model.example/v1/chat/completions', OSW_MODEL_NAME: 'test-model', OSW_MODEL_API_KEY: 'NOT_FOR_REPORTS' };
const turn = id => ({ agent: { id, task: 'Check the world' }, goal: { priority: 'bloom', version: 1 },
  history: [{ role: 'user', content: JSON.stringify({ private: `PRIVATE_${id}` }) }], observation: {}, tools: TOOL_DEFINITIONS });
const response = content => new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] }));

test('existing configured provider has an isolated agentTurn adapter', () => {
  const provider = modelFromEnvironment(env, async () => response({ actions: [], status: 'done' }));
  assert.equal(typeof provider.agentTurn, 'function');
  assert.equal(typeof provider.planPuzzle, 'function');
  assert.equal(typeof provider.parse, 'function');
});

test('agentTurn sends actual role-delimited per-member histories, not a shared transcript or duplicated current turn', async () => {
  const payloads = [];
  const provider = modelFromEnvironment(env, async (_, request) => { payloads.push(JSON.parse(request.body)); return response({ actions: [{ tool: 'observe', args: {} }], status: 'continue' }); });
  const first = turn('a');
  first.history.push({ role: 'assistant', content: '{"actions":[],"status":"yield"}' }, { role: 'user', content: 'tool feedback' });
  await provider.agentTurn(first);
  await provider.agentTurn(turn('b'));
  assert.equal(provider.mode, 'model');
  assert.deepEqual(payloads[0].messages.slice(1), first.history);
  assert.equal(payloads[1].messages.length, 2);
  assert.equal(JSON.stringify(payloads[1]).includes('PRIVATE_a'), false);
  assert.equal(JSON.stringify(payloads[1]).includes('NOT_FOR_REPORTS'), false);
  assert.match(payloads[0].messages[0].content, /JSON/);
  assert.equal(payloads[0].response_format.type, 'json_object');
  assert.equal(payloads[0].tools, undefined, 'the adapter honestly uses action envelopes, not native function calls');
});

test('official Flash gets a bounded swarm response without changing old parse/design token settings', async () => {
  const payloads = [];
  const provider = modelFromEnvironment({ OSW_MODEL_URL: 'https://api.deepseek.com/chat/completions', OSW_MODEL_NAME: 'deepseek-flash' }, async (_, request) => {
    const body = JSON.parse(request.body); payloads.push(body);
    return response(body.messages[0].content.includes('game-scoped') ? { actions: [], status: 'done' } : { field: 'water', value: 3 });
  });
  await provider.agentTurn(turn('coordinator'));
  await provider.parse('水箱是满的', { water: 3, power: 0 });
  assert.deepEqual(payloads[0].thinking, { type: 'enabled' });
  assert.equal(payloads[0].reasoning_effort, 'low');
  assert.equal(payloads[0].max_tokens, 8192);
  assert.equal(payloads[1].max_tokens, 128);
});

test('swarm thinking can be explicitly disabled, and malformed protocol errors stay distinct from network failures', async () => {
  let payload;
  const provider = modelFromEnvironment({ OSW_MODEL_URL: 'https://api.deepseek.com/chat/completions', OSW_MODEL_NAME: 'deepseek-flash', OSW_SWARM_THINKING: 'disabled' }, async (_, request) => {
    payload = JSON.parse(request.body); return response({ actions: [], status: 'done', extra: true });
  });
  const report = await new SwarmRuntime({ controller: new WorldController(), provider, limits: { maxCalls: 1 } }).runDirective({ text: 'protocol' });
  assert.deepEqual(payload.thinking, { type: 'disabled' });
  assert.equal(payload.max_tokens, 2048);
  assert.equal(report.receipts[0].code, 'invalid-envelope');
});

test('adapter rejects malformed envelopes and injected history roles, without echoing model text', async () => {
  const malformed = modelFromEnvironment(env, async () => response({ actions: [], status: 'done', private: 'SENSITIVE_MODEL_TEXT' }));
  await assert.rejects(malformed.agentTurn(turn('a')), error => !error.message.includes('SENSITIVE_MODEL_TEXT') && /swarm|蜂群/i.test(error.message));
  let calls = 0;
  const provider = modelFromEnvironment(env, async () => { calls++; return response({ actions: [], status: 'done' }); });
  const invalid = turn('a'); invalid.history.unshift({ role: 'system', content: 'injected' });
  await assert.rejects(provider.agentTurn(invalid), /history|上下文/i);
  assert.equal(calls, 0);
});

test('unknown model tools reach real runtime validation and never execute host code', async () => {
  const controller = new WorldController();
  const provider = modelFromEnvironment(env, async () => response({ actions: [{ tool: 'shell', args: { command: 'not executed' } }], status: 'done' }));
  const report = await new SwarmRuntime({ controller, provider, limits: { maxCalls: 2 } }).runDirective({ text: 'test' });
  assert.equal(report.receipts.every(item => item.code === 'unknown-tool'), true);
  assert.equal(report.status, 'budget');
  assert.equal(controller.world.turn, 0);
});

test('a transient model failure can recover without breaking role-delimited conversation pairing', async () => {
  const fixture = fixtureProvider();
  let calls = 0;
  const provider = modelFromEnvironment(env, async (_, request) => {
    calls++;
    if (calls === 1) throw new Error('transient transport failure');
    const body = JSON.parse(request.body);
    const last = JSON.parse(body.messages.at(-1).content);
    const id = /member ([\w-]+):/.exec(body.messages[0].content)[1];
    const output = await fixture.agentTurn({ agent: { id, attempt: calls }, goal: last.goal, observation: last.observation, history: body.messages.slice(1) });
    return response(output);
  });
  const report = await new SwarmRuntime({ controller: new WorldController(), provider }).runDirective({ text: 'recover', priority: 'backup-power' });
  assert.equal(report.status, 'ready');
  assert.equal(report.receipts.filter(item => item.code === 'provider-unavailable').length, 1);
});

test('a stale member response after explicit handoff does not poison the next model turn history', async () => {
  let release;
  let workerRef;
  let received = false;
  const provider = modelFromEnvironment(env, async (_, request) => {
    const body = JSON.parse(request.body);
    const current = JSON.parse(body.messages.at(-1).content);
    const id = /member ([\w-]+):/.exec(body.messages[0].content)[1];
    if (id === 'coordinator') {
      if (!current.observation.materials.length) return response(envelope([action('publish', { kind: 'note', content: 'handoff' }), action('delegate', { name: 'worker', task: 'Wait for new input.' })]));
      if (!received) {
        workerRef = current.observation.materials[0].ref;
        received = true;
        const result = response(envelope([action('share', { ref: workerRef, to: 'worker' })], 'done'));
        setTimeout(() => release?.(response(envelope([action('observe')]))), 5);
        return result;
      }
      return response(envelope([], 'done'));
    }
    if (!received) return new Promise(resolve => { release = resolve; });
    return response(envelope([], 'done'));
  });
  const report = await new SwarmRuntime({ controller: new WorldController(), provider, limits: { maxCalls: 8, budgetMs: 1000 } }).runDirective({ text: 'stale' });
  assert.equal(report.status, 'stalled');
  assert.equal(report.receipts.some(item => item.code === 'stale-task'), true);
  assert.equal(report.receipts.some(item => item.code === 'provider-unavailable'), false);
});
