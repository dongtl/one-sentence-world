// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,findPlayableSolution,makeState,replay,restoreFact,testConditions} from '../app/game/engine.mjs';
import {planWalk,walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {captureFact,listMemoryFacts} from '../app/game/facts.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {bellsRun,tramRun,seedlingRun} from '../app/web/offline-demo.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';

function previous(r=bellsRun()){
  const current=replay(r.room,findPlayableSolution(r.room,r.startFact).actions,r.startFact).state;
  const row=r.puzzleHistory.at(-1),base={...row,sprint:undefined,bells:undefined};
  return {...r,current,index:17,puzzleHistory:[
    {...base,family:'reset',profile:'exchange+ordering+reset+resource+routing'},
    {...base,family:'crossing',profile:'ordering+resource+spatial'},row]};
}
function request(r){
  return {protocolVersion:2,qualityVersion:1,index:r.index+1,seed:r.seed,generationMode:'offline',
    director:{version:1,mode:'auto'},remembered:captureFact(r.room,r.current,r.room.memoryFacts.at(-1).id)};
}
const origin=previous(),req=request(origin),input={...req,history:origin.puzzleHistory};
const target=directorTarget(input);
const load=run=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:seedlingRun().room,
  freshRun:()=>assert.fail('save rejected')}).run;
const visit=(room,state,...ids)=>walkDevices(room,state,ids.map(n=>room.objects[n-1]));
function wait(room,state,until=0){
  assert(state.values[room.timers[0]]>=until);
  while(state.values[room.timers[0]]>until)state=advance(room,state,{type:'wait'}).state;
  return state;
}

test('every chart has a real range gap, last-turn pickup, one lift and a way back from a late flight',async()=>{
  const {skyPuzzle}=await import('../app/game/puzzle-sky.mjs');
  const {reviewPuzzle}=await import('../app/game/puzzle-quality.mjs');
  const {checkDraft}=await import('../app/game/harness.mjs');
  const {proceduralDrawings}=await import('../app/game/puzzle-synthesis.mjs');
  const shapes=new Set();
  for(const direct of ['water','power'])for(const site of [0,1,2,3])for(const returnDock of [false,true])for(const spare of [0,1]){
    const settings={direct,site,returnDock,spare};
    const c={...input,target,index:input.index+site};
    const program=skyPuzzle(c,settings),plan=compilePuzzle(program,c);
    const {room,solution}=checkDraft({...plan.room,assets:proceduralDrawings(plan.briefs,c)},c.remembered,[],
      {protocolVersion:2,plan:{technique:'generated',requireMemory:true},library:plan.library});
    const q=reviewPuzzle(room,c.remembered,solution,{target});
    assert(q.minInteractions>=4&&q.decisions>=2&&q.raceWindows>=1);
    shapes.add(q.pattern);
    const [clock]=room.timers,start=makeState(room,c.remembered);
    const dock=room.objects.findIndex(o=>o.id===room.memoryFacts.at(-1).objectId)+1;
    for(const id of [4,5]){
      const forecast=(id===4?'water':'power')===direct;
      const sent=visit(room,start,id,3);
      assert(sent);
      const directArrival=planWalk(room,sent,room.objects[6].at,true).arrival;
      assert.equal(directArrival.values[clock],forecast?spare+1:0);
      const boosted=visit(room,sent,6);
      assert.equal(!!boosted,!forecast);
      if(boosted)assert(!visit(room,boosted,6));
      const approach=planWalk(room,boosted||sent,room.objects[6].at,true);
      assert.equal(approach.arrival.values[clock],1+spare);
      const late=wait(room,approach.arrival);
      assert(!visit(room,late,7));
      assert.deepEqual(visit(room,late,3).values,sent.values);
      const last=wait(room,approach.arrival,1);
      const win=walkToExit(room,visit(room,last,7,dock));
      assert(win?.won);
      assert.equal(win.values[id===4?'water':'power'],3);
      assert.equal(win.values[id===4?'power':'water'],1);
    }
  }
  assert(shapes.size>=3);
});

