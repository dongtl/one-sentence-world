// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {directorTarget} from '../app/game/director.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {listMemoryFacts} from '../app/game/facts.mjs';
import {findPlayableSolution,findSolution,replay,restoreFact,testConditions} from '../app/game/engine.mjs';
import {magnetStatus} from '../app/web/magnet-guide.mjs';
import {resetWarning} from '../app/web/presentation.mjs';
import {advanceRun,choiceHistory} from '../app/web/progression.mjs';
import {liftsRun,seedlingRun} from '../app/web/offline-demo.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';

const origin=liftsRun();
origin.current=replay(origin.room,findPlayableSolution(origin.room,origin.startFact).actions,origin.startFact).state;
function fixture(value=1){
  const r=structuredClone(origin);
  r.seed=3;
  r.current.values.water=3;
  const device=r.room.memoryFacts.find(f=>f.type==='boolean');
  r.current.values[device.field]=value;
  Object.assign(r.puzzleHistory.at(-1),{family:'reset',profile:'ordering+reset+resource+routing'});
  return r;
}
function request(r){
  const remembered=listMemoryFacts(r.room,r.current).find(f=>f.definition.type==='boolean');
  return {protocolVersion:2,qualityVersion:1,generationMode:'offline',seed:r.seed,index:r.index+1,remembered,
    director:{version:1,mode:'auto'},history:choiceHistory(r,remembered,'auto')};
}
const enter=r=>advanceRun(r,request(r),{generateOffline:b=>generateRoom(b)});
const reload=run=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:seedlingRun().room,
  freshRun:()=>assert.fail('Unexpected save loss')}).run;

function deliver({room,startFact},goal){
  const exit={...room.exit,when:[...room.exit.when,['water','=',goal.water],['power','=',goal.power]]};
  const result=findSolution({...room,exit},startFact);
  assert.equal(result.status,'solved');
  const visits=result.actions.filter(a=>a.type==='interact').map(a=>room.objects.findIndex(o=>o.id===a.id)+1);
  const win=replay(room,result.actions,startFact);
  assert(win.valid&&win.state.won);
  assert.deepEqual([win.state.values.water,win.state.values.power],[goal.water,goal.power]);
  assert(!room.objects.some(o=>o.actions.some(a=>testConditions(a.when,win.state.values))));
  assert.equal(listMemoryFacts(room,win.state).length,4);
  return {visits,actions:result.actions,state:win.state};
}

test('a single device starts and recalls the car, and the last machine selects the payout',async()=>{
  for(const value of [0,1]){
    const r=fixture(value),q=request(r);
    assert.equal(directorTarget(q).journey,'exchange');
    const {nextRun:n,level}=await enter(r);
    assert.equal(n.room.title,'磁力货场');
    assert.equal(level.impact.type,'required');
    assert.equal(n.room.objects[2].id,q.remembered.definition.objectId);
    assert.equal(n.startFact.value,value);
    assert.equal(findPlayableSolution(n.room).status,'unsolved');
    const proof=level.quality;
    assert.equal(proof.journey,'exchange');
    assert.equal(proof.minInteractions,9);
    assert(proof.decisions>=2&&!proof.resets);
    assert.equal(proof.pattern,'abacbdabe');
    const {water,power}=proof.tradeFinishes;
    assert.deepEqual(deliver(n,water).visits,[3,5,3,6,5,4,3,5,7]);
    assert.deepEqual(deliver(n,power).visits,[3,5,3,4,5,6,3,5,7]);
    assert.deepEqual(reload(n).verification.quality.tradeFinishes,proof.tradeFinishes);
  }
});

const spec={start:'water',water:[3,0],power:[1,2]};

