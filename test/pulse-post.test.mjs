// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {advance,findPlayableSolution,makeState,replay} from '../app/game/engine.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';

const sample=seedlingRun();
const battery=captureFact(sample.room,sample.current,'resource_power');
const request=seed=>({index:1,seed,remembered:battery,history:[],director:{version:1,mode:'auto'},
  generationMode:'offline',protocolVersion:2,qualityVersion:1});
const offline={generateOffline:b=>generateRoom(b)};
function wait(room,state,count){
  for(let i=0;i<count;i++){
    const step=advance(room,state,{type:'wait'});
    assert(step.changed);
    state=step.state;
  }
  return state;
}

test('reserve dispatch for the first explicit automatic full greenhouse battery',()=>{
  const req=request(29011);
  assert.equal(directorTarget(req).usesPulse,true);
  assert.equal(directorTarget(req).factRoute,'timed');
  for(const change of [{index:2},{director:undefined},
    ...['timed','spatial','routing','exchange','reset'].map(mode=>({director:{version:1,mode}})),
    {remembered:{...battery,value:2}},{remembered:{...battery,sourceRoomId:'other'}},
    {remembered:captureFact(sample.room,sample.current,'resource_water')}]){
    assert.equal(directorTarget({...req,...change}).usesPulse,undefined);
  }
});

test('two tight deliveries, opposite memories and a free retry even after committing to the relay',async()=>{
  const maps=new Set(),rewards=new Set();
  for(const seed of [0,1,2,3,4,5,6,7,29011,4294967295]){
    const req=request(seed);
    const {level,nextRun}=await advanceRun(seedlingRun(seed),req,offline);
    const {room,quality,solution}=level;
    assert(quality.pulse,'dispatch must be proved');
    assert.deepEqual(nextRun.verification.quality.pulse,quality.pulse);
    assert.equal(directorTarget({...req,history:nextRun.puzzleHistory}).usesPulse,undefined);
    assert.deepEqual(missingEnglish(room),[]);
    assert.equal(findPlayableSolution(room).status,'unsolved');
    assert(!quality.productionChain&&quality.decisions>0&&quality.raceWindows===1);
    assert(replay(room,solution,battery).state.won);
    const [start,direct,relay,other,stamp]=room.objects.filter(o=>o.actions.length);
    maps.add(JSON.stringify([direct.at,relay.at,other.at]));
    const launch=walkDevices(room,makeState(room,battery),[start]);
    const [timer]=room.timers,ttl=launch.values[timer];
    assert.equal(launch.values.power,2);
    const balances=[];
    for(const [key,stations] of [['direct',[direct]],['relay',[relay,other]]]){
      const received=walkDevices(room,launch,stations);
      const cost=received.turn-launch.turn;
      const slack=ttl-cost;
      assert.equal(slack,key==='direct'?2:1);
      assert.equal(received.values[timer],0);
      const finish=walkToExit(room,walkDevices(room,received,[stamp]));
      assert(finish?.won);
      const {water,power}=finish.values;
      balances.push([water,power]);
      assert.deepEqual(quality.pulse[key],{cost,water,power});
      const last=wait(room,launch,slack);
      assert(walkToExit(room,walkDevices(room,last,[...stations,stamp]))?.won);
      assert.equal(walkDevices(room,wait(room,last,1),stations),null);
      if(seed===29011){
        const remembered=captureFact(room,finish,water===3?'resource_water':'resource_power');
        const next=await advanceRun({...nextRun,current:finish},{...req,index:2,remembered},offline);
        assert.deepEqual(next.nextRun.startFact,remembered);
        assert(replay(next.level.room,next.level.solution,remembered).state.won);
      }
    }
    rewards.add(balances[0][0]);
    assert.deepEqual(balances.sort(),[[1,3],[3,1]]);
    const via=walkDevices(room,launch,[relay]);
    assert.equal(walkDevices(room,via,[direct]),null);
    assert.equal(walkDevices(room,launch,[other]),null);
    for(const state of [launch,via]){
      const late=wait(room,state,state.values[timer]);
      const again=walkDevices(room,late,[start]);
      assert.deepEqual(again.values,launch.values);
      assert(walkToExit(room,walkDevices(room,again,[relay,other,stamp]))?.won);
    }
  }
  assert(maps.size>=4&&rewards.size===2);
});

