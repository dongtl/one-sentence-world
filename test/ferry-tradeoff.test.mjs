// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,findSolution,replay} from '../app/game/engine.mjs';
import {planWalk} from '../app/game/navigation.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {ferryRun,gardenRun} from '../app/web/offline-demo.mjs';
import {ferryDecision,ferrySnapshot,compareFerry,turnDifference} from '../app/web/ferry-tradeoff.mjs';

function tap(run,number){
  const {room,current}=run,device=room.objects[number-1];
  const at=planWalk(room,current,device.at,true).arrival;
  const result=advance(room,at,{type:'interact',id:device.id});
  assert(result.changed);
  run.current=result.state;
}
function choice(field){
  const run=ferryRun();
  for(const n of field==='water'?[3,6]:[4,5,7])tap(run,n);
  return run;
}

for(const [field,here] of [['water',[10,23]],['power',[15,28]]]){
  test('Compare both '+field+' exits through automatic offline progression without consuming a turn',async()=>{
    const run=choice(field);
    run.latestPhrase='private';run.verification.attempts=[{detail:'private'}];
    const original=structuredClone(run),facts=[];
    assert.deepEqual(ferryDecision(run),{field,follow:true});
    const snapshot=ferrySnapshot(run);
    assert(!JSON.stringify(snapshot).includes('private'));
    const result=await compareFerry(snapshot,async body=>{
      assert.equal(body.generationMode,'offline');
      assert.deepEqual(body.director,{mode:'auto',version:1});
      facts.push([body.remembered.definition.field,body.remembered.value]);
      return generateRoom(body);
    });
    assert.deepEqual(facts,[[field,2],[field,3]]);
    assert.deepEqual(result,{here,next:[35,17]});
    assert.equal(turnDifference(result),5);
    assert.deepEqual(run,original);
  });
}
test('The other side of the same tester reverses the answer. A tie stays a tie',async()=>{
  const run=ferryRun(),{room,startFact}=run;
  const route=findSolution({...room,exit:{...room.exit,when:[...room.exit.when,['power','=',2]]}},startFact).actions;
  const i=route.findIndex(a=>a.id===room.objects[6].id);
  run.current=replay(room,route.slice(0,i+1),startFact).state;
  assert.deepEqual([run.current.x,run.current.y],[6,5]);
  const results=await compareFerry(ferrySnapshot(run));
  assert.deepEqual(results,{here:[11,32],next:[35,17]});
  assert.equal(turnDifference(results),-3);
  assert.equal(turnDifference({here:[11,29],next:[35,17]}),0);
});
test('Device walks can cost more than optimal footwork. Keep the two estimates distinct',async()=>{
  const run=choice('water');
  run.current=planWalk(run.room,run.current,[7,3]).arrival;
  const direct=structuredClone(run);
  tap(direct,7);tap(direct,8);
  const finish=planWalk(direct.room,direct.current,direct.room.exit.at).arrival;
  assert(finish.won);
  assert.equal(finish.turn-run.current.turn,8);
  const result=await compareFerry(ferrySnapshot(run));
  assert.deepEqual(result,{here:[8,19],next:[35,17],shortest:{here:[6,19],next:[35,17]}});
  assert.equal(turnDifference(result),7);
  assert.equal(turnDifference(result.shortest),5);
});
test('Signing on the exit finishes without another walk',async()=>{
  const base=gardenRun(),remembered={...base.startFact,value:1};
  const history=[0,1].map(()=>({...base.puzzleHistory[0],family:'sequence',profile:'reset+resource'}));
  const level=await generateRoom({protocolVersion:2,qualityVersion:1,index:10,seed:377113,
    remembered,history,library:{},director:{version:1,mode:'auto'}});
  const {room}=level;
  const run={room,verification:level,index:10,puzzleHistory:[],current:replay(room,[],remembered).state};
  tap(run,4);tap(run,7);
  const before=run.current.turn;
  const result=await compareFerry(ferrySnapshot(run));
  tap(run,5);tap(run,6);tap(run,8);
  assert(run.current.won);
  assert.equal(result.here[1],run.current.turn-before);
});
test('Offer only while a real unit can be spent in the certified built-in fork',()=>{
  const run=ferryRun();
  for(const [n,offered] of [[3,false],[6,false],[5,true],[5,false],[7,true],[8,false]]){
    assert.equal(Boolean(ferryDecision(run)),offered);
    tap(run,n);
  }
  assert.equal(ferrySnapshot(run),null);
  for(const change of [
    r=>{r.verification.source='model'},r=>{delete r.verification.quality.ferry},
    r=>{r.current.values.water=2},r=>{r.verification.design.devices[0].key='other'}
  ]){
    const other=choice('water');change(other);assert.equal(ferryDecision(other),null);
  }
});
test('Exhausted history and final room skip generation. Reject an impossible pair',async()=>{
  for(const change of [r=>{r.puzzleHistory=[]},r=>{r.index=1000000}]){
    const run=choice('water');change(run);let called=false;
    assert.deepEqual(ferryDecision(run),{field:'water',follow:false});
    const result=await compareFerry(ferrySnapshot(run),()=>{called=true});
    assert.deepEqual(result,{here:[10,23]});assert(!called);
  }
  const run=choice('water');
  run.room.objects[4].actions=[];
  assert.equal(await compareFerry(ferrySnapshot(run)),null);
});
test('A failed or mismatched second generation never exposes a half comparison',async()=>{
  for(const broken of [()=>{throw Error('offline failure')},()=>({source:'model'})]){
    const run=choice('power'),payload=ferrySnapshot(run);
    const result=await compareFerry(payload,body=>body.remembered.value===2?generateRoom(body):broken());
    assert.deepEqual(result,{here:[15,28]});
  }
});

test('A verified pair of local costs is available before either next room finishes',async()=>{
  const received=[];
  const result=await compareFerry(ferrySnapshot(choice('power')),async body=>{
    received.push('generate');
    return generateRoom(body);
  },partial=>received.push(partial));
  assert.deepEqual(received,[{here:[15,28]},'generate','generate']);
  assert.deepEqual(result.next,[35,17]);
});
