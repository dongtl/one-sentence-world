// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { replay } from '../app/game/engine.mjs';
import { buildDraft } from '../app/game/rooms.mjs';
import { modelFromEnvironment } from '../app/server/provider.mjs';
import { roomTexts, translate } from '../app/game/i18n.mjs';
import { createGameServer } from '../server.mjs';

test('浏览器入口和默认 API 可以从同一服务器访问', async context => {
  const server = createGameServer().listen(0, '127.0.0.1');
  context.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const home = await fetch(base);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /世界只存一句话/);
  const client = await fetch(base + '/app/web/ui.mjs');
  assert.match(client.headers.get('content-type'), /javascript/);
  assert.equal((await fetch(base + '/app/server/provider.mjs')).status, 404);
  assert.deepEqual(await (await fetch(base + '/api/health')).json(), { ok: true, mode: 'offline', qualityVersion: 1 });
  const post = (path, data) => fetch(base + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data)
  });
  const falseMemory = await post('/api/memory', { phrase: '水箱是满的', observed: { water: 0, power: 3 } });
  assert.equal(falseMemory.status, 400);
  const fact = { field: 'power', value: 2 };
  const generated = await post('/api/next', { index: 2, seed: 100, remembered: fact });
  assert.equal(generated.status, 200);
  const json = await generated.json();
  assert.equal(json.source, 'offline');
  assert.equal(replay(json.room, json.solution, fact).state.won, true);
  assert.ok(json.impact.difference.step);
  const badRequest = await post('/api/next', { index: -1, seed: 100, remembered: fact });
  assert.equal(badRequest.status, 400);
});

test('通过标准 JSON 协议接入外部模型，密钥只在服务器使用', async () => {
  let requestBody;
  const provider = modelFromEnvironment({
    OSW_MODEL_URL: 'https://model.example/v1/chat/completions',
    OSW_MODEL_NAME: 'model-fixture', OSW_MODEL_API_KEY: 'test-key'
  }, async (url, options) => {
    assert.equal(url.hostname, 'model.example');
    assert.equal(options.headers.authorization, 'Bearer test-key');
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ field: 'water', value: 2 }) } }]
    }));
  });
  assert.deepEqual(await provider.parse('水箱有两格水', { water: 2, power: 0 }),
    { field: 'water', value: 2 });
  assert.equal(requestBody.model, 'model-fixture');
  assert.equal(requestBody.response_format.type, 'json_object');
  assert.equal(requestBody.thinking, undefined);
  assert.match(requestBody.messages[1].content, /水箱有两格水/);
});

test('官方 DeepSeek Flash 使用低延迟 JSON 请求', async () => {
  let body;
  const provider = modelFromEnvironment({
    OSW_MODEL_URL: 'https://api.deepseek.com/chat/completions', OSW_MODEL_NAME: 'deepseek-flash'
  }, async (_, request) => {
    body = JSON.parse(request.body);
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"field":"water","value":3}' } }] }));
  });
  assert.deepEqual(await provider.parse('水箱是满的', { water: 3, power: 0 }), { field: 'water', value: 3 });
  assert.deepEqual(body.thinking, { type: 'disabled' });
  assert.equal(body.max_tokens, 128);
});

async function startModelFixture(context, answer) {
  const inputs = [];
  const failures = [];
  const model = createServer(async (request, response) => {
    try {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks));
      const details = JSON.parse(body.messages[1].content);
      inputs.push(details);
      const draft = await answer(details);
      if (draft?.room) {
        draft.room.translations = { en: Object.fromEntries(roomTexts(draft.room).map((text, index) =>
          [text, /[\u3400-\u9fff]/u.test(translate(text, 'en')) ? 'Fixture text ' + index : translate(text, 'en')])) };
      }
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(draft) } }] }));
    } catch (error) {
      failures.push(error);
      response.writeHead(500).end();
    }
  }).listen(0, '127.0.0.1');
  context.after(() => model.close());
  await once(model, 'listening');
  const provider = modelFromEnvironment({
    OSW_MODEL_URL: 'http://127.0.0.1:' + model.address().port + '/v1/chat/completions',
    OSW_MODEL_NAME: 'local-model-fixture'
  });
  const game = createGameServer({ provider }).listen(0, '127.0.0.1');
  context.after(() => game.close());
  await once(game, 'listening');
  const remembered = { field: 'water', value: 3 };
  return {
    inputs, remembered, failures,
    async next(data, stream = false) {
      const response = await fetch('http://127.0.0.1:' + game.address().port + '/api/next', {
        method: 'POST', headers: { 'content-type': 'application/json',
          accept: stream ? 'application/x-ndjson' : 'application/json' },
        body: JSON.stringify({ seed: 781045, remembered, ...data })
      });
      assert.equal(response.status, 200);
      if (!stream) return response.json();
      assert.match(response.headers.get('content-type'), /ndjson/);
      const rows = (await response.text()).trimEnd().split('\n').map(JSON.parse);
      const delivered = rows.pop();
      assert.equal(delivered.type, 'result');
      const events = rows.map(row => {
        assert.equal(row.type, 'progress');
        return row.event;
      });
      assert.deepEqual(events, delivered.level.collaboration);
      assert.deepEqual(events.map(event => event.seq), events.map((_, index) => index + 1));
      return delivered.level;
    }
  };
}

