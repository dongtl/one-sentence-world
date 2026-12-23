// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureFact} from '../app/game/facts.mjs';
import {replay} from '../app/game/engine.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {generatePuzzleRoom} from '../app/game/puzzle-generator.mjs';
import {directorTarget} from '../app/game/director.mjs';
import * as quality from '../app/game/puzzle-quality.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {echoRun} from '../app/web/offline-demo.mjs';

const demo=echoRun();
const water=captureFact(demo.room,demo.current,'resource_water');
const previous={v:1,mechanics:'0000000000000001',strategy:'1000000000000001',
  title:'Earlier crossing',profile:'ordering+resource+spatial',family:'crossing',
  tier:3,interactions:5,decisions:4,pattern:'abcde',productionChain:false};
const request=(row=previous)=>({index:18,seed:20261204,qualityVersion:1,protocolVersion:2,
  history:[row],remembered:{...water,value:2},library:{},director:{version:1,mode:'auto'}});

test('a second straight crossing calls for a different move instead of another row of devices',async()=>{
  const req=request();
  const backup=await generateRoom(request({...previous,pattern:undefined}));
  assert.equal(backup.quality.pattern,'abcde');
  let recorded;
  const level=await generateRoom(req,{onDiagnostic:row=>recorded=row});
  assert.notEqual(level.quality.pattern,previous.pattern);
  assert(level.quality.tags.includes('spatial'));
  assert(level.quality.pattern.includes('R')||/(.).+\1/.test(level.quality.pattern));
  assert(replay(level.room,level.solution,req.remembered).state.won);
  assert(!replay(level.room,level.solution).state.won);
  assert.deepEqual(recorded.design,level.design);
  assert.deepEqual(recorded.room.assets,level.room.assets);
  const accepted=level.collaboration.filter(e=>e.stage==='quality'&&e.status==='accepted');
  assert.equal(accepted.length,1);
  assert.match(accepted[0].detail,/不同/);
  assert.match(accepted[0].detailEn,/different/);
  assert.equal(level.collaboration.filter(e=>e.stage==='publish').length,1);
});

test('a return needs an intervening station in the same life',()=>{
  const visits=pattern=>quality.varietyEvidence([{...previous,pattern}]).lastVisits;
  assert.deepEqual(visits('abcdd'),{reset:false,returnVisit:false});
  assert.deepEqual(visits('abRabc'),{reset:true,returnVisit:false});
  assert.deepEqual(visits('abcbd'),{reset:false,returnVisit:true});
  assert.deepEqual(visits('abaRabc'),{reset:true,returnVisit:true});
  for(const p of [null,undefined,'secret words','ax','R','a'.repeat(129)])assert.equal(visits(p),undefined);
});

test('two failed alternatives keep the original solution, art and diagnostic without publishing twice',async()=>{
  const req=request();
  const original=await generateRoom(request({...previous,pattern:undefined}));
  let tries=0,recorded;
  const level=await generatePuzzleRoom(req,{onDiagnostic:row=>recorded=row},{
    reviewRules(room){
      tries++;
      if(tries>1)throw new Error('deliberate rejection');
      return checkDraft(room,req.remembered,[],{plan:{technique:'generated'},protocolVersion:2});
    },newDrawingCheck:()=>()=>{}
  });
  assert.equal(tries,3);
  assert.deepEqual(level.solution,original.solution);
  assert.deepEqual(level.room,original.room);
  assert.deepEqual(recorded.design,original.design);
  assert.deepEqual(recorded.searchFailures.map(x=>x.attempt),[2,3]);
  assert.equal(level.collaboration.filter(e=>e.stage==='publish').length,1);
  assert(level.collaboration.some(e=>e.detailEn?.includes('kept the first')&&e.detail.includes('保留首个')));
});

test('cancelling at the start of comparison never publishes the reserved puzzle',async()=>{
  const controller=new AbortController(),events=[];
  await assert.rejects(generateRoom(request(),{signal:controller.signal,onProgress:e=>{
    events.push(e);
    if(e.stage==='quality'&&e.status==='running')controller.abort();
  }}),{name:'AbortError'});
  assert(!events.some(e=>e.stage==='publish'));
});

test('the initial mock designer gets return evidence across families without extra calls',async()=>{
  const messages=[];
  const model=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    messages.push(JSON.parse(init.body).messages);
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  const req=request();
  await model.planPuzzle({...req,target:directorTarget(req)});
  assert.deepEqual(JSON.parse(messages[0][1].content).variety.lastVisits,{reset:false,returnVisit:false});
  assert.match(messages[0][0].content,/across families/);
  const original=await generateRoom(request({...previous,pattern:undefined}));
  let calls=0;
  const level=await generateRoom(req,{provider:{modelName:'fixture',
    async planPuzzle(){calls++;return original.design;},
    async draw(){return Object.values(original.room.assets)[0];}}});
  assert.equal(level.source,'model');
  assert.equal(calls,1);
  assert.equal(level.quality.pattern,previous.pattern);
});

