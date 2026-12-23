// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateRoom} from '../app/game/harness.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {advance,findSolution,makeState,replay} from '../app/game/engine.mjs';
import {planWalk} from '../app/game/navigation.mjs';
import {puzzleHistoryEntry} from '../app/game/puzzle-quality.mjs';
import {ferryRun,gardenRun} from '../app/web/offline-demo.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

const base=gardenRun(),director={version:1,mode:'auto'};
async function crossing(seed,value=3,index=10){
  const remembered={...base.startFact,value};
  const history=[0,1].map(()=>({...base.puzzleHistory[0],family:'sequence',profile:value<2?'reset+resource':'resource+ordering'}));
  const level=await generateRoom({protocolVersion:2,qualityVersion:1,index,seed,director,history,remembered});
  assert(level.quality.ferry);
  return {...ferryRun(),seed,index,startFact:remembered,room:level.room,recent:[level.signature],
    puzzleHistory:[...history,puzzleHistoryEntry(level.quality,level.brief)],assetLibrary:level.room.assets,verification:level};
}
function deliver(run,field,amount){
  const {room,startFact}=run,home=field==='water';
  const [water,power,signal,lift,tester,receipt]=room.objects.slice(2);
  let state=makeState(room,startFact);
  function use(device){
    const path=planWalk(room,state,device.at,true);
    const step=advance(room,path.arrival,{type:'interact',id:device.id});
    assert(step.changed);state=step.state;
  }
  use(home?water:power);
  if(state.values[signal.stateField]!==Number(!home))use(signal);
  use(home?lift:tester);
  if(amount===3)use(signal);
  use(home?tester:lift);use(receipt);
  if(!state.won)state=planWalk(room,state,room.exit.at).arrival;
  assert(state.won&&state.values[field]===amount);
  const request={protocolVersion:2,qualityVersion:1,index:run.index+1,seed:run.seed,director,
    remembered:captureFact(room,state,'resource_'+field)};
  const body={...request,history:run.puzzleHistory,recent:run.recent,library:run.assetLibrary};
  return {start:{...run,current:state},request,body,target:directorTarget(body)};
}

test('Assign opposite harbors before the player chooses a quantity, retaining the introductory ferry',async()=>{
  const tutorial=deliver(ferryRun(),'water',3);
  assert.equal(tutorial.target.harbor,undefined);
  const seen=new Set();
  for(const seed of [0,1,17,42,499,0xffffffff]){
    const run=await crossing(seed);
    const water=deliver(run,'water',2).target.harbor,charge=deliver(run,'power',3).target.harbor;
    assert(water&&charge,'Missing harbor contract');
    assert.deepEqual(new Set([water.port,charge.port]),new Set(['near','far']));
    assert.deepEqual(water,deliver(run,'water',3).target.harbor);
    assert.deepEqual(charge,deliver(run,'power',2).target.harbor);
    assert.equal(directorTarget({...deliver(run,'water',3).body,director:{version:1,mode:'timed'}}).harbor,undefined);
    seen.add(water.port);
  }
  assert.equal(seen.size,2);
});
test('Both cargo amounts get one identical room with a real short or long manual trip',async()=>{
  const seen=new Set();
  for(const [seed,value] of [[97542,0],[116181,1],[433028,2],[97545,3]]){
    const run=await crossing(seed,value);
    for(const field of ['water','power']){
      const results=[];
      for(const amount of [2,3]){
        const {start,request,target}=deliver(run,field,amount);
        const {level,nextRun}=await advanceRun(start,{...request,generationMode:'offline'},{generateOffline:body=>generateRoom(body)});
        const proof=level.quality.cargo;
        const advantage=proof.manualTurns-proof.expressTurns;
        assert(target.harbor);
        const near=target.harbor.port==='near';
        assert(near?advantage>=8&&advantage<=10:advantage>=16&&advantage<=20);
        assert.equal(level.solution.length,amount===2?proof.manualTurns:proof.expressTurns);
        assert.equal(findSolution(level.room).status,'unsolved');
        const again=loadSavedRun({getItem:()=>JSON.stringify(nextRun)},{freshRun:()=>assert.fail('Lost voyage')});
        assert(!again.warning);assert.deepEqual(again.run.verification.quality.cargo,proof);
        seen.add(advantage);results.push(level);
      }
      assert.deepEqual(results[0].room,results[1].room);
      const manual=replay(results[1].room,results[0].solution,deliver(run,field,3).request.remembered);
      assert(manual.valid&&manual.state.won);
    }
  }
  assert(seen.size>=3,'Only one manual trip length');
});
test('Paired voyages make either choice faster under actual device walking',async()=>{
  let opposite=0;
  for(let i=0;i<16;i++){
    const run=await crossing(97542+18638*i+i%4,i%4);
    const margins=[];
    for(const field of ['water','power']){
      const quick=deliver(run,field,2),full=deliver(run,field,3);
      const {quality}=await generateRoom(quick.body);
      margins.push(quick.start.current.turn+quality.cargo.manualTurns-full.start.current.turn-quality.cargo.expressTurns);
    }
    if(margins[0]*margins[1]<0)opposite++;
  }
  assert(opposite>=8,'Only '+opposite+' of 16 maps reward opposing choices');
});
test('A mocked designer receives a measured harbor constraint and must repair the wrong travel time',async()=>{
  const run=await crossing(97545);
  for(const field of ['water','power']){
    const {body,target}=deliver(run,field,3),messages=[];
    const model=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
      messages.push(JSON.parse(init.body).messages);
      return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
    });
    await model.planPuzzle({...body,target});
    assert.match(messages[0][0].content,/target\.harbor/);
    const good=await generateRoom(body),seen=[];
    const revised=await generateRoom(body,{provider:{modelName:'mock',async planPuzzle({feedback}){
      seen.push(feedback);
      const draft=structuredClone(good.design);
      if(!feedback){
        draft.devices[1].at=[1,1];
        draft.devices[2].at=target.harbor.port==='near'?[6,5]:[3,3];
      }
      return draft;
    },async draw(){return deviceRecipe}}});
    assert.equal(revised.source,'model');
    assert.equal(seen.length,2);
    assert.match(seen[1],/手动.*实测/);
    assert.deepEqual(revised.quality.cargo,good.quality.cargo);
  }
});
