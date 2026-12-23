// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {findSolution,findPlayableSolution,replay,testConditions} from '../app/game/engine.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {directorTarget,resourceRoute} from '../app/game/director.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {reviewPuzzle,puzzleHistoryEntry} from '../app/game/puzzle-quality.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {projectVerification} from '../app/game/diagnostic-data.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {echoRun} from '../app/web/offline-demo.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

const win=replay(greenhouse,findPlayableSolution(greenhouse).actions).state;
const water=captureFact(greenhouse,win,'resource_water');
const crossing={v:1,mechanics:'1111111111111111',strategy:'2222222222222222',tier:3,interactions:4,decisions:3,
  profile:'resource+spatial',family:'crossing',pattern:'abcd',title:'River'};
const reset={...crossing,family:'reset',profile:'exchange+reset+resource',pattern:'aRabc',title:'Beacon'};
const request=(value=3,seed=20261204)=>({protocolVersion:2,qualityVersion:1,seed,index:17,
  history:[crossing,reset],director:{version:1,mode:'auto'},library:{},remembered:{...water,value}});
const pair=state=>({water:state.values.water,power:state.values.power});

test('a recent crossing and a reset invite a water trade, preserving earlier choices and old histories',async()=>{
  const req=request();
  assert.equal(resourceRoute(req.remembered,req.history),'exchange');
  const target=directorTarget(req);
  assert.deepEqual(target.tags,['exchange','resource']);
  assert.equal(projectVerification({factRoute:'exchange'}).factRoute,'exchange');
  for(const history of [[],[reset],[crossing],null,[null,{},reset]]){
    assert.equal(resourceRoute(water,history),'spatial');
  }
  assert.equal(resourceRoute(water,[crossing,crossing]),'reset');
  assert.equal(resourceRoute(request(1).remembered,req.history),'reset');
  assert.equal(resourceRoute(captureFact(greenhouse,win,'resource_power'),req.history),'timed');
  assert.equal(resourceRoute(captureFact(greenhouse,win,'greenhouse_bloom'),req.history),undefined);
  const manual={...req,director:{version:1,mode:'spatial'}};
  assert.equal(directorTarget(manual).factRoute,undefined);
  assert.equal((await generateRoom(manual)).quality.family,'crossing');
  const old=req.history.map(({family,...rest})=>rest);
  assert.equal(resourceRoute(water,old),'exchange');
  assert.equal(resourceRoute(water,[...echoRun().puzzleHistory,...req.history]),'exchange');
});

test('a fourth two-water garden can still pass the late game after three spaced visits',async()=>{
  const history=[],req=request(2,29011);
  for(let n=0;n<4;n++){
    history.push(crossing,reset);
    let record;
    const result=await generateRoom({...req,index:17+n*6,history:history.slice(-20)},{onDiagnostic:d=>record=d});
    assert(result.quality.tradeFinishes);
    assert(result.quality.minInteractions>=4);
    assert(record.searchFailures.length<10);
    paths(result.room,req.remembered,result.quality.tradeFinishes);
    history.push(puzzleHistoryEntry(result.quality,result.brief),reset,crossing,reset);
  }
});

function paths(room,remembered,finishes){
  const paths=[];
  for(const field of ['water','power']){
    const goal=finishes[field],other=field==='water'?'power':'water';
    assert(goal[field]>=2&&goal[other]<=1);
    const exit={...room.exit,when:[...room.exit.when,['water','=',goal.water],['power','=',goal.power]]};
    const solution=findSolution({...room,exit},remembered);
    assert.equal(solution.status,'solved');
    const play=replay(room,solution.actions,remembered);
    assert(play.valid&&play.state.won);
    assert.deepEqual(pair(play.state),goal);
    assert.equal(captureFact(room,play.state,'resource_'+field).value,goal[field]);
    const lastUse=solution.actions.findLastIndex(a=>a.type==='interact');
    const unlocked=replay(room,solution.actions.slice(0,lastUse+1),remembered).state;
    assert(testConditions(room.exit.when,unlocked.values));
    assert(!room.objects.some(o=>o.actions.some(a=>testConditions(a.when,unlocked.values))));
    paths.push(solution.actions.filter(a=>a.type==='interact').map(a=>a.id));
  }
  assert.notDeepEqual(paths[0],paths[1]);
}

