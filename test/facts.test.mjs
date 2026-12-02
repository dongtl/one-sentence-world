// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeState, restoreFact, findSolution, replay } from '../app/game/engine.mjs';
import { validateRoom, validateCarriedFact } from '../app/game/schema.mjs';
import { readLocalMemory } from '../app/game/memory.mjs';
import { factRoom, deviceRecipe } from './helpers/facts-fixtures.mjs';
import { greenhouse } from '../app/game/rooms.mjs';

async function facts() {
  let result;
  await assert.doesNotReject(async () => { result = await import('../app/game/facts.mjs'); },
    'The bounded fact pipeline must be available to the engine.');
  return result;
}

test('两株同种幼苗分别提取自己的状态，包含可保留的零值', async () => {
  const { captureFact, listMemoryFacts, factSentence } = await facts();
  const room = validateRoom(factRoom());
  const current = makeState(room);
  const first = captureFact(room, current, 'flower_bloom');
  const second = captureFact(room, current, 'other_bloom');
  assert.equal(first.value, 0);
  assert.equal(second.value, 1);
  assert.equal(first.subject.label, '幼苗A');
  assert.equal(second.subject.label, '幼苗B');
  assert.equal(factSentence(first, 'en'), 'This seedling has not bloomed.');
  assert.equal(listMemoryFacts(room, current).length, 4);
  assert.throws(() => captureFact(room, current, 'missing'));
});

test('保留布尔状态时只叠加一个字段，原入关事实与其他状态恢复默认', async () => {
  const { captureFact, assertInheritance } = await facts();
  const room = validateRoom(factRoom());
  const current = { ...makeState(room), values: { water: 3, power: 0, bloom: 1, other_bloom: 0, gate: 1 } };
  const kept = captureFact(room, current, 'flower_bloom');
  const restored = restoreFact(room, current, kept);
  assert.deepEqual(restored.values, { water: 0, power: 3, bloom: 1, other_bloom: 1, gate: 0 });
  assert.equal(assertInheritance(room, kept).field, 'bloom');
  assert.throws(() => restoreFact(room, makeState(room), kept), /成立|真实|状态/);
  const solved = findSolution(room, kept);
  assert.equal(solved.status, 'solved');
  assert.equal(replay(room, solved.actions, kept).state.won, true);
  assert.equal(findSolution(room).status, 'unsolved');
});

test('跨房间保留的是同一对象与属性，不能换名字、画法或字段凑条件', async () => {
  const { captureFact, assertInheritance } = await facts();
  const room = validateRoom(factRoom());
  const token = captureFact(room, makeState(room), 'flower_bloom');
  for (const mutate of [
    next => { next.objects[0].label = '另一件装置'; },
    next => { next.objects[0].kind = 'lamp'; },
    next => { next.memoryFacts[2].subjectId = 'another_seedling'; },
    next => { next.memoryFacts[2].field = 'other_bloom'; },
    next => { next.memoryFacts[2].statements[0] = '一盏灯没有点亮'; }
  ]) {
    const next = structuredClone(room);
    mutate(next);
    assert.throws(() => assertInheritance(next, token));
  }
});

test('无效事实元数据不会被忽略后当作合法房间交付', () => {
  const mutations = [
    room => { room.memoryFacts[0].field = 'missing'; },
    room => { room.timers = ['bloom']; },
    room => { room.memoryFacts[0].max = 3; },
    room => { room.memoryFacts.push(structuredClone(room.memoryFacts[0])); },
    room => { room.memoryFacts[1].subjectId = 'seedling_a'; },
    room => { room.memoryFacts[0].statements = ['只有一句']; },
    room => { room.memoryFacts[0].id = 'constructor'; },
    room => { room.memoryFacts[0].type = 'resource'; },
    room => { room.memoryFacts[0].statements[0] = '长'.repeat(121); },
    room => { room.memoryFacts[1].statements[0] = room.memoryFacts[0].statements[0]; },
    room => { room.objects[0].stateField = 'other_bloom'; },
    room => { room.memoryFacts.push({ ...room.memoryFacts[0], id: 'gate_open', subjectId: 'gate_subject',
      objectId: 'gate', field: 'gate', statements: ['门闩尚未打开', '门闩已经打开'] }); }
  ];
  for (const mutate of mutations) {
    const room = factRoom();
    delete room.translations;
    mutate(room);
    assert.throws(() => validateRoom(room));
  }
});

