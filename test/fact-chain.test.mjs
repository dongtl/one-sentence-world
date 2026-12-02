// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as rooms from '../app/game/rooms.mjs';
import { captureFact, listMemoryFacts, assertInheritance } from '../app/game/facts.mjs';
import { makeState, findSolution, replay, restoreFact } from '../app/game/engine.mjs';
import { validateRoom, mergeAssetLibrary } from '../app/game/schema.mjs';
import { missingEnglish } from '../app/game/i18n.mjs';
import { factRoom, deviceRecipe } from './helpers/facts-fixtures.mjs';

async function generic() {
  let api;
  await assert.doesNotReject(async () => { api = await import('../app/game/generic-rooms.mjs'); });
  return api;
}
function observedFlower(value) {
  const room = validateRoom(factRoom());
  return captureFact(room, { ...makeState(room), values: { ...makeState(room).values, bloom: value } }, 'flower_bloom');
}
function greenhouseWin() {
  const solved = findSolution(rooms.greenhouse, null, { withRestore: true });
  assert.equal(solved.status, 'solved');
  return replay(rooms.greenhouse, solved.actions).state;
}

test('温室出口才开放第三条装置事实，原水电教学仍可完成', () => {
  assert.equal(listMemoryFacts(rooms.greenhouse, makeState(rooms.greenhouse)).length, 2);
  const won = greenhouseWin();
  assert.equal(listMemoryFacts(rooms.greenhouse, won).length, 3);
  assert.equal(captureFact(rooms.greenhouse, won, 'greenhouse_bloom').value, 1);
});

test('新版事实优先使用通用计划，旧版排期只约束旧请求与首个水电教学', () => {
  assert.equal(typeof rooms.generationPlan, 'function');
  const water = captureFact(rooms.greenhouse, greenhouseWin(), 'resource_water');
  const power = captureFact(rooms.greenhouse, greenhouseWin(), 'resource_power');
  assert.equal(rooms.generationPlan({protocolVersion: 2, index: 1, remembered: water}).technique, 'bridge');
  assert.equal(rooms.generationPlan({protocolVersion: 2, index: 1, remembered: power}).technique, 'switchyard');
  for (const index of [1, 4, 8]) {
    assert.equal(rooms.generationPlan({protocolVersion: 2, index, remembered: observedFlower(1)}).generic, true);
  }
  assert.equal(rooms.generationPlan({protocolVersion: 2, index: 4, remembered: water}).technique, 'generated');
  assert.equal(rooms.generationPlan({index: 4, remembered: {field: 'water', value: 3}}).technique, 'bridge');
  assert.throws(() => rooms.generationPlan({protocolVersion: 1, index: 1, remembered: observedFlower(1)}));
});

test('二值真与假都能走通两台装置并产生另一条可继续携带的事实', async () => {
  const { buildGenericDraft } = await generic();
  for (const value of [0, 1]) {
    const token = observedFlower(value);
    const room = buildGenericDraft({index: 1, seed: 781045, remembered: token});
    assertInheritance(room, token);
    const solved = findSolution(room, token);
    assert.equal(solved.status, 'solved');
    const won = replay(room, solved.actions, token).state;
    assert.equal(won.won, true);
    assert.equal(findSolution(room).status, 'unsolved');
    assert.ok(new Set(solved.actions.filter(action => action.type === 'interact').map(action => action.id)).size >= 2);
    const next = listMemoryFacts(room, won).find(candidate => candidate.definition.type === 'boolean' &&
      candidate.definition.id !== token.definition.id);
    assert.ok(next);
    assert.notEqual(makeState(room, token).values[next.definition.field], next.value);
    const after = buildGenericDraft({index: 2, seed: 781045, remembered: next});
    assert.equal(replay(after, findSolution(after, next).actions, next).state.won, true);
    assert.deepEqual(missingEnglish(room), []);
    assert.deepEqual(missingEnglish(after), []);
    const reset = restoreFact(room, won, next);
    assert.equal(reset.values[token.definition.field], room.fields[token.definition.field].start);
  }
});

test('只读继承装置保留原配方，不依赖它仍在最近素材库中', async () => {
  const { buildGenericDraft } = await generic();
  const raw = factRoom();
  raw.objects[0].kind = 'petal_device';
  raw.objects[0].visualWhen = [['bloom', '=', 1]];
  raw.objects[0].actions = [{when: [['bloom', '=', 0]], set: {bloom: 1}, text: '花瓣打开。'}];
  raw.assets = {petal_device: deviceRecipe};
  raw.translations.en['花瓣打开。'] = 'The petals open.';
  const source = validateRoom(raw);
  const token = captureFact(source, makeState(source), 'flower_bloom');
  const room = buildGenericDraft({index: 3, seed: 19, remembered: token, library: {}});
  assert.deepEqual(room.assets.petal_device, deviceRecipe);
  const anchor = room.objects.find(object => object.id === token.definition.objectId);
  assert.deepEqual(anchor.actions, []);
  assert.equal(anchor.stateField, 'bloom');
  assert.equal(replay(room, findSolution(room, token).actions, token).state.won, true);
});

test('连续二十次替换事实不会累积旧状态，候选布局不会困在最近六个中', async () => {
  const { buildGenericDraft } = await generic();
  let remembered = observedFlower(1);
  let library = {};
  const recent = [];
  for (let index = 1; index <= 20; index++) {
    let room;
    let signature;
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidate = buildGenericDraft({index, seed: 24681357, remembered, library, attempt});
      signature = JSON.stringify([candidate.grid, candidate.start, candidate.exit.at, candidate.objects.map(object => object.at)]);
      if (!recent.includes(signature)) { room = candidate; break; }
    }
    assert.ok(room, 'A usable candidate must remain within the eight-attempt budget.');
    assertInheritance(room, remembered);
    const solved = findSolution(room, remembered);
    assert.equal(solved.status, 'solved');
    const won = replay(room, solved.actions, remembered).state;
    assert.ok(Object.keys(room.fields).length <= 9);
    const next = listMemoryFacts(room, won).find(token => token.definition.type === 'boolean' &&
      token.definition.id !== remembered.definition.id);
    assert.ok(next);
    remembered = next;
    library = mergeAssetLibrary(library, room.assets);
    recent.push(signature);
    if (recent.length > 6) recent.shift();
  }
});
