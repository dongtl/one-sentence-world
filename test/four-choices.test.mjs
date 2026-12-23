// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceRun,choiceHistory,pairedExit} from '../app/web/progression.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {seedlingRun,depotRun,winterRun,echoRun,prismRun,loomRun,balanceRun} from '../app/web/offline-demo.mjs';
import {synthesizePuzzle} from '../app/game/puzzle-synthesis.mjs';
import {directorTarget,resourceRoute} from '../app/game/director.mjs';
import {checkDraft,generateRoom} from '../app/game/harness.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {makeState,advance,findPlayableSolution,replay} from '../app/game/engine.mjs';
import {captureFact,listMemoryFacts} from '../app/game/facts.mjs';
import {readPuzzleHistory,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
import {planWalk,walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';

function finish(run,actions=findPlayableSolution(run.room,run.startFact).actions){
  const current=replay(run.room,actions,run.startFact).state;
  assert(current.won);
  return {...run,current};
}
const reload=run=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:seedlingRun().room,
  freshRun:()=>assert.fail('save should stay playable')}).run;
const devices=run=>listMemoryFacts(run.room,run.current).filter(f=>f.definition.type==='boolean');
const request=(run,remembered,mode='auto')=>({protocolVersion:2,qualityVersion:1,index:run.index+1,seed:run.seed,
  remembered,director:{version:1,mode},generationMode:'offline'});
async function follow(run,fact){
  const calls=[];
  const {level,nextRun}=await advanceRun(run,request(run,fact),{
    generateOffline:body=>{calls.push(body);return generateRoom(body)}
  });
  assert.equal(calls.length,1);
  return {body:calls[0],level,next:finish(nextRun,level.solution)};
}

const passive=finish(depotRun());
const resource=(run,field)=>captureFact(run.room,run.current,'resource_'+field);
function contract(run,fact,mode='auto'){
  return {...request(run,fact,mode),history:choiceHistory(run,fact,mode)};
}

test('the four facts at a regular apparatus exit lead to four different jobs',async()=>{
  for(const source of [passive,finish(echoRun()),finish(balanceRun())]){
    let run=reload(source);
    for(let n=0;n<3;n++){
      const facts=listMemoryFacts(run.room,run.current);
      const goals=facts.map(f=>directorTarget(contract(run,f)).factRoute);
      assert.equal(new Set(goals).size,4,run.room.title+' / '+goals.join(' '));
      run=(await follow(run,devices(run)[n%2])).next;
    }
  }
});

async function clockCase(){
  // Exercise the original short tram, including its free retry mutation.
  const run={...late('power',0),index:6},fact=resource(run,'power');
  const {body,level}=await follow(run,fact);
  assert.equal(level.room.title,'末班电车');
  const {room,solution}=level;
  return {run,fact,room,solution,level,body,target:directorTarget(body)};
}

test('a slow unclocked win or a paid retry cannot pass the sprint contract',async()=>{
  const {room,fact,solution,target}=await clockCase();
  const [timer]=room.timers;
  const loophole=structuredClone(room);
  const [,early]=loophole.objects[5].actions;
  loophole.objects[5].actions.push({...early,set:{...early.set,power:2},when:early.when.map(c=>c[0]===timer?[timer,'=',0]:c)});
  assert.throws(()=>reviewPuzzle(loophole,fact,solution,{target}),/计时送达/);
  for(const edit of [
    d=>d.actions.pop(),
    d=>{d.actions.at(-1).set.water=3},
    d=>{d.actions.at(-1).set.power=2}
  ]){
    const broken=structuredClone(room);
    edit(broken.objects[2]);
    assert.throws(()=>reviewPuzzle(broken,fact,solution,{target}),/计时送达/);
  }
});