test('the optional flight tool is narrowly advertised and rejects mixed or invalid envelopes',async()=>{
  const {modelFromEnvironment}=await import('../app/server/provider.mjs');
  const {expandSkyRelay,skyOffer}=await import('../app/game/puzzle-sky.mjs');
  const args={site:2,spare:1,direct:'power',returnDock:false};
  const ctx={...input,target};
  let prompt;
  const provider=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  for(const [i,context] of [ctx,{...ctx,director:{version:1,mode:'timed'}},{...ctx,history:[]},
    {...ctx,target:{...target,factRoute:'timed'}},{...ctx,target:{...target,tier:2}},
    {...ctx,remembered:{...ctx.remembered,value:0}}].entries()){
    await provider.planPuzzle(context);
    assert.equal(prompt.includes('skyRelay'),i===0);
    assert.equal(Boolean(skyOffer(context)),i===0);
    if(i)assert.throws(()=>expandSkyRelay({skyRelay:args},context),/skyRelay/);
  }
  for(const envelope of [{skyRelay:args,patch:{}},{skyRelay:null},{skyRelay:[]},
    ...[{site:4},{site:-1},{site:1.5},{spare:2},{spare:'0'},{direct:'battery'},{returnDock:1},{at:[4,3]}]
      .map(bad=>({skyRelay:{...args,...bad}}))]){
    assert.throws(()=>expandSkyRelay(envelope,ctx),/skyRelay/);
  }
});

test('a simulated designer can repair bad parameters, pick the long wing and deliver an ordinary replayable program',async()=>{
  const {proceduralDrawings}=await import('../app/game/puzzle-synthesis.mjs');
  const {skyPuzzle}=await import('../app/game/puzzle-sky.mjs');
  const options={direct:'water',site:1,spare:0,returnDock:true};
  const plan=compilePuzzle(skyPuzzle(input,options),input);
  const drawings=proceduralDrawings(plan.briefs,input);
  let calls=0;
  const provider={modelName:'sim',async planPuzzle(ctx){
    if(!calls++)return {skyRelay:{...options,spare:100}};
    assert.match(ctx.feedback,/skyRelay/);
    return {skyRelay:options};
  },async draw({id}){return drawings[id]}};
  const {nextRun,level}=await advanceRun(origin,{...req,generationMode:'ai'},{
    generateRemote:request=>generateRoom(request,{provider}),generateOffline:()=>assert.fail('model not accepted')});
  assert.equal(calls,2);
  assert.equal(level.source,'model');
  assert.equal(level.design.programVersion,1);
  assert.deepEqual(level.design,plan.program);
  assert(visit(nextRun.room,nextRun.current,4,3,7,4));
  assert(!visit(nextRun.room,nextRun.current,5,3,7));
  assert(visit(nextRun.room,nextRun.current,5,3,6,7,4));
  assert(!replay(nextRun.room,level.solution).state.won);
});

test('isolated glider carries an original package and binds distances to real rules even after reload',async()=>{
  const {skyRun}=await import('../app/web/offline-demo.mjs');
  const {skyChart}=await import('../app/game/puzzle-sky.mjs');
  const r=load(skyRun()),{room,current}=r,c=skyChart(r);
  assert.equal(r.startFact.definition.property,'duet');
  assert.equal(current.turn,0);
  assert.equal(c.direct,'power');
  assert.equal(c.dock,8);
  const port=room.objects[c.dock-1],drawing=room.assets[port.kind];
  assert.equal(drawing.role,'other');
  assert.notDeepEqual(drawing.idle,drawing.active);
  const loaded=visit(room,current,4,3,6);
  assert.deepEqual(load({...r,current:loaded}).current,loaded);
  const landed=walkToExit(room,visit(room,loaded,7,8));
  assert(landed.won);
  const earned=listMemoryFacts(room,landed).find(f=>f.definition.property==='airlift');
  assert.deepEqual(earned.subject.recipe,drawing);
  const {nextRun}=await advanceRun({...r,current:landed},{...request(r),remembered:earned},
    {generateOffline:body=>generateRoom(body)});
  assert.deepEqual(nextRun.startFact.subject.recipe,drawing);
  const changed=structuredClone(r);
  changed.room.objects[5].actions[0].set[c.clock]=1;
  assert(!skyChart(changed));
  const forged={...landed,values:{...landed.values,water:3,power:3}};
  const recovered=load({...r,current:forged,undoHistory:[loaded]});
  assert.deepEqual(recovered.current,loaded);
});

test('all glider stamps stay inside the frame',async()=>{
  const {semanticRecipe}=await import('../app/game/semantic-art.mjs');
  const {validateAssetLibrary}=await import('../app/game/schema.mjs');
  for(let seed=0;seed<70;seed++){
    const drawing=semanticRecipe('wings',{role:'other',description:'云帆空投箱。'},{index:17,seed});
    validateAssetLibrary({wings:drawing});
    assert(drawing.idle.some(([shape,,,w,h])=>shape==='ellipse'&&w>=40&&h<=24),'missing broad canopy');
    assert.notDeepEqual(drawing.idle,drawing.active);
  }
});

