// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceRun} from '../app/web/progression.mjs';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {resetWarning} from '../app/web/presentation.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {findSolution,findPlayableSolution,restoreFact,replay,testConditions} from '../app/game/engine.mjs';
import {planWalk,walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';

const sample=seedlingRun();
const water=captureFact(sample.room,sample.current,'resource_water');
const request=seed=>({index:1,seed,remembered:water,history:[],generationMode:'offline',
  protocolVersion:2,qualityVersion:1,director:{version:1,mode:'auto'}});
const offline={generateOffline:b=>generateRoom(b)};
const open=seed=>advanceRun(seedlingRun(seed),request(seed),offline);
const reload=run=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:sample.room,
  freshRun:()=>assert.fail('a bad guide cannot invalidate the room')}).run;

test('only the original full tank in the first explicit auto choice promises a crossing story',async()=>{
  const req=request(29011);
  assert.equal(directorTarget(req).crossing,'beacon');
  assert.equal(directorTarget(request(20261204)).crossing,'ferry');
  const {nextRun}=await open(29011);
  for(const change of [{director:undefined},{index:2},{history:nextRun.puzzleHistory},
    ...['timed','spatial','routing','exchange','reset'].map(mode=>({director:{version:1,mode}})),
    {remembered:{...water,value:2}},{remembered:{...water,sourceRoomId:'other'}},
    {remembered:{...water,definition:{...water.definition,subjectId:'other'}}},
    {remembered:captureFact(sample.room,sample.current,'resource_power')}]){
    assert.equal(directorTarget({...req,...change}).crossing,undefined);
  }
  const legacy=await generateRoom({...req,director:undefined});
  assert.equal(legacy.quality.beacon,undefined);
  assert.equal(legacy.quality.ferry,undefined);
});

test('a single moment on the far bank yields two winning keeps with different crossings and rewards',async()=>{
  const layouts=new Set(),amounts=new Set();
  for(const seed of [29011,1,3,5,7,11,4294967295]){
    const {nextRun:run,level}=await open(seed);
    const {room,current,verification}=run;
    const {quality}=verification;
    assert(quality.beacon&&quality.resetRequired&&quality.tags.includes('spatial'));
    assert.deepEqual(missingEnglish(room),[]);
    assert.equal(verification.factRoute,'spatial');
    assert.equal(verification.impact.type,'required');
    assert.equal(findPlayableSolution(room).status,'unsolved');
    assert.equal(findSolution(room,water).status,'unsolved');
    assert(replay(room,level.solution,water).state.won);
    const [boat,tower,wheel,net,port]=room.objects.slice(2);
    layouts.add(JSON.stringify([boat.at,tower.at,wheel.at]));
    const fork=walkDevices(room,current,[boat,tower]);
    assert(fork.x>4);
    assert(!testConditions(room.water,fork.values),'high tide must close the passage');
    assert.equal(planWalk(room,fork,room.start),null);
    const light=verification.factProof.next.definitionId;
    const n=fork.values.water;
    assert([1,2].includes(n));
    amounts.add(n);
    assert.equal(fork.values.power,0);
    assert.deepEqual(quality.beacon,{water:n,light});
    assert.equal(captureFact(room,fork,light).value,1);
    const dead=captureFact(room,fork,'resource_power');
    assert.equal(findPlayableSolution(room,dead).status,'unsolved');
    for(const [key,path,expected] of [['resource_water',[wheel,tower,port],[0,3]],[light,[net,port],[3,0]]]){
      const fact=captureFact(room,fork,key);
      const reset=restoreFact(room,fork,fact);
      assert.equal(reset.values[tower.stateField],Number(key===light));
      assert.equal(reset.values.water,key===light?0:n);
      assert.equal(reset.values.power,3);
      assert(!testConditions(room.water,reset.values));
      const again=reload({...run,current:reset});
      assert.deepEqual(again.verification.quality.beacon,quality.beacon);
      assert.deepEqual(again.current,reset);
      const end=walkToExit(room,walkDevices(room,again.current,path));
      assert(end?.won);
      assert.deepEqual([end.values.water,end.values.power],expected);
      const outgoing=captureFact(room,end,light);
      assert.equal(outgoing.value,1);
      if(seed===29011){
        const follow=await advanceRun({...run,current:end},{...request(seed),index:2,remembered:outgoing},offline);
        assert.deepEqual(follow.nextRun.startFact,outgoing);
        assert(replay(follow.level.room,follow.level.solution,outgoing).state.won);
      }
    }
  }
  assert(layouts.size>=4);
  assert.deepEqual([...amounts].sort(),[1,2]);
});

test('save advice is rederived, including the light identity, and disappears for broken crossings',async()=>{
  const {nextRun}=await open(29011);
  const valid=structuredClone(nextRun.verification.quality.beacon);
  nextRun.verification.quality.beacon={water:99,light:'spoof'};
  assert.deepEqual(reload(nextRun).verification.quality.beacon,valid);
  for(const [slot,field,value] of [[4,'power',2],[3,'power',1],[2,'water',2]]){
    const copy=structuredClone(nextRun);
    copy.room.objects[slot].actions[0].set[field]=value;
    assert.equal(reload(copy).verification.quality.beacon,undefined);
  }
});