test('two actual garden wins need the water and leave opposed reserves before any reset',async()=>{
  const recipes=new Set();
  for(const value of [2,3])for(const seed of [37,38]){
    const req=request(value,seed),level=await generateRoom(req);
    assert.equal(level.brief.title.en,'Rainlight garden');
    const {quality:q,room}=level;
    assert(q.exhaustive&&q.minInteractions>=4&&q.decisions>=2&&q.tags.includes('exchange'));
    assert(!room.grid.join('').includes('~')&&!q.resets&&!room.timers.length);
    assert.equal(findPlayableSolution(room).status,'unsolved');
    assert.equal(findPlayableSolution(room,{...req.remembered,value:5-value}).status,'unsolved');
    assert.deepEqual(missingEnglish(room),[]);
    assert.deepEqual(projectVerification({quality:q}).quality.tradeFinishes,q.tradeFinishes);
    paths(room,req.remembered,q.tradeFinishes);
    recipes.add(JSON.stringify(level.design.devices.map(d=>d.actions.map(a=>a.add))));
  }
  assert(recipes.size>=2);
});

test('reject a single ending and a last-minute conversion after unlock even with a convincing title',async()=>{
  const req=request(),level=await generateRoom(req),target=directorTarget(req);
  assert(level.quality.tradeFinishes);
  for(const late of [false,true]){
    const bad=structuredClone(level.design);
    const output=bad.devices.find(o=>o.key===bad.outgoing.device);
    output.actions=output.actions.slice(0,1);
    if(late)output.actions.push({when:[[bad.outgoing.field,'=',1]],set:{water:0,power:3},add:{},text:{zh:'改变余量',en:'Change reserves.'}});
    const {room}=compilePuzzle(bad,req);
    const route=findSolution(room,req.remembered);
    assert.equal(route.status,'solved');
    assert.throws(()=>reviewPuzzle(room,req.remembered,route.actions,{target}),/两种余量/);
  }
});

test('the designer gets the same promise and can repair a one-finish room within its original budget',async()=>{
  const req=request(),messages=[];
  const provider=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    messages.push(JSON.parse(init.body).messages);
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  for(const options of [req,{...req,director:{version:1,mode:'exchange'}}]){
    await provider.planPuzzle({...options,target:directorTarget(options)});
  }
  assert.match(messages[0][0].content,/two opposed reserves/i);
  assert.doesNotMatch(messages[1][0].content,/two opposed reserves/i);
  const good=(await generateRoom(req)).design;
  const bad=structuredClone(good);
  bad.devices.find(o=>o.key===bad.outgoing.device).actions.pop();
  const calls=[];
  const level=await generateRoom(req,{provider:{modelName:'fixture',
    async planPuzzle(c){calls.push(c);return calls.length===1?bad:good;},async draw(){return deviceRecipe;}}});
  assert.equal(calls.length,2);
  assert.match(calls[1].feedbackEvidence.message,/两种余量/);
  assert.equal(level.source,'model');
  paths(level.room,req.remembered,level.quality.tradeFinishes);
});

test('local verification recomputes both exit pairs and ignores forged preview values',async()=>{
  const req=request(),run={index:0,seed:req.seed,room:greenhouse,current:win,assetLibrary:{},recent:[],puzzleHistory:req.history};
  const {nextRun,level}=await advanceRun(run,{...req,index:1},{
    async generateRemote(body){
      const remote=await generateRoom(body);
      remote.quality.tradeFinishes={water:{water:99,power:99}};
      return remote;
    }
  });
  assert.equal(nextRun.verification.factRoute,'exchange');
  assert.deepEqual(nextRun.verification.quality.tradeFinishes,level.quality.tradeFinishes);
  paths(level.room,req.remembered,nextRun.verification.quality.tradeFinishes);
  const history=[...req.history,puzzleHistoryEntry(level.quality,level.brief),crossing,reset];
  assert.equal(resourceRoute(water,history),'spatial');
  // Following a high-water bloom, keep one crossing but break up back-to-back lifts.
  for(const gap of [[],[reset]]){
    const recent=[...history.slice(0,-2),...gap,crossing];
    assert.equal(resourceRoute(water,recent),'reset');
    const after=await generateRoom({...req,index:6,history:recent});
    assert(after.quality.resetRequired);
    assert.equal(findPlayableSolution(after.room).status,'unsolved');
  }
  assert.equal(resourceRoute(water,[{...crossing,tradeChoice:'unverified'},crossing]),'reset');
  assert.equal(resourceRoute(water,[{...reset,tradeChoice:'unverified'},crossing]),'spatial');
});

