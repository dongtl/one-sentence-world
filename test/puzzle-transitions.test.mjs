// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateRoom} from '../app/game/harness.mjs';
import {findSolution,replay} from '../app/game/engine.mjs';
import {analyzePuzzle} from '../app/game/puzzle-quality.mjs';
test('已记录两条二十关链的八十个水电记忆选择都能生成下一关',async()=>{
  const fixture=JSON.parse(readFileSync(new URL('./fixtures/puzzle-resource-transitions.json',import.meta.url)));
  const cases=fixture.cases.map(({context,remembered})=>{const data=fixture.contexts[context];return {...data,remembered,
    library:Object.fromEntries(Object.entries(data.library).map(([key,index])=>[key,fixture.assets[index]])),recent:data.recent.map(index=>fixture.signatures[index])};});
  const failures=[];
  for(const request of cases)try{const level=await generateRoom(request);assert(level.quality.exhaustive);
    assert(replay(level.room,level.solution,request.remembered).state.won);
  }catch(error){failures.push({index:request.index,field:request.remembered.definition.field,value:request.remembered.value,error:error.message});}
  assert.deepEqual(failures,[]);
});
test('真实模型房间完成计时任务后，再次重启无关时钟不能算选择',()=>{
  const {room,fact}=JSON.parse(readFileSync(new URL('./fixtures/puzzle-timer-choice.json',import.meta.url)));
  const solution=findSolution(room,fact);assert.equal(solution.status,'solved');
  assert.equal(analyzePuzzle(room,fact,solution.actions).decisions,0);
});
