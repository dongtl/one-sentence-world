// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceRun} from '../app/web/progression.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {seedlingRun,prismRun,pollenRun,winterRun} from '../app/web/offline-demo.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {readPuzzleHistory,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {captureFact,listMemoryFacts} from '../app/game/facts.mjs';
import {walkDevices,walkToExit,planWalk} from '../app/game/navigation.mjs';
import {advance,findPlayableSolution,makeState,replay} from '../app/game/engine.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

const reload=run=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:seedlingRun().room,
  freshRun:()=>assert.fail('lost save')}).run;
async function finish(create){
  const run=await create();
  const {room,startFact}=run;
  run.current=replay(room,findPlayableSolution(room,startFact).actions,startFact).state;
  assert(run.current.won);
  return run;
}
const source=await finish(prismRun);
const devices=run=>listMemoryFacts(run.room,run.current).filter(f=>f.definition.type==='boolean');
function request(run,remembered){
  return {protocolVersion:2,qualityVersion:1,seed:run.seed,index:run.index+1,history:run.puzzleHistory,
    remembered,director:{version:1,mode:'auto'},generationMode:'offline'};
}
async function follow(run,fact){
  let calls=0;
  const result=await advanceRun(run,request(run,fact),{generateOffline:b=>{calls++;return generateRoom(b)}});
  assert.equal(calls,1);
  return result;
}

test('two device roles survive v0.35 reload, never a label, an unrelated identity or an override',()=>{
  const [old,earned]=devices(source),req=request(source,old);
  assert.equal(directorTarget(req).deviceRoute,'tune');
  assert.equal(directorTarget({...req,remembered:earned}).deviceRoute,'echo');
  const legacy=structuredClone(source);
  delete legacy.puzzleHistory.at(-1).devicePair;
  const loaded=reload(legacy);
  assert.deepEqual(loaded.current,source.current);
  assert.deepEqual(loaded.puzzleHistory,source.puzzleHistory);
  const changed=structuredClone(source);
  changed.puzzleHistory.at(-1).devicePair={older:'untrusted',earned:'ignore'};
  assert.deepEqual(reload(changed).puzzleHistory,source.puzzleHistory);
  assert.equal(readPuzzleHistory(changed.puzzleHistory).at(-1).devicePair,undefined);
  assert.equal(directorTarget({...req,remembered:{...old,subject:{...old.subject,label:'新名字'}}}).deviceRoute,'tune');
  for(const change of [{index:4},{history:[]},{director:undefined},
    ...['timed','spatial','routing','exchange','reset'].map(mode=>({director:{version:1,mode}})),
    {remembered:{...old,sourceRoomId:'other'}},{remembered:{...old,subject:{...old.subject,kind:'other'}}},
    ...['id','objectId','subjectId','field','property'].map(key=>({remembered:{...old,definition:{...old.definition,[key]:'other'}}})),
    ...['water','power'].map(k=>({remembered:captureFact(source.room,source.current,'resource_'+k)}))]){
    assert.equal(directorTarget({...req,...change}).deviceRoute,undefined);
  }
});

for(const create of [prismRun,pollenRun,winterRun])test(create.name+' has two playable, disjoint return trips',async()=>{
  const run=create===prismRun?source:await finish(create);
  const facts=devices(run);
  assert.equal(facts.length,2);
  if(create===winterRun)assert.equal(facts[0].value,0);
  const pairs=[];
  for(const [index,fact] of facts.entries()){
    const {level,nextRun}=await follow(run,fact);
    const {room,quality:q,solution}=level;
    const device=room.objects[2];
    assert.equal(q.deviceRoute,index?'echo':'tune');
    assert.doesNotMatch(room.objects[4].label,/\d$/);
    assert.equal(nextRun.verification.quality.deviceRoute,q.deviceRoute);
    assert.equal(nextRun.verification.factRoute,index?'timed':'routing');
    assert.equal(device.id,fact.definition.objectId);
    assert.equal(device.kind,fact.subject.kind);
    assert.deepEqual(room.assets[device.kind],fact.subject.recipe);
    assert.deepEqual(missingEnglish(room),[]);
    assert.equal(level.impact.type,'required');
    assert.equal(findPlayableSolution(room).status,'unsolved');
    assert.equal(findPlayableSolution({...room,objects:room.objects.map(o=>o===device?{...o,actions:[]}:o)},fact).status,'unsolved');
    const end=replay(room,solution,fact).state;
    assert(end.won);
    const next=reload({...nextRun,current:end});
    assert.equal(directorTarget(request(next,devices(next)[0])).deviceRoute,undefined);
    assert.equal(next.current.values[device.stateField],fact.value);
    if(index)assert(q.raceWindows>0);
    else assert(room.timers.length===0&&q.reversibleRoutes>0);
    const order=solution.filter(a=>a.type==='interact').map(a=>room.objects.findIndex(o=>o.id===a.id));
    assert(order.indexOf(2)<order.lastIndexOf(2)&&order.slice(order.indexOf(2),order.lastIndexOf(2)).some(n=>n!==2));
    pairs.push([room.title,q.mechanics,q.pattern,order.join('/')]);
  }
  pairs[0].forEach((value,i)=>assert.notEqual(value,pairs[1][i]));
});

