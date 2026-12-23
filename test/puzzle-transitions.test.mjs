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
  const failures=[],pairs=new Map();
  for(const [i,request] of cases.entries())try{const level=await generateRoom(request);assert(level.quality.exhaustive);
    assert(replay(level.room,level.solution,request.remembered).state.won);
    assert(!replay(level.room,level.solution).state.won);
    const id=fixture.cases[i].context,pair=pairs.get(id)??{};
    pair[request.remembered.definition.field]=[level.room.title,level.quality.pattern];
    pairs.set(id,pair);
  }catch(error){failures.push({index:request.index,field:request.remembered.definition.field,value:request.remembered.value,error:error.message});}
  assert.deepEqual(failures,[]);
  for(const [id,{water,power}] of pairs){
    assert.notEqual(water[0],power[0],'Same title for water and charge at '+id);
    assert.notEqual(water[1],power[1],'Same device order for water and charge at '+id);
  }
});
test('真实模型房间完成计时任务后，再次重启无关时钟不能算选择',()=>{
  const {room,fact}=JSON.parse(readFileSync(new URL('./fixtures/puzzle-timer-choice.json',import.meta.url)));
  const solution=findSolution(room,fact);assert.equal(solution.status,'solved');
  const quality=analyzePuzzle(room,fact,solution.actions);
  const clock=room.objects.find(object=>object.actions.some(action=>room.timers.some(id=>Object.hasOwn(action.set,id))));
  const firstStage=Object.keys(room.objects.find(object=>object.label==='控制台').actions[0].set)[0];
  assert.equal(typeof firstStage,'string');assert(quality.choiceSamples.every(choice=>Object.hasOwn(choice.values,firstStage)));
  assert.equal(quality.choiceSamples.length,quality.decisions,'This fixture must inspect every measured choice');
  assert(!quality.choiceSamples.some(choice=>choice.values[firstStage]===1&&choice.options.some(option=>option.objectId===clock.id)),
    'After the timed stage, restarting its irrelevant clock is not a useful choice');
});
