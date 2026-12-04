// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {generateRoom} from '../app/game/harness.mjs';
import {replay,findSolution} from '../app/game/engine.mjs';
import {puzzleTarget} from '../app/game/puzzle-quality.mjs';
import {proceduralDrawings} from '../app/game/puzzle-synthesis.mjs';
import {validateAssetLibrary} from '../app/game/schema.mjs';
import {puzzleFact,choiceProgram} from './helpers/puzzle-fixtures.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {once} from 'node:events';
import {createGameServer} from '../server.mjs';
import {captureFact} from '../app/game/facts.mjs';
const request=extra=>({protocolVersion:2,qualityVersion:1,index:1,seed:781045,remembered:puzzleFact(),...extra});

test('reset challenge delivers a provably reset-required room with a truthful outgoing fact',async()=>{
  const level=await generateRoom(request({director:{version:1,mode:'reset'}}));
  assert.equal(level.quality.resetRequired,true);assert.equal(level.quality.family,'reset');assert(level.quality.resets>=1);
  assert.equal(findSolution(level.room,puzzleFact()).status,'unsolved');assert(replay(level.room,level.solution,puzzleFact()).state.won);
  assert(level.factProof.next);
});
test('crossing challenge changes actual traversed terrain rather than only room labels',async()=>{
  const level=await generateRoom(request({director:{version:1,mode:'spatial'}}));let crossed=false;
  assert.equal(level.quality.family,'crossing');assert(level.quality.tags.includes('spatial'));
  const result=replay(level.room,level.solution,puzzleFact(),step=>{if(level.room.grid[step.state.y][step.state.x]==='~')crossed=true;});
  assert(result.state.won&&crossed);assert(level.room.water.length);
});
test('required-reset grammar accepts every water/power value and a true false-valued object fact',async()=>{
  const won=replay(greenhouse,findSolution(greenhouse,null,{withRestore:true}).actions).state;
  const facts=[{...puzzleFact(),value:0},...['water','power'].flatMap(field=>[0,1,2,3].map(value=>captureFact(greenhouse,{...won,values:{...won.values,[field]:value}},'resource_'+field)))];
  for(const remembered of facts){const level=await generateRoom(request({seed:32,remembered,director:{version:1,mode:'reset'}}));
    assert.equal(level.quality.resetRequired,true,remembered.definition.field+'='+remembered.value);assert(replay(level.room,level.solution,remembered).state.won);}
});
test('auto director reacts to repeated macro families, not only changed numeric fingerprints',()=>{
  const history=Array.from({length:8},(_,i)=>({v:1,mechanics:i.toString(16).padStart(16,'0'),strategy:(i+80).toString(16).padStart(16,'0'),
    profile:i%2?'resource+routing+ordering':'resource+exchange',family:i%2?'routing':'sequence',interactions:4,decisions:1,tier:1,title:'Prior challenge'}));
  const target=puzzleTarget({index:9,seed:781045,history});assert(target.tags.some(tag=>['reset','spatial'].includes(tag)));
});
test('semantic procedural drawings have different recognizable silhouettes and visible states',()=>{
  const drawings=proceduralDrawings({crystal:{role:'control',description:'折光棱镜封印 Prism'},coil:{role:'control',description:'蓄能线圈 Coil'},gate:{role:'control',description:'水道闸门 Gate'}},{seed:7,index:2});
  validateAssetLibrary(drawings);assert.equal(new Set(Object.values(drawings).map(recipe=>JSON.stringify(recipe.idle))).size,3);
  for(const recipe of Object.values(drawings)){assert(recipe.idle.length>=4);assert.notDeepEqual(recipe.idle,recipe.active);}
});
test('explicit offline generation invokes neither planner nor drawing model',async()=>{
  let calls=0;const level=await generateRoom(request({generationMode:'offline'}),{provider:{async planPuzzle(){calls++;throw Error('must not call')},async draw(){calls++;throw Error('must not call')}}});
  assert.equal(calls,0);assert.equal(level.source,'offline');
});
test('offline player selection bypasses remote generation and preserves real offline provenance',async()=>{
  const req=request({generationMode:'offline'}),level=await generateRoom(req),current=replay(greenhouse,findSolution(greenhouse,null,{withRestore:true}).actions).state;
  const run={formatVersion:2,index:0,seed:req.seed,room:greenhouse,current,recent:[],puzzleHistory:[],assetLibrary:{}};let remoteCalls=0;
  const result=await advanceRun(run,req,{generateRemote:async()=>{remoteCalls++;throw Error('must not call')},generateOffline:async()=>level});
  assert.equal(remoteCalls,0);assert.equal(result.level.source,'offline');assert.equal(run.index,0);
});
test('design revision receives bounded structured engine feedback in addition to prose',async()=>{
  const seen=[];const broken=choiceProgram();broken.devices.find(device=>device.key==='output').actions[0].set={};
  const level=await generateRoom(request(),{provider:{async planPuzzle(context){seen.push(context.feedbackEvidence);return seen.length===1?broken:choiceProgram()},async draw(){return deviceRecipe;}}});
  assert.equal(level.source,'model');assert.equal(seen[1].kind,'compile');assert(seen[1].message.length<=1200);
});
test('HTTP offline selection never spends a model call and rejects unknown generation modes',async()=>{
  let calls=0;const records=[],server=createGameServer({provider:{modelName:'must-not-call',async planPuzzle(){calls++;throw Error('must not call')},async draw(){calls++;throw Error('must not call')}},generationLogger:record=>{records.push(record);return true}}).listen(0,'127.0.0.1');
  await once(server,'listening');const url='http://127.0.0.1:'+server.address().port+'/api/next';
  try{const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request({generationMode:'offline'}))});
    assert.equal(response.status,200);assert.equal((await response.json()).source,'offline');assert.equal(calls,0);assert.equal(records[0].model,null);
    const invalid=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request({generationMode:'typo'}))});assert.equal(invalid.status,400);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