test('the player can crank or boost first, then stamp early or wait to the last beat after a miss',async()=>{
  const {room,fact}=await clockCase();
  const [timer]=room.timers;
  const [platform,crank,boost,desk]=room.objects.slice(2);
  const distance=Object.values(boost.actions[0].add).find(v=>v>0);
  const meter=Object.keys(boost.actions[0].add).find(id=>id!=='water');
  const slow=Array(room.fields[meter].max-distance).fill(crank);
  for(const path of [[boost,...slow],[...slow,boost]]){
    const fresh=walkDevices(room,makeState(room,fact),[platform,...path,platform]);
    assert(fresh.values[timer]>0);
    const early=walkToExit(room,walkDevices(room,fresh,[desk]));
    assert(early.won&&early.values.water===3&&early.values.power===1);
    let missed=planWalk(room,fresh,desk.at,true).arrival;
    while(missed.values[timer])missed=advance(room,missed,{type:'wait'}).state;
    assert.equal(walkDevices(room,missed,[desk]),null);
    const retry=walkDevices(room,missed,[platform]);
    assert.deepEqual(retry.values,fresh.values);
    let arrival=planWalk(room,retry,desk.at,true).arrival;
    assert(arrival.values[timer]>=2);
    while(arrival.values[timer]>1)arrival=advance(room,arrival,{type:'wait'}).state;
    const last=walkToExit(room,walkDevices(room,arrival,[desk]));
    assert(last.won&&last.values.power===3&&last.values.water===fresh.values.water);
  }
});

test('the simulated designer must offer two real mixes and an unavoidable timed delivery',async()=>{
  for(const field of ['water','power']){
    const run=late(field,0),fact=resource(run,field);
    const {body,level}=await follow(run,fact);
    const bad=structuredClone(level.design);
    if(field==='water')bad.devices.at(-1).actions.pop();
    else bad.devices[0].actions.pop();
    let requests=0;
    const result=await generateRoom({...body,generationMode:'ai'},{provider:{modelName:'fixture',
      async planPuzzle(){return ++requests===1?bad:level.design},async draw(){return deviceRecipe}}});
    assert.equal(requests,2);
    assert.equal(result.source,'model');
    let prompt;
    const fake=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
      prompt=JSON.parse(init.body).messages[0].content;
      return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
    });
    await fake.planPuzzle({...body,target:directorTarget(body)});
    assert.match(prompt,field==='water'?/two opposed reserves/:/free retry/i);
  }
});

test('only a real automatic resource collision requests a replacement',async()=>{
  const water=resource(passive,'water'),body=contract(passive,water);
  assert.equal(directorTarget(body).reserve,'mix');
  assert.equal(directorTarget(contract(passive,resource(passive,'power'))).reserve,undefined);
  assert.equal(directorTarget({...body,director:undefined}).reserve,undefined);
  for(const remembered of [{...water,value:0},{...water,sourceRoomId:'another-room'},resource(passive,'power')]){
    assert.equal(directorTarget({...body,remembered}).reserve,undefined);
  }
  for(const mode of ['routing','timed','exchange','reset','spatial']){
    assert.equal(directorTarget({...body,director:{version:1,mode}}).reserve,undefined);
  }
  assert.equal(directorTarget({...body,index:3}).reserve,undefined);
  assert.equal(directorTarget({...body,history:passive.puzzleHistory}).reserve,undefined);
  for(const run of [finish(await prismRun()),finish(await winterRun()),finish(loomRun())]){
    for(const id of ['water','power']){
      const fact=resource(run,id);
      assert.equal(directorTarget(contract(run,fact)).reserve,undefined);
      assert.equal(directorTarget(contract(run,fact)).factRoute,resourceRoute(fact,run.puzzleHistory));
    }
  }
  const {next}=await follow(passive,water);
  assert(!pairedExit(next));
  assert(!next.puzzleHistory.some(h=>h.deviceChoice));
});

