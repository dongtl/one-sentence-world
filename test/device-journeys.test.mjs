// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceRun} from '../app/web/progression.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {seedlingRun,depotRun,winterRun,echoRun} from '../app/web/offline-demo.mjs';
import {synthesizePuzzle,proceduralDrawings} from '../app/game/puzzle-synthesis.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {validateRoom} from '../app/game/schema.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';
import {captureFact,listMemoryFacts} from '../app/game/facts.mjs';
import {readPuzzleHistory,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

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
const flower=finish(await winterRun());
const calibration=(await follow(flower,devices(flower)[0])).next;
const echo=(await follow(flower,devices(flower)[1])).next;

test('a v0.36 exit and a formerly passive pair have distinct tasks with actual carried controls',async()=>{
  assert.equal(calibration.verification.quality.deviceRoute,'tune');
  assert.equal(echo.verification.quality.deviceRoute,'echo');
  for(const sample of [calibration,echo,passive,finish(echoRun())]){
    const run=reload(sample),pair=[];
    const originals=devices(run);
    if(sample===calibration)assert.equal(originals[0].value,0);
    for(const [i,fact] of originals.entries()){
      const {body,level,next}=await follow(run,fact);
      const {room,quality:q,solution}=level;
      assert.equal(body.history.at(-1).deviceChoice?.role,i?'earned':'older');
      assert(!next.puzzleHistory.some(h=>h.deviceChoice));
      assert.equal(directorTarget(body).journey,q.journey);
      assert.equal(next.verification.quality.journey,q.journey);
      assert.equal(next.verification.factRoute,q.journey);
      assert.equal(next.startFact.definition.id,fact.definition.id);
      assert.equal(room.objects[2].id,fact.definition.objectId);
      assert.equal(room.objects[2].kind,fact.subject.kind);
      assert.deepEqual(room.assets[fact.subject.kind],fact.subject.recipe);
      assert(solution.some(a=>a.type==='interact'&&a.id===room.objects[2].id));
      assert.equal(level.impact.type,'required');
      assert.equal(findPlayableSolution({...room,objects:room.objects.map((o,n)=>n===2?{...o,actions:[]}:o)},fact).status,'unsolved');
      assert.deepEqual(missingEnglish(room),[]);
      assert.doesNotMatch(JSON.stringify(room),/Matched [01] (water|charge)|保留的 [01] 格[水电]/);
      pair.push(q.journey);
      if(q.journey==='reset'){
        assert(q.resetRequired&&!room.water?.length);
        assert(solution.some(a=>a.type==='restore'));
      }else assert(q.journey==='spatial'&&room.water.length&&!q.resetRequired);
    }
    assert.deepEqual(pair.sort(),['reset','spatial']);
  }
});

test('only the matching automatic device request can use the temporary choice',async()=>{
  const [fact,other]=devices(passive);
  const {body}=await follow(passive,fact);
  const latest=body.history.at(-1);
  assert(directorTarget(body).journey);
  const dirty={...latest,deviceChoice:{...latest.deviceChoice,phrase:'private',values:{water:3}}};
  assert.deepEqual(readPuzzleHistory([dirty]),[latest]);
  for(const change of [{director:undefined},{history:[]},{index:body.index+1},{remembered:other},
    {remembered:{...fact,sourceRoomId:'wrong'}},{remembered:{...fact,subject:{...fact.subject,kind:'other'}}},
    ...['field','id','property','subjectId','objectId'].map(key=>({remembered:{...fact,definition:{...fact.definition,[key]:'other'}}})),
    ...['water','power'].map(key=>({remembered:captureFact(passive.room,passive.current,'resource_'+key)})),
    ...['routing','timed','exchange','spatial','reset'].map(mode=>({director:{version:1,mode}}))]){
    assert.equal(directorTarget({...body,...change}).journey,undefined);
  }
  for(const fact of devices(flower)){
    const {level}=await follow(flower,fact);
    assert(level.quality.deviceRoute&&!level.quality.journey);
  }
});

test('late choices rotate, make workshops interactive and tolerate the bounded history',async()=>{
  const seed={...passive,index:87,puzzleHistory:Array(20).fill(passive.puzzleHistory[0])};
  for(const role of [0,1]){
    let run=seed,last='routing';
    const seen=new Set();
    for(let n=0;n<5;n++){
      const {next,level:{quality:q,room}}=await follow(run,devices(run)[role]);
      assert(q.journey&&q.journey!==last);
      assert(q.minInteractions>=4&&q.decisions>=2);
      assert.equal(next.puzzleHistory.length,20);
      if(q.journey==='routing')assert(q.reversibleRoutes>0&&!room.water?.length&&!q.resetRequired);
      seen.add(q.journey);last=q.journey;run=reload(next);
    }
    assert.equal(seen.size,3);
  }
});

test('a model needs the actual operator, a real job and an unchanged device value',async()=>{
  for(const fact of devices(passive)){
    const {body,level}=await follow(passive,fact);
    const target=directorTarget(body);
    assert(target.journey);
    assert.throws(()=>reviewPuzzle(level.room,fact,level.solution,{target:{...target,journey:'routing'}}),/装置/);
    const invalid=structuredClone(level.design);
    Object.assign(invalid.devices[0],{kind:'pump',label:{zh:'替代泵',en:'Spare pump'}});
    const calls=[];
    const fixed=await generateRoom({...body,generationMode:'ai'},{provider:{modelName:'fixture',
      async planPuzzle(c){calls.push(c);return calls.length===1?invalid:level.design},async draw(){return deviceRecipe}}});
    assert.equal(calls.length,2);
    assert.equal(fixed.source,'model');
    assert.equal(fixed.quality.journey,target.journey);
    const mutated=structuredClone(level.room);
    mutated.objects[2].actions[0].set[fact.definition.field]=1-fact.value;
    assert.throws(()=>reviewPuzzle(mutated,fact,level.solution,{target}));
    let message,guide;
    const provider=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
      const {messages}=JSON.parse(init.body);
      message=messages[0].content;
      guide=JSON.parse(messages[1].content).programGuide;
      return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
    });
    await provider.planPuzzle({...body,target});
    assert.match(message,/kind.{0,3}memory/i);
    assert.match(message,/read.only/i);
    assert(guide.objectKinds.includes('memory'));
    assert.doesNotMatch(message,/automatic resource challenge/);
  }
});

