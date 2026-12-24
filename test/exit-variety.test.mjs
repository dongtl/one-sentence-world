// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {directorTarget} from '../app/game/director.mjs';
import {deviceKey,readPuzzleHistory,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {captureFact,listMemoryFacts} from '../app/game/facts.mjs';
import {findPlayableSolution,findSolution,replay} from '../app/game/engine.mjs';
import {advanceRun,choiceHistory} from '../app/web/progression.mjs';
import {devicePreview} from '../app/web/device-preview.mjs';
import {liftsRun,seedlingRun,echoRun} from '../app/web/offline-demo.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';

const win=run=>replay(run.room,findPlayableSolution(run.room,run.startFact).actions,run.startFact).state;
const original=liftsRun();
original.current=win(original);
assert(original.current.won);
const request=(run,remembered,mode='auto')=>({protocolVersion:2,qualityVersion:1,seed:run.seed,index:run.index+1,
  remembered,director:{version:1,mode},generationMode:'offline'});
const device=run=>listMemoryFacts(run.room,run.current).find(f=>f.definition.type==='boolean');
const body=(run,fact=device(run),mode='auto')=>({...request(run,fact,mode),history:choiceHistory(run,fact,mode)});
const water=run=>captureFact(run.room,run.current,'resource_water');
const reload=run=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:seedlingRun().room,
  freshRun:()=>assert.fail('Unexpected save recovery')}).run;

// Keep a real device and vary just the history and reserves seen by the director.
function fixture(offer,repeat=false){
  const run=structuredClone(original);
  run.seed=offer==='reset'?2:3;
  run.current.values.water=offer==='reset'?1:3;
  if(repeat)Object.assign(run.puzzleHistory.at(-1),offer==='reset'?
    {family:'crossing',profile:'ordering+resource+routing+spatial'}:
    {family:'reset',profile:'ordering+reset+resource+routing'});
  return run;
}

test('water keeps its offer while the earned device becomes necessary for a different job',async()=>{
  for(const [offer,job,label] of [['reset','spatial','Open the canal'],['spatial','reset','Store and reset']]){
    const run=fixture(offer),fact=device(run);
    assert.equal(directorTarget(body(run,water(run))).factRoute,offer);
    assert.equal(directorTarget(body(run)).journey,job);
    assert.equal(devicePreview(run,fact,'en').label,label);
    const {level,nextRun}=await advanceRun(run,request(run,fact),{generateOffline:b=>generateRoom(b)});
    assert.equal(level.impact.type,'required');
    const q=level.quality;
    assert.equal(q.journey,job);
    assert.equal(q.resetRequired,job==='reset');
    assert.equal(q.tags.includes('spatial'),job==='spatial');
    assert(!nextRun.puzzleHistory.some(h=>h.deviceChoice));
    const saved=reload(nextRun);
    assert.equal(saved.verification.quality.journey,job);
    assert.equal(saved.room.objects[2].id,fact.definition.objectId);
    assert(level.solution.some(a=>a.type==='interact'&&a.id===fact.definition.objectId));
    assert(replay(saved.room,level.solution,saved.startFact).state.won);
  }
});

test('a tie-break is request-only, scoped to its device, index and mode, and carries no second fact',()=>{
  const run=fixture('reset'),before=structuredClone(run),fact=device(run);
  const req=body(run),latest=req.history.at(-1);
  assert.deepEqual(latest.deviceChoice,{role:'alternate',key:deviceKey(fact),index:req.index});
  assert.deepEqual(run,before);
  assert(!body(run,water(run)).history.at(-1).deviceChoice);
  assert(!body(run,fact,'reset').history.at(-1).deviceChoice);
  for(const change of [{director:{version:1,mode:'reset'}},{director:undefined},{index:req.index+1},
      {remembered:water(run)},{remembered:{...fact,sourceRoomId:'elsewhere'}}])
    assert.equal(directorTarget({...req,...change}).journey,undefined);
  run.current.values.water=0;
  assert.deepEqual(body(run),req);
  run.puzzleHistory=req.history;
  run.current.values.water=3;
  assert(!body(run).history.at(-1).deviceChoice);
  assert.equal(directorTarget(body(run)).journey,undefined);
  assert.equal(directorTarget(body(original)).journey,undefined);
  assert(!choiceHistory({...before,current:{...before.current,won:false}},fact,'auto').at(-1).deviceChoice);
  assert.deepEqual(choiceHistory({...before,puzzleHistory:[]},fact,'auto'),[]);
  assert(!choiceHistory(before,{...fact,sourceRoomId:'elsewhere'},'auto').at(-1).deviceChoice);
  const dirty={...latest,deviceChoice:{...latest.deviceChoice,water:1,phrase:'private'}};
  assert.deepEqual(readPuzzleHistory([dirty]),[latest]);
  const pair=echoRun();pair.current=win(pair);
  assert.deepEqual(listMemoryFacts(pair.room,pair.current).filter(f=>f.definition.type==='boolean')
    .map(f=>body(pair,f).history.at(-1).deviceChoice.role),['older','earned']);
});

