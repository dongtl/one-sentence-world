// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {choiceRoom,puzzleFact} from './helpers/puzzle-fixtures.mjs';
import {advance,makeState,findPlayableSolution,replay} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {planWalk} from '../app/game/navigation.mjs';
import {reviewPuzzle,readPuzzleHistory,puzzleHistoryEntry,varietyEvidence} from '../app/game/puzzle-quality.mjs';
import {synthesizePuzzle} from '../app/game/puzzle-synthesis.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {projectVerification} from '../app/game/diagnostic-data.mjs';

const fact=puzzleFact();
const recent={v:1,mechanics:'abcd000000000001',strategy:'1234000000000001',title:'A different title',
  profile:'exchange+resource+routing',pattern:'abacd',family:'routing',tier:4,interactions:5,decisions:3,productionChain:true};
function request(seed=20261204){
  return {protocolVersion:2,qualityVersion:1,index:20,seed,remembered:fact,history:[recent],
    generationMode:'offline',director:{version:1,mode:'timed'}};
}
const target={tags:['timed','ordering'],requiresTimeWindow:true,minDecisions:2,minInteractions:4};

test('history recognizes a pump and workbench by their actual use, even with a new title or extra conversion',()=>{
  const room=choiceRoom(),solution=findPlayableSolution(room,fact).actions;
  const proof=reviewPuzzle(room,fact,solution);
  assert.equal(proof.productionChain,true);
  const item=puzzleHistoryEntry(proof,{title:'An unrelated title'});
  assert.equal(readPuzzleHistory([item])[0].productionChain,true);
  assert.equal(projectVerification({quality:proof}).quality.productionChain,true);
  assert.equal(varietyEvidence([item]).lastProductionChain,true);
  const legacy={...recent,title:'Storage plate control room'};delete legacy.productionChain;
  assert.deepEqual(readPuzzleHistory([legacy]),[legacy]);
  assert.equal(varietyEvidence([legacy]).lastProductionChain,true);
  assert.equal(varietyEvidence([{...legacy,productionChain:false}]).lastProductionChain,false);
  assert.equal(readPuzzleHistory([{...recent,productionChain:'arbitrary'}])[0].productionChain,undefined);
  assert.equal(varietyEvidence([recent,{...recent,productionChain:false}]).lastProductionChain,false);
});

test('a second production run gives way to an echo, keeping the chosen constraints and ordinary fallbacks',()=>{
  const offered=(opts={})=>synthesizePuzzle({...request(),target,...opts}).devices.some(d=>d.key==='beacon');
  assert(offered());
  assert(!offered({history:[]}));
  assert(!offered({history:[{...recent,productionChain:false}]}));
  assert(!offered({attempt:96}));
  for(const tag of ['reset','spatial'])assert(!offered({target:{tags:[tag,'resource']}}));
  const old={...recent,title:'Cooling chamber control room'};delete old.productionChain;
  assert(offered({history:[old]}));
  const saved=captureFact(choiceRoom(),makeState(choiceRoom(),fact),'resource_power');
  assert(!offered({remembered:saved}));
});

test('a real timed challenge supports an early catch, a free last beat, a water route and a no-cost retry',async()=>{
  const level=await generateRoom(request());
  assert.equal(level.room.title,'回声灯塔');
  assert.equal(level.quality.productionChain,false);
  assert.equal(level.quality.pattern,'abac');
  assert(level.quality.decisions>=2&&level.quality.raceWindows>=1&&level.quality.dependencyDepth>=3);
  assert(level.quality.reversibleRoutes>=1);
  assert.deepEqual(missingEnglish(level.room),[]);
  assert.equal(findPlayableSolution(level.room,null).status,'unsolved');
  for(const late of [false,true])for(const fill of [false,true]){
    const {state,actions}=play(level.room,fact,{late,fill,retry:fill});
    assert.equal(state.values.power,(late?3:1)-Number(fill));
    assert.equal(state.values.water,fill?3:1);
    assert(replay(level.room,actions,fact).state.won);
    assert(!replay(level.room,actions).state.won);
    const kept=captureFact(level.room,state,fill?'resource_water':'resource_power');
    assert.equal(kept.value,fill?3:late?3:1);
  }
});