for(const job of ['reset','spatial'])test('a winning '+job+' route must deliver what the card promised',async()=>{
  const fact=devices(passive)[job==='reset'?0:1];
  const {level,body}=await follow(passive,fact);
  const room=structuredClone(level.room),[,,device,tuner]=room.objects;
  if(job==='reset'){
    // #3 just drains the tank. A separate station supplies the actual reserve.
    const activation=device.actions[0];
    const primed=Object.keys(activation.set).find(f=>f!=='water'&&f!=='power');
    const value=activation.set.power;
    delete activation.set.power;
    tuner.actions.push({...activation,when:[[primed,'=',1],['power','=',0]],set:{power:value}});
  }else{
    // Still cross the canal to leave, but allow all work on the near bank.
    device.actions.push(...room.objects.filter(o=>o.at[0]>4).flatMap(o=>o.actions));
  }
  const {status,actions}=findPlayableSolution(room,fact);
  assert.equal(status,'solved');
  const target=directorTarget(body);
  assert.equal(target.journey,job);
  assert.throws(()=>reviewPuzzle(room,fact,actions,{target}),/必须操作继承装置/);
});

test('all four reserve combinations are available before trying clocks at late difficulty',async()=>{
  const {body}=await follow(passive,devices(passive)[0]);
  const target={...directorTarget(body),minInteractions:4};
  const offers=new Set();
  for(const attempt of [0,4,8,12]){
    const draft=synthesizePuzzle({...body,index:182,target,attempt});
    const {water,power}=draft.devices[0].actions[0].set;
    assert(!draft.timers);
    offers.add(water+'/'+power);
  }
  assert.deepEqual(offers,new Set(['2/0','3/0','0/2','0/3']));
});

