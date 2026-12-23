// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {gardenRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {findPlayableSolution,findSolution,replay} from '../app/game/engine.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {puzzleTarget,readPuzzleHistory,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

const run=gardenRun();
run.current=replay(run.room,findPlayableSolution(run.room,run.startFact).actions,run.startFact).state;
const bloom=captureFact(run.room,run.current,run.verification.factProof.next.definitionId);
const request=seed=>({seed,index:17,protocolVersion:2,qualityVersion:1,director:{version:1,mode:'auto'},
  history:run.puzzleHistory,library:run.assetLibrary,remembered:bloom,generationMode:'offline'});
const routes=[[20261204,'timed'],[29011,'reset']];

test('only a blooming subject straight from a two-reserve finish earns the new automatic promise',()=>{
  for(const [seed,route] of routes){
    const req=request(seed);
    assert.equal(directorTarget(req).factRoute,route);
    assert.equal(directorTarget(req).usesBloom,true);
    const earlier={...run.puzzleHistory[0],tradeChoice:false,bloomRoute:route};
    const second=route==='timed'?'reset':'timed';
    assert.equal(directorTarget({...req,history:[earlier,...req.history]}).factRoute,second);
    for(const history of [[],[earlier],[earlier,{...earlier,bloomRoute:second},...req.history]]){
      assert.deepEqual(directorTarget({...req,history}),puzzleTarget({...req,history}));
    }
    for(const other of [{...bloom,value:0},{...bloom,definition:{...bloom.definition,property:'lit'}}]){
      assert.deepEqual(directorTarget({...req,remembered:other}),puzzleTarget(req));
    }
    const manual=directorTarget({...req,director:{version:1,mode:'routing'}});
    assert.equal(manual.usesBloom,undefined);
    assert(manual.requiresReversibleRouting);
  }
});

for(const [seed,route] of routes)test('real flower is required on the '+route+' route at late difficulty',async()=>{
  const req=request(seed);
  const {level,nextRun}=await advanceRun({...run,seed,index:16},req,{generateOffline:b=>generateRoom(b)});
  const {room,quality,solution}=level;
  const flower=room.objects.find(o=>o.id===bloom.definition.objectId);
  assert(flower.actions.length);
  assert.equal(flower.kind,bloom.subject.kind);
  assert.equal(flower.label,bloom.subject.label);
  assert.deepEqual(room.assets[flower.kind],bloom.subject.recipe);
  assert.deepEqual(missingEnglish(room),[]);
  assert.equal(solution.find(a=>a.type==='interact').id,flower.id);
  assert.equal(nextRun.verification.factRoute,route);
  assert.equal(nextRun.verification.quality.bloomRoute,route);
  assert.equal(readPuzzleHistory(nextRun.puzzleHistory).at(-1).bloomRoute,route);
  assert(quality.decisions>=2&&quality.minInteractions>=4);
  assert.equal(findPlayableSolution(room).status,'unsolved');
  assert.equal(findPlayableSolution({...room,objects:room.objects.map(o=>o===flower?{...o,actions:[]}:o)},bloom).status,'unsolved');
  assert(replay(room,solution,bloom).state.won);
  if(route==='reset'){
    assert(quality.resetRequired);
    assert.equal(findSolution(room,bloom).status,'unsolved');
    assert.equal(solution.find(a=>a.type==='restore').fact.definition.id,level.factProof.next.definitionId);
  }else{
    assert(quality.raceWindows>0);
    assert.equal(quality.resets,0);
    const pickup=solution.findIndex(a=>a.id===flower.id);
    const late=[...solution.slice(0,pickup+1),...Array(room.fields[room.timers[0]].max).fill({type:'wait'})];
    const expired=replay(room,late,bloom);
    assert(expired.valid);
    assert.equal(expired.state.values[room.timers[0]],0);
    const retry=findSolution(room,bloom,{initialState:expired.state});
    assert.equal(retry.status,'solved');
    assert(replay(room,[...late,...retry.actions],bloom).state.won);
  }
  for(const mutate of [d=>{d.devices[0].at=[3,3]},d=>{d.devices[1].kind='memory'},d=>{d.outgoing.device=d.devices[0].key}]){
    const design=structuredClone(level.design);mutate(design);
    assert.throws(()=>compilePuzzle(design,req),/memory/);
  }
});