test('a straight swap repeating the last job offers two real trade endings instead, even for a false device',async()=>{
  for(const offer of ['reset','spatial']){
    const run=fixture(offer,true);
    const d=device(run).definition;
    if(offer==='spatial')run.current.values[d.field]=0;
    const fact=device(run),target=directorTarget(body(run));
    assert.equal(target.journey,'exchange');
    assert.equal(devicePreview(run,fact).label,'装置兑换');
    const {level,nextRun}=await advanceRun(run,request(run,fact),{generateOffline:b=>generateRoom(b)});
    const q=level.quality;
    assert.equal(q.journey,'exchange');
    assert.equal(level.impact.type,'required');
    assert(q.tradeFinishes.water.water>=2&&q.tradeFinishes.power.power>=2);
    assert(!q.resets&&!q.tags.includes('spatial')&&!level.room.timers.length);
    assert.equal(reload(nextRun).verification.quality.journey,'exchange');
    assert(replay(nextRun.room,level.solution,fact).state.won);
    const recent=structuredClone(run);
    recent.puzzleHistory.at(-1).tradeChoice=true;
    assert.equal(directorTarget(body(recent)).journey,offer==='reset'?'spatial':'reset');
  }
});

test('restore both device payouts from the board after a reload, including after the first trade',async()=>{
  const run=fixture('reset',true);
  const {level,nextRun}=await advanceRun(run,request(run,device(run)),{generateOffline:b=>generateRoom(b)});
  const {room,startFact}=nextRun,ends=level.quality.tradeFinishes;
  nextRun.verification.quality.tradeFinishes={water:{water:0,power:0},power:{water:0,power:0}};
  for(const goal of Object.values(ends)){
    const exit={...room.exit,when:[...room.exit.when,['water','=',goal.water],['power','=',goal.power]]};
    const solution=findSolution({...room,exit},startFact);
    assert.equal(solution.status,'solved');
    const first=solution.actions.findIndex(a=>a.type==='interact');
    assert.equal(solution.actions[first].id,startFact.definition.objectId);
    for(const n of [0,first+1,solution.actions.length]){
      const current=replay(room,solution.actions.slice(0,n),startFact).state;
      const saved=reload({...nextRun,current});
      assert.deepEqual(saved.verification.quality.tradeFinishes,ends);
      assert(saved.puzzleHistory.at(-1).tradeChoice);
      if(n===solution.actions.length){
        assert(saved.current.won);
        const {water,power}=saved.current.values;
        assert.deepEqual({water,power},goal);
      }
    }
  }
  const bypass=structuredClone(nextRun);
  bypass.room.objects[3].actions.push(structuredClone(bypass.room.objects[2].actions[0]));
  const invalid=reload(bypass);
  assert(!invalid.verification.quality.tradeFinishes&&!invalid.puzzleHistory.at(-1).tradeChoice);
});

test('even a winning trade room cannot move the required exchange to another station',async()=>{
  const run=fixture('reset',true),req=body(run),target=directorTarget(req);
  const {room,solution}=await generateRoom(req);
  const [,,device,other]=room.objects;
  const check=()=>assert.throws(()=>reviewPuzzle(room,req.remembered,solution,{target}),
    e=>Boolean(e.quality?.tradeFinishes?.water&&!e.quality.journey&&/memory/.test(e.message)));
  // The original win still works. A different route now skips #3.
  other.actions.push(structuredClone(device.actions[0]));
  check();
  other.actions.pop();
  // Still use #3 to sprout the seed, but spend the water before arrival.
  // Subsequent exchanges preserve both endings and the replay.
  room.fields.water.start--;
  delete device.actions[0].add.water;
  assert(replay(room,solution,req.remembered).state.won);
  check();
});

test('the simulated designer sees one device and room supplies, never an inherited tank',async()=>{
  const run=fixture('reset',true),req=body(run),target=directorTarget(req);
  let messages;
  const provider=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    messages=JSON.parse(init.body).messages;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await provider.planPuzzle({...req,target});
  const instructions=messages[0].content,job=JSON.parse(messages[1].content);
  assert.equal(job.carried.sameResource,null);
  assert.equal(job.target.journey,'exchange');
  assert(job.programGuide.objectKinds.includes('memory'));
  assert.match(instructions,/#3 itself must decrease water/i);
  assert.doesNotMatch(instructions,/same inherited water/i);
});

test('a passive trade cannot satisfy the active device offer in model repair or client fallback',async()=>{
  const run=fixture('reset',true),fact=device(run),req=body(run);
  const target=directorTarget(req);
  assert.equal(target.journey,'exchange');
  const {design}=await generateRoom(req);
  const wrong=structuredClone(design);
  Object.assign(wrong.devices[0],{kind:'pump',label:{zh:'备用泵',en:'Spare pump'}});
  const attempts=[];
  const provider={modelName:'fixture',async planPuzzle(c){attempts.push(c);return attempts.length===1?wrong:design},
    async draw(){return deviceRecipe}};
  const repaired=await generateRoom({...req,generationMode:'ai'},{provider});
  assert.equal(repaired.source,'model');assert.equal(attempts.length,2);
  assert.match(attempts[1].feedback,/memory|装置/);
  assert.equal(repaired.quality.journey,'exchange');
  const stale=await generateRoom({...req,history:run.puzzleHistory});
  assert.throws(()=>reviewPuzzle(stale.room,fact,stale.solution,{target}),/装置/);
  let fellBack=false;
  const {level}=await advanceRun(run,{...request(run,fact),generationMode:'ai'},{
    generateRemote:async()=>stale,generateOffline:b=>{fellBack=true;return generateRoom(b)}
  });
  assert(fellBack);
  assert.equal(level.quality.journey,'exchange');
});
