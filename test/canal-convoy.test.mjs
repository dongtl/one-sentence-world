// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {findPlayableSolution,makeState,replay,restoreFact,testConditions} from '../app/game/engine.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {captureFact,listMemoryFacts} from '../app/game/facts.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {checkDraft,generateRoom} from '../app/game/harness.mjs';
import {checkDeliverySnapshots,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {proceduralDrawings} from '../app/game/puzzle-synthesis.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {advanceRun,choiceHistory} from '../app/web/progression.mjs';
import {skyRun,seedlingRun} from '../app/web/offline-demo.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';

test('the first repeated exchange after a convoy uses the shore exactly once, before or after calibration',async()=>{
  const {synthesizePuzzle}=await import('../app/game/puzzle-synthesis.mjs');
  const history=[{...ctx.history[0],title:'Canal convoy'}];
  for(const routing of [false,true]){
    let plan;
    for(let attempt=0;attempt<4;attempt++){
      const p=synthesizePuzzle({...ctx,history,attempt});
      if(p.resources.power===2&&Boolean(p.fields.route)===routing)plan=compilePuzzle(p,ctx);
    }
    assert(plan);
    const {room,solution}=checkDraft({...plan.room,assets:proceduralDrawings(plan.briefs,ctx)},ctx.remembered,[],
      {protocolVersion:2,library:plan.library,plan:{technique:'generated',requireMemory:true}});
    const q=reviewPuzzle(room,ctx.remembered,solution,{target:ctx.target});
    assert.equal(q.journey,'spatial');
    assert.equal(solution.filter(a=>a.type==='interact'&&a.id===room.objects[4].id).length,1);
    assert.deepEqual(missingEnglish(room),[]);
    const start=makeState(room,ctx.remembered),opened=visit(room,start,3,...(routing?[6]:[]));
    for(const [a,b,w,p] of [[5,4,0,1],[4,5,1,0]]){
      const first=visit(room,opened,a),second=visit(room,first,b);
      const active=state=>room.objects[4].actions.some(op=>testConditions(op.when,state.values));
      assert.equal(active(first),a===4);
      assert.deepEqual(visit(room,first,3).values,opened.values,'recall loses or creates stock');
      assert.deepEqual(visit(room,first,3,b,a).values,visit(room,opened,b,a).values,'reversed order loses its payout');
      assert(!active(second));
      const end=walkToExit(room,visit(room,second,...(routing?[6,7,8]:[6,7])));
      assert(end.won);
      assert.deepEqual([end.values.water,end.values.power],[w,p]);
    }
  }
});

test('a saved convoy derives its orders and translations from checked actions, never stale guidance',async()=>{
  const {convoyChart}=await import('../app/game/puzzle-convoy.mjs');
  const {convoyRun}=await import('../app/web/offline-demo.mjs');
  const demo=convoyRun(),{room}=demo,chart=convoyChart(demo);
  const earlier=visit(room,demo.current,3,4);
  const current=visit(room,earlier,6);
  const stale=structuredClone({...demo,current,undoHistory:[earlier]});
  const source=room.memoryFacts.at(-1).statements[1];
  stale.verification.brief.challenge.en='Water at AX';
  stale.room.translations.en[source]='The convoy waybill is unsigned.';
  const restored=load(stale);
  assert.deepEqual(restored.current,current);
  assert.deepEqual(restored.undoHistory,[earlier]);
  assert.deepEqual(convoyChart(restored).orders,spec);
  assert.deepEqual(restored.verification.brief,demo.verification.brief);
  assert.equal(restored.room.translations.en[source],room.translations.en[source]);
  const wrong=structuredClone(stale);
  wrong.current.values[chart.slots[1]]=2;
  assert.deepEqual(load(wrong).current,earlier);
  const fake=structuredClone(stale);
  fake.room.objects[7].actions[0].add.power=-1;
  assert(!convoyChart(fake),'a stale guide promised the wrong price');
  assert(!convoyChart({...demo,startFact:{...demo.startFact,value:0}}));
});
test('the signed waybill can be the only carried fact in the next real room',async()=>{
  const {convoyRun}=await import('../app/web/offline-demo.mjs');
  const r=convoyRun();
  r.current=walkToExit(r.room,visit(r.room,r.current,3,4,6,5,8));
  const bill=listMemoryFacts(r.room,r.current).at(-1);
  const {nextRun,level}=await advanceRun(r,{...request,index:r.index+1,seed:r.seed,remembered:bill},
    {generateOffline:req=>generateRoom(req)});
  assert.deepEqual(nextRun.startFact,bill);
  assert.deepEqual(nextRun.room.assets[bill.subject.kind],bill.subject.recipe);
  assert(!nextRun.room.memoryFacts.some(f=>f.id===r.startFact.definition.id));
  assert(replay(nextRun.room,level.solution,bill).state.won);
});

test('matched canal rules repair both language sources and preserve the inherited object',async()=>{
  const {convoyRun}=await import('../app/web/offline-demo.mjs');
  const {factSentence}=await import('../app/game/facts.mjs');
  const r=convoyRun(),{room}=r;
  const signed=visit(room,r.current,3,4,6,5,8);
  const stale=structuredClone({...r,current:signed});
  const outgoing=stale.room.memoryFacts.at(-1);
  outgoing.statements.reverse();
  const quay=stale.room.objects[7],a=quay.actions;
  [a[0].text,a[1].text]=[a[1].text,a[0].text];
  const winch=stale.room.objects[4];
  [quay.hint,winch.hint]=[winch.hint,quay.hint];
  const fixed=load(stale);
  const bill=listMemoryFacts(fixed.room,fixed.current).at(-1);
  assert.equal(factSentence(bill,'zh-CN',fixed.room),'船队运单已签收');
  assert.equal(factSentence(bill,'en',fixed.room),'The convoy waybill is signed.');
  assert.deepEqual(fixed.room.objects,room.objects);
  assert.deepEqual(fixed.room.assets,room.assets);
  assert.deepEqual(fixed.startFact,r.startFact);
  assert.deepEqual(fixed.current,signed);
  assert.notDeepEqual(outgoing.statements,bill.definition.statements);
  stale.room.objects[7].actions[0].add.power=-1;
  assert.deepEqual(load(stale).room.memoryFacts.at(-1).statements,outgoing.statements);
});
test('manual crossings, ferries and beacons cannot unlock or rearm either repeat device offer',async()=>{
  const {puzzleHistoryEntry,readPuzzleHistory}=await import('../app/game/puzzle-quality.mjs');
  const {synthesizePuzzle}=await import('../app/game/puzzle-synthesis.mjs');
  const {convoyOffer}=await import('../app/game/puzzle-convoy.mjs');
  const {convoyRun}=await import('../app/web/offline-demo.mjs');
  const demo=convoyRun(),{quality,brief}=demo.verification;
  const entry=q=>puzzleHistoryEntry(q,{title:{en:'A shore'}});
  const other={...quality,journey:undefined};
  const manual=entry(other),ferry=entry({...other,ferry:{}}),beacon=entry({...other,tags:['reset','resource','spatial']});
  const device=entry(quality),convoy=puzzleHistoryEntry(quality,brief,demo.room,demo.startFact);
  const options=history=>({...ctx,history:readPuzzleHistory(history)});
  for(const row of [manual,ferry,beacon]){
    assert.equal(convoyOffer(options([row])),false);
    assert.equal(convoyOffer(options([device,row])),true);
    assert.equal(convoyOffer(options([{...convoy,title:'Changed name'},row])),false);
    for(let attempt=0;attempt<4;attempt++){
      const first=synthesizePuzzle({...options([row]),attempt});
      assert.equal(first.devices[0].actions.length,1,'first device crossing should have its original lift');
    }
  }
  assert.equal(convoyOffer(options(demo.puzzleHistory)),false);
  assert.equal(convoyOffer(options([{...ctx.history[0],ferryChoice:true}])),false);
  assert.equal(convoyOffer(options(ctx.history)),true,'pre-convoy automatic journeys still count');
});
test('a route diamond on the canal leaves the cargo symbol visible',async t=>{
  const {convoyRun}=await import('../app/web/offline-demo.mjs');
  const {convoyChart}=await import('../app/game/puzzle-convoy.mjs');
  const {paintBoard}=await import('../app/web/visuals.mjs');
  const r=convoyRun(),chart=convoyChart(r),current=visit(r.room,r.current,3,4,6);
  const prev=globalThis.window;
  globalThis.window={devicePixelRatio:1};
  t.after(()=>{if(prev===undefined)delete globalThis.window;else globalThis.window=prev});
  let pos,diamond;
  const ctx=new Proxy({translate:(x,y)=>{pos=[x,y]},rotate:radians=>{if(radians===Math.PI/4)diamond=pos}},{get:(o,k)=>o[k]??(()=>{})});
  const canvas={getContext:()=>ctx,getBoundingClientRect:()=>({width:540,height:420})};
  const draw=tile=>{
    diamond=null;
    paintBoard(canvas,r.room,current,'forest',{tiles:[tile]},null,null,null,null,null,null,null,chart);
    return diamond;
  };
  assert.deepEqual(draw([2,2]),[150,150]);
  const [x,y]=draw([4,2]);
  assert(x<4*60+18&&y>=2*60+40,'diamond covers cargo or berth letter');
});

const spec={start:'BD',water:'AB',power:'DE'};
const visit=(room,state,...ids)=>walkDevices(room,state,ids.map(n=>room.objects[n-1]));
const load=r=>loadSavedRun({getItem:()=>JSON.stringify(r)},{greenhouse:seedlingRun().room,freshRun:()=>assert.fail('save rejected')}).run;
function departure(){
  const r=skyRun(),row=r.puzzleHistory.at(-1);
  const current=replay(r.room,findPlayableSolution(r.room,r.startFact).actions,r.startFact).state;
  const remembered=captureFact(r.room,current,r.room.memoryFacts.at(-1).id);
  const history=[{...row,family:'crossing',profile:'ordering+resource+spatial',pattern:'abcd',title:'First crossing'},row];
  for(const index of [22,23]){
    const run={...r,current,index,puzzleHistory:history};
    const request={protocolVersion:2,qualityVersion:1,generationMode:'offline',director:{version:1,mode:'auto'},
      seed:r.seed,index:index+1,remembered};
    const body={...request,history:choiceHistory(run,remembered,'auto')},target=directorTarget(body);
    if(target.journey==='spatial')return {run,request,ctx:{...body,target}};
  }
  assert.fail('no crossing offer');
}
const {run,request,ctx}=departure();
test('a repeated auto crossing gives the player control of the convoy using the real carried device',async()=>{
  const {nextRun:r,level:l}=await advanceRun(run,request,{generateOffline:req=>generateRoom(req)});
  assert.equal(l.design.outgoing.property,'convoy');
  assert.equal(l.quality.journey,'spatial');
  assert.equal(l.impact.type,'required');
  assert(l.quality.decisions>=2&&l.quality.minInteractions>=5);
  assert(!l.quality.resetRequired&&!l.quality.resets);
  assert(!/(.)\1/.test(l.quality.pattern));
  assert.equal(r.room.objects[2].id,request.remembered.definition.objectId);
  assert.deepEqual(r.room.assets[r.room.objects[2].kind],request.remembered.subject.recipe);
  assert(!replay(r.room,l.solution).state.won);
  assert.deepEqual(missingEnglish(r.room),[]);
  assert.equal(r.room.title,'运河编队');
});
test('only repeat crossings offer cargo orders, with no same-boat, malformed or shortcut designs',async()=>{
  const {convoyOffer,expandConvoy}=await import('../app/game/puzzle-convoy.mjs');
  const {modelFromEnvironment}=await import('../app/server/provider.mjs');
  let prompt;
  const p=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  for(const [i,c] of [ctx,{...ctx,history:[]},{...ctx,director:{version:1,mode:'spatial'}},
    {...ctx,target:{...ctx.target,tier:2}},{...ctx,target:{...ctx.target,journey:'routing'}},
    {...ctx,history:[{...ctx.history[0],title:'Canal convoy'}]}].entries()){
    await p.planPuzzle(c);
    assert.equal(convoyOffer(c),!i);
    assert.equal(prompt.includes('canalConvoy'),!i);
    if(i)assert.throws(()=>expandConvoy({canalConvoy:spec},c),/canalConvoy/);
  }
  for(const bad of [{start:'AA'},{start:['B','D']},{water:'BA'},{power:'FG'},{start:null},{water:'AD'},
    {water:'DE'},{power:'BD'},{water:'ABCDE'},{secret:3}]){
    assert.throws(()=>expandConvoy({canalConvoy:{...spec,...bad}},ctx),/canalConvoy/);
  }
  for(const p of [{canalConvoy:spec,patch:{}},{canalConvoy:[]},{canalConvoy:null},{canalConvoy:spec,starPlate:{}}])
    assert.throws(()=>expandConvoy(p,ctx),/canalConvoy/);
});
test('a simulated designer can repair a one-swap manifest and deliver the revised orders to the player',async()=>{
  const {convoyPuzzle,convoyChart}=await import('../app/game/puzzle-convoy.mjs');
  const pick={start:'AE',water:'DE',power:'AB'};
  const draft=compilePuzzle(convoyPuzzle(ctx,pick),ctx),art=proceduralDrawings(draft.briefs,ctx);
  let calls=0;
  const provider={modelName:'sim',async planPuzzle(attempt){
    if(!calls++)return {canalConvoy:{...spec,water:'AD'}};
    assert.match(attempt.feedback,/canalConvoy.*three/i);return {canalConvoy:pick};
  },async draw({id}){return art[id]}};
  const {nextRun:r,level:l}=await advanceRun(run,{...request,generationMode:'ai'},{
    generateRemote:body=>generateRoom(body,{provider}),generateOffline:()=>assert.fail('silent fallback')});
  assert.equal(calls,2);
  assert.equal(l.source,'model');
  assert.deepEqual(l.design,draft.program);
  assert.deepEqual(convoyChart(load(r)).orders,pick);
});
test('all ten moorings stay reversible, dispatch needs the actual order and every win crosses the canal',async()=>{
  const {convoyPuzzle,convoyChart,waterBerths}=await import('../app/game/puzzle-convoy.mjs');
  for(const value of [0,1]){
    const remembered={...ctx.remembered,value},trial={...ctx,remembered};
    const draft=compilePuzzle(convoyPuzzle(trial,spec),trial);
    const {room,solution}=checkDraft({...draft.room,assets:proceduralDrawings(draft.briefs,trial)},remembered,[],
      {protocolVersion:2,library:draft.library,plan:{technique:'generated',requireMemory:true}});
    assert.equal(reviewPuzzle(room,remembered,solution,{target:ctx.target}).journey,'spatial');
    const start=makeState(room,remembered),vessel=convoyChart({...trial,room,startFact:remembered});
    assert(!testConditions(room.water,start.values));
    const {graph}=checkDeliverySnapshots(room,remembered,start,[],vessel);
    assert(graph.exhaustive);
    const seen=new Set(),ends=new Set();
    for(const [index,{state,edges}] of graph.nodes.entries()){
      const here=waterBerths(vessel,state.values);
      if(!here)continue;
      assert.equal(here.length,2);
      if(state.won){ends.add(here);continue}
      if(state.values[vessel.delivered])continue;
      seen.add(here);
      assert(Number.isFinite(graph.distanceWithoutReset[index]));
      for(const edge of edges.filter(e=>e.action.type==='interact')){
        const n=room.objects.findIndex(o=>o.id===edge.action.id)+1;
        const to=graph.nodes[edge.to];
        if(n===8){
          assert([spec.water,spec.power].includes(here));
          assert.equal(to.state.values[vessel.delivered],1);
          continue;
        }
        assert(n>=4&&n<=7);
        assert(to.edges.some(e=>e.action.id===edge.action.id&&e.to===index));
      }
    }
    assert.equal(seen.size,10);
    assert.deepEqual([...ends].sort(),['AB','DE']);
    const open=visit(room,start,3);
    assert.equal(waterBerths(vessel,open.values),'BD');
    const again=visit(room,open,4,4);
    assert.deepEqual(again.values,open.values);
    for(const [route,w,p] of [[[4,6,5],3,1],[[7,5,6],1,3]]){
      const signed=visit(room,open,...route,8);
      assert.deepEqual([signed.values.water,signed.values.power],[w,p]);
      const won=walkToExit(room,signed);
      const bill=listMemoryFacts(room,won).at(-1);
      assert(won.won&&bill.definition.property==='convoy'&&bill.value===1);
      const restored=restoreFact(room,signed,bill);
      assert(!testConditions(room.exit.when,restored.values));
      assert(!testConditions(room.water,restored.values));
    }
  }
});
