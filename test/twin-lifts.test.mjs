// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {advanceRun,choiceHistory} from '../app/web/progression.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {makeState,replay,restoreFact} from '../app/game/engine.mjs';
import {captureFact,listMemoryFacts} from '../app/game/facts.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {proceduralDrawings,synthesizePuzzle} from '../app/game/puzzle-synthesis.mjs';
import {checkDeliverySnapshots,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';

const request=r=>({index:r.index+1,seed:r.seed,protocolVersion:2,qualityVersion:1,generationMode:'offline',
  director:{version:1,mode:'auto'},remembered:captureFact(r.room,r.current,'resource_power')});
async function opening(){
  let r=seedlingRun(29011);
  for(let i=0;i<3;i++){
    const {level,nextRun}=await advanceRun(r,request(r),{generateOffline:b=>generateRoom(b)});
    nextRun.current=replay(nextRun.room,level.solution,nextRun.startFact).state;
    assert(nextRun.current.won);
    r=nextRun;
  }
  const req=request(r),body={...req,history:choiceHistory(r,req.remembered,'auto')};
  return {r,req,ctx:{...body,target:directorTarget(body)}};
}
const {r,req,ctx}=await opening();
function checked(program,c){
  const plan=compilePuzzle(program,c);
  const room={...plan.room,assets:proceduralDrawings(plan.briefs,c)};
  return {...checkDraft(room,c.remembered,[],{protocolVersion:2,library:plan.library,
    plan:{technique:'generated',requireMemory:true}}),brief:plan.brief,aliases:plan.aliases};
}
const old=()=>synthesizePuzzle({...ctx,target:{...ctx.target,avoidProduction:false},attempt:0});

test('keeping even an empty battery in room 5 changes the job after an intervening prism',async()=>{
  assert.equal(ctx.remembered.value,0);
  assert.deepEqual(ctx.history.map(h=>h.productionChain),[false,true,false]);
  assert.equal(old().devices[0].key,'collector');
  const {level}=await advanceRun(r,req,{generateOffline:b=>generateRoom(b)});
  assert.equal(level.room.title,'双塔升降机');
  assert.equal(level.impact.type,'required');
  assert(level.quality.raceWindows);
  assert(!level.quality.productionChain);
  assert.deepEqual(missingEnglish(level.room),[]);
});

test('recent winning operations, including older history, count for ten rooms only on ordinary automatic battery routes',()=>{
  const [,line,other]=ctx.history;
  const target=(history,director=ctx.director)=>directorTarget({...ctx,history,director});
  const changed={...line,title:'New name'};
  const legacy={...line}; delete legacy.productionChain;
  for(const row of [changed,legacy]){
    assert.equal(target([row,other,other,other]).avoidProduction,true);
    assert(!target([row,other,other,other]).repeatProduction);
    assert(target([row,other,other,other,other]).repeatProduction);
    assert(target([row,...Array(9).fill(other)]).avoidProduction);
    assert(!target([row,...Array(10).fill(other)]).avoidProduction);
    assert(!target([row,other],{version:1,mode:'timed'}).avoidProduction);
  }
  assert(!target([{...line,productionChain:false},other]).avoidProduction);
  assert(!directorTarget({...ctx,director:undefined}).avoidProduction);
});

for(const change of ['title','collector kind','both kinds'])
test('simulated designer revises repeated work on server and client after changing '+change,async()=>{
  const program=old();
  if(change==='title')program.title={zh:'气泡迷宫',en:'Bubble maze'};
  else program.devices[0].kind='relay';
  if(change==='both kinds')program.devices[1].kind='crank';
  const before=checked(program,ctx);
  assert.throws(()=>reviewPuzzle(before.room,ctx.remembered,before.solution,ctx),/collector.*console/i);
  let n=0;
  const ai=await generateRoom({...ctx,generationMode:'ai'},{provider:{modelName:'fixture',
    async planPuzzle({feedback}){if(!n++)return program;assert.match(feedback,/collector.*console/i);
      return {twinLifts:{water:'20',power:'31'}}},
    async draw(){return deviceRecipe}}});
  assert.equal(n,2);
  assert.equal(ai.source,'model');
  assert.equal(ai.room.title,'双塔升降机');
  let fallback=false;
  const result=await advanceRun(r,{...req,generationMode:'ai'},{
    generateRemote:async()=>({...ai,...before,design:program}),
    generateOffline:b=>{fallback=true;return generateRoom(b)}
  });
  assert(fallback);
  assert.equal(result.level.source,'offline');
  let prompt;
  const model=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await model.planPuzzle(ctx);
  assert.match(prompt,/twinLifts/);
});

const visit=(room,state,...ns)=>walkDevices(room,state,ns.map(n=>room.objects[n-1]));
test('lift instruments follow in-place changes to drive rules and starting charge',async()=>{
  const {liftChart}=await import('../app/game/puzzle-lifts.mjs');
  const {liftsRun}=await import('../app/web/offline-demo.mjs');
  const run=liftsRun(),chart=liftChart(run);
  const drive=run.room.objects[4].actions[0].add;
  drive[chart.fields.a]=-1;
  assert(!liftChart(run),'stale drive controls');
  drive[chart.fields.a]=1;
  assert(liftChart(run));
  run.startFact.value=0;
  assert(!liftChart(run),'stale starting charge');
});

test('restore truthful lift labels and reject a fake delivery after reloading',async()=>{
  const {liftChart}=await import('../app/game/puzzle-lifts.mjs');
  const {liftsRun}=await import('../app/web/offline-demo.mjs');
  const {loadSavedRun}=await import('../app/web/saves.mjs');
  const run=liftsRun(),original=structuredClone(run);
  const read=()=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:seedlingRun().room,
    freshRun:()=>assert.fail('lost save')});
  const {fields}=liftChart(run);
  run.current=visit(run.room,run.current,3,6,4);
  const partial=structuredClone(run.current);
  run.room.objects[4].label='错误方向';
  delete run.room.translations.en['A 上行'];
  run.room.translations.en['错误方向']='Wrong direction';
  run.verification.brief.challenge.zh='错误目标';
  const fixed=read().run;
  assert.deepEqual(fixed.current,partial);
  assert.equal(fixed.room.objects[4].label,'A 上行');
  assert.equal(fixed.room.translations.en['A 上行'],'A up');
  assert.deepEqual(fixed.verification.brief,original.verification.brief);
  run.current.values[fields.phase]=3;
  run.current.values[fields.delivered]=1;
  run.undoHistory=[original.current];
  const loaded=read();
  assert(loaded.needsBackup);
  assert.deepEqual(loaded.run.current,original.current);
});