function late(field,amount){
  const row=passive.puzzleHistory[0];
  const power=field==='power';
  const profile=power?'resource+spatial'+(amount>1?'+timed':''):'resource+routing';
  const history=Array.from({length:20},()=>({...row,profile,family:power?'crossing':'routing'}));
  return {...passive,index:96,puzzleHistory:history,
    current:{...passive.current,values:{...passive.current.values,[field]:amount}}};
}

test('all starting amounts can pay for either outcome, including an empty tank',async()=>{
  for(const amount of [0,1,2,3]){
    const run=late('water',amount),fact=resource(run,'water');
    const {body,level,next}=await follow(run,fact);
    assert.equal(directorTarget(body).reserve,'mix');
    assert.equal(level.quality.minInteractions>=4,true);
    assert.equal(level.quality.decisions>=2,true);
    assert.equal(level.impact.type,'required');
    assert.equal(next.verification.reserve,'mix');
    assert.equal(next.puzzleHistory.length,20);
    assert.equal(makeState(level.room,fact).values.water,amount);
    const ends=level.quality.tradeFinishes;
    assert(ends.water.water>=2&&ends.water.power<=1&&ends.power.power>=2&&ends.power.water<=1);
    assert(!level.room.timers.length&&!level.room.water?.length);
    assert(!level.quality.reversibleRoutes);
    assert.deepEqual(missingEnglish(level.room),[]);
    assert.equal(reload(next).verification.reserve,'mix');
  }
});

test('even zero charge can drive a necessary clock and a free restart',async()=>{
  for(const amount of [0,1,2,3]){
    const run=late('power',amount),fact=resource(run,'power');
    const {body,level,next}=await follow(run,fact);
    assert.equal(directorTarget(body).reserve,'sprint');
    assert.equal(next.verification.reserve,'sprint');
    assert.equal(level.impact.type,'required');
    assert(level.quality.raceWindows&&level.quality.minInteractions>=4&&level.quality.decisions>=2);
    assert(!level.quality.resetRequired&&!level.room.water?.length);
    assert.deepEqual(missingEnglish(level.room),[]);
    assert.equal(level.room.timers.length,1);
    assert.equal(reload(next).verification.reserve,'sprint');
  }
});

test('a late flower exit uses the ordinary jobs even when the first flower offer is long gone',async()=>{
  const start=late('water',0);
  const {next:garden}=await follow(start,resource(start,'water'));
  const {next:flower}=await follow(garden,devices(garden)[0]);
  assert(flower.verification.quality.bloomRoute);
  const goals=listMemoryFacts(flower.room,flower.current).map(f=>directorTarget(contract(flower,f)).factRoute);
  assert.equal(new Set(goals).size,4,goals.join(' '));
});

test('carrying a flower after repeated recipes can change the secondary rules on a dry reset',async()=>{
  const {next}=await follow(passive,resource(passive,'water'));
  const ctx=contract({...next,index:124},devices(next)[0]);
  const target={tags:['reset','resource'],minInteractions:4,minDecisions:2};
  const programs=Array.from({length:12},(_,attempt)=>synthesizePuzzle({...ctx,target,attempt}));
  const options=new Set(programs.map(d=>JSON.stringify(d.devices.map(x=>x.actions.map(a=>[a.when,a.add,a.set])))));
  assert(options.size>=8,'Only '+options.size+' distinct designs in 12 attempts');
  assert(programs.some(d=>d.fields.route));
});

test('the offline tram shortcut starts a clean, resumable trip with no other carried device',async()=>{
  const {tramRun}=await import('../app/web/offline-demo.mjs');
  const run=reload(await tramRun());
  assert.equal(run.verification.reserve,'sprint');
  assert.equal(run.room.title,'末班电车');
  assert.equal(run.startFact.definition.field,'power');
  assert.equal(run.current.turn,0);
  assert(!run.current.won);
  assert(finish(run).current.won);
});

