// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advance, stateActions, replay, findSolution} from '../app/game/engine.mjs';
import {captureFact,factSentence} from '../app/game/facts.mjs';
import {readRoomMemory} from '../app/game/memory.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {puzzleTarget} from '../app/game/puzzle-quality.mjs';
import {synthesizePuzzle} from '../app/game/puzzle-synthesis.mjs';
import {projectVerification,projectGenerationRecord} from '../app/game/diagnostic-data.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {persistSavedRun, loadSavedRun} from '../app/web/saves.mjs';
import {echoRun,gardenRun} from '../app/web/offline-demo.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

function victories() {
  const run=echoRun(), goals=new Map(), seen=new Set(), queue=[run.current];
  for (const state of queue) {
    const {x,y,values,won}=state, key=JSON.stringify([x,y,values,won]);
    if (seen.has(key)) continue;
    seen.add(key);
    if (won) {
      goals.set([values.water,values.power].join(','),{...run,current:state});
      continue;
    }
    for (const action of stateActions(run.room,state)) {
      const out=advance(run.room,state,action);
      if (out.changed) queue.push(out.state);
    }
  }
  return goals;
}
const ends=victories();
test('one-unit English choices display the singular and still accept the old wording',()=>{
  const {room,current}=ends.get('1,1');
  for (const field of ['water','power']) {
    const fact=captureFact(room,current,'resource_'+field);
    const phrase=factSentence(fact,'en',room);
    assert.match(phrase,/1 unit of/);
    assert.equal(readRoomMemory(phrase.replace('unit of','units of'),room,current).definition.field,field);
  }
});
test('public generation notes only retain an allowlisted fact route',()=>{
  const record=route=>projectGenerationRecord({target:{factRoute:route}}).target;
  assert.deepEqual(record('spatial'),{factRoute:'spatial'});
  assert.deepEqual(record('private draft'),{});
});
function request(run,field,mode='auto') {
  return {protocolVersion:2,index:run.index+1,seed:run.seed,qualityVersion:1,generationMode:'offline',
    director:{version:1,mode},remembered:captureFact(run.room,run.current,'resource_'+field)};
}
const offline={generateOffline:body=>generateRoom(body),generateRemote(){assert.fail('unexpected remote generation')}};
function reload(run) {
  const memory=new Map(),storage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)};
  assert(persistSavedRun(storage,run).saved);
  return loadSavedRun(storage,{greenhouse,freshRun(){assert.fail('lost save')}}).run;
}
function verify(route,proof) {
  assert(proof.tags.includes(route),route+' missing from '+proof.tags);
  if (route==='reset') assert.equal(proof.resetRequired,true);
  if (route==='routing') assert(proof.reversibleRoutes>0);
  if (route==='timed') assert(proof.raceWindows>0);
  if (route==='exchange') assert(proof.tradeFinishes?.water&&proof.tradeFinishes?.power);
}

test('all four lighthouse rewards lead to different playable water and charge challenges', async()=>{
  assert.deepEqual([...ends.keys()].sort(),['1,1','1,3','3,0','3,2']);
  for (const [pair,won] of ends) for(const legacy of [true,false]){
    const run=reload(won),rooms=[];
    for (const field of ['water','power']) {
      const req=request(run,field);
      if (legacy) delete req.director;
      const low=req.remembered.value<=1;
      // At this paired exit the apparatus jobs already cover both water
      // tasks. Old requests keep both. New automatic ones offer recipes.
      const route=field==='water'?(legacy?(low?'reset':'spatial'):'exchange'):(low?'routing':'timed');
      const {nextRun,level}=await advanceRun(run,req,offline);
      verify(route,level.quality);
      const saved=reload(nextRun);
      assert.equal(saved.verification.reserve,route==='exchange'?'mix':undefined);
      assert.equal(saved.verification.factRoute,route);
      assert.deepEqual(saved.verification.director,req.director);
      assert.equal(saved.current.values[field],req.remembered.value);
      assert(replay(saved.room,level.solution,saved.startFact).state.won);
      assert(!replay(saved.room,level.solution).state.won);
      rooms.push(level);
    }
    assert.notEqual(rooms[0].room.title,rooms[1].room.title,pair);
    assert.notEqual(rooms[0].quality.pattern,rooms[1].quality.pattern,pair);
  }
});

