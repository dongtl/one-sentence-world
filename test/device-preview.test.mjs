// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureFact,listMemoryFacts} from '../app/game/facts.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {readRoomMemory} from '../app/game/memory.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {echoRun,liftsRun,seedlingRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {devicePreview} from '../app/web/device-preview.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

function finish(run){
  const {room,startFact}=run;
  run.current=replay(room,findPlayableSolution(room,startFact).actions,startFact).state;
  assert(run.current.won);
  return listMemoryFacts(room,run.current).filter(f=>f.definition.type==='boolean');
}
const auto={version:1,mode:'auto'};

test('only an exact, unique and true device sentence can exceed the free-text limit locally',()=>{
  const run=liftsRun(),[original]=finish(run);
  const {room,current}=run,{id,statements}=original.definition;
  const sentence='A'.repeat(239)+'.';
  room.translations.en[statements[original.value]]=sentence;
  const fact=captureFact(room,current,id);
  assert.deepEqual(readRoomMemory(sentence,room,current),fact);
  for(const text of [sentence+'!',sentence.slice(0,121),'x'.repeat(121),
      'The water tank is full'+'.'.repeat(103),sentence.toLowerCase()]){
    assert.throws(()=>readRoomMemory(text,room,current),{code:'FACT_INVALID'});
  }
  const other='B'.repeat(238)+'.';
  room.translations.en[statements[1-original.value]]=other;
  assert.throws(()=>readRoomMemory(other,room,current),{code:'FACT_FALSE'});
  room.translations.en[statements[1-original.value]]=sentence;
  assert.throws(()=>readRoomMemory(sentence,room,current),{code:'FACT_MULTIPLE'});
});

test('device previews explain both required mechanics for all nine automatic pairs on old saves',()=>{
  const run=liftsRun(),[fact]=finish(run);
  delete run.puzzleHistory;
  const offers=new Map([
    ['resource+exchange',['水电兑换','Trading reserves']],
    ['resource+routing',['一机多用','Device modes']],
    ['routing+ordering',['分步操控','Modes in sequence']],
    ['resource+timed',['倒计时调度','Timed budgeting']],
    ['exchange+routing',['多档兑换','Trading modes']],
    ['timed+ordering',['倒计时联动','Timing a sequence']],
    ['exchange+ordering',['按序兑换','Trading in sequence']],
    ['reset+resource',['调配与重置','Budget and reset']],
    ['spatial+resource',['开路渡水','Open a crossing']]
  ]);
  for(let seed=1;seed<=9;seed++){
    run.seed=seed;
    const before=structuredClone(run);
    const target=directorTarget({index:run.index+1,seed,remembered:fact,director:auto});
    const pair=target.tags.join('+');
    const zh=devicePreview(run,fact),en=devicePreview(run,fact,'en');
    assert.deepEqual([zh.label,en.label],offers.get(pair));
    assert(!/[a-z]/i.test(zh.description)&&/[一-鿿]/.test(zh.description));
    assert(/^[ -~]+$/.test(en.description));
    for(const tag of target.tags){
      const words={resource:/water|charge/,routing:/device/,exchange:/trade/i,
        timed:/countdown/,ordering:/order|first/,spatial:/cross/,reset:/reset/i};
      assert.match(en.description,words[tag]);
    }
    assert.doesNotMatch(en.description,/reversible|before time runs out|race|either ending/i);
    assert.deepEqual(run,before);
    offers.delete(pair);
  }
  assert.equal(offers.size,0);
});

test('automatic preview uses the saved history, ignores resets and resources, and keeps device offers distinct',()=>{
  const run=liftsRun(),[fact]=finish(run);
  assert.equal(devicePreview(run,fact).label,'分步操控');
  assert.equal(devicePreview(run,{...fact,value:0}).label,'分步操控');
  assert.equal(devicePreview(run,captureFact(run.room,run.current,'resource_power')),null);
  assert.equal(devicePreview({...run,current:{...run.current,won:false}},fact),null);
  const opening=seedlingRun();
  assert.equal(devicePreview(opening,finish(opening)[0]).label,'霜夜留种');
  const paired=echoRun(),devices=finish(paired);
  assert.deepEqual(devices.map(f=>devicePreview(paired,f,'en').label),['Store and reset','Open the canal']);
});

test('one device offer is delivered by a simulated model and by fallback after a stale response',async()=>{
  const run=liftsRun(),[remembered]=finish(run);
  run.puzzleHistory=[];
  run.seed=2;
  const request={index:run.index+1,seed:run.seed,protocolVersion:2,qualityVersion:1,
    remembered,director:auto,generationMode:'ai'};
  assert.equal(devicePreview(run,remembered,'en').label,'Budget and reset');
  const generated=async body=>{
    const {design}=await generateRoom(body);
    const level=await generateRoom(body,{provider:{modelName:'fixture',
      async planPuzzle(){return design},async draw(){return deviceRecipe}}});
    assert.equal(level.source,'model');
    return level;
  };
  for(const stale of [false,true]){
    let candidate,fallback=false;
    const {level,nextRun}=await advanceRun(run,request,{
      generateRemote:async body=>{
        candidate=await generated(stale?{...body,director:{version:1,mode:'timed'}}:body);
        return candidate;
      },
      generateOffline:body=>{fallback=true;return generateRoom(body)}
    });
    assert.equal(candidate?.source,'model');
    assert.equal(Boolean(candidate.quality.resetRequired),!stale);
    assert.equal(fallback,stale);
    assert.equal(level.source,stale?'offline':'model');
    assert(level.quality.resetRequired&&level.quality.tags.includes('resource'));
    assert(replay(nextRun.room,level.solution,nextRun.startFact).state.won);
  }
});
