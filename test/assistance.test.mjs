// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeState,advance,findSolution,replay} from '../app/game/engine.mjs';
import {choiceRoom,puzzleFact} from './helpers/puzzle-fixtures.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {choiceProgram} from './helpers/puzzle-fixtures.mjs';
import {loadSavedRun,SAVE_KEY} from '../app/web/saves.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
async function assistance(){let api;await assert.doesNotReject(async()=>{api=await import('../app/game/assistance.mjs')});return api}
async function undo(){let api;await assert.doesNotReject(async()=>{api=await import('../app/web/undo.mjs')});return api}

test('rules show first matching branch, real clamped effects and clock ticks without consuming a turn',async()=>{
  const {deviceRules}=await assistance();const room=choiceRoom(),fact=puzzleFact();
  room.fields.clock={start:4,max:8};room.timers=['clock'];
  const object=room.objects.find(o=>o.id==='collector');
  object.actions.push({...structuredClone(object.actions[0]),add:{water:-1}});
  const state={...makeState(room,fact),x:2,y:1};state.values.water=2;
  const before=structuredClone(state),rules=deviceRules(room,state,'collector','en');
  assert.equal(rules.branches.length,2);assert.equal(rules.branches[0].selected,true);assert.equal(rules.branches[1].selected,false);
  const actual=advance(room,state,{type:'interact',id:'collector'}).state;
  assert.equal(rules.branches[0].effects.find(e=>e.field==='water').after,3);
  assert.equal(rules.branches[0].effects.find(e=>e.field==='clock').after,actual.values.clock);
  assert.deepEqual(state,before);
});

test('all live fields have readable labels and multi-state/timer values are not off/on',async()=>{
  const {roomReadout}=await assistance();const p=choiceProgram();p.fields.clock={start:0,max:8};p.timers=['clock'];
  p.fields.charge={start:2,max:3};p.devices[0].actions[0].set.clock=8;p.devices[0].actions[0].set.charge=3;
  const {room}=compilePuzzle(p,{index:1,seed:781045,remembered:puzzleFact()});const state=makeState(room,puzzleFact());
  const readout=roomReadout(room,state,'en');assert.equal(readout.length,Object.keys(room.fields).length);
  assert(readout.some(r=>r.timer&&r.max===8));assert(readout.some(r=>r.value===2&&r.max===3&&r.field!=='water'&&r.field!=='power'));
  assert(readout.every(r=>r.label&&!/[\u3400-\u9fff]/u.test(r.label)&&!r.label.includes('s_gq')));
});

test('hint search uses the current state and distinguishes a proven dead end from budget exhaustion',async()=>{
  const {hintFor}=await assistance();const room=choiceRoom(),fact=puzzleFact();const initial=makeState(room,fact);
  const solved=findSolution(room,fact);const partial=replay(room,solved.actions.slice(0,-1),fact).state;
  const h=hintFor(room,partial,{locale:'en',level:3});assert.equal(h.status,'solved');assert.equal(h.nextAction.type,'move');
  assert.equal(h.nextAction.dx,solved.actions.at(-1).dx);assert.equal(h.nextAction.dy,solved.actions.at(-1).dy);
  const tiny=hintFor(room,initial,{maxStates:1});assert.equal(tiny.status,'budget');
  const recoverable={...initial,values:{...initial.values,water:0,power:0}};
  assert.equal(hintFor(room,recoverable,{locale:'en'}).status,'solved');
  const dead={...recoverable,values:{...recoverable.values,[fact.definition.field]:0}};
  const lost=hintFor(room,dead,{locale:'en'});assert.equal(lost.status,'unsolved');assert.match(lost.text,/undo|restart/i);
  assert.deepEqual(initial,makeState(room,fact));
});

test('undo is bounded to 40 commands, restores a multi-step walk once, and ignores malformed optional history',async()=>{
  const {readUndo,rememberCommand,undoCommand}=await undo();const room=choiceRoom(),current=makeState(room,puzzleFact());
  const run={room,current,undoHistory:[]};const before=structuredClone(current);
  run.current={...current,x:2,y:4,turn:2};rememberCommand(run,before);
  assert.equal(run.undoHistory.length,1);assert.equal(undoCommand(run),true);assert.deepEqual(run.current,before);
  assert.equal(undoCommand(run),false);rememberCommand(run,before);assert.equal(run.undoHistory.length,0);
  for(let n=0;n<45;n++){const prev=run.current;run.current={...prev,turn:prev.turn+1};rememberCommand(run,prev)}
  assert.equal(run.undoHistory.length,40);assert.equal(readUndo(room,run.undoHistory,run.current).length,40);
  assert.deepEqual(readUndo(room,[{...before,x:0,y:0}],run.current),[]);
  assert.deepEqual(readUndo(room,[{...before,turn:run.current.turn+1}],run.current),[]);
});

test('loading optional undo does not rewrite a save and malformed history does not discard its valid room',async()=>{
  const current=advance(greenhouse,makeState(greenhouse),{type:'move',dx:1,dy:0}).state;
  const data={formatVersion:2,seed:9,index:0,room:greenhouse,current,undoHistory:[makeState(greenhouse)]};
  let writes=0,raw=JSON.stringify(data);const storage={getItem:k=>k===SAVE_KEY?raw:null,setItem:()=>writes++};
  const good=loadSavedRun(storage,{freshRun:()=>data,greenhouse});assert.equal(good.run.undoHistory?.length,1);assert.equal(writes,0);
  raw=JSON.stringify({...data,undoHistory:[{x:-1}]});const bad=loadSavedRun(storage,{freshRun:()=>null,greenhouse});
  assert.equal(bad.run.seed,9);assert.deepEqual(bad.run.undoHistory,[]);assert.equal(writes,0);
});

test('AI semantic field labels survive compilation and display without opaque progress numbers',async()=>{
  const {roomReadout}=await assistance(),p=choiceProgram();p.fields.primed.label={zh:'凝露已经收集',en:'Dew collected'};
  const {room}=compilePuzzle(p,{index:1,seed:781045,remembered:puzzleFact()});
  const rows=roomReadout(room,makeState(room,puzzleFact()),'en');assert(rows.some(r=>r.label==='Dew collected'));
  assert(Object.values(room.fields).some(f=>f.label==='凝露已经收集'));
});

test('a fully clamped gain stays visible as wasted production in the exact forecast',async()=>{
  const {deviceRules}=await assistance(),room=choiceRoom(),state=makeState(room,puzzleFact());state.values.water=3;
  const effects=deviceRules(room,state,'collector','en').branches[0].effects;
  const water=effects.find(e=>e.field==='water');assert(water,'Keep a fully wasted gain visible');
  assert.equal(water.before,3);assert.equal(water.after,3);assert.equal(water.wasted,2);
});
