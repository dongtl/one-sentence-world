// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Reuse each actual greenhouse victory for all three choices. No storage or provider.
import assert from 'node:assert/strict';
import {captureFact} from '../app/game/facts.mjs';
import {findPlayableSolution,replay,restoreFact} from '../app/game/engine.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';

const original=[20261204,29011,781045,930217,20032,904776,875813,353414,
  93711,538047,407721,716821,760654,899097,454272,813821];
const holdout=[0,1,2,255,31232,48109,380628,925717,20261225,20261226,0x80000000,0xffffffff];
const [option,...extra]=process.argv.slice(2);
if(extra.length||option!==undefined&&option!=='--holdout')throw Error('Usage: node scripts/measure-first-flower.mjs [--holdout]');
const seeds=option?holdout:original;
const results={seeds:seeds.length,rooms:0,timed:0,reset:0,requiredFlowers:0,matchingChargeOperations:0,
  chargeChains:0,wonAfterFiveWaits:0,deliveries:0,beacon:0,ferry:0,waterFinishes:0};
for(const seed of seeds){
  const start=seedlingRun(seed);
  assert(start.current.won);
  const moves=[];
  for(const id of ['resource_water','resource_power','greenhouse_bloom']){
    const remembered=captureFact(start.room,start.current,id);
    const request={index:1,seed,remembered,protocolVersion:2,qualityVersion:1,generationMode:'offline',director:{version:1,mode:'auto'}};
    const {level,nextRun}=await advanceRun(start,request,{generateOffline:body=>generateRoom(body)});
    const {room,solution,quality}=level;
    const result=replay(room,solution,remembered);
    assert(result.valid&&result.state.won);
    assert.equal(level.impact.type,'required');
    assert.deepEqual(nextRun.greenhouseExit.state,start.current);
    const operations=solution.filter(a=>a.type==='interact').map(a=>room.objects.find(o=>o.id===a.id).label);
    moves.push(operations);
    results.rooms++;
    if(id==='resource_water'){
      const {current}=nextRun;
      if(quality.beacon){
        results.beacon++;
        const [pilot,tower,wheel,net,pier]=room.objects.slice(2);
        const fork=walkDevices(room,current,[pilot,tower]);
        for(const [keep,path,w,p] of [['resource_water',[wheel,tower,pier],0,3],[quality.beacon.light,[net,pier],3,0]]){
          const reset=restoreFact(room,fork,captureFact(room,fork,keep));
          const finish=walkToExit(room,walkDevices(room,reset,path));
          assert(finish?.won);
          assert.deepEqual([finish.values.water,finish.values.power],[w,p]);
          results.waterFinishes++;
        }
      }else{
        assert(quality.ferry);
        results.ferry++;
        const [first,second,signal,lift,test,receipt]=room.objects.slice(2);
        for(const home of [true,false])for(const full of [true,false]){
          const path=[home?first:second,...(home?[]:[signal]),home?lift:test,...(full?[signal]:[]),home?test:lift,receipt];
          const finish=walkToExit(room,walkDevices(room,current,path));
          assert(finish?.won);
          assert.equal(finish.values[home?'water':'power'],full?3:2);
          results.waterFinishes++;
        }
      }
    }
    if(id==='resource_power'){
      const [send,direct,relay,far,sign]=room.objects.slice(2);
      if(quality.productionChain)results.chargeChains++;
      const fired=solution.findIndex(a=>a.type==='interact')+1;
      const late=replay(room,[...solution.slice(0,fired),...Array(5).fill({type:'wait'}),...solution.slice(fired)],remembered);
      if(late.valid&&late.state.won)results.wonAfterFiveWaits++;
      const balances=[];
      for(const path of [[send,direct,sign],[send,relay,far,sign]]){
        const finish=walkToExit(room,walkDevices(room,nextRun.current,path));
        assert(finish?.won);
        balances.push([finish.values.water,finish.values.power]);
        results.deliveries++;
      }
      assert.deepEqual(balances.sort(),[[1,3],[3,1]]);
    }
    if(id!=='greenhouse_bloom'){
      assert.equal(nextRun.verification.factRoute,id==='resource_water'?'spatial':'timed');
      continue;
    }
    const flower=room.objects.find(o=>o.id===remembered.definition.objectId);
    assert(flower.actions.length&&operations.includes(flower.label));
    const disabled={...room,objects:room.objects.map(o=>o===flower?{...o,actions:[]}:o)};
    assert.equal(findPlayableSolution(disabled,remembered).status,'unsolved');
    assert(['timed','reset'].includes(quality.bloomRoute));
    results[quality.bloomRoute]++;
    results.requiredFlowers++;
  }
  if(JSON.stringify(moves[1])===JSON.stringify(moves[2]))results.matchingChargeOperations++;
}
assert(results.timed&&results.reset);
assert(results.beacon&&results.ferry);
assert.equal(results.matchingChargeOperations,0);
assert.equal(results.chargeChains,0);
assert.equal(results.wonAfterFiveWaits,0);
console.log(JSON.stringify(results));