test('all reachable cargo placements keep the unattended platform safe and let the player change the payout',async()=>{
  const {checkDeliverySnapshots}=await import('../app/game/puzzle-quality.mjs');
  const {nextRun:n}=await enter(fixture());
  const {room,startFact,current}=n;
  const {graph}=checkDeliverySnapshots(room,startFact,current,[],true);
  assert(graph.exhaustive);
  const arrivals=new Set([0]),outcomes={water:new Set(),power:new Set()};
  const itemFields=room.objects.slice(3).map(o=>o.stateField);
  const car=Object.keys(room.fields).find(k=>room.fields[k].label==='缆车在右台');
  assert(car);
  for(const i of arrivals){
    const {state,edges}=graph.nodes[i],v=state.values;
    const [wheel,core,motor,signed]=itemFields.map(k=>v[k]);
    if(core!==v[car])assert(wheel!==core&&motor!==core);
    if(signed){
      assert(wheel&&core&&motor&&v[car]);
      outcomes[v.water>=2?'water':'power'].add(i);
    }
    for(const edge of edges.filter(e=>e.action.type==='interact')){
      assert(!signed);
      const station=room.objects.findIndex(o=>o.id===edge.action.id)+1;
      const to=graph.nodes[edge.to].state.values;
      const moved=itemFields.slice(0,3).filter(k=>v[k]!==to[k]);
      if(moved.length){
        assert.equal(moved.length,1);
        assert.equal(moved[0],itemFields[station-4]);
        assert.equal(v[car],v[moved[0]]);
        assert.equal(to[car],1-v[car]);
      }else if(v[car]!==to[car])assert.equal(station,to[car]?7:3);
      arrivals.add(edge.to);
    }
  }
  for(const origins of Object.values(outcomes)){
    assert(origins.size);
    for(const i of origins)for(const e of graph.nodes[i].back)if(e.action.type==='interact')origins.add(e.from);
    for(const i of arrivals)if(!graph.nodes[i].state.values[itemFields[3]])assert(origins.has(i),'Stuck at node '+i);
  }
});

function signBeforeLeaving(n,goal){
  const {room,startFact}=n;
  // The shortest win can sign from the exit tile itself. Plan from below #7 instead,
  // then replay those same steps against the real room with its original exit.
  const {actions}=deliver({...n,room:{...room,exit:{...room.exit,at:[6,2]}}},goal);
  const {valid,state}=replay(room,actions.slice(0,actions.findLastIndex(a=>a.type==='interact')+1),startFact);
  assert(valid&&!state.won&&testConditions(room.exit.when,state.values));
  return state;
}

test('retaining a yard receipt resets the delivery and cannot unlock a third payout',async()=>{
  for(const value of [0,1]){
    const {nextRun:n,level}=await enter(fixture(value));
    const {room,startFact}=n;
    for(const goal of Object.values(level.quality.tradeFinishes)){
      const signed=signBeforeLeaving(n,goal);
      for(const fact of listMemoryFacts(room,signed)){
        const current=restoreFact(room,signed,fact);
        assert(!testConditions(room.exit.when,current.values),fact.definition.id);
        const canStart=fact.definition.id===startFact.definition.id;
        assert.equal(findPlayableSolution(room,fact).status,canStart?'solved':'unsolved');
        for(const lang of ['zh-CN','en']){
          const warning=resetWarning(room,fact,n.verification,lang);
          if(canStart)assert.equal(warning,null);
          else assert.match(warning,lang==='en'?/cannot win/:/无法通关/);
        }
      }
    }
  }
});

test('a reset that loses the start condition points to a real restart even after reloading',async()=>{
  const {nextRun:n,level}=await enter(fixture());
  const {room,startFact}=n;
  const signed=signBeforeLeaving(n,level.quality.tradeFinishes.water);
  for(const fact of listMemoryFacts(room,signed)){
    if(fact.definition.id===startFact.definition.id)continue;
    const current=restoreFact(room,signed,fact);
    const restored=reload({...n,current,undoHistory:[],resetRecord:{roomId:room.id,fact,before:signed.values}});
    assert.deepEqual(restored.current,current);
    for(const {id} of room.objects.slice(2)){
      assert.equal(magnetStatus(restored,id,false),'重开本关');
      assert.equal(magnetStatus(restored,id,true),'Restart room');
    }
  }
});