test('every offered stop pair works, and carrying the delivery alone cannot skip the job',async()=>{
  const {liftPuzzle,liftOptions,liftChart}=await import('../app/game/puzzle-lifts.mjs');
  for(const value of [0,1,2,3])for(const timed of [true,false])for(const spec of liftOptions(value)){
    const c=liftContext(value,timed),fact=c.remembered;
    const {room,solution}=checked(liftPuzzle(c,spec),c);
    assert.deepEqual(liftChart({room,startFact:fact,index:c.index,seed:c.seed}).spec,spec);
    const q=reviewPuzzle(room,fact,solution,c);
    assert(q.minInteractions>=5);
    const start=makeState(room,fact);
    const {graph}=checkDeliverySnapshots(room,fact,start,[],true);
    const wins=graph.nodes.filter(n=>n.state.won);
    assert.deepEqual(new Set(wins.map(n=>n.state.values.water+'/'+n.state.values.power)),new Set(['3/1','1/3']));
    const end=wins[0].state,delivery=captureFact(room,end,room.memoryFacts.at(-1).id);
    assert(!walkToExit(room,restoreFact(room,end,delivery))?.won);
  }
});
function liftContext(value,timed=true){
  const remembered={...ctx.remembered,value};
  const factRoute=timed?'timed':'routing';
  return {...ctx,remembered,target:{avoidProduction:true,factRoute,tags:['resource',factRoute],
    minInteractions:4,minDecisions:2,...(timed?{requiresTimeWindow:true}:{requiresReversibleRouting:true})}};
}
test('the recipe rejects duplicate or trivial stops, extra keys, wrong starts and repeated offers',async()=>{
  const {expandLifts,liftOffer}=await import('../app/game/puzzle-lifts.mjs');
  const spec={water:'20',power:'31'};
  assert(liftOffer(ctx));
  const recent={...ctx,history:[...ctx.history,{...ctx.history[1],title:'Twin lifts',productionChain:false}]};
  assert(!liftOffer(recent));
  for(const c of [recent,{...ctx,director:{version:1,mode:'timed'}},liftContext(3)])
    assert.throws(()=>expandLifts({twinLifts:spec},c),/twinLifts/);
  for(const proposal of [null,{},[],{twinLifts:spec,layout:'ring'},
    ...[null,[],{...spec,water:20},{...spec,water:'11'},{...spec,water:'31'},{...spec,extra:true},
      {water:'10',power:'32'},{water:'10',power:'20'}].map(twinLifts=>({twinLifts}))])
    assert.throws(()=>expandLifts(proposal,ctx),/twinLifts/);
});

