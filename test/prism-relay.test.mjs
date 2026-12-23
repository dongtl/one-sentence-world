// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceRun} from '../app/web/progression.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {findPlayableSolution,replay,restoreFact} from '../app/game/engine.mjs';
import {prismRay} from '../app/game/prism-proof.mjs';
import {prismGuide,prismStatus} from '../app/web/prism-guide.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

const offline={generateOffline:b=>generateRoom(b)};
const req=(remembered,seed,index)=>({remembered,index,seed,protocolVersion:2,qualityVersion:1,director:{version:1,mode:'auto'},generationMode:'offline'});
const reload=run=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:seedlingRun().room,
  freshRun:()=>assert.fail('a failed projection must not discard a playable save')}).run;
async function crossing(seed=29011,wet=false){
  const first=seedlingRun(seed);
  const {nextRun:run}=await advanceRun(first,req(captureFact(first.room,first.current,'resource_water'),seed,1),offline);
  const {room}=run,[boat,tower,wheel,net,pier]=room.objects.slice(2);
  const light=run.verification.quality.beacon.light;
  const fork=walkDevices(room,run.current,[boat,tower]);
  const reset=restoreFact(room,fork,captureFact(room,fork,wet?light:'resource_water'));
  const end=walkToExit(room,walkDevices(room,reset,wet?[net,pier]:[wheel,tower,pier]));
  assert(end.won);
  const fact=captureFact(room,end,light);
  const request={...req(fact,seed,2),history:run.puzzleHistory};
  return {run:{...run,current:end},fact,request};
}

test('only the verified lamp at the first automatic exit earns the prism, including a v0.34 reload',async()=>{
  const {request,run,fact}=await crossing();
  assert.equal(directorTarget(request).usesPrism,true);
  assert.equal(request.history[0].beaconLight.id,fact.definition.id);
  delete run.puzzleHistory[0].beaconLight;
  const recovered=reload(run);
  assert.equal(recovered.puzzleHistory[0].beaconLight.id,fact.definition.id);
  assert.equal(directorTarget({...request,history:recovered.puzzleHistory}).usesPrism,true);
  for(const change of [{index:3},{history:[]},{director:undefined},
    ...['timed','spatial','routing','exchange','reset'].map(mode=>({director:{version:1,mode}})),
    {remembered:{...fact,value:0}},{remembered:{...fact,definition:{...fact.definition,id:'another'}}},
    {remembered:captureFact(run.room,run.current,'resource_power')}]){
    assert.equal(directorTarget({...request,history:recovered.puzzleHistory,...change}).usesPrism,undefined);
  }
  const old=(await generateRoom({...request,director:undefined})).room;
  assert(!old.objects.find(o=>o.id===fact.definition.objectId).actions.length);
});

test('the same tower starts a visible circuit and both receiving orders work after either crossing',async()=>{
  const layouts=new Set(),directions=new Set();
  for(const seed of [1,3,5,29011,4294967295])for(const wet of [false,true]){
    const {request,run,fact}=await crossing(seed,wet);
    const {nextRun:stage,level}=await advanceRun(run,request,offline);
    const {room,current,verification}=stage;
    assert(verification.quality.prism);
    assert.equal(verification.impact.type,'required');
    assert.deepEqual(missingEnglish(room),[]);
    assert.equal(findPlayableSolution(room).status,'unsolved');
    assert(replay(room,level.solution,fact).state.won);
    const [tower,split,upper,lower,glass]=room.objects.slice(2);
    assert.equal(tower.id,fact.definition.objectId);
    assert.equal(tower.kind,fact.subject.kind);
    assert.deepEqual(room.assets[tower.kind],fact.subject.recipe);
    assert.equal(upper.stateField,lower.stateField);
    assert.equal(findPlayableSolution({...room,objects:room.objects.map(o=>o===tower?{...o,actions:[]}:o)},fact).status,'unsolved');
    layouts.add(JSON.stringify([split.at,glass.at]));
    const live=walkDevices(room,current,[tower]);
    const side=live.values[split.stateField];
    const project=state=>prismRay(room,state,verification.quality.prism);
    assert.deepEqual(project(current).path,[]);
    assert.deepEqual(project(live).path,[tower.at,split.at,side?lower.at:upper.at,
      side?[0,lower.at[1]]:[upper.at[0],0]]);
    directions.add(side);
    assert.equal(side,live.values[upper.stateField]);
    assert.equal(walkDevices(room,live,[glass]),null);
    const twice=walkDevices(room,live,[upper,lower]);
    assert.deepEqual(twice.values,live.values);
    for(const first of [0,1]){
      const aligned=walkDevices(room,live,[first===side?upper:split]);
      assert.deepEqual(project(aligned).path,[tower.at,split.at,first?lower.at:upper.at,glass.at]);
      const start=walkDevices(room,aligned,[glass]);
      assert.equal(project(start).first,first?'left':'top');
      const saved=reload({...stage,current:start});
      assert.deepEqual(saved.current,start);
      assert.deepEqual(saved.verification.quality.prism,verification.quality.prism);
      assert.equal(walkDevices(room,start,[glass]),null);
      assert.equal(walkDevices(room,start,[split,glass]),null);
      assert.equal(walkDevices(room,start,[lower,glass]),null);
      const both=walkDevices(room,saved.current,[split,lower,glass]);
      const end=walkToExit(room,both);
      assert(end?.won);
      assert(project(end).complete);
      assert.deepEqual([end.values.water,end.values.power],first?[3,1]:[1,3]);
      const outgoing=captureFact(room,end,verification.factProof.next.definitionId);
      assert.equal(outgoing.definition.objectId,glass.id);
      assert.equal(outgoing.value,1);
      assert.equal(findPlayableSolution(room,outgoing).status,'unsolved');
      if(seed===29011&&!wet){
        const next=await advanceRun({...stage,current:end},req(outgoing,seed,3),offline);
        assert(!next.level.quality.prism&&replay(next.level.room,next.level.solution,outgoing).state.won);
      }
    }
  }
  assert(layouts.size>=3&&directions.size===2);
});

