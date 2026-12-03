// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync} from 'node:fs';
import {findSolution,makeState} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {validateRoom} from '../app/game/schema.mjs';
import {buildGenericDraft} from '../app/game/generic-rooms.mjs';
import {waitingRoom} from './helpers/facts-fixtures.mjs';
import {choiceRoom,puzzleFact} from './helpers/puzzle-fixtures.mjs';
const url=new URL('../app/game/puzzle-quality.mjs',import.meta.url);
const quality=existsSync(url)?await import(url):{};

test('旧检测器门闩及增加一格电代价仍不能通过新玩法验收',()=>{
  assert.equal(typeof quality.reviewPuzzle,'function');
  const fact=puzzleFact();
  for(const powerCost of [false,true]){
    const room=buildGenericDraft({index:1,seed:781045,remembered:fact});
    if(powerCost){const device=room.objects.find(o=>o.actions.length&&room.assets[o.kind]);device.actions[0].when.push(['power','>=',1]);device.actions[0].add={power:-1};}
    assert.throws(()=>quality.reviewPuzzle(room,fact,findSolution(room,fact).actions),/交互|选择|challenge/i);
  }
});

test('真实资源转换和换向选择有可核对的可达状态与后果',()=>{
  assert.equal(typeof quality.analyzePuzzle,'function');
  const room=choiceRoom(),fact=puzzleFact(),solution=findSolution(room,fact);
  assert.equal(solution.status,'solved');
  const proof=quality.reviewPuzzle(room,fact,solution.actions);
  assert.equal(proof.exhaustive,true);
  assert(proof.interactions>=3);assert(proof.decisions>=1);assert(proof.states>10);
  assert(proof.tags.includes('resource'));assert(proof.tags.includes('exchange'));assert(proof.tags.includes('routing'));
  assert(!proof.tags.includes('ordering'),'A reversible route toggle alone is not a long progress dependency chain');
  assert(proof.choiceWitness&&Object.keys(proof.choiceWitness.values).length>0);
  assert(proof.choiceWitness.options.length>=2);
  assert(proof.choiceWitness.options.every(option=>typeof option.canWin==='boolean'&&option.objectId));
});

test('重新命名中间字段、装置、重排条件和变换位置不能伪造机制新颖性',()=>{
  assert.equal(typeof quality.analyzePuzzle,'function');
  const original=choiceRoom(),fact=puzzleFact();
  const changed=structuredClone(original);
  const rename=new Map(['primed','built','mode','ready'].map((id,i)=>[id,'renamed_'+i]));
  const field=id=>rename.get(id)??id;
  changed.fields=Object.fromEntries(Object.entries(changed.fields).reverse().map(([id,value])=>[field(id),value]));
  changed.exit.when=changed.exit.when.map(([id,op,value])=>[field(id),op,value]);
  for(const definition of changed.memoryFacts)definition.field=field(definition.field);
  for(const object of changed.objects){
    if(object.id!==fact.definition.objectId){const old=object.id;object.id='new_'+old;for(const def of changed.memoryFacts)if(def.objectId===old)def.objectId=object.id;}
    if(object.stateField)object.stateField=field(object.stateField);
    for(const action of object.actions){action.when=action.when.reverse().map(([id,op,value])=>[field(id),op,value]);
      action.set=Object.fromEntries(Object.entries(action.set).reverse().map(([id,value])=>[field(id),value]));
      action.add=Object.fromEntries(Object.entries(action.add).reverse().map(([id,value])=>[field(id),value]));}
  }
  changed.objects.reverse();
  const moved=changed.objects.find(o=>o.id==='new_converter');moved.at=[2,3];
  const normalized=validateRoom(changed);
  const a=quality.analyzePuzzle(original,fact,findSolution(original,fact).actions);
  const b=quality.analyzePuzzle(normalized,fact,findSolution(normalized,fact).actions);
  assert.equal(a.mechanics,b.mechanics);
  const history=[quality.puzzleHistoryEntry(a,{title:{en:'Fixture'}})];
  assert.throws(()=>quality.reviewPuzzle(normalized,fact,findSolution(normalized,fact).actions,{history}),/重复|repeat/i);
});

test('不可达或无关装饰规则不改变已使用的机制指纹',()=>{
  assert.equal(typeof quality.analyzePuzzle,'function');
  const room=choiceRoom(),fact=puzzleFact();
  const decorated=structuredClone(room);decorated.fields.decor={start:0,max:1};
  decorated.water=[['power','>=',2]]; // No water terrain exists, so this cannot create a new challenge.
  decorated.objects.push({id:'impossible',kind:'console',label:'装饰台',hint:'不可达操作',at:[7,5],actions:[
    {when:[['water','>=',3],['power','>=',3]],set:{decor:1},add:{},text:'装饰改变'}]});
  const extra=validateRoom(decorated);
  const a=quality.analyzePuzzle(room,fact,findSolution(room,fact).actions);
  const b=quality.analyzePuzzle(extra,fact,findSolution(extra,fact).actions);
  assert.equal(a.mechanics,b.mechanics);
});

test('图搜索预算耗尽不能当成难度或无解证据通过验收',()=>{
  assert.equal(typeof quality.analyzePuzzle,'function');
  const room=choiceRoom(),fact=puzzleFact(),solution=findSolution(room,fact).actions;
  assert.equal(quality.analyzePuzzle(room,fact,solution,{maxStates:2}).exhaustive,false);
  assert.throws(()=>quality.reviewPuzzle(room,fact,solution,{maxStates:2}),/预算|budget/i);
});