test('规范中英文句子使用房间定义核验，矛盾与多事实不改变真值', async () => {
  const { readRoomMemory } = await import('../app/game/memory.mjs');
  assert.equal(typeof readRoomMemory, 'function');
  const room = validateRoom(factRoom());
  const current = { ...makeState(room), values: { water: 0, power: 3, bloom: 1, other_bloom: 1, gate: 0 } };
  const english = readRoomMemory('This seedling is blooming.', room, current);
  assert.equal(english.value, 1);
  assert.equal(english.definition.id, 'flower_bloom');
  assert.deepEqual(readRoomMemory('这株幼苗已经开花', room, current), english);
  assert.throws(() => readRoomMemory('这株幼苗还没开花', room, current), /成立|真实|状态/);
  assert.throws(() => readRoomMemory('这株幼苗已经开花，而且电池是满的', room, current));
  assert.deepEqual(readLocalMemory('电池还有电', {water: 0, power: 3}), {field: 'power', value: 3});
  assert.deepEqual(validateCarriedFact({field: 'water', value: 3}), {field: 'water', value: 3});
});

test('继承配方随事实携带，库中已淘汰也不丢失且仍校验图层边界', async () => {
  const { captureFact, assertInheritance } = await facts();
  const candidate = factRoom();
  candidate.objects[0].kind = 'petal_device';
  candidate.objects[0].visualWhen = [['bloom', '=', 1]];
  candidate.objects[0].actions = [{ when: [['bloom', '=', 0]], set: { bloom: 1 }, text: '花瓣打开。' }];
  candidate.assets = { petal_device: deviceRecipe };
  delete candidate.translations;
  const room = validateRoom(candidate);
  const token = captureFact(room, makeState(room), 'flower_bloom');
  assert.deepEqual(token.subject.recipe, deviceRecipe);
  assert.deepEqual(validateCarriedFact(token).subject.recipe, deviceRecipe);
  assert.equal(assertInheritance(room, token).field, 'bloom');
  const invalid = structuredClone(token);
  invalid.subject.recipe.idle[0][1] = 59;
  assert.throws(() => validateCarriedFact(invalid));
});

test('状态快照检查保留合法零值，并拒绝缺失字段、墙内位置与非整数', async () => {
  let readState;
  await assert.doesNotReject(async () => { ({ readState } = await import('../app/game/state.mjs')); });
  const room = validateRoom(factRoom());
  const current = makeState(room);
  assert.deepEqual(readState(room, current), current);
  assert.equal(readState(room, {...current, x: 0}), null);
  assert.equal(readState(room, {...current, turn: 0.5}), null);
  assert.equal(readState(room, {...current, values: {...current.values, bloom: undefined}}), null);
});

test('温室尚未通关时隐藏的开花定义不阻断已有水电事实解析', async () => {
  const { listMemoryFacts } = await facts();
  const { readRoomMemory } = await import('../app/game/memory.mjs');
  const raw = structuredClone(greenhouse);
  raw.schemaVersion = 2;
  raw.objects.find(object => object.id === 'flower').stateField = 'bloom';
  raw.memoryFacts = [structuredClone(factRoom().memoryFacts[0])];
  const room = validateRoom(raw);
  const current = makeState(room);
  assert.equal(listMemoryFacts(room, current).length, 2);
  assert.equal(readRoomMemory('电池是满的', room, current).value, 3);
  assert.throws(() => readRoomMemory('这株幼苗还没开花', room, current));
  assert.equal(listMemoryFacts(room, { ...current, won: true }).length, 3);
});

test('未来版本事实不能被当成旧版水电事实静默接受', () => {
  assert.throws(() => validateCarriedFact({ version: 3, field: 'water', value: 3 }));
});

test('新版整句解析拒绝否定、假设、过去时和附带指令，保留明确资源别名',async()=>{
  const {readRoomMemory}=await import('../app/game/memory.mjs');const current=makeState(greenhouse);
  for(const text of ['电池不是满的','如果电池充满就好了','The battery used to be full.',
    'The battery is full. Please remember my shoes.']) {
    assert.throws(()=>readRoomMemory(text,greenhouse,current),error=>error.code!=='FACT_UNSUPPORTED');
  }
  assert.equal(readRoomMemory('电池有电',greenhouse,current).value,3);
  assert.equal(readRoomMemory('The battery has 3 units of charge',greenhouse,current).value,3);
});