test('repeat protection, manual overrides, old saves and device facts stay independent',async()=>{
  const run=ends.get('1,3'),req=request(run,'water'),entry=run.puzzleHistory[0];
  const history=Array(2).fill({...entry,profile:'reset+resource',family:'reset'});
  assert(directorTarget({...req,history}).tags.includes('spatial'));
  assert(directorTarget({...req,history:null}).tags.includes('reset'));
  const device={...req,remembered:run.startFact,history};
  assert.deepEqual(directorTarget(device),puzzleTarget(device));
  const {nextRun,level}=await advanceRun(run,request(run,'water','routing'),offline);
  verify('routing',level.quality);
  assert.equal(nextRun.verification.director.mode,'routing');
  assert.equal(nextRun.verification.factRoute,undefined);
  assert.equal(reload(run).verification.factRoute,undefined);
  assert.equal(projectVerification({factRoute:'arbitrary text'}).factRoute,undefined);
});

test('always carrying charge does not funnel the first five continuations into prism rooms',async()=>{
  let run=ends.get('1,1');
  const titles=[];
  for(let i=0;i<5;i++){
    const {nextRun,level}=await advanceRun(run,request(run,'power'),offline);
    assert.notEqual(nextRun.room.title,run.room.title,'repeat at '+nextRun.index);
    titles.push(nextRun.room.title);
    run={...nextRun,current:replay(nextRun.room,level.solution,nextRun.startFact).state};
  }
  assert(new Set(titles).size>=3,titles.join(', '));
});

test('a simulated designer receives the auto challenge and a mismatched result cannot claim it',async()=>{
  const run=ends.get('1,1'), req={...request(run,'power'),generationMode:'ai'};
  let observed;
  const provider={modelName:'simulated',async planPuzzle(context){
    observed=context.target;
    return synthesizePuzzle(context);
  },async draw(){return deviceRecipe}};
  const {level}=await advanceRun(run,req,{...offline,generateRemote:body=>generateRoom(body,{provider})});
  assert.equal(observed.requiresReversibleRouting,true);
  assert.equal(level.source,'model');
  verify('routing',level.quality);
  let recoveries=0,other;
  const restored=await advanceRun(run,req,{
    async generateRemote(body){
      other=await generateRoom({...body,director:{version:1,mode:'exchange'}});
      return {...other,director:req.director,quality:level.quality,factRoute:'routing'};
    },
    async generateOffline(body){recoveries++;return generateRoom(body)}
  });
  assert.equal(other.quality.reversibleRoutes,0);
  assert.equal(recoveries,1);
  verify('routing',restored.level.quality);
});

function fullTankExit(){
  const run=gardenRun(),{room,startFact}=run;
  const solution=findSolution({...room,exit:{...room.exit,when:[...room.exit.when,['water','=',3]]}},startFact);
  const current=replay(room,solution.actions,startFact).state;
  assert(current.won);
  return {...run,current};
}

for (const field of ['water','power']) {
  test('auto rejects a simulated '+(field==='water'?'crossing open on entry':'timed operation with an identical expired fallback'),async()=>{
    const run=field==='water'?fullTankExit():ends.get('1,3'),req=request(run,field);
    const {level:original}=await advanceRun(run,req,offline);
    verify(field==='water'?'spatial':'timed',original.quality);
    const draft=structuredClone(original.design);
    if(field==='water')draft.terrainWhen=[['water','>=',0]];
    else {
      const {actions}=draft.devices.find(d=>d.key==='processor');
      const late=structuredClone(actions[0]);
      late.when=late.when.filter(([id])=>id!=='window');
      assert(late.when.length<actions[0].when.length);
      actions.push(late);
    }
    const provider={modelName:'simulation',async planPuzzle(){return draft},async draw(){return deviceRecipe}};
    const {level}=await advanceRun(run,{...req,generationMode:'ai'},{
      generateRemote:body=>generateRoom(body,{provider,designAttempts:1}),
      generateOffline(){assert.fail('expect server-side repair')}
    });
    assert.equal(level.source,'offline');
    assert.match(level.attempts[0].reason,field==='water'?/水道/:/窗口/);
    verify(field==='water'?'spatial':'timed',level.quality);
  });
}
