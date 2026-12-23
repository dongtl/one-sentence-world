// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureFact} from '../app/game/facts.mjs';
import {findPlayableSolution,findSolution,replay} from '../app/game/engine.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {synthesizePuzzle,proceduralDrawings} from '../app/game/puzzle-synthesis.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {echoRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {planWalk} from '../app/game/navigation.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

const demo=echoRun();
function request(field='water',value=2,seed=20261204,index=18){
  return {index,seed,remembered:{...captureFact(demo.room,demo.current,'resource_'+field),value},
    protocolVersion:2,qualityVersion:1,history:[],library:{},director:{version:1,mode:'auto'}};
}

function legacyDraft(req){
  const target={...directorTarget(req),factRoute:undefined};
  const ctx={...req,target,attempt:0};
  const plan=compilePuzzle(synthesizePuzzle(ctx),ctx);
  const room={...plan.room,assets:proceduralDrawings(plan.briefs,ctx)};
  const checked=checkDraft(room,req.remembered,req.recent??[],{library:req.library,protocolVersion:2,plan:{technique:'generated'}});
  return {...checked,design:plan.program,brief:plan.brief,source:'offline',provenance:{source:'offline',model:null},
    director:req.director,protocolVersion:2,qualityVersion:1};
}

test('automatic crossings and mirrors cannot manufacture their own missing water or charge',async()=>{
  for(const [field,value,device] of [['water',2,'sluice'],['water',3,'sluice'],['power',0,'incident_mirror'],['power',1,'incident_mirror']]){
    const req=request(field,value),level=await generateRoom(req);
    assert.equal(level.impact.type,'required',field+value);
    assert.equal(level.impact.baselineMoves,null);
    assert.equal(findPlayableSolution(level.room).status,'unsolved');
    assert(replay(level.room,level.solution,req.remembered).state.won);
    const activation=level.design.devices.find(o=>o.key===device).actions[0];
    assert.match(activation.text.en,new RegExp(value+' '+(field==='water'?'water':'charge')));
    assert(activation.text.zh.includes(String(value)));
    const cost=Object.keys(activation.add).find(key=>activation.add[key]===-1);
    assert.match(activation.text.en,new RegExp('Spent 1 '+(cost==='water'?'water':'power')));
    assert(activation.text.zh.includes('消耗 1 格'+(cost==='water'?'水':'电')));
    assert.deepEqual(missingEnglish(level.room),[]);
  }
});

test('the former crossing stays readable but the automatic contract rejects its other win',()=>{
  const req=request(),old=legacyDraft(req);
  assert.equal(old.impact.type,'route');
  const current=replay(old.room,old.solution.slice(0,5),req.remembered).state;
  const raw=JSON.stringify({formatVersion:2,seed:req.seed,index:req.index,room:old.room,current,
    verification:{attempts:[],impact:old.impact},startFact:req.remembered});
  const saved=loadSavedRun({getItem:()=>raw},{freshRun:echoRun});
  assert.equal(saved.warning,'');
  assert.deepEqual(saved.run.current,current);
  assert.equal(saved.run.verification.impact.type,'route');
  assert.equal(findPlayableSolution(saved.run.room,saved.run.startFact,{initialState:saved.run.current}).status,'solved');
  assert(!replay(old.room,old.solution).state.won);
  assert.equal(findPlayableSolution(old.room).status,'solved');
  assert.throws(()=>checkDraft(old.room,req.remembered,[],{protocolVersion:2,
    plan:{technique:'generated',requireMemory:true}}),error=>{
      assert.equal(error.evidence?.reason,'memory-bypass');
      assert.equal(error.evidence.withoutMemory.moves,old.impact.baselineMoves);
      return true;
    });
});

test('AI sees the bypass operations, repairs before drawing and never receives a player phrase',async()=>{
  const req=request(),old=legacyDraft(req),feedback=[];
  const fresh=synthesizePuzzle({...req,target:directorTarget(req),attempt:0});
  let drawings=0;
  const level=await generateRoom({...req,phrase:'private phrase'},{provider:{
    modelName:'fixture',async planPuzzle({feedbackEvidence}){feedback.push(feedbackEvidence);return feedback.length===1?old.design:fresh;},
    async draw(){drawings++;return deviceRecipe;}
  }});
  assert.equal(feedback.length,2);
  const evidence=feedback[1];
  assert.equal(evidence.reason,'memory-bypass');
  assert.equal(evidence.noResetRoute,undefined);
  assert.equal(evidence.missingTags,undefined);
  assert.equal(evidence.withoutMemory.moves,old.impact.baselineMoves);
  assert.equal(evidence.withoutMemory.route[0].device,'balancer');
  assert(evidence.withoutMemory.route.length<=12);
  assert(!JSON.stringify(evidence).includes('private phrase'));
  assert.equal(drawings,1);
  assert.equal(level.source,'model');
  assert.equal(level.impact.type,'required');
});

test('after the lighthouse, ignore an invented server proof and verify the actual room locally',async()=>{
  const current=replay(demo.room,findPlayableSolution(demo.room,demo.startFact).actions,demo.startFact).state;
  const run={...demo,current};
  const req={...request('power',1,demo.seed,demo.index+1),remembered:captureFact(run.room,current,'resource_power')};
  const saved=structuredClone(run);
  const events=[];
  let fallback=0;
  const {level,nextRun}=await advanceRun(run,req,{
    onProgress:event=>events.push(event),
    async generateRemote(body){
      const old=legacyDraft(body);
      assert.equal(old.impact.type,'route');
      return {...old,source:'model',provenance:{source:'model',model:'fixture'},impact:{type:'required',baselineMoves:null}};
    },
    generateOffline:body=>{fallback++;return generateRoom(body);}
  });
  assert.equal(fallback,1);
  const event=events.find(e=>e.stage==='fallback');
  assert.match(event.detail,/无需记忆/);
  assert.match(event.detailEn,/without the memory/);
  assert.equal(level.source,'offline');
  assert.equal(nextRun.verification.impact.type,'required');
  assert.deepEqual(saved,run);
});

test('cancelling after a bypass is detected leaves the previous win and skips the replacement',async()=>{
  const current=replay(demo.room,findPlayableSolution(demo.room,demo.startFact).actions,demo.startFact).state;
  const run={...demo,current},saved=structuredClone(run),controller=new AbortController();
  const req={...request('power',1,demo.seed,demo.index+1),remembered:captureFact(run.room,current,'resource_power')};
  let fallback=0;
  await assert.rejects(advanceRun(run,req,{
    signal:controller.signal,
    onProgress(event){if(event.stage==='fallback')controller.abort();},
    async generateRemote(body){return legacyDraft(body);},
    generateOffline(){fallback++;}
  }),{name:'AbortError'});
  assert.equal(fallback,0);
  assert.deepEqual(run,saved);
});

test('the designer is told how to keep an automatic resource necessary, never for a manual request',async()=>{
  const messages=[];
  const model=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    messages.push(JSON.parse(init.body).messages);
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  for(const mode of ['auto','spatial']){
    const req={...request(),director:{version:1,mode}};
    await model.planPuzzle({...req,target:directorTarget(req)});
  }
  assert.match(messages[0][0].content,/no winning route without the carried/i);
  assert.doesNotMatch(messages[1][0].content,/no winning route without the carried/i);
});

test('reset repair receives the actual bypass without invented missing mechanics',async()=>{
  const req=request('water',1),feedback=[];
  const fresh=synthesizePuzzle({...req,target:directorTarget(req),attempt:0});
  const broken=structuredClone(fresh);
  broken.devices.find(d=>d.key==='reservoir').actions.push({
    when:[['water','=',0]],set:{water:1},add:{},text:{zh:'恢复',en:'Restore'}
  });
  const level=await generateRoom(req,{provider:{
    modelName:'fixture',
    async planPuzzle({feedbackEvidence}){
      feedback.push(feedbackEvidence);
      return feedback.length===1?broken:fresh;
    },
    async draw(){return deviceRecipe;}
  }});
  assert.equal(feedback.length,2);
  assert.equal(feedback[0].resetPlan.replenishedDefault,3);
  const evidence=feedback[1];
  assert.equal(evidence.reason,'memory-bypass');
  assert.equal(evidence.withoutMemory.route[0].device,'reservoir');
  assert.equal(evidence.withoutMemory.route[0].operation,1);
  assert(evidence.withoutMemory.route.some(step=>step.reset));
  assert.equal(evidence.missingTags,undefined);
  assert.equal(evidence.measured,undefined);
  assert.equal(level.source,'model');
  assert(level.quality.resetRequired);
  assert.equal(level.impact.type,'required');
});

test('the first timed production challenge explains the real order and deadline',async()=>{
  let run={...demo,seed:20261204,
    current:replay(demo.room,findPlayableSolution(demo.room,demo.startFact).actions,demo.startFact).state};
  for(let turn=0;turn<2;turn++){
    const remembered=captureFact(run.room,run.current,'resource_power');
    const {level,nextRun}=await advanceRun(run,{...request('power',remembered.value,run.seed,run.index+1),
      remembered,generationMode:'offline'},{generateOffline:body=>generateRoom(body)});
    run={...nextRun,current:replay(nextRun.room,level.solution,remembered).state};
    assert(run.current.won);
  }
  const {design,brief}=run.verification;
  assert.equal(run.startFact.value,0);
  const duration=design.devices.find(d=>d.key==='collector').actions[0].set.window;
  assert(duration>0);
  assert.match(brief.challenge.zh,new RegExp('采集.*'+duration+' 回合.*处理'));
  assert.match(brief.challenge.en,new RegExp('Collection starts a '+duration+'-turn.*process','i'));
  assert.doesNotMatch(brief.challenge.en,/Prepare the resources before/i);
});

test('after opening the canal, trading now and crossing first both lead to a win',async()=>{
  const req=request(),{room,solution}=await generateRoom(req);
  const first=solution.findIndex(a=>a.type==='interact');
  const prefix=solution.slice(0,first+1);
  const activated=replay(room,prefix,req.remembered).state;
  const options=room.objects.filter(o=>o.actions.length);
  for(const station of ['岸边资源平衡器','彼岸校准台']){
    const device=options.find(o=>o.label===station);
    const walk=planWalk(room,activated,device.at,true);
    const branch=[...prefix,...walk.actions,{type:'interact',id:device.id}];
    const {valid,state}=replay(room,branch,req.remembered);
    assert(valid,station);
    const tail=findSolution(room,req.remembered,{initialState:state});
    assert.equal(tail.status,'solved',station);
    assert(replay(room,[...branch,...tail.actions],req.remembered).state.won);
  }
});

test('a trade followed by a one-fact reset still counts as a bypass',()=>{
  const req=request(),program=structuredClone(legacyDraft(req).design);
  const device=key=>program.devices.find(d=>d.key===key);
  program.fields.traded={start:0,max:1,label:{zh:'本轮已兑换',en:'Traded this life'}};
  for(const action of device('balancer').actions)action.set.traded=1;
  device('sluice').actions[0].when.push(['traded','=',0]);
  const ctx={...req,target:directorTarget(req),attempt:0};
  const plan=compilePuzzle(program,ctx);
  const room={...plan.room,assets:proceduralDrawings(plan.briefs,ctx)};
  assert.equal(findSolution(room).status,'unsolved');
  assert.equal(findPlayableSolution(room).status,'solved');
  assert.throws(()=>checkDraft(room,req.remembered,[],{protocolVersion:2,
    plan:{technique:'generated',requireMemory:true}}),error=>{
      assert.equal(error.evidence?.reason,'memory-bypass');
      assert(error.evidence.withoutMemory.route.some(step=>step.reset===true));
      return true;
    });
});

test('an empty battery is checked before a production room can drain or refill it',()=>{
  const req=request('power',0);
  const target=directorTarget(req);
  const program=synthesizePuzzle({...req,target,attempt:1});
  const byKey=id=>program.devices.find(d=>d.key===id);
  const collector=byKey('collector');
  assert(collector);
  for(const id of ['processor','converter','recirculator']){
    const device=byKey(id);
    assert(device);
    assert(device.actions.every(a=>a.when.some(([field,op,value])=>field==='collected'&&op==='='&&value===1)),id);
  }
  assert.match(collector.actions[0].text.en,/0 charge/);
  assert.match(collector.actions[0].text.en,/Spent 1 water/);
  assert(collector.actions[0].text.zh.includes('0'));
});
