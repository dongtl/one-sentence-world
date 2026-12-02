// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, findSolution, makeState, replay, restoreFact } from '../app/game/engine.mjs';
import { greenhouse } from '../app/game/rooms.mjs';
import { EXIT_MARKER, inspectMarker, missionFor, previewChanges, readResetRecord, resetConsequence } from '../app/web/presentation.mjs';
import { translate } from '../app/game/i18n.mjs';
import * as presentation from '../app/web/presentation.mjs';
import {captureFact, listMemoryFacts} from '../app/game/facts.mjs';
import {factRoom} from './helpers/facts-fixtures.mjs';
import {generateRoom} from '../app/game/harness.mjs';

test('温室目标根据房间状态和玩家位置，依次引导到通关', () => {
  const initial = makeState(greenhouse);
  assert.deepEqual(missionFor(greenhouse, initial).action, {
    type: 'walk', at: [2, 2], adjacent: true, label: '走到灌水泵旁'
  });
  assert.equal(inspectMarker(greenhouse, initial, 'lamp').status, '需要满水');
  assert.equal(inspectMarker(greenhouse, initial, EXIT_MARKER).action, null);
  let state = initial;
  const progress = new Set();
  const solution = findSolution(greenhouse, undefined, { withRestore: true });
  for (const action of solution.actions) {
    const mission = missionFor(greenhouse, state);
    progress.add(mission.step);
    if (action.type === 'interact') {
      assert.equal(mission.action.type, 'operate');
      assert.equal(mission.action.id, action.id);
      assert.equal(inspectMarker(greenhouse, state, action.id).action.type, 'operate');
    }
    if (action.type === 'restore') {
      assert.equal(mission.action.type, 'remember-water');
      assert.deepEqual(previewChanges(greenhouse, state, action.fact).map(row => [
        row.field, row.before, row.after, row.retained
      ]), [['water', 3, 3, true], ['power', 0, 3, false]]);
      state = restoreFact(greenhouse, state, action.fact);
    } else {
      state = advance(greenhouse, state, action).state;
    }
  }
  assert.ok(state.won);
  assert.deepEqual([...progress], [0, 1, 2, 3]);
  assert.equal(missionFor(greenhouse, state).step, 4);
  assert.equal(missionFor(greenhouse, state).action.type, 'focus-memory');
});

test('误把空电池保存下来时，目标会引导玩家恢复而非继续空转', () => {
  const state = makeState(greenhouse, { field: 'power', value: 0 });
  assert.equal(missionFor(greenhouse, state).title, '先恢复电池');
  assert.equal(missionFor(greenhouse, state).target, 'battery');
  const fact = { field: 'water', value: 0 };
  const restored = restoreFact(greenhouse, state, fact);
  assert.equal(restored.values.power, 3);
  assert.equal(missionFor(greenhouse, restored).target, 'pump');
});

test('同一个灌水结局的两种预览与实际重置结果相符，并保留合法的空电量选择', () => {
  const state = { ...makeState(greenhouse), values: { water: 3, power: 0, bloom: 0 } };
  const snapshot = structuredClone(state);
  for (const field of ['water', 'power']) {
    const fact = { field, value: state.values[field] };
    const expected = restoreFact(greenhouse, state, fact);
    const changes = previewChanges(greenhouse, state, fact);
    assert.deepEqual(changes.map(({ field, after }) => [field, after]), [
      ['water', expected.values.water], ['power', expected.values.power]
    ]);
    const description = resetConsequence(greenhouse, state, fact);
    assert.doesNotMatch(translate(description, 'en'), /[\u3400-\u9fff]/u);
  }
  assert.deepEqual(state, snapshot);
  assert.throws(() => resetConsequence(greenhouse, makeState(greenhouse), { field: 'water', value: 3 }), /还没有成立/);
  assert.equal(missionFor(greenhouse, restoreFact(greenhouse, state, { field: 'water', value: 3 })).target, 'lamp');
  assert.equal(missionFor(greenhouse, restoreFact(greenhouse, state, { field: 'power', value: 0 })).title, '先恢复电池');
});

