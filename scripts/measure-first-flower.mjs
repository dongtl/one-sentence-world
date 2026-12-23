// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Reuse each actual greenhouse victory for all three choices. No storage or provider.
import assert from 'node:assert/strict';
import {captureFact} from '../app/game/facts.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {seedlingRun} from '../app/web/offline-demo.mjs';

const original=[20261204,29011,781045,930217,20032,904776,875813,353414,
  93711,538047,407721,716821,760654,899097,454272,813821];
const holdout=[0,1,2,255,31232,48109,380628,925717,20261225,20261226,0x80000000,0xffffffff];
const [option,...extra]=process.argv.slice(2);
if(extra.length||option!==undefined&&option!=='--holdout')throw Error('Usage: node scripts/measure-first-flower.mjs [--holdout]');
const seeds=option?holdout:original;
const results={seeds:seeds.length,rooms:0,timed:0,reset:0,requiredFlowers:0,matchingChargeOperations:0};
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
assert.equal(results.matchingChargeOperations,0);
console.log(JSON.stringify(results));
