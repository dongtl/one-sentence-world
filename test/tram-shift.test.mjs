// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {depotRun,seedlingRun,tramRun,shiftRun} from '../app/web/offline-demo.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {advanceRun,choiceHistory} from '../app/web/progression.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {checkDeliverySnapshots} from '../app/game/puzzle-quality.mjs';
import {findPlayableSolution,replay,advance,makeState} from '../app/game/engine.mjs';
import {walkDevices,walkToExit,planWalk} from '../app/game/navigation.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

const reload=run=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:seedlingRun().room,
  freshRun:()=>assert.fail('lost tram save')}).run;
function scenario(power,index=97){
  const run=depotRun();
  run.current=replay(run.room,findPlayableSolution(run.room,run.startFact).actions,run.startFact).state;
  run.index=index-1;
  run.current.values.power=power;
  run.puzzleHistory=Array(20).fill({...run.puzzleHistory[0],family:'crossing',profile:power<2?'resource+spatial':'resource+spatial+timed'});
  const remembered=captureFact(run.room,run.current,'resource_power');
  const req={protocolVersion:2,qualityVersion:1,index:run.index+1,seed:run.seed,
    remembered,director:{version:1,mode:'auto'},generationMode:'offline'};
  const body={...req,history:choiceHistory(run,remembered,'auto')};
  return {run,req,body,ctx:{...body,target:directorTarget(body)}};
}
const ids=[4,7,8];
test('the three late pilot departures vary which weights need pressure',async()=>{
  const {shiftPuzzle}=await import('../app/game/puzzle-shift.mjs');
  const decisions=new Set();
  for(const [index,value] of [[94,0],[107,1],[129,0]]){
    const draft=shiftPuzzle({index,seed:20261204,remembered:{value}});
    const dispatch=draft.devices[0].actions[1];
    const weights=dispatch.when.slice(1).filter(([id,,v])=>draft.fields[id].max===v).map(([,,v])=>v/2);
    decisions.add(weights.sort().join('+'));
  }
  assert(decisions.size>=2,'All three rides double the same weights');
});
function follow(room,state,steps){
  return walkDevices(room,state,steps.map(i=>room.objects[i-1]));
}
test('late automatic departures require three different coils and a pressure choice even with no charge',async()=>{
  const old=reload(tramRun());
  assert(findPlayableSolution(old.room,old.startFact).actions.length);
  for(const charge of [0,1,2,3]){
    const {run,req}=scenario(charge);
    const {level,nextRun:r}=await advanceRun(run,req,{generateOffline:body=>generateRoom(body)});
    assert.equal(r.room.title,'变压电车');
    assert.equal(level.impact.type,'required');
    assert.equal(r.verification.reserve,'sprint');
    assert(level.quality.sprint&&level.quality.minInteractions===7&&level.quality.decisions>=2);
    assert.deepEqual(missingEnglish(r.room),[]);
    const used=level.solution.filter(a=>a.type==='interact').map(a=>r.room.objects.findIndex(o=>o.id===a.id)+1);
    assert.deepEqual(used.slice(1,-2).sort(),[4,5,7,8]);
    const {graph}=checkDeliverySnapshots(r.room,r.startFact,r.current,[],true);
    assert(graph.exhaustive);
    // Only a deliberate one-fact reset can discard the indispensable charge.
    // Every preparation and delivery state must recover without that reset.
    for(const [i,node] of graph.nodes.entries()){
      if(!Number.isFinite(graph.distanceWithoutReset[i])){
        assert(i>0&&node.back.every(e=>e.action.type==='restore'));
        assert.notEqual(node.state.values.power,charge);
      }
      if(node.state.won)assert.equal(node.state.values[r.room.memoryFacts.at(-1).field],1);
    }
    const before=follow(r.room,r.current,[3,4,5,7]);
    assert.deepEqual(reload({...r,current:before}).current,before);
    const won=replay(r.room,level.solution,r.startFact).state;
    assert(won.won);
    const remembered=captureFact(r.room,won,r.room.memoryFacts.at(-1).id);
    const {nextRun}=await advanceRun({...r,current:won},{...req,index:r.index+1,remembered},
      {generateOffline:body=>generateRoom(body)});
    assert.equal(nextRun.startFact.value,1);
    assert.equal(nextRun.startFact.definition.property,'stamped');
  }
});

