// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ferryRun,gardenRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {advance,findSolution,findPlayableSolution,replay} from '../app/game/engine.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {directorLabel,directorTarget,resourceRoute} from '../app/game/director.mjs';
import {cargoGuide} from '../app/web/cargo-guide.mjs';
import {inspectMarker,resetWarning} from '../app/web/presentation.mjs';
import {paintDevice} from '../app/web/visuals.mjs';
import {readPuzzleHistory,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
import {planWalk} from '../app/game/navigation.mjs';

function delivery(field,value,seed=20261204,index=2){
  const run=ferryRun(),{room,startFact}=run;
  const exit={...room.exit,when:[...room.exit.when,[field,'=',value]]};
  const finish=findSolution({...room,exit},startFact);
  run.current=replay(room,finish.actions,startFact).state;
  assert(run.current.won);
  run.seed=seed;run.index=index-1;
  const remembered=captureFact(room,run.current,'resource_'+field);
  const request={index,seed,remembered,protocolVersion:2,qualityVersion:1,generationMode:'offline',director:{version:1,mode:'auto'}};
  return {run,request,body:{...request,history:run.puzzleHistory,library:run.assetLibrary,recent:run.recent}};
}
const visits=actions=>actions.filter(a=>a.type==='interact').map(a=>a.id);
test('express reports actual availability and neither tuning instrument looks like the return bell',async()=>{
  for(const field of ['water','power']){
    const {nextRun:run}=await follow(field,3);
    const {room,current}=run,[fast,,bell,boost]=room.objects.slice(2);
    const paint=(object,extra)=>{
      const strokes=[];
      const ctx=new Proxy({},{get:(_,key)=>(...args)=>strokes.push([key,...args]),
        set:(_,key,value)=>{strokes.push([key,value]);return true}});
      paintDevice(ctx,room,object,current.values,'paper',null,extra);
      return strokes;
    };
    const art=run.verification.quality.cargo;
    assert.notDeepEqual(paint(bell,art),paint(boost,art));
    for(const object of [fast,bell,boost])assert.notDeepEqual(paint(object,art),paint(object));
    assert.equal(inspectMarker(room,current,fast.id).status,'可操作');
    assert.equal(inspectMarker(room,{...current,values:{...current.values,[field]:2}},fast.id).status,'条件未满足');
  }
});
test('the verified badge names the contract, and a bad doubling choice points to undo',async()=>{
  const {nextRun:run}=await follow('power',3);
  const move=n=>{
    const device=run.room.objects[n-1];
    const walk=planWalk(run.room,run.current,device.at,true);
    const result=advance(run.room,walk.arrival,{type:'interact',id:device.id});
    assert(result.changed);run.current=result.state;
  };
  move(3);move(7);
  assert.equal(cargoGuide(run,true).phase,'tune');
  move(6);
  assert.match(cargoGuide(run,true).status,/undo/i);
  assert.match(cargoGuide(run,false).status,/撤销/);
  assert.match(directorLabel('cargo','en'),/shortcut/i);
  assert.match(directorLabel('cargo','zh-CN'),/捷径/);
});
test('hand wheel repetition cannot win alone and spending fewer supplies still offers an exact finish',async()=>{
  for(const field of ['water','power'])for(const seed of [8731,8732]){
    const {level,nextRun}=await follow(field,2,seed,12);
    const {room}=level;
    const {startFact}=nextRun;
    const boost=room.objects[5];
    const manualOnly={...room,objects:room.objects.map(o=>o.id===boost.id?{...o,actions:[]}:o)};
    assert.equal(findPlayableSolution(manualOnly,startFact).status,'unsolved',field+' bypass');
    const saved=findSolution({...room,exit:{...room.exit,when:[...room.exit.when,[field,'>=',1]]}},startFact);
    assert.equal(saved.status,'solved');
    const replayed=replay(room,saved.actions,startFact);
    assert(replayed.valid&&replayed.state.won);
    assert.equal(replayed.state.values[field],1);
    assert(saved.actions.length>level.solution.length);
  }
});
async function follow(...args){
  const {run,request}=delivery(...args);
  return advanceRun(run,request,{generateOffline:b=>generateRoom(b)});
}

test('both ferry amounts earn the same playable board, only the third unit buys a shortcut',async()=>{
  for(const field of ['water','power'])for(const [seed,index] of [[20261204,2],[8713,21]]){
    const normal=await follow(field,2,seed,index),full=await follow(field,3,seed,index);
    const {level,nextRun}=full;
    const proof=nextRun.verification.quality.cargo;
    assert(proof,field+' shortcut missing');
    assert.equal(nextRun.verification.factRoute,'cargo');
    assert.deepEqual(proof,normal.level.quality.cargo);
    assert.equal(proof.field,field);
    assert.deepEqual(normal.level.room,level.room);
    assert.equal(proof.manualTurns,normal.level.solution.length);
    assert.equal(proof.expressTurns,level.solution.length);
    assert(proof.manualTurns-proof.expressTurns>=8);
    assert(visits(normal.level.solution).length>=visits(level.solution).length+2);
    assert.equal(visits(normal.level.solution)[0],proof.manual);
    assert.equal(visits(level.solution)[0],proof.express);
    const charge=replay(level.room,level.solution.slice(0,level.solution.findIndex(a=>a.type==='interact')+1),nextRun.startFact);
    assert.equal(charge.state.values[field],2);
    const optional=replay(level.room,normal.level.solution,nextRun.startFact);
    assert(optional.valid&&optional.state.won);
    assert.equal(optional.state.values[field],1+replay(level.room,normal.level.solution,normal.nextRun.startFact).state.values[field]);
    assert(!replay(level.room,level.solution,normal.nextRun.startFact).state.won);
    assert.equal(findPlayableSolution(level.room).status,'unsolved');
    for(const r of [normal,full]){
      assert.deepEqual(missingEnglish(r.level.room),[]);
      assert.equal(r.level.impact.type,'required');
      assert(r.level.quality.minInteractions>=4&&r.level.quality.decisions>=2);
      assert.equal(r.nextRun.puzzleHistory.at(-1).cargoField,field);
      const {run,warning}=loadSavedRun({getItem:()=>JSON.stringify(r.nextRun)},{freshRun:()=>assert.fail('save discarded')});
      assert(!warning);assert.deepEqual(run.current,r.nextRun.current);
    }
  }
});

test('only the previous certified ferry and an unspent automatic offer enable this challenge',()=>{
  const {run,body}=delivery('power',3);
  const [last]=body.history,original=directorTarget(body);
  assert.equal(original.factRoute,'cargo');
  assert.equal(resourceRoute(body.remembered,body.history),'cargo');
  const used={...last,ferryChoice:false,cargoField:'power'};
  for(const history of [[],[{...last,ferryChoice:'true'}],[last,{...last,ferryChoice:false}],[used,last]]){
    assert.notEqual(directorTarget({...body,history}).factRoute,'cargo');
  }
  assert.equal(directorTarget({...body,history:[{...used,cargoField:'water'},last]}).factRoute,'cargo');
  for(const profile of ['ordering+resource+routing','ordering+resource']){
    const crowded=Array.from({length:7},()=>({...last,profile,ferryChoice:false}));
    assert.notEqual(directorTarget({...body,history:[...crowded,last]}).factRoute,'cargo');
  }
  assert(!readPuzzleHistory([{...used,cargoField:'fake'}])[0].cargoField);
  assert.notEqual(directorTarget({...body,director:{version:1,mode:'timed'}}).factRoute,'cargo');
  for(const value of [0,1])assert.notEqual(directorTarget({...body,remembered:{...body.remembered,value}}).factRoute,'cargo');
  const receipt=captureFact(run.room,run.current,run.room.memoryFacts.at(-1).id);
  assert.notEqual(directorTarget({...body,remembered:receipt}).factRoute,'cargo');
});

test('a free ride, inaccessible manual route, false time saving or an express bypass on two cannot earn a shortcut',async()=>{
  const {body}=delivery('water',3);
  const target=directorTarget(body),level=await generateRoom(body);
  assert(level.quality.cargo);
  for(const edit of [
    ([fast])=>{fast.actions[0].add={}},
    ([fast,manual])=>{manual.actions[0].add={water:-1}},
    ([fast,manual])=>{fast.actions[0].when=fast.actions[0].when.filter(c=>c[0]!==Object.keys(manual.actions[0].set)[0])},
    ([,manual])=>{manual.actions[0].when.push(['water','=',2])},
    ([fast])=>{fast.actions[0].when=fast.actions[0].when.filter(c=>c[0]!=='water')},
    ([,manual,remote])=>{manual.at=[3,4];remote.at=[4,3]},
    ([,manual,remote])=>{remote.actions[0].set.water=3}
  ]){
    const room=structuredClone(level.room);
    edit(room.objects.slice(2));
    const result=findSolution(room,body.remembered);
    assert.equal(result.status,'solved');
    assert.throws(()=>reviewPuzzle(room,body.remembered,result.actions,{target}),/捷径/);
  }
});

test('a long walk cannot disguise a full manual trip with as few operations as express',async()=>{
  const {body}=delivery('water',3);
  const level=await generateRoom(body),room=structuredClone(level.room);
  const [fast,manual,,,wheel]=room.objects.slice(2);
  const flag=key=>Object.keys(key)[0];
  const ready=flag(fast.actions[0].set),leg=flag(manual.actions[0].set);
  const dial=Object.keys(wheel.actions[0].add).find(id=>wheel.actions[0].add[id]===1);
  manual.actions.push({when:[[ready,'=',1],[leg,'=',2],[dial,'=',0],['water','=',3]],
    set:{[dial]:7},add:{water:-2},text:'Fill from lever'});
  const alternative=structuredClone(room);
  alternative.objects[2].actions=[];
  const slow=findSolution(alternative,body.remembered).actions;
  assert(slow.length>=level.solution.length+8);
  assert.equal(visits(slow).length,visits(level.solution).length);
  assert.throws(()=>reviewPuzzle(room,body.remembered,level.solution,{target:directorTarget(body)}),/捷径/);
});

test('a losing reset never teaches a false minimum in a model room that can actually win with one unit',async()=>{
  const {body}=delivery('water',3);
  const level=await generateRoom(body),room=structuredClone(level.room);
  room.objects[3].actions[0].when.find(c=>c[0]==='water')[2]=1;
  const quality=reviewPuzzle(room,body.remembered,level.solution,{target:directorTarget(body)});
  assert(quality.cargo);
  const check=(value,language)=>resetWarning(room,{...body.remembered,value},{source:'model',quality},language);
  assert.equal(check(1,'en'),null);
  assert.match(check(0,'en'),/cannot win/i);
  assert.doesNotMatch(check(0,'en'),/at least 2/);
  assert.doesNotMatch(check(0,'zh-CN'),/至少需要 2/);
});

test('a copied history flag cannot issue a shortcut in a non-ferry save',()=>{
  const garden=gardenRun();
  garden.puzzleHistory.at(-1).ferryChoice=true;
  const {run}=loadSavedRun({getItem:()=>JSON.stringify(garden)},{freshRun:()=>assert.fail('discarded progress')});
  assert.deepEqual(run.current,garden.current);
  assert(run.puzzleHistory.at(-1).tradeChoice);
  assert(!run.puzzleHistory.at(-1).ferryChoice);
});

test('saved ferry IDs and shortcut timings are recovered from the rules, while old unmarked saves keep their data',async()=>{
  function restore(run){
    const result=loadSavedRun({getItem:()=>JSON.stringify(run)},{freshRun:()=>assert.fail('discarded progress')});
    assert(!result.warning);
    assert.deepEqual(result.run.current,run.current);
    return result.run;
  }
  const ferry=ferryRun(),prior=ferry.verification.quality.ferry;
  ferry.verification.quality.ferry={water:prior.power,power:prior.water};
  assert.deepEqual(restore(ferry).verification.quality.ferry,prior);
  delete ferry.verification.quality.ferry;
  delete ferry.puzzleHistory[0].ferryChoice;
  assert(!restore(ferry).verification.quality.ferry);
  const {nextRun}=await follow('water',3),cargo=nextRun.verification.quality.cargo;
  nextRun.verification.quality.cargo={...cargo,manualTurns:999,express:cargo.manual};
  assert.deepEqual(restore(nextRun).verification.quality.cargo,cargo);
  nextRun.room.objects[2].actions[0].add={};
  assert(!restore(nextRun).verification.quality.cargo);
});

test('a model gets the paired contract, bad shortcuts are repaired and a forged credit is replaced locally',async()=>{
  const {body,run,request}=delivery('power',3),messages=[];
  const target=directorTarget(body);
  const model=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    messages.push(JSON.parse(init.body).messages);
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await model.planPuzzle({...body,target});
  assert.match(messages[0][0].content,/express.+manual/i);
  const observations=[];
  const {nextRun,level}=await advanceRun(run,{...request,generationMode:'ai'},{async generateRemote(input){
    const proposal=await generateRoom(input);
    const result=await generateRoom(input,{provider:{modelName:'fixture',async planPuzzle({feedback}){
      observations.push(feedback);
      const program=structuredClone(proposal.design);
      if(!feedback)program.devices[0].actions[0].add={};
      return program;
    },async draw(){return deviceRecipe}}});
    assert.equal(result.source,'model');
    result.quality.cargo={field:'water',express:'fiction',manualTurns:999};
    return result;
  },generateOffline:()=>assert.fail('unnecessary fallback')});
  assert.equal(level.source,'model');
  assert.equal(observations.length,2);
  assert.match(observations[1],/捷径/);
  assert.equal(nextRun.verification.quality.cargo.field,'power');
  assert.equal(nextRun.verification.quality.cargo.express,level.room.objects[2].id);
  assert(nextRun.verification.quality.cargo.manualTurns<999);
});