test('only an actual two-face program earns beam guidance from a model or a saved guide',async()=>{
  const {request,run}=await crossing();
  const valid=await generateRoom(request);
  assert(valid.quality.prism);
  for(const mutate of [
    p=>p.outgoing.property='beacon',
    p=>p.devices[2].at[1]++,
    p=>p.devices[4].actions[0].add.water=-1,
    p=>p.devices[3].actions[0].set.pair=0,
  ]){
    const wrong=structuredClone(valid.design);mutate(wrong);
    const calls=[];
    const result=await generateRoom({...request,generationMode:'ai'},{provider:{modelName:'fixture',
      async planPuzzle(c){calls.push(c);return calls.length===1?wrong:valid.design},async draw(){return deviceRecipe}}});
    assert.equal(calls.length,2);
    assert.equal(result.source,'model');
    assert(result.quality.prism);
    const {nextRun}=await advanceRun(run,{...request,generationMode:'ai'},
      {generateRemote:async()=>result,generateOffline:()=>assert.fail('real solution rejected')});
    nextRun.verification.quality.prism={ray:'bad'};
    assert.deepEqual(reload(nextRun).verification.quality.prism,valid.quality.prism);
    nextRun.room.objects[4].at[1]=2;
    assert.equal(reload(nextRun).verification.quality.prism,undefined);
  }
});

test('the model contract asks for an inherited shutter and linked mirrors',async()=>{
  const {request}=await crossing();
  let message,guide;
  const provider=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    message=JSON.parse(init.body).messages[0].content;
    guide=JSON.parse(JSON.parse(init.body).messages[1].content).programGuide;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await provider.planPuzzle({...request,target:directorTarget(request)});
  assert.match(message,/linked mirrors/i);
  assert.match(message,/kind.{0,4}memory/i);
  assert.match(message,/prism/i);
  assert(guide.objectKinds.includes('memory'));
  assert.equal(guide.floorPlan.layout,'open');
  assert.doesNotMatch(message,/automatic resource challenge/);
});

test('a coincident fact number is not proof of an earned lighthouse',async()=>{
  const {fact,request}=await crossing();
  for(const changed of [{...fact,sourceRoomId:'other'},
    {...fact,subject:{...fact.subject,kind:'other'}},
    ...['subjectId','objectId','field','property'].map(k=>({...fact,definition:{...fact.definition,[k]:'other'}}))]){
    assert.equal(directorTarget({...request,remembered:changed}).usesPrism,undefined);
  }
});

test('an escaping beam stops at the battery and a blocked optical path earns no guide',async()=>{
  const {request,run}=await crossing(35);
  const {nextRun}=await advanceRun(run,request,offline);
  const {room,verification,current}=nextRun;
  const [tank,battery,tower]=room.objects;
  const live=walkDevices(room,current,[tower]);
  const beam=prismRay(room,live,verification.quality.prism);
  assert.deepEqual(battery.at,[2,5]);
  assert.deepEqual(beam.path.at(-1),[2.5,5]);
  tank.at=[2,1];
  assert.equal(reload(nextRun).verification.quality.prism,undefined);
});

test('unreachable optical balances in a save or undo cannot offer a working catch',async()=>{
  const {request,run}=await crossing();
  const {nextRun}=await advanceRun(run,request,offline);
  const {room,current}=nextRun;
  const [lamp,steer,upper]=room.objects.slice(2);
  const aligned=walkDevices(room,current,[lamp,current.values[steer.stateField]?steer:upper]);
  const wrong=structuredClone(aligned);
  wrong.values.water=2;
  for(const data of [{current:wrong},{current:{...aligned,turn:aligned.turn+1},undoHistory:[wrong]}]){
    const loaded=reload({...nextRun,...data});
    assert.deepEqual(loaded.current,data.current);
    assert.equal(loaded.verification.quality.prism,undefined);
  }
  const spoof=reload({...nextRun,startFact:{...nextRun.startFact,sourceRoomId:'other'}});
  assert.equal(spoof.verification.quality.prism,undefined);
});

test('keeping a charged prism preserves both visible faces even when the shutter is dark',async()=>{
  const {request,run}=await crossing();
  const {nextRun}=await advanceRun(run,request,offline);
  const {room,current,verification}=nextRun;
  const [lamp,steer,upper,left,glass]=room.objects.slice(2);
  const charged=walkDevices(room,current,[lamp,current.values[steer.stateField]?steer:upper,glass,steer,left,glass]);
  const keep=captureFact(room,charged,verification.factProof.next.definitionId);
  const dark=restoreFact(room,charged,keep);
  const restored=reload({...nextRun,current:dark});
  assert.equal(dark.values[glass.stateField],1);
  const view=prismRay(room,dark,restored.verification.quality.prism);
  assert.equal(view.charged,true);
  assert.equal(view.complete,false);
  assert.equal(prismGuide(restored,true).phase,'stuck');
  assert.equal(prismStatus(restored,glass.id,true),'Both lit');
  assert.equal(prismStatus(restored,glass.id,false),'双面已亮');
});