test('the simulated designer can repair a duplicate coil but cannot insert a tram into another offer',async()=>{
  const {run,req,ctx}=scenario(0);
  const input={tramShift:{order:'231',goal:10,stop:2}};
  let calls=0;
  const designer={modelName:'fixture',planPuzzle:async a=>{
    if(!calls++)return {tramShift:{...input.tramShift,order:'211'}};
    assert.match(a.feedback,/tramShift/);
    return input;
  },draw:async()=>deviceRecipe};
  const {level,nextRun}=await advanceRun(run,{...req,generationMode:'ai'},{
    generateRemote:body=>generateRoom(body,{provider:designer}),generateOffline:()=>assert.fail('unexpected fallback')});
  assert.equal(calls,2);
  assert.equal(level.source,'model');
  assert.equal(nextRun.room.title,'变压电车');
  const {shiftChart,expandShift}=await import('../app/game/puzzle-shift.mjs');
  const chart=shiftChart(reload(nextRun));
  assert.deepEqual(chart.spec,input.tramShift);
  assert.throws(()=>expandShift({...input,devices:[]},ctx),/tramShift/);
  for(const edit of [{order:123},{order:'111'},{goal:9},{stop:4},{clock:9}]){
    assert.throws(()=>expandShift({tramShift:{...input.tramShift,...edit}},ctx),/tramShift/);
  }
  let prompt;
  const p=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  for(const c of [ctx,{...ctx,target:{...ctx.target,useBells:true}},{...ctx,index:7,target:{...ctx.target,tier:2}},
    {...ctx,director:{version:1,mode:'timed'}},{...ctx,target:{...ctx.target,reserve:'mix'}}]){
    await p.planPuzzle(c);
    assert.equal(prompt.includes('tramShift'),c===ctx);
    if(c!==ctx)assert.throws(()=>expandShift(input,c),/tramShift/);
  }
  const fake=structuredClone(nextRun);
  fake.room.objects[3].actions[0].set[chart.coils[0]]=1;
  assert.equal(shiftChart(fake),undefined);
});

test('room 9 is the first automatic shift offer in synthesis and the simulated model prompt',async()=>{
  const {synthesizePuzzle}=await import('../app/game/puzzle-synthesis.mjs');
  const {expandShift}=await import('../app/game/puzzle-shift.mjs');
  let prompt;
  const p=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  const spec={tramShift:{order:'321',goal:10,stop:1}};
  for(const index of [7,8,9]){
    const {ctx}=scenario(0,index);
    assert.equal(ctx.target.reserve,'sprint');
    await p.planPuzzle(ctx);
    const shifted=index>=8;
    assert.deepEqual([synthesizePuzzle(ctx).title.zh,prompt.includes('tramShift')],
      [shifted?'变压电车':'末班电车',shifted],'visible room '+(index+1));
    if(shifted)assert.equal(expandShift(spec,ctx).title.zh,'变压电车');
    else assert.throws(()=>expandShift(spec,ctx),/tramShift/);
  }
});

test('the standalone recipe is allowed without contradictory JSON instructions on both attempts',async()=>{
  const {ctx}=scenario(1);
  let prompt;
  const p=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  for(const previous of [null,{programVersion:1}]){
    await p.planPuzzle({...ctx,previous});
    assert.equal(/FIRST SUBMISSION: return the complete program, not a patch|Return only the JSON program or the repair patch envelope/.test(prompt),false);
    assert(/tramShift.*standalone|standalone.*tramShift/i.test(prompt));
    if(previous)assert.match(prompt,/REPAIR FORMAT/);
  }
});

