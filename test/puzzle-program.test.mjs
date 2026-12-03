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

test('具名条件对象与旧三元组具有完全相同语义，未知键和运算符仍拒绝',()=>{
  const input=choiceProgram(),expected=compiler.compilePuzzle(input,context());
  const conditions=list=>list.map(([field,op,value])=>({field,op,value}));
  input.exit=conditions(input.exit);for(const device of input.devices)for(const action of device.actions)action.when=conditions(action.when);
  assert.deepEqual(compiler.compilePuzzle(input,context()).room,expected.room);
  input.devices[0].actions[0].when[0].script='bad';assert.throws(()=>compiler.compilePuzzle(input,context()));
});

test('模型使用驼峰别名时只规范内部标识，不改变规则或继承身份',()=>{
  const input=choiceProgram();input.fields.gateOpen=input.fields.ready;delete input.fields.ready;
  for(const device of input.devices){if(device.stateField==='ready')device.stateField='gateOpen';
    for(const action of device.actions){for(const condition of action.when)if(condition[0]==='ready')condition[0]='gateOpen';
      if(Object.hasOwn(action.set,'ready')){action.set.gateOpen=action.set.ready;delete action.set.ready;}}}
  input.exit=[['gateOpen','=',1]];input.outgoing.field='gateOpen';input.outgoing.property='gateOpen';
  const {room}=compiler.compilePuzzle(input,context());assertInheritance(room,context().remembered);
  const result=findSolution(room,context().remembered);assert.equal(result.status,'solved');assert(replay(room,result.actions,context().remembered).state.won);
});

test('无状态变化动作返回具体装置与修复提示，使模型一次能定位失败项',()=>{
  const input=choiceProgram();input.devices[0].actions[0].set={};input.devices[0].actions[0].add={};
  assert.throws(()=>compiler.compilePuzzle(input,context()),/collector.*action 1.*Remove/s);
});

test('协议退回指出确切保留别名与计时格式，不能只给含糊字段错误',()=>{
  const input=choiceProgram();input.fields.memory={start:1,max:1};
  assert.throws(()=>compiler.compilePuzzle(input,context()),/Remove fields.memory/);
  delete input.fields.memory;input.timers=[{field:'clock',start:0,max:12}];
  assert.throws(()=>compiler.compilePuzzle(input,context()),/timers.*names.*fields/s);
});

test('已有配方标识不得被新素材分配器复用',()=>{
  const ctx=context(),source=compiler.compilePuzzle(choiceProgram(),ctx);
  const recipe={role:'control',idle:[['rect',5,5,20,20,'steel']],active:[['rect',5,5,20,20,'lime']]};
  const fact=structuredClone(ctx.remembered);fact.subject.kind='a_2_1';fact.subject.recipe=recipe;
  const plan=compiler.compilePuzzle(choiceProgram(),{...ctx,seed:2,remembered:fact});
  assert.notEqual(Object.keys(plan.briefs)[0],'a_2_1');assertInheritance(plan.room,fact);
});

test('中文同名事实去重不能截断完整英文句尾含义',()=>{
  const input=choiceProgram(),ctx=context();input.outgoing.statements.zh[0]=ctx.remembered.definition.statements[0];
  const ending='The lock stays closed.',text='A'.repeat(240-ending.length)+ending;input.outgoing.statements.en[0]=text;
  const plan=compiler.compilePuzzle(input,ctx),definition=plan.room.memoryFacts.find(d=>d.type==='boolean'&&d.id!==ctx.remembered.definition.id);
  assert.equal(plan.room.translations.en[definition.statements[0]],text);
});

test('超长同名中文事实使用明确数值句，不截出可能丢失否定的半句话',()=>{
  const input=choiceProgram(),ctx=context(),original='装置'.repeat(57)+'尚未解锁';
  delete ctx.remembered.translations.en[ctx.remembered.definition.statements[0]];
  ctx.remembered.definition.statements[0]=original;ctx.remembered.translations.en[original]='The original device remains locked.';
  input.outgoing.statements.zh[0]=original;
  const plan=compiler.compilePuzzle(input,ctx),definition=plan.room.memoryFacts.find(d=>d.type==='boolean'&&d.id!==ctx.remembered.definition.id);
  assert.match(definition.statements[0],/ = 0$/);assert(definition.statements[0].length<=120);
});

test('outgoing action cannot claim to change a fact whose own guard already fixes the same value',()=>{
  const program=choiceProgram();const outgoing=program.devices.find(d=>d.key==='output');
  outgoing.actions=[{when:[['ready','=',1]],set:{ready:1},add:{},text:{zh:'没有变化',en:'Unchanged.'}}];
  program.devices.find(d=>d.key==='workshop').actions[0].set.ready=1;
  assert.throws(()=>compiler.compilePuzzle(program,context()),/actually change.*ready/i);
});