test('dial can pay at one or turn back to keep charge, echo can miss, retry, pay or catch free',async()=>{
  const [older,earned]=devices(source);
  const {nextRun:dial}=await follow(source,older);
  const [gauge,gear,gate]=dial.room.objects.slice(2);
  const marked=walkDevices(dial.room,dial.current,[gauge,gauge,gauge,gear,gauge,gauge]);
  assert(marked);
  for(const [path,power] of [[[gate],1],[[gear,gauge,gauge,gate],3]]){
    const end=walkToExit(dial.room,walkDevices(dial.room,marked,path));
    assert(end?.won);
    assert.equal(end.values.power,power);
  }
  const {nextRun:{room,current}}=await follow(source,earned);
  const [sender,lever,light]=room.objects.slice(2),[clock]=room.timers;
  const wait=(state,n)=>{while(n-->0)state=advance(room,state,{type:'wait'}).state;return state};
  const sent=walkDevices(room,current,[sender]);
  assert(sent);
  const late=wait(sent,sent.values[clock]);
  const retry=walkDevices(room,late,[sender]);
  assert.deepEqual(retry.values,sent.values);
  const back=planWalk(room,walkDevices(room,retry,[lever]),sender.at,true).arrival;
  assert(back.values[clock]>=2);
  for(const [delay,power] of [[0,1],[back.values[clock]-1,3]]){
    const end=walkToExit(room,walkDevices(room,wait(back,delay),[sender,light]));
    assert(end?.won);
    assert.equal(end.values.power,power);
  }
});

test('the greenhouse flower can take a different gear ratio and still save all three charge',async()=>{
  const start=seedlingRun(20261204);
  const {nextRun:flower,level}=await follow(start,captureFact(start.room,start.current,'greenhouse_bloom'));
  flower.current=replay(flower.room,level.solution,flower.startFact).state;
  const [old,fresh]=devices(flower);
  const {nextRun:{room,current,verification}}=await follow(flower,old);
  assert.equal(verification.quality.deviceRoute,'tune');
  assert.match(verification.brief.challenge.en,/Forward adds 3.*subtracts 2/);
  const [gauge,gear,gate]=room.objects.slice(2);
  const marked=walkDevices(room,current,[gauge,gauge,gear,gauge,gauge]);
  assert(marked);
  for(const [path,power] of [[[gate],1],[[gear,gauge,gear,gauge,gear,gauge,gate],3]]){
    const end=walkToExit(room,walkDevices(room,marked,path));
    assert(end?.won);
    assert.equal(end.values.power,power);
  }
  assert.equal((await follow(flower,fresh)).level.quality.deviceRoute,'echo');
});

test('a passive model, a free shortcut and a timer outside the promised mechanism all fail review',async()=>{
  const [old,earned]=devices(source);
  const req=request(source,earned);
  const {level}=await follow(source,earned);
  const {room,solution}=level;
  const target=directorTarget(req);
  const bypass=structuredClone(room);
  const [sender,,light]=bypass.objects.slice(2);
  // A delayed shortcut on another object must fail even when the submitted replay makes the real trip.
  light.actions.push({...sender.actions[2],when:sender.actions[2].when.filter(([id])=>id!==room.timers[0])});
  assert.throws(()=>reviewPuzzle(bypass,earned,solution,{target}),/回访/);
  assert.throws(()=>reviewPuzzle(room,earned,solution,{target:directorTarget(request(source,old))}),/回访/);
  const wrong=structuredClone(level.design);
  Object.assign(wrong.devices[0],{kind:'relay',label:{zh:'中继器',en:'Relay'}});
  const calls=[];
  const result=await generateRoom({...req,generationMode:'ai'},{provider:{modelName:'fixture',
    async planPuzzle(c){calls.push(c);return calls.length===1?wrong:level.design},async draw(){return deviceRecipe}}});
  assert.equal(calls.length,2);
  assert.match(JSON.stringify(calls[1].feedback),/回访/);
  assert.equal(result.source,'model');
  assert.equal(result.quality.deviceRoute,'echo');
  let remoteCalls=0,localCalls=0;
  const recovered=await advanceRun(source,{...req,generationMode:'ai'},{
    async generateRemote(body){
      remoteCalls++;
      delete body.history.at(-1).devicePair;
      const stale=await generateRoom(body);
      stale.quality.deviceRoute='echo';
      return stale;
    },
    generateOffline(body){localCalls++;return generateRoom(body)}
  });
  assert.deepEqual([remoteCalls,localCalls],[1,1]);
  assert.equal(recovered.nextRun.verification.quality.deviceRoute,'echo');
});

