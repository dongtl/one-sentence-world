import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createGameServer } from '../server.mjs';
import { WorldController } from '../app/swarm/controller.mjs';
import { fixtureProvider, envelope } from './helpers/swarm-provider.mjs';
const { createSwarmService } = await import('../app/server/swarm-service.mjs').catch(() => ({}));
const { requestSwarmPlan } = await import('../app/web/swarm-network.mjs').catch(() => ({}));
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const input = () => ({ protocolVersion: 1, snapshot: new WorldController().snapshot(), text: 'PRIVATE_COMMAND_NOT_EXPORTED', priority: 'backup-power' });
async function start(context, provider) {
  const server = createGameServer({ provider }).listen(0, '127.0.0.1');
  context.after(() => { server.closeAllConnections(); server.close(); });
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}
test('swarm HTTP service and browser network adapter expose the new protocol', () => {
  assert.equal(typeof createSwarmService, 'function');
  assert.equal(typeof requestSwarmPlan, 'function');
});
test('actual HTTP streams real tool events and peer-reviewed proposals without changing the submitted world', async context => {
  const base = await start(context, fixtureProvider());
  const caps = await (await fetch(base + '/api/swarm/status')).json();
  assert.equal(caps.mode, 'fixture');
  assert.equal(caps.limits.maxCalls, 12);
  const body = input();
  const progress = [];
  const result = await requestSwarmPlan({ ...body, url: base + '/api/swarm', onEvent: event => progress.push(event) });
  assert.equal(result.report.status, 'ready');
  assert.equal(result.report.mode, 'fixture');
  assert.equal(result.report.receipts.some(item => item.tool === 'review' && item.ok), true);
  assert.equal(progress.some(event => event.type === 'member-created'), true);
  assert.deepEqual(result.snapshot.world, body.snapshot.world);
  assert.equal(result.snapshot.active, null);
  assert.equal(JSON.stringify(result).includes(body.text), false);
  assert.equal(JSON.stringify(progress).includes(body.text), false);
  assert.deepEqual(await (await fetch(base + '/api/health')).json(), { ok: true, mode: 'model', qualityVersion: 1 });
});
test('unconfigured, invalid, oversized and completed requests are rejected honestly with no model fallback', async context => {
  const base = await start(context, null);
  const post = data => fetch(base + '/api/swarm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  const unavailable = await post(input());
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).code, 'MODEL_UNAVAILABLE');
  const invalid = input(); invalid.snapshot.world.material = 9;
  assert.equal((await post(invalid)).status, 400);
  const oversized = input(); oversized.text = 'x'.repeat(70000);
  assert.equal((await post(oversized)).status, 400);
  assert.equal((await post({ ...input(), privateHistory: ['unexpected'] })).status, 400);
});
test('client-close cancellation reaches the model without committing or leaking commands', async context => {
  let started;
  let modelAborted = false;
  const active = new Promise(resolve => { started = resolve; });
  const base = await start(context, { mode: 'fixture', async agentTurn(_, signal) {
    started();
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => { modelAborted = true; reject(new Error('cancelled')); }, { once: true }));
  } });
  const abort = new AbortController();
  const result = requestSwarmPlan({ ...input(), url: base + '/api/swarm', signal: abort.signal });
  await active;
  abort.abort();
  await assert.rejects(result, error => error.name === 'AbortError' || error.code === 'CANCELLED');
  for (let i = 0; i < 30 && !modelAborted; i++) await new Promise(resolve => setTimeout(resolve, 2));
  assert.equal(modelAborted, true);
});
test('physical request slots survive logical cancellation across separate swarm jobs', async () => {
  const pending = [];
  let active = 0; let peak = 0;
  const service = createSwarmService({ provider: { mode: 'fixture', agentTurn() {
    active++; peak = Math.max(peak, active);
    return new Promise(resolve => pending.push(output => { active--; resolve(output); }));
  } }, limits: { maxCalls: 1, budgetMs: 1000 } });
  const a = new AbortController(); const first = service.plan({ ...input(), signal: a.signal });
  await tick(); a.abort(); await first;
  const b = new AbortController(); const second = service.plan({ ...input(), signal: b.signal });
  await tick(); b.abort(); await second;
  const c = new AbortController(); const third = service.plan({ ...input(), signal: c.signal });
  await tick();
  assert.equal(pending.length, 2);
  assert.equal(service.status().activeRequests, 2);
  pending.shift()(envelope([], 'done')); await tick();
  assert.equal(pending.length, 2);
  assert.equal(peak, 2);
  c.abort(); await third;
  for (const finish of pending) finish(envelope([], 'done'));
  await tick();
  assert.equal(service.status().activeRequests, 0);
});
test('service rejects extra concurrent jobs without invoking more models', async () => {
  let calls = 0;
  const service = createSwarmService({ maxJobs: 1, provider: { mode: 'fixture', agentTurn(_, signal) {
    calls++;
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('stopped')), { once: true }));
  } } });
  const abort = new AbortController(); const first = service.plan({ ...input(), signal: abort.signal });
  await tick();
  try { await assert.rejects(service.plan(input()), error => error.code === 'SWARM_BUSY' && error.status === 429); assert.equal(calls, 1); }
  finally { abort.abort(); await first; }
});
test('malformed, duplicate and incomplete NDJSON results never become successful planning output', async () => {
  for (const wire of ['not-json\n', '{"type":"progress","event":{}}\n', '{"type":"result","snapshot":{}}\n', '{"type":"result"}\n{"type":"result"}\n']) {
    await assert.rejects(requestSwarmPlan({ ...input(), fetcher: async () => new Response(wire, { headers: { 'content-type': 'application/x-ndjson' } }) }), error => error.code === 'MALFORMED_STREAM');
  }
});
