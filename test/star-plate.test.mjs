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
import {reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {proceduralDrawings} from '../app/game/puzzle-synthesis.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {advanceRun,choiceHistory} from '../app/web/progression.mjs';
import {skyRun,seedlingRun} from '../app/web/offline-demo.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';

const spec={order:'ABCD',water:'AD',power:'B',first:'water'};
const visit=(room,state,...numbers)=>walkDevices(room,state,numbers.map(n=>room.objects[n-1]));
const factAt=(room,state,field)=>listMemoryFacts(room,state).find(f=>f.definition.field===field);
const load=r=>loadSavedRun({getItem:()=>JSON.stringify(r)},{greenhouse:seedlingRun().room,freshRun:()=>assert.fail('save rejected')}).run;

function previous(){
  const r=skyRun(),row=r.puzzleHistory.at(-1);
  const current=replay(r.room,findPlayableSolution(r.room,r.startFact).actions,r.startFact).state;
  const history=[{...row,family:'reset',profile:'ordering+reset+resource',pattern:'aRbcd',title:'Earlier storage'},row];
  const remembered=captureFact(r.room,current,r.room.memoryFacts.at(-1).id);
  for(const index of [22,23]){
    const run={...r,current,index,puzzleHistory:history};
    const request={protocolVersion:2,qualityVersion:1,generationMode:'offline',director:{version:1,mode:'auto'},
      seed:r.seed,index:index+1,remembered};
    const body={...request,history:choiceHistory(run,remembered,'auto')},target=directorTarget(body);
    if(target.journey==='reset')return {run,request,ctx:{...body,target}};
  }
  assert.fail('no storage offer');
}
const {run,request,ctx}=previous();

test('only a repeated auto storage job can request a starPlate and invalid circuits receive bounded feedback',async()=>{
  const {plateOffer,expandStarPlate}=await import('../app/game/puzzle-plate.mjs');
  const {modelFromEnvironment}=await import('../app/server/provider.mjs');
  let prompt;
  const p=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  const history=[{...ctx.history[0],pattern:'aRbcdb'}];
  for(const [i,c] of [ctx,{...ctx,history},{...ctx,history:[]},{...ctx,director:{version:1,mode:'reset'}},
    {...ctx,target:{...ctx.target,tier:2}},{...ctx,target:{...ctx.target,journey:'routing'}},
    {...ctx,remembered:{...ctx.remembered,value:0}}].entries()){
    await p.planPuzzle(c);
    assert.equal(plateOffer(c),!i);
    assert.equal(prompt.includes('starPlate'),!i);
    if(i)assert.throws(()=>expandStarPlate({starPlate:spec},c),/starPlate/);
  }
  for(const bad of [{order:'ABBA'},{order:[]},{first:'gas'},{water:'A'},{power:'AD'},{power:'BD'},
    {water:'ABCD'},{power:''},{water:'DA'},{extra:7}]){
    assert.throws(()=>expandStarPlate({starPlate:{...spec,...bad}},ctx),/starPlate/);
  }
  for(const proposal of [{starPlate:spec,patch:{}},{starPlate:[]},{starPlate:null},{starPlate:spec,skyRelay:{}}])
    assert.throws(()=>expandStarPlate(proposal,ctx),/starPlate/);
});

test('a mock designer revises a one-touch exposure and its repaired wiring survives client validation',async()=>{
  const {platePuzzle,plateChart}=await import('../app/game/puzzle-plate.mjs');
  const pick={order:'DBCA',water:'AB',power:'ACD',first:'power'};
  const draft=compilePuzzle(platePuzzle(ctx,pick),ctx),art=proceduralDrawings(draft.briefs,ctx);
  let calls=0;
  const provider={modelName:'sim',async planPuzzle(attempt){
    if(!calls++)return {starPlate:{...pick,power:'D'}};
    assert.match(attempt.feedback,/starPlate.*two/i);return {starPlate:pick};
  },async draw({id}){return art[id]}};
  const {nextRun:r,level:l}=await advanceRun(run,{...request,generationMode:'ai'},{
    generateRemote:body=>generateRoom(body,{provider}),generateOffline:()=>assert.fail('silently fell back')});
  assert.equal(calls,2);
  assert.equal(l.source,'model');
  assert.deepEqual(l.design,draft.program);
  assert.equal(plateChart(r).order,pick.order);
  assert.equal(plateChart(r).first,pick.first);
  assert.equal(l.quality.journey,'reset');assert(l.quality.resetRequired);
});

test('the demo restores actual lamps, repairs invalid snapshots and can pass the printed chart onward',async()=>{
  const {plateRun}=await import('../app/web/offline-demo.mjs');
  const {plateChart}=await import('../app/game/puzzle-plate.mjs');
  const {resetWarning}=await import('../app/web/presentation.mjs');
  const r=plateRun(),c=plateChart(r),{room,current,verification}=r;
  assert.deepEqual(c.controls,['A','AB','BC','CD']);
  const exposed=visit(room,current,3);
  const kept=restoreFact(room,exposed,factAt(room,exposed,'water'));
  const partly=visit(room,kept,8,5);
  const full=visit(room,partly,6,7,8);
  const won=walkToExit(room,full);
  assert(won.won);
  const photo=listMemoryFacts(room,won).at(-1);
  assert.equal(photo.subject.recipe.role,'other');
  assert.notDeepEqual(photo.subject.recipe.idle,photo.subject.recipe.active);
  const changed=structuredClone(r);
  changed.room.objects[5].actions[0].set[c.lamps[1]]=0;
  assert(!plateChart(changed));
  const wrongPhoto=restoreFact(room,full,photo);
  for(const locale of ['zh-CN','en']){
    const warning=state=>field=>resetWarning(room,factAt(room,state,field),verification,locale,undefined,state,null,c);
    assert.equal(warning(exposed)('water'),null);
    assert.match(warning(exposed)('power'),locale==='en'?/keep full water/i:/保留满水/);
    assert.match(warning(wrongPhoto)('power'),locale==='en'?/restart/i:/重开/);
  }
  const stale=structuredClone({...r,current:partly});
  stale.verification.brief.goal={en:'Fake advice',zh:'错误指引'};
  const read=load(stale);
  assert.deepEqual(read.verification.brief,verification.brief);
  assert.deepEqual(read.current,partly);
  const forged={...partly,turn:partly.turn+1,values:{...partly.values,power:3}};
  assert.deepEqual(load({...r,current:forged,undoHistory:[partly]}).current,partly);
  const {nextRun}=await advanceRun({...r,current:won},{...request,index:r.index+1,seed:r.seed,remembered:photo},
    {generateOffline:body=>generateRoom(body)});
  assert.deepEqual(nextRun.startFact.subject.recipe,photo.subject.recipe);
});

test('reading stale English cannot reverse a printed fact or rewrite inherited artwork',async()=>{
  const {plateRun}=await import('../app/web/offline-demo.mjs');
  const {factSentence}=await import('../app/game/facts.mjs');
  const r=plateRun(),{room,current}=r;
  const shot=visit(room,current,3);
  const frame=restoreFact(room,shot,factAt(room,shot,'water'));
  const win=walkToExit(room,visit(room,frame,8,5,6,7,8));
  const expected=listMemoryFacts(room,win).at(-1),source=expected.definition.statements[1];
  const stale=structuredClone({...r,current:win});
  stale.room.translations.en[source]='The star chart is unprinted.';
  stale.room.translations.en[room.objects[5].hint]='Flips D only';
  const restored=load(stale);
  assert.deepEqual(restored.startFact,r.startFact);
  assert.deepEqual(restored.room.assets,room.assets);
  assert.deepEqual(restored.current,win);
  const actual=listMemoryFacts(restored.room,restored.current).at(-1);
  assert.equal(factSentence(actual,'en',restored.room),'The star chart is printed.');
  assert.deepEqual(actual,expected);
  assert.equal(restored.room.translations.en[room.objects[5].hint],room.translations.en[room.objects[5].hint]);
  assert.equal(stale.room.translations.en[source],'The star chart is unprinted.');
});

test('a second darkroom accepts each exact card sentence in both languages before and after reset',async()=>{
  const {plateRun}=await import('../app/web/offline-demo.mjs');
  const {platePuzzle}=await import('../app/game/puzzle-plate.mjs');
  const {factSentence}=await import('../app/game/facts.mjs');
  const {readRoomMemory}=await import('../app/game/memory.mjs');
  const first=plateRun();
  const won=replay(first.room,findPlayableSolution(first.room,first.startFact).actions,first.startFact).state;
  const remembered=listMemoryFacts(first.room,won).at(-1);
  const ctx2={index:first.index+9,seed:first.seed,remembered};
  const plan=compilePuzzle(platePuzzle(ctx2,spec),ctx2);
  const {room,solution}=checkDraft({...plan.room,assets:proceduralDrawings(plan.briefs,ctx2)},remembered,[],
    {protocolVersion:2,library:plan.library,plan:{technique:'generated',requireMemory:true}});
  const end=replay(room,solution,remembered).state;
  assert(end.won);
  for(const state of [makeState(room,remembered),end])for(const locale of ['en','zh-CN']){
    const [old,photo]=listMemoryFacts(room,state).slice(2);
    assert.equal(old.definition.id,remembered.definition.id);
    for(const fact of [old,photo]){
      const phrase=factSentence(fact,locale,room);
      assert.deepEqual(readRoomMemory(phrase,room,state),fact);
    }
  }
});

test('the physical film selector still points at the kept reserve before loading on either setting',async()=>{
  const {plateRun}=await import('../app/web/offline-demo.mjs');
  const {plateChart}=await import('../app/game/puzzle-plate.mjs');
  const {paintDevice}=await import('../app/web/visuals.mjs');
  const r=plateRun(),c=plateChart(r),{room,current}=r;
  for(const theme of ['paper','graphite','forest']){
    function draw(state){
      const rects=[];
      const ctx=new Proxy({fillRect:(...args)=>rects.push(args)},{get(obj,key){return obj[key]??(()=>{})}});
      paintDevice(ctx,room,room.objects[3],state.values,theme,null,null,null,null,null,c);
      return rects;
    }
    const water=draw(current),charge=draw(visit(room,current,4));
    assert.notDeepEqual(water,charge);
    for(const [field,expected,taps] of [['power',charge,[4,3]],['water',water,[3]]]){
      const shot=visit(room,current,...taps),kept=restoreFact(room,shot,factAt(room,shot,field));
      assert.deepEqual(draw(kept),expected);
      assert.deepEqual(draw(load({...r,current:kept}).current),expected);
    }
  }
});

test('a repeated automatic storage job produces a star chart with a genuine one-fact reset',async()=>{
  const {nextRun:r,level:l}=await advanceRun(run,request,{generateOffline:req=>generateRoom(req)});
  assert.equal(l.design.outgoing.property,'charted');
  assert.equal(l.quality.journey,'reset');
  assert(l.quality.resetRequired&&l.quality.decisions>=2);
  assert.equal(r.room.objects[2].id,request.remembered.definition.objectId);
  assert.deepEqual(r.room.assets[r.room.objects[2].kind],request.remembered.subject.recipe);
  assert.equal(l.impact.type,'required');
  assert(!replay(r.room,l.solution).state.won);
  assert.deepEqual(missingEnglish(r.room),[]);
});

test('both exposures need different switches, every position is reversible and no dark star may be left on',async()=>{
  const {platePuzzle,plateChart}=await import('../app/game/puzzle-plate.mjs');
  for(const [i,options] of [spec,{...spec,first:'power'}, {order:'DBCA',water:'AB',power:'ACD',first:'water'}].entries()){
    const program=platePuzzle(ctx,options),plan=compilePuzzle(program,ctx);
    const {room,solution}=checkDraft({...plan.room,assets:proceduralDrawings(plan.briefs,ctx)},ctx.remembered,[],
      {protocolVersion:2,library:plan.library,plan:{technique:'generated',requireMemory:true}});
    const q=reviewPuzzle(room,ctx.remembered,solution,{target:ctx.target});
    assert(q.resetRequired&&q.journey==='reset'&&q.decisions>=2&&q.minInteractions>=4);
    const chart=plateChart({room,startFact:ctx.remembered,seed:ctx.seed,index:ctx.index});
    assert(chart);
    const start=makeState(room,ctx.remembered),ways=[];
    for(const field of ['water','power']){
      const other=field==='water'?'power':'water';
      const expose=visit(room,start,...(options.first===field?[3]:[4,3]));
      assert.equal(expose.values[field],3);assert.equal(expose.values[other],0);
      assert(!visit(room,expose,8));
      const changed=visit(room,expose,4,3);
      assert.equal(changed.values[other],3);
      const kept=restoreFact(room,expose,factAt(room,expose,field));
      assert.equal(kept.values[other],2);
      assert.equal(kept.values[ctx.remembered.definition.field],0);
      assert(!visit(room,restoreFact(room,expose,factAt(room,expose,other)),8));
      const blank=visit(room,kept,8);
      assert(blank);
      const reachable=new Set(),wins=[];
      for(let mask=0;mask<16;mask++){
        const keys=[4,5,6,7].filter((_,bit)=>mask&(1<<bit));
        const state=keys.length?visit(room,blank,...keys):blank;
        const lights=chart.lamps.map((id,i)=>state.values[id]?'ABCD'[i]:'').join('');
        reachable.add(lights);
        for(const key of [4,5,6,7])assert.deepEqual(visit(room,state,key,key).values,state.values);
        const printed=visit(room,state,8);
        assert.equal(!!printed,lights===options[field]);
        if(!printed)continue;
        const won=walkToExit(room,printed);
        assert(won.won);wins.push(keys);
        assert.equal(won.values[field],3);assert.equal(won.values[other],1);
        const photo=listMemoryFacts(room,won).at(-1);
        assert.equal(photo.definition.property,'charted');assert.equal(photo.value,1);
        assert(!testConditions(room.exit.when,restoreFact(room,won,photo).values));
      }
      assert.equal(reachable.size,16);
      assert.equal(wins.length,1);assert(wins[0].length>=2);ways.push(wins[0]);
    }
    assert.notDeepEqual(...ways);
    if(!i)assert.deepEqual(ways,[[5,6,7],[4,5]]);
  }
});
