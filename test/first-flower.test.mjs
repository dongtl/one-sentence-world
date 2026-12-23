// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {greenhouse} from '../app/game/rooms.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

const current=replay(greenhouse,findPlayableSolution(greenhouse).actions).state;
const plant=captureFact(greenhouse,current,'greenhouse_bloom');
const run=seed=>({formatVersion:2,seed,index:0,room:greenhouse,current,startFact:null,entryPhrase:'',latestPhrase:'',
  recent:[],puzzleHistory:[],undoHistory:[],assetLibrary:{},resetRecord:null});
const request=seed=>({index:1,seed,remembered:plant,protocolVersion:2,qualityVersion:1,history:[],
  generationMode:'offline',director:{version:1,mode:'auto'}});

test('only the original, blooming greenhouse seedling gets an opening promise at the automatic first exit',()=>{
  const req=request(20261204);
  assert.equal(directorTarget(req).usesBloom,true);
  assert.equal(directorTarget({...req,director:undefined}).usesBloom,undefined);
  assert.equal(directorTarget({...req,index:2}).usesBloom,undefined);
  for(const mode of ['exchange','routing','spatial','reset','timed']){
    const target=directorTarget({...req,director:{version:1,mode}});
    assert.equal(target.usesBloom,undefined);
    assert(target.tags.includes(mode));
  }
  for(const change of [{value:0},{sourceRoomId:'elsewhere'},{subject:{...plant.subject,kind:'lamp'}},
    ...Object.entries({subjectId:'other',property:'lit',field:'tree',id:'other',objectId:'lamp'})
      .map(([key,value])=>({definition:{...plant.definition,[key]:value}}))]){
    assert.equal(directorTarget({...req,remembered:{...plant,...change}}).usesBloom,undefined);
  }
  for(const [id,route] of [['resource_water','spatial'],['resource_power','timed']]){
    const target=directorTarget({...req,remembered:captureFact(greenhouse,current,id)});
    assert.equal(target.usesBloom,undefined);
    assert.equal(target.factRoute,route);
  }
});

for(const [seed,route] of [[20261204,'timed'],[29011,'reset']]){
  test('a greenhouse flower becomes necessary on the '+route+' route and only one new fact can leave',async()=>{
    const req=request(seed);
    const {level,nextRun}=await advanceRun(run(seed),req,{generateOffline:b=>generateRoom(b)});
    assert.equal(level.quality.bloomRoute,route);
    assert.equal(nextRun.verification.quality.bloomRoute,route);
    assert.equal(nextRun.verification.factRoute,route);
    assert.deepEqual(nextRun.greenhouseExit.state,current);
    assert.deepEqual(nextRun.startFact,plant);
    assert.equal(nextRun.puzzleHistory[0].bloomRoute,route);
    assert.equal(directorTarget({...req,history:nextRun.puzzleHistory}).usesBloom,undefined);
    const flower=level.room.objects.find(o=>o.id===plant.definition.objectId);
    assert.equal(flower.kind,'plant');
    assert.equal(flower.label,plant.subject.label);
    assert(flower.actions.length);
    assert.equal(level.solution.find(a=>a.type==='interact').id,flower.id);
    assert.deepEqual(missingEnglish(level.room),[]);
    assert.equal(findPlayableSolution(level.room).status,'unsolved');
    const passive={...level.room,objects:level.room.objects.map(o=>o===flower?{...o,actions:[]}:o)};
    assert.equal(findPlayableSolution(passive,plant).status,'unsolved');
    const played=replay(level.room,level.solution,plant);
    assert(played.valid&&played.state.won);
    const resets=level.solution.filter(a=>a.type==='restore');
    assert.equal(resets.length,route==='reset'?1:0);
    const outgoing=captureFact(level.room,played.state,level.factProof.next.definitionId);
    if(route==='reset'){
      assert.equal(resets[0].fact.definition.id,outgoing.definition.id);
      assert.equal(played.state.values.bloom,0);
    }else{
      const i=level.solution.findIndex(a=>a.type==='interact')+1;
      const timer=level.room.timers[0],ttl=level.room.fields[timer].max;
      const late=replay(level.room,[...level.solution.slice(0,i),...Array.from({length:ttl},()=>({type:'wait'})),
        ...level.solution.slice(i-1)],plant);
      assert(late.valid&&late.state.won,'Can collect again after missing the first window');
    }
    const follow=await advanceRun({...nextRun,current:played.state},{...req,index:2,remembered:outgoing},{generateOffline:b=>generateRoom(b)});
    assert.deepEqual(follow.nextRun.startFact,outgoing);
    assert(!follow.level.room.objects.some(o=>o.id===flower.id));
    assert(replay(follow.level.room,follow.level.solution,outgoing).state.won);
  });
}

test('a model cannot replace the seedling with another active device, including during local replay',async()=>{
  const req=request(29011);
  const good=(await generateRoom(req)).design;
  assert.equal(good.devices[0].kind,'memory');
  const bad=structuredClone(good);
  Object.assign(bad.devices[0],{kind:'lamp',label:{zh:'花灯',en:'Flower lamp'}});
  const calls=[];
  const provider={modelName:'offline-fixture',
    async planPuzzle(context){calls.push(context);return calls.length===1?bad:good},
    async draw(){return deviceRecipe}};
  const result=await generateRoom({...req,generationMode:'ai'},{provider});
  assert.equal(calls.length,2);
  assert(calls.every(c=>c.target.usesBloom&&c.target.factRoute==='reset'));
  assert.match(calls[1].feedbackEvidence.message,/继承的花/);
  assert.equal(result.source,'model');
  const {nextRun}=await advanceRun(run(req.seed),{...req,generationMode:'ai'},
    {generateRemote:async()=>result,generateOffline:()=>assert.fail('verified model was rejected')});
  assert.equal(nextRun.verification.quality.bloomRoute,'reset');
  const generic=await generateRoom({...req,director:undefined});
  assert.equal(generic.quality.bloomRoute,undefined);
  let replacements=0;
  const fallback=await advanceRun(run(req.seed),{...req,generationMode:'ai'},{
    generateRemote:async()=>({...generic,source:'model',director:req.director,
      provenance:{source:'model',model:'stale-fixture'},quality:result.quality}),
    generateOffline:b=>{replacements++;return generateRoom(b)}});
  assert.equal(replacements,1);
  assert.equal(fallback.level.quality.bloomRoute,'reset');
  assert.equal(fallback.level.source,'offline');
});