test('the proposal and guide are scoped to verified cargo rules, a recent yard yields to a garden',async()=>{
  const {magnetChart,magnetOffer,expandMagnet}=await import('../app/game/puzzle-magnet.mjs');
  const r=fixture(),req=request(r),ctx={...req,target:directorTarget(req)};
  assert(magnetOffer(ctx));
  assert(!magnetOffer({...ctx,director:{version:1,mode:'reset'}}));
  assert(!magnetOffer({...ctx,target:{factRoute:'exchange'}}));
  for(const bad of [null,{},1,{...spec,start:'both'},{...spec,power:[1,1]},{...spec,water:[4,0]},
    {...spec,water:[2.5,0]},{...spec,water:[2,0,1]},{...spec,water:[2,2]},{...spec,bonus:1}])
    assert.throws(()=>expandMagnet({magnetYard:bad},ctx),/magnetYard/);
  assert.throws(()=>expandMagnet({magnetYard:spec,title:'Other'},ctx),/magnetYard/);
  assert.throws(()=>expandMagnet({magnetYard:spec},{...ctx,target:{}}),/magnetYard/);
  const {nextRun:n}=await enter(r);
  const chart=magnetChart(n);
  assert(chart);
  assert.equal(n.room.assets[n.room.objects[6].kind].role,'other');
  const invalid=structuredClone(n);
  invalid.room.objects[4].actions[0].set.water=0;
  assert(!magnetChart(invalid));
  assert(!magnetChart({...n,startFact:{...n.startFact,value:0}}));
  const invalidSave=structuredClone(n);
  invalidSave.current.values[chart.car]=1;
  invalidSave.room.intro='错误引导';
  invalidSave.room.translations.en['错误引导']='Wrong goal';
  invalidSave.verification.brief.challenge.en='Misleading copy';
  const fixed=reload(invalidSave);
  assert.deepEqual(fixed.current,n.current);
  assert.equal(fixed.room.intro,n.room.intro);
  assert.equal(fixed.verification.brief.challenge.en,n.verification.brief.challenge.en);
  const old=n.puzzleHistory.at(-1);
  const earlier={...old,title:'Other name'};
  assert(!magnetOffer({...ctx,history:[earlier,...ctx.history]}));
  assert(magnetOffer({...ctx,history:[{...earlier,pattern:'abccde'},...ctx.history]}));
  const {synthesizePuzzle}=await import('../app/game/puzzle-synthesis.mjs');
  assert.equal(synthesizePuzzle({...ctx,history:[earlier,...ctx.history]}).outgoing.property,'bloom');
  assert.equal(synthesizePuzzle({...ctx,attempt:8}).outgoing.property,'bloom');
});

test('a simulated designer can repair a payout and both outcomes survive a mid-trip save',async()=>{
  const r=fixture(0),req=request(r),ctx={...req,target:directorTarget(req)};
  let instructions;
  const model=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    instructions=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await model.planPuzzle(ctx);
  assert(instructions.includes('magnetYard'));
  await model.planPuzzle({...ctx,target:{...ctx.target,journey:'reset',factRoute:'reset'}});
  assert(!instructions.includes('magnetYard'));
  const attempts=[];
  const provider={modelName:'fixture',async draw(){return deviceRecipe},async planPuzzle(c){
    attempts.push(c);
    return {magnetYard:attempts.length===1?{...spec,power:[2,3]}:spec};
  }};
  const {level,nextRun:n}=await advanceRun(r,{...req,generationMode:'ai'},{generateRemote:b=>generateRoom(b,{provider})});
  assert.equal(level.source,'model');
  assert.equal(attempts.length,2);
  assert.match(attempts[1].feedback,/magnetYard/);
  assert.equal(n.room.title,'磁力货场');
  for(const [id,goal] of Object.entries(level.quality.tradeFinishes)){
    assert.deepEqual([goal.water,goal.power],spec[id]);
    const {actions}=deliver(n,goal);
    const split=actions.findIndex(a=>a.type==='interact'&&a.id===n.room.objects[id==='water'?5:3].id)+1;
    assert(split>0);
    const current=replay(n.room,actions.slice(0,split),n.startFact).state;
    const loaded=reload({...n,current,undoHistory:[n.current]});
    assert.deepEqual(loaded.current,current);
    assert.deepEqual(loaded.undoHistory,[n.current]);
    assert.deepEqual(loaded.verification.quality.tradeFinishes,level.quality.tradeFinishes);
  }
  const fallback=await generateRoom({...req,generationMode:'ai'},{provider:{...provider,async planPuzzle(){return {magnetYard:null}}}});
  assert.equal(fallback.source,'offline');
  assert.equal(fallback.quality.journey,'exchange');
});
