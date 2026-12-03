// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import assert from 'node:assert/strict';
import { findSolution, makeState, replay } from '../app/game/engine.mjs';
import { checkDraft, generateRoom } from '../app/game/harness.mjs';
import { readLocalMemory } from '../app/game/memory.mjs';
import { buildDraft, greenhouse } from '../app/game/rooms.mjs';
import { mergeAssetLibrary } from '../app/game/schema.mjs';
import { captureFact, listMemoryFacts, factSentence } from '../app/game/facts.mjs';
import { buildGenericDraft } from '../app/game/generic-rooms.mjs';
import {puzzleHistoryEntry} from '../app/game/puzzle-quality.mjs';

const seed = 781045;
const greenhousePlain = findSolution(greenhouse);
assert.equal(greenhousePlain.status, 'unsolved');

const firstSolution = findSolution(greenhouse, undefined, { withRestore: true });
assert.equal(firstSolution.status, 'solved');
const restoreAt = firstSolution.actions.findIndex(action => action.type === 'restore');
assert.ok(restoreAt > 0);
const dryBattery = replay(greenhouse, firstSolution.actions.slice(0, restoreAt)).state;
assert.deepEqual(dryBattery.values, { water: 3, power: 0, bloom: 0 });
const saved = readLocalMemory('水都灌到顶了', dryBattery.values);
assert.deepEqual(saved, { field: 'water', value: 3 });
assert.equal(replay(greenhouse, firstSolution.actions).state.won, true);
assert.throws(() => readLocalMemory('电池还有电', dryBattery.values), /还不成立/);

const fullPower = { field: 'power', value: 3 };
const waterBranch = await generateRoom({ index: 1, seed, remembered: saved });
const powerBranch = await generateRoom({ index: 1, seed, remembered: fullPower });
assert.equal(waterBranch.room.technique, 'bridge');
assert.equal(powerBranch.room.technique, 'switchyard');
assert.equal(replay(powerBranch.room, powerBranch.solution, fullPower).state.won, true);
const firstAsset = waterBranch.assetProof[0];
assert.ok(firstAsset.opensCrossing);
const reused = await generateRoom({ index: 2, seed, remembered: saved,
  library: mergeAssetLibrary({}, waterBranch.room.assets), recent: [waterBranch.signature] });
assert.equal(reused.assetProof[0].kind, firstAsset.kind);
assert.equal(reused.assetProof[0].mode, 'reused');
console.log('满水 → ' + waterBranch.room.title + ' → ' + reused.room.title + '（复用' + firstAsset.label + '）');
console.log('满电 → ' + powerBranch.room.title + '（切换 A、B 线路）');

const stamps = new Set();
for (const index of [7, 2, 3]) {
  const carry = index % 2 ? saved : { field: 'power', value: 3 };
  const stage = await generateRoom({ index, seed, remembered: carry });
  assert.equal(replay(stage.room, stage.solution, carry).state.won, true);
  assert.equal(stage.impact.type, 'route');
  assert.ok(stage.impact.baselineMoves > stage.impact.moves);
  stamps.add(stage.room.technique);
  const difference = stage.impact.difference;
  console.log(stage.room.title + ' | ' + stage.impact.moves + ' moves with memory / ' +
    stage.impact.baselineMoves + ' without');
  console.log('  第 ' + difference.step + ' 步 · ' + difference.action + ' | ' +
    difference.kept + ' / ' + difference.removed);
}
assert.equal(stamps.size, 3);

const seenFeedback = [];
const repaired = await generateRoom({ index: 3, seed, remembered: saved }, {
  provider: {
    draft({ attempt, feedback }) {
      seenFeedback.push(feedback);
      return buildDraft({ index: 3, seed, iceDuration: attempt === 0 ? 2 : 6 });
    }
  }
});
assert.match(seenFeedback[1], /找不到通关路径/);
assert.equal(repaired.source, 'model');
assert.deepEqual(repaired.attempts.map(entry => entry.accepted), [false, true]);
assert.equal(replay(repaired.room, repaired.solution, saved).state.won, true);

const noEffect = buildDraft({ index: 1, seed });
noEffect.exit.when = [];
assert.throws(() => checkDraft(noEffect, saved), /同一条解法/);
assert.equal(makeState(greenhouse).values.water, 0);
console.log('PASS | greenhouse restore, branches, recipe reuse, generated rooms, counterfactual, repair feedback loop');

let remembered = captureFact(greenhouse, replay(greenhouse, firstSolution.actions).state, 'greenhouse_bloom');
let factLibrary = {};
for (let index = 1; index <= 2; index++) {
  const room = buildGenericDraft({index, seed, remembered, library: factLibrary});
  const solved = findSolution(room, remembered);
  assert.equal(solved.status, 'solved');
  const won = replay(room, solved.actions, remembered).state;
  assert.equal(won.won, true);
  assert.equal(findSolution(room).status, 'unsolved');
  assert.ok(new Set(solved.actions.filter(action => action.type === 'interact').map(action => action.id)).size >= 2);
  const next = listMemoryFacts(room, won).find(fact => fact.definition.type === 'boolean' &&
    fact.definition.id !== remembered.definition.id);
  assert.ok(next);
  console.log('内核离线验证 · 「' + factSentence(remembered) + '」 → ' + room.title + ' → 「' + factSentence(next) + '」');
  factLibrary = mergeAssetLibrary(factLibrary, room.assets);
  remembered = next;
}
console.log('PASS | two device-fact hops, same-object inheritance, fresh outgoing facts, no-memory failure');

remembered=captureFact(greenhouse,replay(greenhouse,firstSolution.actions).state,'greenhouse_bloom');
let history=[],recent=[];factLibrary={};
for(let index=1;index<=3;index++){
  const level=await generateRoom({protocolVersion:2,qualityVersion:1,index,seed,remembered,library:factLibrary,history,recent});
  const end=replay(level.room,level.solution,remembered).state;assert(end.won);assert(level.quality.exhaustive);
  assert(level.quality.minInteractions>=3&&level.quality.decisions>=1);
  console.log('v0.9 · '+level.room.title+' · '+level.quality.tags.join('+')+' · '+level.quality.minInteractions+' necessary interactions / '+level.quality.decisions+' consequential choice states · '+level.source);
  remembered=captureFact(level.room,end,level.factProof.next.definitionId);
  factLibrary=mergeAssetLibrary(factLibrary,level.room.assets);history=[...history,puzzleHistoryEntry(level.quality,level.brief)];recent=[...recent,level.signature];
}
console.log('PASS | free programs, real gameplay choices, varied mechanics, outgoing facts and honest sources');