test('reload repairs a stale label or impossible load without promoting a classic tram',async()=>{
  const {shiftChart}=await import('../app/game/puzzle-shift.mjs');
  assert.equal(shiftChart(reload(tramRun())),undefined);
  const r=shiftRun(),chart=shiftChart(r),original=structuredClone(r);
  r.current=follow(r.room,r.current,[3,4,5]);
  const partial=structuredClone(r.current);
  r.room.objects[3].label='错误读数';
  delete r.room.translations.en[original.room.objects[3].label];
  r.room.translations.en['错误读数']='Wrong weight';
  r.verification.brief.challenge.zh='错误目标';
  const fixed=reload(r);
  assert.deepEqual(fixed.current,partial);
  assert.equal(fixed.room.objects[3].label,original.room.objects[3].label);
  assert.equal(fixed.room.translations.en[original.room.objects[3].label],'Coil 3');
  assert.equal(fixed.verification.brief.challenge.zh,original.verification.brief.challenge.zh);
  assert(fixed.verification.quality.sprint&&!fixed.verification.quality.bells);
  r.current.values[chart.coils[0]]=2;
  assert.deepEqual(reload(r).current,original.current);
});

test('every coil order and stop validates exact loads, release and both ticket windows',async()=>{
  const {shiftPuzzle}=await import('../app/game/puzzle-shift.mjs');
  const {testConditions}=await import('../app/game/engine.mjs');
  const {proceduralDrawings}=await import('../app/game/puzzle-synthesis.mjs');
  const carried=[0,1,2,3].map(charge=>scenario(charge).ctx);
  for(const order of ['123','213','321','312','231','132'])for(const goal of [10,11])for(const stop of [0,1,2,3]){
    const accepted=new Set();
    for(const [charge,ctx] of carried.entries()){
      const plan=compilePuzzle(shiftPuzzle(ctx,{order,goal,stop}),ctx);
      const room={...plan.room,assets:proceduralDrawings(plan.briefs,ctx)};
      const dial=['a','b','c'].map(k=>plan.aliases[k]),clock=room.timers[0];
      const fresh=makeState(room,ctx.remembered),start=follow(room,fresh,[3]);
      const canStart=v=>room.objects[2].actions.some(a=>testConditions(a.when,v));
      assert(!canStart(makeState(room).values));
      const ok=[];
      for(let n=0;n<27;n++){
        const weights=dial.map((_,i)=>Math.floor(n/3**i)%3*Number(order[i]));
        const exact=!weights.includes(0)&&weights.reduce((x,y)=>x+y,charge)===goal;
        for(const water of [1,2]){
          const v={...start.values,water,...Object.fromEntries(dial.map((k,i)=>[k,weights[i]]))};
          assert.equal(canStart(v),exact);
        }
        if(exact)ok.push(weights);
      }
      assert.equal(ok.length,goal-charge===9?2:1);
      for(const goalValues of ok){
        assert(!accepted.has(goalValues.join('')));
        accepted.add(goalValues.join(''));
        const low=ids.filter((_,i)=>goalValues[i]===Number(order[i])),high=ids.filter(x=>!low.includes(x));
        assert(low.length&&high.length);
        const mistaken=follow(room,start,[high[0],5,high[0],5]);
        assert.deepEqual(mistaken.values,start.values);
        const armed=follow(room,mistaken,[...low,5,...high]);
        assert.deepEqual(dial.map(k=>armed.values[k]),goalValues);
        const sent=follow(room,armed,[3]);
        let missed=planWalk(room,sent,room.objects[5].at,true).arrival;
        assert(missed.values[clock]>=2);
        const early=walkToExit(room,follow(room,missed,[6]));
        assert(early.won&&early.values.water===3&&early.values.power===1);
        while(missed.values[clock])missed=advance(room,missed,{type:'wait'}).state;
        assert.equal(follow(room,missed,[6]),null);
        const retry=follow(room,missed,[3]);
        assert.deepEqual(retry.values,sent.values);
        for(const dispatch of [retry,follow(room,armed,[5,3])]){
          let near=planWalk(room,dispatch,room.objects[5].at,true).arrival;
          while(near.values[clock]>1)near=advance(room,near,{type:'wait'}).state;
          const last=walkToExit(room,follow(room,near,[6]));
          assert(last.won&&last.values.power===3&&last.values.water===dispatch.values.water);
        }
      }
    }
  }
});
