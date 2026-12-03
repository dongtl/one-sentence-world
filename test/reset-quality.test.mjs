// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {findSolution,makeState,replay} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {checkDraft} from '../app/game/harness.mjs';
import {hintFor} from '../app/game/assistance.mjs';
import {analyzePuzzle,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {choiceRoom,puzzleFact} from './helpers/puzzle-fixtures.mjs';
import {resetRoom} from './helpers/reset-fixtures.mjs';

test('generated puzzles can require a truthful fact reset and expose that proof',()=>{
  const room=resetRoom(),fact=puzzleFact();
  assert.equal(findSolution(room,fact).status,'unsolved');
  const checked=checkDraft(room,fact,[],{protocolVersion:2,plan:{technique:'generated'}});
  assert(checked.solution.some(a=>a.type==='restore'));
  assert(replay(room,checked.solution,fact).state.won);
  const quality=reviewPuzzle(room,fact,checked.solution,{target:{minInteractions:3,minDecisions:1}});
  assert.equal(quality.resetRequired,true);assert(quality.resets>=1);assert(quality.tags.includes('reset'));
});
test('hints search resets in generated rooms and distinguish exhausted budgets',()=>{
  const room=resetRoom(),state=makeState(room,puzzleFact());
  assert.equal(hintFor(room,state,{level:2}).status,'solved');
  assert.equal(hintFor(room,state,{maxStates:1}).status,'budget');
});
test('counterfactual replay rejects an untrue reset without throwing',()=>{
  const room=resetRoom(),state=makeState(room,puzzleFact());
  const full=captureFact(room,{...state,values:{...state.values,water:3}},'resource_water');
  const result=replay(room,[{type:'restore',fact:full}],puzzleFact());
  assert.equal(result.valid,false);assert.equal(result.state.values.water,0);
});
test('a reset hint names the actual boolean fact instead of calling it water',()=>{
  const room=choiceRoom(),fact=puzzleFact(),initial=makeState(room,fact);
  const state={...initial,values:{...initial.values,water:0,power:0}};
  const hint=hintFor(room,state,{locale:'en',level:3});assert.equal(hint.status,'solved');assert.equal(hint.nextAction.type,'restore');
  assert.match(hint.text,/seedling.*bloom/i);
});
test('optional add-based clearing cycles cannot manufacture ordering depth',()=>{
  const room=choiceRoom(),fact=puzzleFact(),before=findSolution(room,fact).actions;
  room.objects.find(o=>o.id==='collector').actions.push({when:[['primed','=',1],['built','=',1]],set:{},add:{primed:-1},text:'清除采集标记'});
  room.objects.find(o=>o.id==='workshop').actions.push({when:[['built','=',1],['primed','=',1]],set:{},add:{built:-1},text:'清除制造标记'});
  assert.deepEqual(findSolution(room,fact).actions,before);
  const quality=analyzePuzzle(room,fact,before);assert(!quality.tags.includes('ordering'));assert(quality.dependencyDepth<=2);
  assert.throws(()=>reviewPuzzle(room,fact,before,{target:{tags:['ordering']}}),/ordering|机制/);
});