test('重置教学记录可随存档恢复，旧存档和无效记录不会伪造历史结果', () => {
  const record = { roomId: greenhouse.id, fact: { field: 'water', value: 3 }, before: { water: 3, power: 0 } };
  assert.deepEqual(readResetRecord(greenhouse, JSON.parse(JSON.stringify(record))), record);
  for (const invalid of [undefined, null, { ...record, roomId: 'other_room' },
    { ...record, before: { water: 0, power: 0 } }, { ...record, before: { water: 3, power: 4 } },
    { ...record, before: { water: 3, power: 0.5 } }, { ...record, fact: { field: 'bloom', value: 1 } }]) {
    assert.equal(readResetRecord(greenhouse, invalid), null);
  }
  assert.equal(readResetRecord({ ...greenhouse, technique: 'circuit' }, record), null);
  const before = { ...makeState(greenhouse), values: { ...makeState(greenhouse).values, ...record.before } };
  assert.deepEqual(previewChanges(greenhouse, before, record.fact).map(({ before, after, retained }) =>
    [before, after, retained]), [[3, 3, true], [0, 3, false]]);
});

test('通关温室才提供第三句事实，真假装置状态预览均与真实重置一致', () => {
  const before=makeState(greenhouse);
  assert.equal(listMemoryFacts(greenhouse,before).length,2);
  const won=replay(greenhouse,findSolution(greenhouse,null,{withRestore:true}).actions).state;
  assert.equal(listMemoryFacts(greenhouse,won).length,3);
  assert.equal(typeof presentation.previewFactChange,'function');
  const room=factRoom();
  for(const value of [0,1]) {
    const state={...makeState(room),values:{...makeState(room).values,bloom:value,water:3,power:0}};
    const fact=captureFact(room,state,'flower_bloom');
    const snapshot=structuredClone(state);
    const result=presentation.previewFactChange(room,state,fact);
    assert.deepEqual(result.before,state); assert.deepEqual(result.after,restoreFact(room,state,fact));
    assert.deepEqual(result.kept,{field:'bloom',value});
    assert.deepEqual(result.restored.sort(),['gate','other_bloom','power','water']);
    assert.deepEqual(state,snapshot);
  }
});

test('影响说明来自实际验关证明，分别显示所用事实和下一条事实，不包含完整解法',async()=>{
  assert.equal(typeof presentation.factImpactText,'function');
  const won=replay(greenhouse,findSolution(greenhouse,null,{withRestore:true}).actions).state;
  const fact=captureFact(greenhouse,won,'greenhouse_bloom');
  const level=await generateRoom({protocolVersion:2,index:1,seed:781045,remembered:fact});
  for(const language of ['zh-CN','en']) {
    const text=presentation.factImpactText(level.room,level.factProof,language);
    assert.ok(text.includes(String(level.factProof.difference.step)));
    assert.ok(text.includes(String(level.factProof.next.step)));
    assert.ok(text.includes(translate(level.room.memoryFacts.find(d=>d.id===level.factProof.next.definitionId).statements[1],language,level.room)));
    if(language==='en')assert.doesNotMatch(text,/[\u3400-\u9fff]/u);
    assert.ok(text.length<900);
  }
});

test('装置重置记录包含实际发生前的状态，可验证后随存档恢复',()=>{
  const room=factRoom();
  const state={...makeState(room),values:{...makeState(room).values,bloom:1,water:3,power:0}};
  const fact=captureFact(room,state,'flower_bloom');
  const record={roomId:room.id,fact,before:state.values};
  assert.deepEqual(readResetRecord(room,structuredClone(record)),record);
  assert.equal(readResetRecord(room,{...record,before:{...record.before,bloom:0}}),null);
});

test('保留 v2 空电量的预览明确引导先恢复电池',()=>{
  const state={...makeState(greenhouse),values:{water:3,power:0,bloom:0}};
  const fact=captureFact(greenhouse,state,'resource_power');
  assert.match(resetConsequence(greenhouse,state,fact),/恢复电池/u);
});