test('a model must repair a decorative deadline and the client repeats the proof',async()=>{
  const req=request(29011);
  const good=(await generateRoom(req)).design;
  const bad=structuredClone(good);
  const timer=bad.timers[0];
  bad.fields[timer].max=12;
  for(const a of bad.devices[0].actions)a.set[timer]=12;
  const calls=[];
  const provider={modelName:'fixture',async planPuzzle(context){calls.push(context);return calls.length===1?bad:good},
    async draw(){return deviceRecipe}};
  const result=await generateRoom({...req,generationMode:'ai'},{provider});
  assert.equal(calls.length,2);
  assert(calls.every(c=>c.target.usesPulse));
  assert.match(calls[1].feedbackEvidence.message,/双线/);
  assert.equal(result.source,'model');
  const {nextRun}=await advanceRun(sample,{...req,generationMode:'ai'},
    {generateRemote:async()=>result,generateOffline:()=>assert.fail('model rejected')});
  assert(nextRun.verification.quality.pulse);
  const old=await generateRoom({...req,director:undefined});
  assert.equal(old.quality.pulse,undefined);
  const fallback=await advanceRun(sample,{...req,generationMode:'ai'},{...offline,
    generateRemote:async()=>({...old,source:'model',director:req.director,provenance:result.provenance,quality:result.quality})});
  assert.equal(fallback.level.source,'offline');
  assert(fallback.level.quality.pulse);
});

test('give the model calibrated coordinates, with only the two gauges reserved',async()=>{
  let messages;
  const provider=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    messages=JSON.parse(init.body).messages;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  const req=request(29011);
  await provider.planPuzzle({...req,target:directorTarget(req)});
  const [system,payload]=messages;
  const {programGuide:guide}=JSON.parse(payload.content);
  assert.match(system.content,/two spare turns/i);
  const {design}=await generateRoom(req);
  assert.deepEqual(guide.reservedFloor,[[1,2],[2,5]]);
  assert.equal(guide.floorPlan.layout,design.layout);
  assert.deepEqual(guide.floorPlan.deviceSlots,design.devices.map(d=>d.at));
  assert.equal(guide.floorPlan.turns,design.fields.clock.max);
});

test('recalculate a saved budget and withhold advice on a broken retry, bypass or fake reward',async()=>{
  const {nextRun}=await advanceRun(sample,request(sample.seed),offline);
  const read=run=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:sample.room,
    freshRun:()=>assert.fail('guide must not cost a valid save')}).run;
  const expected=structuredClone(nextRun.verification.quality.pulse);
  nextRun.verification.quality.pulse.relay.cost=1;
  assert.deepEqual(read(nextRun).verification.quality.pulse,expected);
  for(const mutate of [
    ([send])=>send.actions[1].add.power=-1,
    ([send,,relay])=>delete send.actions[1].set[relay.stateField],
    ([,direct])=>direct.actions[0].when=direct.actions[0].when.filter(c=>c[1]!=='>='),
    ([,direct,,far])=>far.actions[0].add=direct.actions[0].add,
    ([,direct])=>direct.actions[0].when.pop(),
    ([,,relay],clock)=>relay.actions[0].set[clock]=9
  ]){
    const copy=structuredClone(nextRun);
    mutate(copy.room.objects.slice(2),copy.room.timers[0]);
    assert.equal(read(copy).verification.quality.pulse,undefined,String(mutate));
  }
});

const invalidPulseVariants=[
  ['restoring two charge lets the player buy a new transmission',([send])=>{
    const rule=send.actions[0].when.find(([,op,value])=>op==='='&&value===3);
    rule[1]='>=';
    rule[2]=2;
  }],
  ['a bonus at the relay is lost on retry',([send,,relay])=>{
    relay.actions[0].set.power=3;
    send.actions[1].set.power=2;
  }],
  ['retaining delivered water enables a new empty-battery launch',([send])=>{
    send.actions.push({...structuredClone(send.actions[0]),when:[['power','=',0],['water','=',3]]});
  }]
];

for(const [reason,mutate] of invalidPulseVariants){
  test('reject a misleading retry during model repair and load when '+reason,async()=>{
    const req=request(29011);
    const {nextRun,level}=await advanceRun(sample,req,offline);
    const bad=structuredClone(level.design);
    mutate(bad.devices);
    const calls=[];
    const result=await generateRoom({...req,generationMode:'ai'},{provider:{modelName:'fixture',
      async planPuzzle(context){calls.push(context);return calls.length===1?bad:level.design},
      async draw(){return deviceRecipe}}});
    assert.equal(calls.length,2);
    assert.match(calls[1].feedbackEvidence.message,/双线/);
    assert.equal(result.source,'model');
    mutate(nextRun.room.objects.slice(2));
    const {run}=loadSavedRun({getItem:()=>JSON.stringify(nextRun)},{greenhouse:sample.room,
      freshRun:()=>assert.fail('a broken optional guide must not invalidate the room')});
    assert.equal(run.verification.quality.pulse,undefined);
    assert.deepEqual(run.current,nextRun.current);
  });
}