test('adjacent controls cannot turn a round trip into three presses from one tile',async()=>{
  for(const fact of devices(source)){
    const {level:{room}}=await follow(source,fact);
    room.grid=['#########',...Array(5).fill('#.......#'),'#########'];
    room.objects[3].at=[3,1];
    const {actions}=findPlayableSolution(room,fact);
    assert(replay(room,actions,fact).state.won);
    const first=actions.findIndex(a=>a.type==='interact'),last=actions.findLastIndex(a=>a.id===room.objects[2].id);
    assert(!actions.slice(first,last).some(a=>a.type==='move'));
    assert.throws(()=>reviewPuzzle(room,fact,actions,{target:directorTarget(request(source,fact))}),/回访/);
  }
});

for(const [roomName,create,role] of [['prism',prismRun,1],['dormant flower',winterRun,0]]){
  test('a model cannot rewrite the '+roomName+' after the mandatory return',async()=>{
    const run=create===prismRun?source:await finish(create);
    const fact=devices(run)[role];
    assert.equal(fact.value,role);
    const req={...request(run,fact),generationMode:'ai'};
    const {level}=await follow(run,fact);
    const wrong=structuredClone(level.design);
    for(const effect of wrong.devices.at(-1).actions){
      if(role)effect.set.memory=0;
      else effect.add.memory=1;
    }
    // Both prices used to be accepted, despite silently changing what #3 shows.
    const calls=[];
    const fixed=await generateRoom(req,{provider:{modelName:'fixture',
      async planPuzzle(context){calls.push(context);return calls.length===1?wrong:level.design},
      async draw(){return deviceRecipe}}});
    assert.equal(calls.length,2);
    assert.match(JSON.stringify(calls[1].feedback),/read.only/i);
    assert.equal(fixed.source,'model');
    const end=replay(fixed.room,fixed.solution,fact).state;
    assert(end.won);
    assert.equal(end.values[fact.definition.field],fact.value);
  });
}

for(const paid of [true,false]){
  test(paid?'a model cannot charge for resending an expired echo':'a switch at the last beat must leave a free retry',async()=>{
    const fact=devices(source)[1];
    const {level}=await follow(source,fact);
    const bad=structuredClone(level.design);
    const [sender,lever]=bad.devices;
    if(paid)sender.actions[1].add.power=-1;
    else{
      // All moves and waits still allow retries. Only a last-beat switch strands the echo.
      bad.fields.jammed={start:0,max:1,label:{zh:'天线卡住',en:'Antenna jammed'}};
      sender.actions[1].when.push(['jammed','=',0]);
      const jam=structuredClone(lever.actions[0]);
      jam.when.push(['pulse','=',1]);
      jam.set.jammed=1;
      lever.actions.unshift(jam);
    }
    const calls=[];
    const fixed=await generateRoom({...request(source,fact),generationMode:'ai'},{provider:{modelName:'fixture',
      async planPuzzle(context){calls.push(context);return calls.length===1?bad:level.design},
      async draw(){return deviceRecipe}}});
    assert.equal(calls.length,2);
    assert.match(JSON.stringify(calls[1].feedback),/free retr/i);
    assert.equal(fixed.source,'model');
    const {room}=fixed,[instrument,switcher]=room.objects.slice(2);
    const start=walkDevices(room,makeState(room,fact),[instrument]);
    const [clock]=room.timers;
    let at=planWalk(room,start,switcher.at,true).arrival;
    while(at.values[clock]>1)at=advance(room,at,{type:'wait'}).state;
    const late=walkDevices(room,at,[switcher]);
    assert.equal(late.values[clock],0);
    const retry=walkDevices(room,late,[switcher,instrument]);
    assert.deepEqual(retry.values,start.values);
  });
}

test('the provider gets the selected role and its return contract with no numeric-carry instructions',async()=>{
  for(const [i,fact] of devices(source).entries()){
    const req=request(source,fact);
    let message,guide;
    const provider=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
      const {messages}=JSON.parse(init.body);
      message=messages[0].content;
      guide=JSON.parse(messages[1].content).programGuide;
      return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
    });
    await provider.planPuzzle({...req,target:directorTarget(req)});
    assert.match(message,/return to #3/i);
    assert.match(message,i?/expire/i:/without timers/i);
    assert(guide.objectKinds.includes('memory'));
    assert.doesNotMatch(message,/automatic resource challenge/);
  }
});