test('designer receives only the applicable memory device and repair contract',async()=>{
  const messages=[];
  const provider=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    messages.push(JSON.parse(init.body).messages);
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  for(const [seed] of routes){
    const req=request(seed);
    await provider.planPuzzle({...req,target:directorTarget(req)});
  }
  for(const [system,payload] of messages){
    assert.match(system.content,/kind:"memory"/);
    assert(JSON.parse(payload.content).programGuide.objectKinds.includes('memory'));
    assert.doesNotMatch(system.content,/retain that resource/);
  }
  assert.match(messages[0][0].content,/pollen/i);
  assert.match(messages[1][0].content,/seed vault/i);
});

test('a model must use the flower itself and cannot substitute a generic active station',async()=>{
  for(const [seed] of routes){
    const req=request(seed),target=directorTarget(req);
    const good=(await generateRoom(req)).design;
    const bad=structuredClone(good);
    Object.assign(bad.devices[0],{kind:'lamp',label:{zh:'替代灯',en:'Spare lamp'}});
    if(target.factRoute==='timed')bad.devices[0].at=[3,1];
    const calls=[];
    const level=await generateRoom({...req,generationMode:'ai'},{provider:{modelName:'fixture',
      async planPuzzle(c){calls.push(c);return calls.length===1?bad:good},async draw(){return deviceRecipe}}});
    assert.equal(calls.length,2);
    assert.match(calls[1].feedbackEvidence.message,/继承的花/);
    assert.equal(calls[1].feedbackEvidence.resetPlan?.retainedResource,undefined);
    assert.equal(level.source,'model');
    assert.equal(level.quality.bloomRoute,target.factRoute);
    const drawn=level.room.assets[level.room.objects.find(o=>o.id===level.factProof.next.objectId).kind];
    assert.deepEqual(drawn.active,deviceRecipe.active);
    assert(replay(level.room,level.solution,bloom).state.won);
    if(target.factRoute==='reset'){
      assert.deepEqual(level.solution.find(a=>a.type==='restore').fact.subject.recipe,drawn);
    }
  }
});

test('a one-shot timer that strands the player after wilting fails review',async()=>{
  const req=request(20261204),target=directorTarget(req);
  const draft=(await generateRoom(req)).design;
  for(const action of draft.devices[0].actions)action.set.memory=0;
  const {room}=compilePuzzle(draft,req);
  const direct=findSolution(room,bloom);
  assert.equal(direct.status,'solved');
  assert.throws(()=>reviewPuzzle(room,bloom,direct.actions,{target:{...target,minDecisions:0}}),/倒计时/);
});

test('local verification rejects an ordinary room masquerading as a flower promise',async()=>{
  const req=request(29011);
  let replaced=0;
  const {level}=await advanceRun({...run,seed:req.seed,index:16},{...req,generationMode:'ai'},{
    async generateRemote(body){
      const remote=await generateRoom({...body,history:[]});
      remote.quality.bloomRoute='reset';
      return remote;
    },
    async generateOffline(body){replaced++;return generateRoom(body)}
  });
  assert.equal(replaced,1);
  assert.equal(level.quality.bloomRoute,'reset');
});

test('dense histories skip an exhausted flower profile instead of retrying the same room',()=>{
  for(const [seed,route] of routes){
    const req=request(seed),entry=run.puzzleHistory[0];
    const profile=route==='timed'?'resource+routing+timed':'ordering+reset+resource+routing';
    const history=[entry,...Array(6).fill({...entry,profile,tradeChoice:false}),entry];
    assert.equal(directorTarget({...req,history}).factRoute,route==='timed'?'reset':'timed');
  }
});

test('each stand-alone demo loads the actual garden flower through a verified offline transition',async()=>{
  const demos=await import('../app/web/offline-demo.mjs');
  for(const [name,route] of [['pollenRun','timed'],['winterRun','reset']]){
    assert.equal(typeof demos[name],'function');
    const example=await demos[name]();
    assert.equal(example.verification.quality.bloomRoute,route);
    assert.equal(example.verification.source,'offline');
    assert.equal(example.puzzleHistory.at(-2).tradeChoice,true);
    assert.equal(example.index,2);
    assert.equal(example.startFact.definition.property,'bloom');
    assert.equal(example.current.turn,0);
  }
});

