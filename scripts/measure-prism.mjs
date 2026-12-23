// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Play the same lighthouse openings from both banks of the decision, offline.
import assert from 'node:assert/strict';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {captureFact,listMemoryFacts} from '../app/game/facts.mjs';
import {replay,restoreFact} from '../app/game/engine.mjs';
import {planWalk,walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {generateRoom} from '../app/game/harness.mjs';

const samples=[20261204,29011,781045,930217,20032,904776,875813,353414,93711,538047,407721,716821,760654,899097,454272,813821,
  0,1,2,255,31232,48109,380628,925717,20261225,20261226,0x80000000,0xffffffff];
const results={openings:0,towerCarries:0,topFirst:0,leftFirst:0,continuations:0,distinctPairs:0,activeMemories:0};
const offline={generateOffline:b=>generateRoom(b)};
async function carry(run,end,id){
  const remembered=captureFact(run.room,end,id);
  const result=await advanceRun({...run,current:end},{remembered,index:run.index+1,seed:run.seed,
    protocolVersion:2,qualityVersion:1,director:{version:1,mode:'auto'},generationMode:'offline'},offline);
  assert(replay(result.level.room,result.level.solution,remembered).state.won);
  const next=result.nextRun;
  next.order=result.level.solution.filter(a=>a.type==='interact').map(a=>next.room.objects.findIndex(o=>o.id===a.id)+1);
  return next;
}
for(const seed of samples){
  const initial=seedlingRun(seed);
  const shore=await carry(initial,initial.current,'resource_water');
  const light=shore.verification.quality.beacon?.light;
  if(!light)continue;
  results.openings++;
  const [boat,tower,wheel,net,pier]=shore.room.objects.slice(2);
  const fork=walkDevices(shore.room,shore.current,[boat,tower]);
  for(const [key,path] of [['resource_water',[wheel,tower,pier]],[light,[net,pier]]]){
    const restore=restoreFact(shore.room,fork,captureFact(shore.room,fork,key));
    const port=walkToExit(shore.room,walkDevices(shore.room,restore,path));
    assert(port?.won);
    const room3=await carry(shore,port,light);
    const {room,current,verification}=room3;
    const [lamp,split,upper,left,glass]=room.objects.slice(2);
    assert(verification.quality.prism&&lamp.id===tower.id);
    results.towerCarries++;
    for(const first of [0,1]){
      const aim=first===current.values[split.stateField]?upper:split;
      const end=walkToExit(room,walkDevices(room,current,[lamp,aim,glass,split,left,glass]));
      assert(end?.won);
      assert.deepEqual([end.values.water,end.values.power],first?[3,1]:[1,3]);
      results[first?'leftFirst':'topFirst']++;
      const choices=listMemoryFacts(room,end).map(fact=>fact.definition.id);
      assert.deepEqual(new Set(choices),new Set(['resource_water','resource_power',light,verification.factProof.next.definitionId]));
      const pair=[];
      for(const id of choices){
        const next=await carry(room3,end,id);
        assert(!next.verification.quality.prism);
        const quality=next.verification.quality;
        if(next.startFact.definition.type==='boolean'){
          const {room,current}=next,[source,control]=room.objects.slice(2);
          assert.equal(quality.deviceRoute,id===light?'tune':'echo');
          assert.equal(next.verification.impact.type,'required');
          assert(source.id===next.startFact.definition.objectId&&source.actions.length);
          assert(next.order.filter(n=>n===3).length>=2);
          if(id!==light){
            const back=planWalk(room,walkDevices(room,current,[source,control]),source.at,true);
            assert(back.arrival.values[room.timers[0]]>=2);
          }
          pair.push([room.title,quality.mechanics,quality.pattern,next.order.join('/')]);
          results.activeMemories++;
        }else assert.equal(quality.deviceRoute,undefined);
        results.continuations++;
      }
      assert.equal(pair.length,2);
      pair[0].forEach((v,i)=>assert.notEqual(v,pair[1][i]));
      results.distinctPairs++;
    }
  }
}
assert.equal(results.openings,16);
assert.equal(results.continuations,256);
assert.equal(results.distinctPairs,64);
console.log(JSON.stringify(results));