test('a reserve reset must actually refill the other resource',async()=>{
  const fact=devices(passive)[0];
  const {body,level}=await follow(passive,fact);
  const room=structuredClone(level.room);
  const store=room.objects[2].actions[0],tune=room.objects[3].actions[0];
  const primed=Object.keys(store.set).find(id=>!['power','water'].includes(id));
  // Leave the tank full. A reset is still needed to clear the lock,
  // but it never recovers water and should not earn this mission.
  delete store.set.water;
  tune.when.push([primed,'=',0]);
  const {status,actions}=findPlayableSolution(room,fact);
  assert.equal(status,'solved');
  assert(actions.some(a=>a.type==='restore'));
  assert.throws(()=>reviewPuzzle(room,fact,actions,{target:directorTarget(body)}),/必须操作继承装置/);
});

function journeyDraft(fact,job,key){
  const context={index:4,seed:passive.seed,remembered:fact,history:[],
    target:{journey:job,factRoute:job,tags:[job,'resource'],minInteractions:3}};
  for(let attempt=0;attempt<4;attempt++){
    const design=synthesizePuzzle({...context,attempt});
    if(design.devices[0].key===key&&(job!=='spatial'||!design.fields.route))return {context,design};
  }
  assert.fail('Missing fixture '+key);
}
function compileJob({design,context}){
  const plan=compilePuzzle(design,context);
  const room=validateRoom({...plan.room,assets:proceduralDrawings(plan.briefs,context)},{library:plan.library});
  const {status,actions}=findPlayableSolution(room,context.remembered);
  assert.equal(status,'solved');
  return {room,actions};
}

test('every workshop win must actually switch a reversible setting',()=>{
  const fact=devices(passive)[0];
  const job=journeyDraft(fact,'routing','incident_mirror');
  const {design,context}=job;
  const {actions}=compileJob(job);
  const mirror=design.devices.find(d=>d.key==='return_mirror');
  const capture=mirror.actions[0];
  design.fields.slow={start:0,max:10,label:{zh:'慢速反射',en:'Slow reflection'}};
  const ready=[['route','=',0],['primed','=',1],['reflected','=',0]];
  mirror.actions.push({...capture,when:[...ready,['slow','<=',9]],set:{},add:{slow:1}},
    {...capture,when:[...ready,['slow','=',10],...capture.when.slice(3)]});
  const {room}=compileJob(job);
  const switchId=room.objects[3].id;
  assert(actions.some(a=>a.id===switchId));
  assert.equal(findPlayableSolution({...room,objects:room.objects.map(o=>o.id===switchId?{...o,actions:[]}:o)},fact).status,'solved');
  assert.throws(()=>reviewPuzzle(room,fact,actions,{target:context.target}),/必须操作继承装置/);
});

test('the opening at #3 must actually let the player cross',()=>{
  const fact=devices(passive)[1];
  const job=journeyDraft(fact,'spatial','sluice');
  const {design,context}=job;
  design.fields.window={start:0,max:12,label:{zh:'过河倒计时',en:'Crossing time'}};
  design.timers=['window'];
  design.terrainWhen=[['window','>=',1]];
  design.devices[0].actions[0].set.window=1;
  const balancer=design.devices.find(d=>d.key==='balancer');
  balancer.actions.unshift({when:[['bridge','=',1],['window','=',0]],set:{window:12},add:{},
    text:{zh:'重开水道',en:'Canal reopened.'}});
  const {room,actions}=compileJob(job);
  assert(actions.some(a=>a.id===room.objects[2].id));
  assert.throws(()=>reviewPuzzle(room,fact,actions,{target:context.target}),/必须操作继承装置/);
});