test('实际用到的计时条件有独立机制标签',()=>{
  assert.equal(typeof quality.analyzePuzzle,'function');
  const raw=waitingRoom(),room=validateRoom(raw),fact=captureFact(room,{...makeState(room),values:{...makeState(room).values,water:3}},'resource_water');
  const solution=findSolution(room,fact);assert.equal(solution.status,'solved');
  assert(quality.analyzePuzzle(room,fact,solution.actions).tags.includes('timed'));
});

test('历史有界且保留零值，导演目标从实测历史选择欠缺的机制',()=>{
  assert.equal(typeof quality.readPuzzleHistory,'function');
  const proof=quality.analyzePuzzle(choiceRoom(),puzzleFact(),findSolution(choiceRoom(),puzzleFact()).actions);
  const entry=quality.puzzleHistoryEntry(proof,{title:{en:'Resource fixture'}});
  assert(quality.readPuzzleHistory(Array.from({length:25},()=>entry)).length<=20);
  assert.deepEqual(quality.readPuzzleHistory([{mechanics:'bad'},null,'bad']),[]);
  assert.deepEqual(quality.readPuzzleHistory(undefined),[]);
  const target=quality.puzzleTarget({index:8,seed:781045,history:[entry]});
  assert(target.tier>=1&&target.tier<=4);assert(target.minInteractions>=3);
  assert(target.tags.length>=1);assert(target.tags.some(tag=>!proof.tags.includes(tag)));
});

test('不同线路约束独立任务不会被误判为三级进度链',()=>{
  const room=choiceRoom(),fact=puzzleFact();
  room.objects.find(object=>object.id==='collector').actions[0].when.push(['mode','=',0]);
  room.objects.find(object=>object.id==='workshop').actions[0].when.push(['mode','=',1]);
  const solution=findSolution(room,fact);assert.equal(solution.status,'solved');
  const proof=quality.analyzePuzzle(room,fact,solution.actions);
  assert(proof.tags.includes('routing'));
  assert(!proof.tags.includes('ordering'));
});

test('资源消耗与兑换按实际前后状态识别，不能只认 add 写法',()=>{
  const room=choiceRoom(),fact=puzzleFact();
  const changes={collector:{water:3,power:1},workshop:{water:1,power:0},output:{power:0}};
  for(const object of room.objects)if(changes[object.id]){object.actions[0].set={...object.actions[0].set,...changes[object.id]};object.actions[0].add={};}
  const converter=room.objects.find(o=>o.id==='converter');
  converter.actions[0].set={water:0,power:1};converter.actions[0].add={};
  converter.actions[1].set={water:1,power:0};converter.actions[1].add={};
  const solution=findSolution(room,fact);assert.equal(solution.status,'solved');
  const proof=quality.analyzePuzzle(room,fact,solution.actions);
  assert(proof.tags.includes('resource'));assert(proof.tags.includes('exchange'));
});

test('真实三级依赖链使用 add 更新进度时仍识别顺序机制',()=>{
  const room=choiceRoom(),fact=puzzleFact();room.objects.find(o=>o.id==='workshop').actions[0].when.push(['primed','=',1]);
  for(const object of room.objects)for(const operation of object.actions)for(const [field,value] of Object.entries(operation.set))
    if(['primed','built','ready'].includes(field)){delete operation.set[field];operation.add[field]=value;}
  const solution=findSolution(room,fact);assert.equal(solution.status,'solved');
  assert(quality.analyzePuzzle(room,fact,solution.actions).tags.includes('ordering'));
});

test('恒真时钟条件不算计时机制，出口的真实到期限制应识别',()=>{
  const fact=puzzleFact(),room=choiceRoom();room.fields.clock={start:0,max:8};room.timers=['clock'];
  room.objects.find(o=>o.id==='output').actions[0].when.push(['clock','>=',0]);
  let solution=findSolution(room,fact);assert.equal(solution.status,'solved');
  assert(!quality.analyzePuzzle(room,fact,solution.actions).tags.includes('timed'));
  room.objects.find(o=>o.id==='output').actions[0].set.clock=8;room.exit.when.push(['clock','>=',1]);
  solution=findSolution(room,fact);assert.equal(solution.status,'solved');
  assert(quality.analyzePuzzle(room,fact,solution.actions).tags.includes('timed'));
});

test('恒真条件和互斥分支的重排不能同时绕过机制与策略去重',()=>{
  const fact=puzzleFact(),room=choiceRoom(),proof=quality.analyzePuzzle(room,fact,findSolution(room,fact).actions);
  const changed=structuredClone(room);changed.objects.find(o=>o.id==='output').actions[0].when.push(['water','>=',0]);
  changed.objects.find(o=>o.id==='selector').actions.reverse();
  const other=quality.analyzePuzzle(changed,fact,findSolution(changed,fact).actions);
  assert.equal(other.mechanics,proof.mechanics);assert.equal(other.strategy,proof.strategy);
  assert.throws(()=>quality.reviewPuzzle(changed,fact,findSolution(changed,fact).actions,{history:[quality.puzzleHistoryEntry(proof)]}),/重复/);
});