test('规则验关退回无解的设计，并把失败原因和草案交还关卡 Agent', async context => {
  const fixture = await startModelFixture(context, details => {
    assert.equal(details.task, 'design');
    const room = buildDraft({ index: 3, seed: details.seed, iceDuration: details.attempt === 0 ? 2 : 7 });
    return { room, briefs: {} };
  });
  const result = await fixture.next({ index: 3, seed: 31005 });
  assert.deepEqual(fixture.failures, []);
  assert.equal(result.source, 'model');
  assert.equal(fixture.inputs.length, 2);
  assert.equal(fixture.inputs[0].feedback, null);
  assert.match(fixture.inputs[1].feedback, /找不到通关路径/);
  assert.equal(fixture.inputs[1].previous.room.technique, 'frost');
  assert.ok(result.collaboration.some(event => event.stage === 'rules' && event.status === 'rejected'));
  assert.ok(result.collaboration.every(event => event.stage !== 'asset'));
  assert.equal(replay(result.room, result.solution, fixture.remembered).state.won, true);
  assert.match(result.impact.difference.action, /冷却开关/);
});

test('素材工位并行接单，重画失败装置并保留已验收产物', async context => {
  const remembered = { field: 'water', value: 3 };
  const builtIn = buildDraft({ index: 1, seed: 781045, remembered });
  const reference = Object.values(builtIn.assets)[0];
  const requestedControl = Promise.withResolvers();
  const fixture = await startModelFixture(context, async details => {
    if (details.task === 'design') {
      const { room } = details.example;
      const gate = room.objects.find(object => object.visualWhen);
      gate.actions[0].set.deck = 7;
      room.fields.deck.max = 7;
      if (details.plan.assetMode === 'reused') {
        assert.ok(details.catalogue.some(asset => asset.id === 'buoy_anvil' && asset.role === 'bridge'));
        return { room, briefs: {} };
      }
      assert.equal(details.plan.assetMode, 'new');
      gate.kind = 'buoy_anvil';
      gate.label = '浮筒闸';
      gate.actions[0].when.push(['trim', '=', 1]);
      room.fields.trim = { start: 0, max: 1 };
      const control = room.objects.find(object => object.id === 'hand_crank');
      Object.assign(control, { kind: 'depth_compass', label: '测深仪', hint: '锁定测深值后才能使用浮筒闸。',
        actions: [{ when: [['trim', '=', 0]], set: { trim: 1 }, text: '已锁定测深值' }],
        visualWhen: [['trim', '=', 1]] });
      return { room, briefs: { buoy_anvil: { role: 'bridge', description: '带浮筒的闸' },
        depth_compass: { role: 'control', description: '锁定测深值的仪表' } } };
    }
    assert.equal(details.task, 'draw');
    assert.ok(!Object.hasOwn(details, 'room'));
    if (details.id === 'depth_compass') {
      requestedControl.resolve();
      return { idle: [['ellipse', 14, 14, 32, 32, 'steel']], active: [['ellipse', 14, 14, 32, 32, 'amber']] };
    }
    assert.equal(details.id, 'buoy_anvil');
    if (details.attempt === 0) {
      const deadline = AbortSignal.timeout(1500);
      await Promise.race([requestedControl.promise, once(deadline, 'abort').then(() => {
        throw new Error('第二位素材 Agent 未在第一位结束前拿到任务');
      })]);
      return reference;
    }
    assert.match(details.feedback, /不同于示例的画法/);
    return {
      idle: [['rect', 9, 31, 42, 15, 'shadow'], ['ellipse', 14, 22, 12, 18, 'water'],
        ['ellipse', 34, 22, 12, 18, 'water'], ['rect', 14, 39, 32, 7, 'clay']],
      active: [['rect', 9, 31, 42, 15, 'shadow'], ['ellipse', 14, 11, 12, 18, 'lime'],
        ['ellipse', 34, 11, 12, 18, 'lime'], ['rect', 14, 20, 32, 7, 'amber']],
      role: 'other', rules: { deck: 1 }
    };
  });

  const first = await fixture.next({ index: 1 }, true);
  assert.deepEqual(fixture.failures, []);
  assert.equal(first.source, 'model');
  assert.equal(fixture.inputs.filter(input => input.task === 'design').length, 1);
  assert.equal(fixture.inputs.filter(input => input.id === 'depth_compass').length, 1);
  assert.equal(fixture.inputs.filter(input => input.id === 'buoy_anvil').length, 2);
  assert.deepEqual(Object.keys(first.room.assets).sort(), ['buoy_anvil', 'depth_compass']);
  assert.equal(first.room.assets.buoy_anvil.role, 'bridge');
  assert.equal(first.room.fields.deck.max, 7);
  assert.equal(first.assetProof.find(proof => proof.kind === 'buoy_anvil').opensCrossing, true);
  const drawingEvents = first.collaboration.filter(event => event.stage === 'asset');
  assert.deepEqual(drawingEvents.slice(0, 2).map(event => event.status), ['running', 'running']);
  assert.ok(drawingEvents.some(event => event.subject === 'buoy_anvil' && event.status === 'rejected'));
  assert.equal(replay(first.room, first.solution, remembered).state.won, true);

  const second = await fixture.next({ index: 2, library: first.room.assets, recent: [first.signature] });
  assert.deepEqual(fixture.failures, []);
  assert.equal(second.source, 'model');
  assert.equal(second.assetProof[0].mode, 'reused');
  assert.deepEqual(second.room.assets.buoy_anvil, first.room.assets.buoy_anvil);
  assert.ok(second.collaboration.some(event => event.stage === 'asset' && event.status === 'reused'));
  assert.equal(fixture.inputs.filter(input => input.task === 'draw').length, 3);
});

