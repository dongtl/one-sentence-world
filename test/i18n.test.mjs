// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { findSolution, replay } from '../app/game/engine.mjs';
import { generateRoom } from '../app/game/harness.mjs';
import { languageFor, memorySentence, missingEnglish, roomTexts, translate } from '../app/game/i18n.mjs';
import { readLocalMemory } from '../app/game/memory.mjs';
import { greenhouse } from '../app/game/rooms.mjs';
import { validateRoom } from '../app/game/schema.mjs';
import { modelFromEnvironment } from '../app/server/provider.mjs';
import { createGameServer } from '../server.mjs';

test('内置关卡、记忆回放和所有水电事实都能用英文呈现', async () => {
  assert.equal(languageFor('en-GB'), 'en');
  assert.equal(languageFor('zh-CN'), 'zh-CN');
  assert.deepEqual(missingEnglish(greenhouse), []);
  for (let index = 1; index <= 6; index++) {
    for (const field of ['water', 'power']) {
      for (let value = 0; value <= 3; value++) {
        const remembered = { field, value };
        const level = await generateRoom({ index, seed: 781045, remembered });
        assert.deepEqual(missingEnglish(level.room), []);
        const proof = level.impact.difference;
        for (const text of [proof.action, proof.kept, proof.removed]) {
          assert.doesNotMatch(translate(text, 'en', level.room), /[\u3400-\u9fff]/u);
        }
        assert.deepEqual(readLocalMemory(memorySentence(field, value, 'en'), { water: value, power: value }), remembered);
      }
    }
  }
  assert.deepEqual(readLocalMemory('The battery has two units of charge', { water: 3, power: 2 }),
    { field: 'power', value: 2 });
  assert.throws(() => readLocalMemory('The tank is NOT full', { water: 3, power: 2 }));
  assert.throws(() => readLocalMemory('The battery has 2.5 units', { water: 3, power: 2 }));
  assert.throws(() => readLocalMemory('The tank is full and the battery is full', { water: 3, power: 3 }));
});

test('旧模型关卡补存英文时，地图、状态和实际解法继续使用原数据', async context => {
  const original = structuredClone(greenhouse);
  original.title = '云端的苗圃';
  original.objects[0].label = '雨水注入机';
  let calls = 0;
  const provider = modelFromEnvironment({
    OSW_MODEL_URL: 'https://model.example/v1/chat/completions', OSW_MODEL_NAME: 'translation-fixture'
  }, async (_, request) => {
    calls++;
    const body = JSON.parse(request.body);
    const details = JSON.parse(body.messages[1].content);
    assert.equal(details.task, 'translate');
    assert.deepEqual(details.texts, ['云端的苗圃', '雨水注入机']);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
      '云端的苗圃': 'Cloud nursery', '雨水注入机': 'Rain injector'
    }) } }] }));
  });
  const server = createGameServer({ provider }).listen(0, '127.0.0.1');
  context.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const response = await fetch(base + '/api/localize', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room: original })
  });
  assert.equal(response.status, 200);
  const { translations } = await response.json();
  const localized = validateRoom({ ...original, translations });
  const before = findSolution(original, null, { withRestore: true });
  const after = findSolution(localized, null, { withRestore: true });
  assert.deepEqual(before.actions, after.actions);
  assert.deepEqual(replay(original, before.actions), replay(localized, before.actions));
  assert.equal(translate(original.title, 'en', localized), 'Cloud nursery');
  assert.equal(translate(original.objects[0].label, 'en', localized), 'Rain injector');
  assert.equal(translate(original.title, 'zh-CN', localized), original.title);
  assert.equal(calls, 1);

  const persisted = validateRoom(JSON.parse(JSON.stringify(localized)));
  assert.deepEqual(missingEnglish(persisted), []);
  const again = await fetch(base + '/api/localize', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room: persisted })
  });
  assert.equal(again.status, 200);
  assert.equal(calls, 1);
  const incomplete = { ...original, translations: { en: { '云端的苗圃': 'Cloud nursery' } } };
  assert.throws(() => validateRoom(incomplete), /翻译缺少/);
  assert.ok(roomTexts(localized).includes('雨水注入机'));

  const license = await fetch(base + '/LICENSE');
  assert.equal(license.status, 200);
  assert.match(license.headers.get('content-type'), /text\/plain/);
  assert.match(await license.text(), /PolyForm Noncommercial License 1\.0\.0/);
});