test('manual reset with an apparatus keeps its original recipe rotation',()=>{
  const ctx=contract(passive,devices(passive)[0],'reset');
  const target=directorTarget(ctx);
  const first=synthesizePuzzle({...ctx,target,attempt:0});
  const third=synthesizePuzzle({...ctx,target,attempt:2*target.secondaryPacks.length});
  assert.deepEqual(third.devices[0].actions[0].set,first.devices[0].actions[0].set);
});

function addReturnTrip(draft,retry=false){
  draft.fields.stage={start:0,max:2,label:{zh:'回程',en:'Return'}};
  draft.exit.push(['stage','=',2]);
  const [source,,,desk]=draft.devices;
  source.actions.push({when:[['arrived','=',1],['stage',retry?'<=':'=',retry?1:0],['clock','=',0]],
    set:{stage:1,clock:draft.fields.clock.max},add:{},text:{zh:'再发一趟。',en:'Dispatch again.'}});
  desk.actions.push({when:[['arrived','=',1],['stage','=',1],['clock','>=',1]],
    set:{stage:2,clock:0},add:{},text:{zh:'回程完成。',en:'Return complete.'}});
}
function addUnpaidFinish(draft){
  draft.fields.laps={start:0,max:8,label:{zh:'圈数',en:'Laps'}};
  const idle=[['sown','=',0],['bloom','=',0]];
  // Spend the initial charge. Keep the empty battery to restore one
  // water, then finish slowly without ever giving one resource for another.
  draft.devices[1].actions.push({when:[...idle,['memory','=',0],['power','>=',1]],
    set:{power:0},add:{},text:{zh:'放电。',en:'Drain.'}});
  const route=[...idle,['water','=',1],['power','=',0]];
  draft.devices[2].actions.push({when:[...route,['laps','<=',7]],set:{},add:{laps:1},text:{zh:'再走一圈。',en:'One more lap.'}});
  draft.devices.at(-1).actions.push({when:[...route,['laps','=',8]],set:{bloom:1},add:{},text:{zh:'开花。',en:'Bloom.'}});
}

for(const [field,alter,reason] of [['power',addReturnTrip,/计时送达/],['water',addUnpaidFinish,/资源博弈/]]){
  test('server and client both reject '+(field==='power'?'a second trip without retry':'a slower unpaid win via reset'),async()=>{
    const run=field==='power'?{...late(field,0),index:6}:late(field,0),fact=resource(run,field);
    const {level,body}=await follow(run,fact);
    const draft=structuredClone(level.design);
    alter(draft);
    const {room,brief}=compilePuzzle(draft,body);
    const checked=checkDraft({...room,assets:level.room.assets},fact,body.recent,{protocolVersion:2,
      plan:{technique:'generated',requireMemory:true},library:body.library});
    const fake={...level,...checked,design:draft,brief,source:'model',provenance:{...level.provenance,model:'mock',source:'model'}};
    const result=await generateRoom({...body,generationMode:'ai'},{provider:{modelName:'mock',
      async planPuzzle(){return draft},async draw(){return deviceRecipe}},designAttempts:1});
    const client=await advanceRun(run,{...request(run,fact),generationMode:'ai'},{
      generateRemote:async()=>fake,generateOffline:async()=>level});
    assert.deepEqual([result.source,client.level.source],['offline','offline']);
    assert.match(result.attempts[0].reason,reason);
    assert.throws(()=>reviewPuzzle(checked.room,fact,checked.solution,{target:directorTarget(body)}),reason);
  });
}
test('a second timed trip with a free repeat is playable',async()=>{
  const {fact,level,body,target}=await clockCase();
  const draft=structuredClone(level.design);
  addReturnTrip(draft,true);
  const {room}=compilePuzzle(draft,body);
  const checked=checkDraft({...room,assets:level.room.assets},fact,body.recent,{protocolVersion:2,
    plan:{technique:'generated',requireMemory:true},library:body.library});
  assert(reviewPuzzle(checked.room,fact,checked.solution,{target}).sprint);
});