test('the jar and vault are drawn separately from ordinary controls and survive another carry',async()=>{
  const art=[];
  for(const [seed] of routes){
    const req=request(seed);
    const {nextRun:next,level}=await advanceRun({...run,seed,index:16},req,{generateOffline:b=>generateRoom(b)});
    next.current=replay(level.room,level.solution,bloom).state;
    const outgoing=captureFact(level.room,next.current,level.factProof.next.definitionId);
    const recipe=outgoing.subject.recipe;
    assert.equal(recipe.role,'other');
    assert.notDeepEqual(recipe.idle,recipe.active);
    assert(recipe.active.some(part=>part[5]==='amber'));
    const {nextRun:carried}=await advanceRun(next,{...req,index:18,remembered:outgoing},{generateOffline:b=>generateRoom(b)});
    assert.deepEqual(carried.room.assets[outgoing.subject.kind],recipe);
    assert.equal(carried.current.values[outgoing.definition.field],1);
    art.push(recipe);
  }
  assert.notDeepEqual(art[0].active.map(p=>p[0]),art[1].active.map(p=>p[0]));
});

test('the garden loop does not just postpone the same prism return by one room',async()=>{
  const {winterRun}=await import('../app/web/offline-demo.mjs');
  const current=await winterRun();
  current.current=replay(current.room,findPlayableSolution(current.room,current.startFact).actions,current.startFact).state;
  const remembered=captureFact(current.room,current.current,current.verification.factProof.next.definitionId);
  const entry=current.puzzleHistory[0];
  const history=[{...entry,profile:'spatial+resource',family:'crossing'},...current.puzzleHistory];
  const visits=new Set();
  for(const seed of [391,392,393,394]){
    const req={...request(seed),remembered,history,library:current.assetLibrary};
    const target=directorTarget(req);
    const level=await generateRoom(req);
    assert(target.tags.every(t=>level.quality.tags.includes(t)));
    assert.equal(findPlayableSolution(level.room).status,'unsolved');
    visits.add(level.quality.pattern);
  }
  assert(visits.size>=3,JSON.stringify([...visits]));
});

test('a slower victory via expired pollen invalidates a genuine fast delivery',async()=>{
  const req=request(20261204),target=directorTarget(req);
  const draft=(await generateRoom(req)).design;
  draft.fields.collected={start:0,max:1,label:{zh:'已采过粉',en:'Collected once'}};
  for(const pick of draft.devices[0].actions)pick.set.collected=1;
  for(const id of ['dew','sun'])draft.devices[3].actions.push({
    when:[['collected','=',1],['pollen','=',0],[id,'=',0]],set:{[id]:1},add:{},text:{zh:'过期授粉',en:'Deliver expired pollen.'}
  });
  const {room}=compilePuzzle(draft,req);
  const direct=findSolution(room,bloom);
  assert.equal(direct.status,'solved');
  assert.equal(direct.actions.filter(a=>a.type==='interact').length,4);
  const fast=reviewPuzzle(room,bloom,direct.actions,{target:{...target,usesBloom:false}});
  assert.equal(fast.raceWindows,1);
  assert.throws(()=>reviewPuzzle(room,bloom,direct.actions,{target}),/倒计时/);
});

test('a preview that runs out of search budget warns without asserting a loss',async()=>{
  const {resetWarning}=await import('../app/web/presentation.mjs');
  assert.equal(typeof resetWarning,'function');
  const {room}=await generateRoom(request(20261204));
  const flower={quality:{bloomRoute:'timed'}};
  assert.match(resetWarning(room,bloom,flower,'zh-CN',1),/无法确认/);
  assert.match(resetWarning(room,bloom,flower,'en',1),/could not verify/);
  assert.equal(resetWarning(room,bloom,flower,'en'),null);
  const water=captureFact(room,replay(room,[],bloom).state,'resource_water');
  assert.match(resetWarning(room,water,flower,'en'),/cannot win/);
});