function play(room,remembered,{late,fill,retry}){
  let state=makeState(room,remembered);
  const [a,b,c]=room.objects.filter(o=>o.actions.length),[timer]=room.timers,actions=[];
  const step=action=>{
    const result=advance(room,state,action);
    assert(result.changed,JSON.stringify({action,values:state.values}));
    state=result.state;actions.push(action);
  };
  const walk=o=>planWalk(room,state,o.at,true).actions.forEach(step);
  const use=o=>{walk(o);step({type:'interact',id:o.id})};
  const wait=until=>{while(state.values[timer]>until)step({type:'wait'})};
  use(a);
  const initial=state.values[timer];
  assert.deepEqual([state.values.water,state.values.power],[1,3]);
  if(retry){
    use(b);walk(a);wait(0);
    assert(!advance(room,state,{type:'interact',id:a.id}).changed);
    use(b);use(a);
    assert.equal(state.values[timer],initial);
    assert.deepEqual([state.values.water,state.values.power],[1,3]);
  }
  use(b);walk(a);
  assert(state.values[timer]>=2,'arrival must still offer both choices');
  if(late)wait(1);
  use(a);assert.equal(state.values[timer],0);
  if(fill)use(b);
  use(c);
  planWalk(room,state,room.exit.at).actions.forEach(step);
  assert(state.won);
  return {state,actions};
}

test('a reset between pump and console is not a repeated production run',async()=>{
  const level=await generateRoom({...request(),history:[],director:{version:1,mode:'reset'},seed:20261204,index:3});
  assert(level.quality.resetRequired);
  assert.equal(level.quality.productionChain,false);
});

test('after the echo, interrupt a new repetition using existing alternatives without changing the selected contract',async()=>{
  const req=request();
  const history=[{...recent,title:'Echo lighthouse',productionChain:false,pattern:'abac'},recent];
  const alt=synthesizePuzzle({...req,history,target});
  assert(!alt.devices.some(d=>['collector','beacon'].includes(d.key)));
  const next=await generateRoom({...req,history});
  assert(next.quality.raceWindows>0);
  assert(!next.quality.productionChain);
  assert(replay(next.room,next.solution,req.remembered).state.won);
  assert(!replay(next.room,next.solution).state.won);
});

test('offline reports count real adjacent jobs and titles independently, with no pairs across missing rows',async()=>{
  const {summarizePuzzleChecks}=await import('../scripts/verify-puzzles.mjs');
  const row=(title,productionChain)=>({title,passed:true,source:'offline',quality:{tags:[],minInteractions:4,productionChain}});
  const result=summarizePuzzleChecks([row('A',true),row('B',true),row('B',false),row('C',true),{passed:false},row('C',true)]);
  assert.equal(result.productionRooms,4);
  assert.equal(result.adjacentProduction,1);
  assert.equal(result.adjacentTitles,1);
});

test('the signal has a real return trip, with both prices reachable over different gallery distances',async()=>{
  const {placeEcho}=await import('../app/game/puzzle-synthesis.mjs');
  const durations=new Set();
  let seen=0;
  for(let seed=0;seed<36;seed++){
    const context={seed,index:1,remembered:fact};
    const program=placeEcho(context);
    if(!program)continue;
    const {room}=compilePuzzle(program,context);
    let here=makeState(room,fact);
    const [a,b]=program.devices;
    for(const d of [a,b,a]){
      const route=planWalk(room,here,d.at,true);
      if(d===b||here.turn>0)assert(route.actions.length>0,'no walk for '+d.key+' on '+seed);
      here=route.arrival;
    }
    for(const late of [false,true])play(room,fact,{late,retry:late,fill:false});
    seen++;durations.add(program.fields.pulse.max);
  }
  assert(seen>=25);
  assert(durations.size>=3);
});