test('a failed alternative drawing cannot change the room, art or choice in the final record',async()=>{
  const req=request();
  let checks=0,record;
  const first=await generateRoom(request({...previous,pattern:undefined}));
  const result=await generatePuzzleRoom(req,{onDiagnostic:row=>record=row},{
    reviewRules:room=>checkDraft(room,req.remembered,[],{plan:{technique:'generated'},protocolVersion:2}),
    newDrawingCheck(){
      checks++;
      return ()=>{if(checks>1)throw new Error('drawing rejected');};
    }
  });
  assert(checks>=2);
  assert(record.searchFailures.some(f=>f.reason==='drawing rejected'));
  assert.deepEqual(result.room,first.room);
  assert.deepEqual(record.quality,first.quality);
  assert.deepEqual(record.room,first.room);
});

test('the last two slots still respect the hard generation budget',async()=>{
  for(const [position,pattern] of [[127,'abcde'],[128,'abcbde']]){
    const req=request({...previous,pattern});
    let tries=0;
    const result=await generatePuzzleRoom(req,{},{
      reviewRules(room){
        if(++tries!==position)throw new Error('hold until the last slots');
        return checkDraft(room,req.remembered,[],{plan:{technique:'generated'},protocolVersion:2});
      },newDrawingCheck:()=>()=>{}
    });
    assert.equal(tries,128);
    assert.equal(result.quality.pattern,pattern);
    assert(replay(result.room,result.solution,req.remembered).state.won);
  }
});

test('manual requests keep their first verified proposal even when the visits match',async()=>{
  const req={...request(),director:{version:1,mode:'spatial'}};
  const first=await generateRoom(req);
  const again=await generateRoom({...req,history:[{...previous,pattern:first.quality.pattern,title:first.brief.title.en}]});
  assert.deepEqual(again.room,first.room);
  assert(!again.collaboration.some(e=>e.stage==='quality'&&e.status==='running'));
});

test('a repeated room with the same obligations cannot pass just by adding a step',async()=>{
  const req=request({...previous,title:'Mist-harbor far shore',pattern:'abcd',interactions:4});
  const level=await generateRoom(req);
  assert.notEqual(level.brief.title.en,req.history[0].title);
  assert(level.quality.tags.includes('spatial'));
  assert.notDeepEqual(quality.visitStructure(level.quality.pattern),quality.visitStructure('abcd'));
  assert(level.collaboration.some(e=>e.detailEn?.includes('same room')&&e.detail.includes('同名')));
});

test('after a repeated timed reset, try a smaller last-beat choice with enough charge and no recent beacon',async()=>{
  const {synthesizeAlternative,proceduralDrawings}=await import('../app/game/puzzle-synthesis.mjs');
  const {compilePuzzle}=await import('../app/game/puzzle-program.mjs');
  const previousReset={...previous,profile:'exchange+ordering+reset+resource+timed',family:'reset',pattern:'aRbcd'};
  const visits=quality.visitStructure(previousReset.pattern);
  for(const value of [2,3]){
    const req={...request(previousReset),seed:875813,remembered:{...captureFact(demo.room,demo.current,'resource_power'),value}};
    const target=directorTarget(req),trial={...req,target,attempt:7};
    assert.equal(target.factRoute,'timed');
    const draft=synthesizeAlternative(trial,visits,1);
    assert.equal(draft.title.en,'Echo lighthouse');
    const plan=compilePuzzle(draft,req);
    const {room,solution}=checkDraft({...plan.room,assets:proceduralDrawings(plan.briefs,trial)},req.remembered,[],
      {plan:{technique:'generated'},protocolVersion:2});
    const proof=quality.reviewPuzzle(room,req.remembered,solution,{history:req.history,target});
    assert.equal(proof.pattern,'abac');
    assert(proof.raceWindows>0);
    assert(!replay(room,solution).state.won);
    assert.notEqual(synthesizeAlternative(trial,visits,2).title.en,draft.title.en);
    for(const recent of [{...previous,title:draft.title.en},{...previous,pattern:'abac'}]){
      assert.notEqual(synthesizeAlternative({...trial,history:[recent,previousReset]},visits,1).title.en,draft.title.en);
    }
    const low={...trial,remembered:{...req.remembered,value:1}};
    assert.notEqual(synthesizeAlternative(low,visits,1).title.en,draft.title.en);
  }
});
