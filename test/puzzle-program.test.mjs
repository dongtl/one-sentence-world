// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {findSolution,replay,makeState} from '../app/game/engine.mjs';
import {assertInheritance,captureFact} from '../app/game/facts.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {puzzleFact,choiceProgram} from './helpers/puzzle-fixtures.mjs';
const url=new URL('../app/game/puzzle-program.mjs',import.meta.url);
const compiler=existsSync(url)?await import(url):{};
const context=()=>({index:1,seed:781045,remembered:puzzleFact(),library:{}});

test('开放规则程序可编译为真实可解房间并保留原对象和双语文案',()=>{
  assert.equal(typeof compiler.compilePuzzle,'function');
  const input=choiceProgram(),original=structuredClone(input),ctx=context();
  const plan=compiler.compilePuzzle(input,ctx);
  assert.deepEqual(input,original);assertInheritance(plan.room,ctx.remembered);
  assert.deepEqual(missingEnglish(plan.room),[]);
  const solution=findSolution(plan.room,ctx.remembered);assert.equal(solution.status,'solved');
  assert(replay(plan.room,solution.actions,ctx.remembered).state.won);
  assert(!replay(plan.room,solution.actions).state.won);
  assert(plan.room.objects.filter(object=>object.actions.length).length>=4);
  assert(Object.keys(plan.briefs).length>=1);
  assert(plan.brief.challenge.en.includes('conversion'));
  const next=plan.room.memoryFacts.find(definition=>definition.type==='boolean'&&definition.id!==ctx.remembered.definition.id);
  const won=replay(plan.room,solution.actions,ctx.remembered).state;
  assert.notEqual(won.values[next.field],plan.room.fields[next.field].start);
});

test('字段和对象名字与继承元数据碰撞时分配独立标识，不覆盖记忆',()=>{
  assert.equal(typeof compiler.compilePuzzle,'function');
  const ctx=context(),input=choiceProgram();
  input.fields[ctx.remembered.definition.field]={start:0,max:1};
  const result=compiler.compilePuzzle(input,{...ctx,index:1000000});
  assertInheritance(result.room,ctx.remembered);
  const subject=result.room.objects.find(object=>object.id===ctx.remembered.definition.objectId);
  assert.equal(subject.label,ctx.remembered.subject.label);
  assert.equal(subject.stateField,ctx.remembered.definition.field);
  assert.equal(new Set(result.room.objects.map(object=>object.id)).size,result.room.objects.length);
});

test('程序不能注入代码、原型键、未知字段、超量装置或越界素材',()=>{
  assert.equal(typeof compiler.compilePuzzle,'function');
  for(const mutate of [p=>p.script='process.exit()',p=>p.devices[0].actions[0].set={missing:1},
    p=>p.devices.push(...p.devices),p=>p.devices[0].at=[999,0],p=>p.fields.water={start:0,max:3},
    p=>p.outgoing.field='memory',p=>p.challenge.en='x'.repeat(2000)]){
    const input=choiceProgram();mutate(input);assert.throws(()=>compiler.compilePuzzle(input,context()));
  }
  const bad=JSON.parse('{"programVersion":1,"fields":{"__proto__":{"start":0,"max":1}}}');
  assert.throws(()=>compiler.compilePuzzle(bad,context()));
});

test('资源零值和二值假事实都被原样映射，不替换成模型猜测值',()=>{
  assert.equal(typeof compiler.compilePuzzle,'function');
  const ctx=context();
  const plan=compiler.compilePuzzle(choiceProgram(),ctx);
  for(const value of [0,1]){
    const fact={...ctx.remembered,value};
    const compiled=compiler.compilePuzzle(choiceProgram(),{...ctx,remembered:fact});
    assertInheritance(compiled.room,fact);assert.equal(makeState(compiled.room,fact).values[fact.definition.field],value);
    assert.notEqual(compiled.room.fields[fact.definition.field].start,value);
  }
  for(const field of ['water','power'])for(const value of [0,1,2,3]){
    const state={...makeState(plan.room,ctx.remembered),values:{...makeState(plan.room,ctx.remembered).values,[field]:value}};
    const fact=captureFact(plan.room,state,'resource_'+field);
    const compiled=compiler.compilePuzzle(choiceProgram(),{...ctx,remembered:fact});
    assertInheritance(compiled.room,fact);assert.equal(makeState(compiled.room,fact).values[field],value);
    assert.notEqual(compiled.room.fields[field].start,value);
  }
});