test('照抄示例的设计不会标成模型出关，退回记录随内置关卡返回', async context => {
  const fixture = await startModelFixture(context, details => {
    const { room, briefs } = details.example;
    room.title = '改了名字';
    room.objects.reverse().forEach((object, index) => { object.id = 'renamed_' + index; });
    return { room, briefs };
  });
  const level = await fixture.next({ index: 1 }, true);
  assert.deepEqual(fixture.failures, []);
  assert.equal(level.source, 'offline');
  assert.equal(fixture.inputs.length, 2);
  assert.match(fixture.inputs[1].feedback, /地图和操作规则与内置示例相同/);
  assert.ok(level.collaboration.every(event => event.stage !== 'asset'));
  assert.equal(level.collaboration.at(-1).stage, 'fallback');
});

test('断开进度连接会取消正在等待的模型任务', async context => {
  const running = Promise.withResolvers();
  const cancelled = Promise.withResolvers();
  let starts = 0;
  const provider = {
    design(input, signal) {
      starts++;
      running.resolve();
      return new Promise((_, reject) => {
        signal.addEventListener('abort', () => {
          cancelled.resolve();
          reject(signal.reason);
        }, { once: true });
      });
    },
    draw() { throw new Error('关卡规则还没有交付'); }
  };
  const game = createGameServer({ provider }).listen(0, '127.0.0.1');
  context.after(() => game.close());
  await once(game, 'listening');
  const connection = new AbortController();
  const response = await fetch('http://127.0.0.1:' + game.address().port + '/api/next', {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' },
    body: JSON.stringify({ index: 1, seed: 781045, remembered: { field: 'water', value: 3 } }),
    signal: connection.signal
  });
  await running.promise;
  const reader = response.body.getReader();
  const chunk = await reader.read();
  assert.match(new TextDecoder().decode(chunk.value), /"stage":"design"/);
  connection.abort();
  const timeout = AbortSignal.timeout(2000);
  await Promise.race([cancelled.promise, once(timeout, 'abort').then(() => {
    throw new Error('客户端断开后任务没有及时取消');
  })]);
  assert.equal(starts, 1);
});