test('the other opening actually charters two ferries and retains the cargo follow-up',async()=>{
  for(const seed of [0,2,20261204,4294967294]){
    const {nextRun:run,level}=await open(seed);
    assert(level.quality.ferry&&run.puzzleHistory[0].ferryChoice);
    assert.equal(level.quality.beacon,undefined);
    const end=replay(run.room,level.solution,water).state;
    assert(end.won);
    const remembered=captureFact(run.room,end,end.values.power?'resource_power':'resource_water');
    const next=await advanceRun({...run,current:end},{...request(seed),index:2,remembered},offline);
    assert(next.level.quality.cargo);
    assert(replay(next.level.room,next.level.solution,remembered).state.won);
  }
});

test('warnings only suggest keeping water or light while those routes really exist',async()=>{
  const {nextRun:{room,current,verification}}=await open(29011);
  const [boat,tower,wheel]=room.objects.slice(2);
  const fork=walkDevices(room,current,[boat,tower]);
  const kept=id=>restoreFact(room,fork,captureFact(room,fork,id));
  const dry=walkDevices(room,kept('resource_water'),[wheel]);
  for(const locale of ['zh-CN','en']){
    const options=locale==='en'?/water or light/:/水量或灯光/;
    const restart=locale==='en'?/restart/i:/重开本关/;
    const warn=(state,key)=>resetWarning(room,captureFact(room,state,key),verification,locale,undefined,state);
    assert.match(warn(fork,'resource_power'),options);
    for(const state of [dry,kept('resource_power')]){
      const warning=warn(state,'resource_water');
      assert.match(warning,restart);
      assert.doesNotMatch(warning,options);
    }
  }
});

test('both ferry payments must come after a far job, with three still aboard at the decision',async()=>{
  const req=request(20261204),good=(await generateRoom(req)).design;
  for(const [field,early,second] of [['water','waterBoat','tester'],['power','tester','crane']]){
    const bad=structuredClone(good);
    const actions=key=>bad.devices.find(o=>o.key===key).actions;
    // Preserve all four balances but prepay on departure or at the first job.
    actions(early)[0].set[field]=2;
    actions(second)[1].set[field]=3;
    actions(second)[2].add={};
    const calls=[];
    const result=await generateRoom({...req,generationMode:'ai'},{provider:{modelName:'fixture',
      async planPuzzle(c){calls.push(c);return calls.length===1?bad:good},async draw(){return deviceRecipe}}});
    assert.equal(calls.length,2,field+' must be paid after the choice');
    assert.match(calls[1].feedbackEvidence.message,/渡运/);
    assert(result.quality.ferry&&result.source==='model');
  }
});

test('a generic or single-ending model crossing cannot keep a two-route promise',async()=>{
  for(const seed of [29011,20261204]){
    const req=request(seed),good=(await generateRoom(req)).design;
    const bad=seed===29011?structuredClone(good):(await generateRoom({...req,director:undefined})).design;
    if(seed===29011)bad.devices[2].actions[0].set.power=2;
    const calls=[];
    const result=await generateRoom({...req,generationMode:'ai'},{provider:{modelName:'fixture',
      async planPuzzle(c){calls.push(c);return calls.length===1?bad:good},async draw(){return deviceRecipe}}});
    assert.equal(calls.length,2);
    assert.match(calls[1].feedbackEvidence.message,seed===29011?/灯塔/:/渡运/);
    assert.equal(result.source,'model');
    const checked=await advanceRun(seedlingRun(seed),{...req,generationMode:'ai'},
      {generateRemote:async()=>result,generateOffline:()=>assert.fail('model rejected')});
    const proof=seed===29011?'beacon':'ferry';
    assert(checked.level.quality[proof]);
    const old=await generateRoom({...req,director:undefined});
    const repaired=await advanceRun(seedlingRun(seed),{...req,generationMode:'ai'},{...offline,
      generateRemote:async()=>({...old,source:'model',director:req.director,provenance:result.provenance,quality:result.quality})});
    assert.equal(repaired.level.source,'offline');
    assert(repaired.level.quality[proof]);
  }
});

test('the model sees the selected crossing rules, including the real reset and outgoing device',async()=>{
  const seen=[];
  const provider=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    seen.push(JSON.parse(init.body).messages);
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  for(const seed of [29011,20261204]){
    const req=request(seed);
    await provider.planPuzzle({...req,target:directorTarget(req)});
  }
  assert.match(seen[0][0].content,/lighthouse/i);
  assert.match(seen[0][0].content,/keep water.*keep the light/i);
  assert.doesNotMatch(seen[0][0].content,/named done/);
  assert.match(seen[1][0].content,/both ferries/i);
});