test('a simulated designer receives the verified repetition and can replace it with a working timed return',async()=>{
  const {modelFromEnvironment}=await import('../app/server/provider.mjs');
  const {deviceRecipe}=await import('./helpers/facts-fixtures.mjs');
  const context={...request(),generationMode:'ai'};
  let brief,instruction;
  const provider=modelFromEnvironment({OSW_MODEL_URL:'https://model.example/mock',OSW_MODEL_NAME:'fixture'},async(_,init)=>{
    const {messages}=JSON.parse(init.body),body=JSON.parse(messages[1].content);
    if(body.task==='plan-puzzle'){brief=body;instruction=messages[0].content}
    const result=body.task==='plan-puzzle'?synthesizePuzzle({...context,target:body.target}):deviceRecipe;
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(result)}}]}));
  });
  const level=await generateRoom(context,{provider});
  assert.equal(brief.variety.lastProductionChain,true);
  assert.match(instruction,/previous.*pump.*console/i);
  assert(!Object.hasOwn(brief,'solution'));
  assert.equal(level.source,'model');
  assert.equal(level.quality.productionChain,false);
  assert(replay(level.room,level.solution,fact).state.won);
  assert(!replay(level.room,level.solution).state.won);
});

test('the isolated echo demo uses the same rules for an expired pulse and both catch prices',async()=>{
  const {echoRun}=await import('../app/web/offline-demo.mjs');
  assert.equal(typeof echoRun,'function');
  const run=echoRun();
  assert.equal(run.verification.source,'offline');
  assert.equal(run.puzzleHistory.length,1);
  assert.deepEqual(run.current,makeState(run.room,run.startFact));
  for(const late of [false,true])play(run.room,run.startFact,{late,retry:true});
});

test('a precision signal relay shows three distinct states even with translated or renamed devices',async()=>{
  const {echoRun}=await import('../app/web/offline-demo.mjs');
  const {paintDevice}=await import('../app/web/visuals.mjs');
  const {room,current}=echoRun();
  const beacon=room.objects.find(o=>o.kind==='relay'&&o.actions.length);
  const trace=(beats,captured)=>{
    const shapes=[];
    const ctx=new Proxy({},{get:(_,name)=>(...args)=>shapes.push([name,...args])});
    paintDevice(ctx,room,{...beacon,label:'Renamed'},{...current.values,[room.timers[0]]:beats,[beacon.stateField]:captured});
    return JSON.stringify(shapes);
  };
  assert.equal(new Set([trace(0,0),trace(3,0),trace(0,1)]).size,3);
});

test('receiving on beat 1 proves a race window even though neither endpoint permits a free catch',async()=>{
  const {echoRun}=await import('../app/web/offline-demo.mjs');
  const {room,startFact}=echoRun();
  const {actions,state}=play(room,startFact,{late:true});
  assert.equal(state.values.power,3);
  const proof=reviewPuzzle(room,startFact,actions,{target});
  assert.equal(proof.timers,1);assert.equal(proof.raceWindows,1);
});

test('a model proposal whose shortest solution catches exactly on beat 1 passes the timed contract',async()=>{
  const {placeEcho}=await import('../app/game/puzzle-synthesis.mjs');
  const {deviceRecipe}=await import('./helpers/facts-fixtures.mjs');
  const req={...request(1),index:1,generationMode:'ai'};
  const program=placeEcho(req);
  const shorter=--program.fields.pulse.max;
  for(const rule of program.devices[0].actions)if(rule.set.pulse>0)rule.set.pulse=shorter;
  const level=await generateRoom(req,{designAttempts:1,provider:{
    modelName:'exact-timing-fixture',planPuzzle:async()=>program,draw:async()=>deviceRecipe
  }});
  assert.equal(level.source,'model');
  const finish=replay(level.room,level.solution,req.remembered);
  assert(finish.valid&&finish.state.won);
  assert.equal(finish.state.values.power,3);
  assert.equal(level.quality.raceWindows,1);
});