test('all charge levels give two steerable deliveries, real stops, recoverable attempts and no substitute for memory',async()=>{
  const {liftPuzzle,liftChart}=await import('../app/game/puzzle-lifts.mjs');
  for(const value of [0,1,2,3])for(const timed of [true,false]){
    const c=liftContext(value,timed),fact=c.remembered;
    const {room,solution,impact,aliases:a}=checked(liftPuzzle(c),c);
    const run={room,startFact:fact,index:c.index,seed:c.seed};
    assert.equal(impact.type,'required');
    assert.equal(visit(room,makeState(room),3),null);
    const proof=reviewPuzzle(room,fact,solution,c);
    assert(proof.reversibleRoutes>0);
    assert.equal(proof.raceWindows>0,timed);
    const chart=liftChart(run);
    assert(chart);
    assert.deepEqual(missingEnglish(room),[]);
    const armed=visit(room,makeState(room,fact),3);
    assert.deepEqual([armed.values[a.a],armed.values[a.b]],[value,3-value]);
    const {graph}=checkDeliverySnapshots(room,fact,armed,[],true);
    assert(graph.exhaustive);
    const wins=graph.nodes.filter(n=>n.state.won);
    assert.deepEqual(new Set(wins.map(n=>n.state.values.water+'/'+n.state.values.power)),new Set(['3/1','1/3']));
    for(const [i,{state,edges}] of graph.nodes.entries()){
      const v=state.values;
      if(v[a.phase]>0)assert(Number.isFinite(graph.distanceWithoutReset[i]),'no dead ends after start');
      if(state.won){
        assert.equal(v[a.delivered],1);
        assert.equal(''+v[a.a]+v[a.b],chart.spec[v.water===3?'water':'power']);
        assert(listMemoryFacts(room,state).some(f=>f.definition.property==='delivered'&&f.value===1));
      }
      if(v[a.phase]===1){
        for(const [n,step] of [[5,1],[6,-1]]){
          const next=visit(room,state,n);
          const clamp=x=>Math.max(0,Math.min(3,x));
          const x=clamp(v[a.a]+step),y=clamp(v[a.b]+(v[a.reverse]?-step:step));
          if(x===v[a.a]&&y===v[a.b])assert.equal(next,null);
          else assert.deepEqual([next.values[a.a],next.values[a.b]],[x,y]);
        }
        assert(visit(room,state,4));
      }
      if(timed&&v[a.phase]===2&&!v[a.clock]){
        assert.equal(visit(room,state,8),null);
        const retry=visit(room,state,7);
        assert.deepEqual(retry.values,{...v,[a.clock]:5});
        assert(walkToExit(room,visit(room,retry,8))?.won);
      }
      if(v[a.delivered])assert(!edges.some(e=>e.action.type==='interact'));
    }
    const altered=structuredClone(run);
    altered.room.objects[4].actions[0].add[a.a]=-1;
    assert(!liftChart(altered));
  }
});