test('the standalone garden runs on the real greenhouse exit and names both verified finishes',async()=>{
  const {gardenRun}=await import('../app/web/offline-demo.mjs');
  assert.equal(typeof gardenRun,'function');
  const run=gardenRun();
  assert.deepEqual(run.startFact,water);
  assert.equal(run.verification.factRoute,'exchange');
  assert.equal(run.verification.impact.type,'required');
  paths(run.room,water,run.verification.quality.tradeFinishes);
});

test('do not promise a dual trade when recent play already blocks its profile',async()=>{
  const history=Array.from({length:6},(_,i)=>({...crossing,
    mechanics:(100+i).toString().padStart(16,'0'),strategy:(200+i).toString().padStart(16,'0'),
    title:'Older '+i,profile:'exchange+resource+routing',family:'routing'})).concat(crossing,reset);
  const req={...request(3,29011),history};
  assert.equal(resourceRoute(req.remembered,history.slice(1)),'exchange');
  assert.equal(resourceRoute(req.remembered,history),'spatial');
  const level=await generateRoom(req);
  assert.equal(level.quality.family,'crossing');
  assert.equal(findPlayableSolution(level.room).status,'unsolved');
});

test('no legal exchange strands the player or clips a reserve before choosing a bloom',async()=>{
  const {advance,makeState}=await import('../app/game/engine.mjs');
  const {planWalk}=await import('../app/game/navigation.mjs');
  for(const value of [2,3])for(const seed of [23,24]){
    const req=request(value,seed),level=await generateRoom(req);
    const {room}=level,devices=room.objects.filter(o=>o.actions.length);
    const operate=(state,device)=>advance(room,planWalk(room,state,device.at,true).arrival,{type:'interact',id:device.id});
    const start=operate(makeState(room,req.remembered),devices[0]).state;
    const key=s=>s.values.water+','+s.values.power;
    const queue=[start],adjacent=new Map();
    for(const state of queue){
      if(adjacent.has(key(state)))continue;
      const choices=new Set();
      adjacent.set(key(state),choices);
      for(const object of devices.slice(1,-1)){
        const r=operate(state,object);
        if(!r.changed)continue;
        const delta=object.actions[r.interactionIndex].add;
        for(const field of ['water','power'])assert.equal(r.state.values[field],state.values[field]+delta[field]);
        choices.add(key(r.state));
        queue.push(r.state);
      }
    }
    assert(adjacent.size>=10);
    for(const [from] of adjacent){
      const reachable=new Set([from]);
      for(const position of reachable)for(const next of adjacent.get(position))reachable.add(next);
      for(const goal of Object.values(level.quality.tradeFinishes))assert(reachable.has(key({values:goal})));
    }
  }
});

test('a bloom stand grows its own plant even with a control in inventory, then carries its recipe',async()=>{
  const req={...request(),library:{old_switch:deviceRecipe}};
  const level=await generateRoom(req);
  const {room,solution}=level,stand=room.objects.find(o=>o.label.startsWith('花冠台'));
  const recipe=room.assets[stand.kind];
  assert.notEqual(stand.kind,'old_switch');
  assert.equal(recipe.role,'other');
  assert(recipe.active.filter(part=>part[0]==='ellipse').length>=5);
  assert(recipe.active.some(part=>part.at(-1)==='water'));
  assert(recipe.active.some(part=>part.at(-1)==='amber'));
  const current=replay(room,solution,req.remembered).state;
  const fact=captureFact(room,current,level.factProof.next.definitionId);
  const next=await generateRoom({...req,index:req.index+1,remembered:fact,history:[puzzleHistoryEntry(level.quality,level.brief)]});
  assert.deepEqual(next.room.assets[stand.kind],recipe);
  assert.equal(next.room.objects.find(o=>o.id===stand.id).kind,stand.kind);
});
