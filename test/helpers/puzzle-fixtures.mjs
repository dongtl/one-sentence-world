// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {greenhouse} from '../../app/game/rooms.mjs';
import {findSolution,replay} from '../../app/game/engine.mjs';
import {captureFact} from '../../app/game/facts.mjs';
import {validateRoom} from '../../app/game/schema.mjs';

export function puzzleFact() {
  const won=replay(greenhouse,findSolution(greenhouse,null,{withRestore:true}).actions).state;
  return captureFact(greenhouse,won,'greenhouse_bloom');
}
export function choiceRoom() {
  const fact=puzzleFact(),incoming=fact.definition;
  const action=(when,set,add={})=>({when,set,add,text:'状态已更新'});
  return validateRoom({schemaVersion:2,id:'quality_fixture',technique:'generated',title:'资源分配试验',intro:'分配有限水电，完成两项工作后启动出口。',
    grid:['#########','#.......#','#.......#','#.......#','#.......#','#.......#','#########'],start:[1,5],
    exit:{at:[7,1],when:[['ready','=',1]],hint:'完成工作并保留一格电量。'},
    fields:{water:{start:1,max:3},power:{start:2,max:3},[incoming.field]:{start:0,max:1},
      primed:{start:0,max:1},built:{start:0,max:1},mode:{start:0,max:1},ready:{start:0,max:1}},
    objects:[
      {id:incoming.objectId,kind:fact.subject.kind,label:fact.subject.label,hint:'保留的原对象',at:[1,1],stateField:incoming.field,actions:[]},
      {id:'collector',kind:'pump',label:'集露器',hint:'开花且有一格电时产两格水；水箱最多三格。',at:[3,1],stateField:'primed',
        actions:[action([[incoming.field,'=',1],['primed','=',0],['power','>=',1]],{primed:1},{water:2,power:-1})]},
      {id:'workshop',kind:'console',label:'制造台',hint:'用两格水和一格电完成工作。',at:[6,1],stateField:'built',
        actions:[action([['built','=',0],['water','>=',2],['power','>=',1]],{built:1},{water:-2,power:-1})]},
      {id:'converter',kind:'valve',label:'转换器',hint:'模式零以水换电，模式一以电换水。',at:[3,4],actions:[
        action([['mode','=',0],['water','>=',1],['power','<=',2]],{},{water:-1,power:1}),
        action([['mode','=',1],['power','>=',1],['water','<=',2]],{},{water:1,power:-1})]},
      {id:'selector',kind:'switch',label:'换向开关',hint:'切换转换方向。',at:[5,4],stateField:'mode',actions:[
        action([['mode','=',0]],{mode:1}),action([['mode','=',1]],{mode:0})]},
      {id:'output',kind:'lock',label:'出口锁',hint:'完成集露和制造，再用一格电解锁。',at:[6,3],stateField:'ready',
        actions:[action([['primed','=',1],['built','=',1],['power','>=',1],['ready','=',0]],{ready:1},{power:-1})]}
    ],memoryFacts:[incoming,{id:'output_ready',subjectId:'new_output',property:'unlocked',field:'ready',objectId:'output',type:'boolean',max:1,
      label:'出口锁状态',statements:['出口锁尚未解锁','出口锁已经解锁']}]});
}

export function choiceProgram() {
  const room=choiceRoom(),fact=puzzleFact();
  const field=id=>id===fact.definition.field?'memory':id;
  return {programVersion:1,title:{zh:'资源分配试验',en:'Resource workshop'},
    intro:{zh:'分配水电，完成集露、制造与出口供能。',en:'Balance water and power to collect, manufacture, and power the exit.'},
    challenge:{zh:'转换器会改变水电分配，先想清楚容量和顺序，避免溢出损失；保留的开花状态用于集露。',
      en:'Choose conversion direction and operation order without wasting the limited capacity. The carried bloom enables collection.'},
    resources:{water:1,power:2},fields:{primed:{start:0,max:1},built:{start:0,max:1},mode:{start:0,max:1},ready:{start:0,max:1}},
    layout:'open',devices:room.objects.filter(object=>object.actions.length).map(object=>({key:object.id,kind:object.kind,
      label:{zh:object.label,en:({collector:'Collector',workshop:'Workshop',converter:'Converter',selector:'Selector',output:'Exit lock'})[object.id]},
      hint:{zh:object.hint,en:'Inspect the exact resource requirements and effects before operating.'},stateField:object.stateField,
      actions:object.actions.map(operation=>({when:operation.when.map(([id,op,value])=>[field(id),op,value]),
        set:Object.fromEntries(Object.entries(operation.set).map(([id,value])=>[field(id),value])),
        add:Object.fromEntries(Object.entries(operation.add).map(([id,value])=>[field(id),value])),text:{zh:operation.text,en:'The state has changed.'}}))})),
    exit:[['ready','=',1]],outgoing:{device:'output',field:'ready',property:'unlocked',label:{zh:'出口锁状态',en:'Exit lock state'},
      statements:{zh:['出口锁尚未解锁','出口锁已经解锁'],en:['The exit lock is locked.','The exit lock is unlocked.']}}};
}