test('water wing, power wing, wind and pickup all have distinct silhouettes even with no colour',async()=>{
  const {paintDevice}=await import('../app/web/visuals.mjs');
  const {skyRun}=await import('../app/web/offline-demo.mjs');
  const {skyChart}=await import('../app/game/puzzle-sky.mjs');
  const run=skyRun(),chart=skyChart(run);
  for(const theme of ['forest','graphite','paper']){
    const shapes=run.room.objects.slice(3,7).map(o=>{
      const calls=[];
      const ctx=new Proxy({},{get(_,key){return (...args)=>calls.push([key,...args])}});
      paintDevice(ctx,run.room,o,run.current.values,theme,null,null,null,null,chart);
      return JSON.stringify(calls);
    });
    assert.equal(new Set(shapes).size,4);
  }
});

test('flight reset preview recommends the live launcher and never sends the player back to a dead reserve',async()=>{
  const {skyRun}=await import('../app/web/offline-demo.mjs');
  const {skyChart}=await import('../app/game/puzzle-sky.mjs');
  const {resetWarning}=await import('../app/web/presentation.mjs');
  const r=skyRun(),{room,current,verification,startFact}=r,flight=skyChart(r);
  const docked=visit(room,current,4,3,6,7,8);
  const stranded=restoreFact(room,docked,listMemoryFacts(room,docked).at(-1));
  for(const state of [current,docked,stranded])for(const locale of ['zh-CN','en']){
    const en=locale==='en';
    for(const fact of listMemoryFacts(room,state)){
      const advice=resetWarning(room,fact,verification,locale,undefined,state,flight);
      if(fact.definition.field===startFact.definition.field&&fact.value===1){
        assert.equal(advice,null);
      }else{
        assert.match(advice,en?/cannot win/i:/无法通关/);
        assert.doesNotMatch(advice,en?/water or charge/i:/改选水量或电量/);
        assert.match(advice,en?/restart/i:/重开/);
        if(state!==stranded)assert.match(advice,en?/keep.*#3/i:/保留.*3 号/);
        else assert.doesNotMatch(advice,en?/keep.*#3/i:/保留.*3 号/);
      }
    }
  }
});

test('reloading a flight derives both mission languages from real rules despite stale goal and challenge text',async()=>{
  const {skyRun}=await import('../app/web/offline-demo.mjs');
  const r=skyRun(),expected=structuredClone(r.verification.brief);
  r.verification.brief.goal={zh:'去 4 号收帆',en:'Dock at #4'};
  r.verification.brief.challenge={zh:'借风恢复到 2',en:'Restore range to 2'};
  assert.deepEqual(load(r).verification.brief,expected);
  delete r.verification.brief;
  assert.deepEqual(load(r).verification.brief,expected);
});

test('a late post-sprint puzzle uses the actual recording to launch and offers two ways home',async()=>{
  assert.deepEqual(target.tags,['timed','ordering']);
  let record;
  const {level,nextRun:r}=await advanceRun(origin,req,{generateOffline:body=>generateRoom(body,{onDiagnostic:d=>record=d})});
  assert.equal(level.design.outgoing.property,'airlift');
  assert.deepEqual(record.searchFailures,[]);
  assert.equal(level.impact.type,'required');
  assert(level.quality.minInteractions>=4&&level.quality.decisions>=2&&level.quality.raceWindows>=1);
  assert(!level.quality.productionChain);
  const {room,current}=r,[,,source]=room.objects;
  assert.equal(source.id,req.remembered.definition.objectId);
  assert.deepEqual(room.assets[source.kind],req.remembered.subject.recipe);
  assert.deepEqual(missingEnglish(room),[]);
  assert(!replay(room,level.solution).state.won);
  assert(!visit(room,current,3));
  const outcomes=[];
  for(const port of [4,5]){
    const packed=visit(room,current,port);
    assert.deepEqual(visit(room,packed,9-port).values,current.values);
    const flying=visit(room,packed,3);
    assert(flying);
    const direct=visit(room,flying,7);
    const via=visit(room,flying,6);
    assert.notEqual(Boolean(direct),Boolean(via));
    const start=load({...r,current:via||flying}).current;
    const dock=Number(room.objects.findIndex(o=>o.id===room.memoryFacts.at(-1).objectId))+1;
    const won=walkToExit(room,visit(room,start,7,dock));
    assert(won?.won);
    assert.deepEqual([won.values.water,won.values.power],port===4?[3,1]:[1,3]);
    outcomes.push(!!direct);
    const crate=listMemoryFacts(room,won).find(f=>f.definition.property==='airlift');
    assert.equal(crate.value,1);
    assert(!testConditions(room.exit.when,restoreFact(room,won,crate).values));
    const expired=wait(room,start);
    assert.deepEqual(visit(room,expired,3).values,flying.values);
    assert.deepEqual(visit(room,expired,9-port,9-port,3).values,visit(room,current,9-port,3).values);
  }
  assert.deepEqual(outcomes.sort(),[false,true]);
});
