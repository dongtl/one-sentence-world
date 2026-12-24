// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {advance,makeState,replay,restoreFact} from '../app/game/engine.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {checkDeliverySnapshots,puzzleHistoryEntry,readPuzzleHistory,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {proceduralDrawings} from '../app/game/puzzle-synthesis.mjs';
import {liftChart,liftOffer,liftPuzzle,expandLifts} from '../app/game/puzzle-lifts.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';

// The transition into room 12 of the original 29011 charge campaign.
const history=[
  ['8fc94acc9529b110','06c62b86358eb32e','exchange+resource+routing+timed','abc','Storm Post','sequence'],
  ['e55dd1ae2482035e','a9cb09a2c73754ee','resource+routing','abcd','Cooling chamber control room','sequence'],
  ['1b07bde2ba32725a','83f19091958d9739','exchange+ordering+resource+routing+timed','abcbde','Prism return room','routing'],
  ['9f217ac1f982d681','75cc9a3b26ec4b03','exchange+resource+routing+timed','abcbbde','Twin lifts','sequence'],
  ['cec07460cbd0bb18','22d1fccf4c488863','exchange+reset+resource+timed','aRbc','Echo reconstruction room','reset'],
  ['56e17ca59160e9b1','851123701197b458','exchange+resource+routing','abcad','Starlight loom','routing'],
  ['0a2eb583e7d22bc7','c39ebf8e02f9cdce','ordering+resource+routing+spatial','abcbd','Mist-harbor far shore','crossing'],
  ['9fc3de99ef2aba35','430cd5568c74a2e2','resource+routing+timed','abcbde','Circuit plotter','routing'],
  ['9df8bb77d9e722df','9d233dd0df0cb2b4','reset+resource+routing+timed','aRbcdb','Comet snapshots','reset'],
  ['aa0c90df66edb51b','437a890e8be9a502','resource+routing','abbcd','Skyline theatre','routing']
].map(([mechanics,strategy,profile,pattern,title,family],i)=>({v:1,mechanics,strategy,profile,pattern,title,family,
  interactions:5,decisions:3,tier:3,productionChain:i===1}));
const start=seedlingRun(29011);
const fact={...captureFact(start.room,start.current,'resource_power'),value:1};
const req={index:11,seed:29011,remembered:fact,director:{version:1,mode:'auto'},history,
  protocolVersion:2,qualityVersion:1,generationMode:'offline'};
const ctx={...req,target:directorTarget(req)};
const oldOrders=['5455','6455','5466','6466'];
const visit=(r,s,w)=>walkDevices(r,s,[...w].map(k=>r.objects[Number(k)-1]));
const sign=r=>r.timers.length?'78':'7';
const win=(r,s,w)=>walkToExit(r,visit(r,s,w+sign(r)));
const atStart=(r,f)=>visit(r,makeState(r,f),'3');
function check(p,c=ctx){
  const plan=compilePuzzle(p,c),room={...plan.room,assets:proceduralDrawings(plan.briefs,c)};
  return {...checkDraft(room,c.remembered,[],{protocolVersion:2,library:plan.library,
    plan:{technique:'generated',requireMemory:true}}),brief:plan.brief,aliases:plan.aliases};
}

test('room 12 keeps the first lesson but retires every four-step shortcut on return',async()=>{
  const basic=check(liftPuzzle({...ctx,history:[]}));
  assert(oldOrders.some(w=>win(basic.room,atStart(basic.room,fact),w)?.won));
  const {room,quality}=await generateRoom(req);
  assert.equal(room.title,'换轨双塔');
  for(const w of oldOrders)assert(!win(room,atStart(room,fact),w)?.won,w);
  assert(quality.minInteractions>=8);
  assert(quality.raceWindows>0&&quality.reversibleRoutes>0);
  assert(!liftOffer({...ctx,history:history.slice(0,-1)}));
});

// Independent search over the actual station actions. The game can steer
// from any walkable tile, so the countdown matters only after dispatch.
function steering(room,s,f,spec){
  const key=v=>''+v[f.a]+v[f.b]+v[f.reverse];
  const queue=[[s,'']],best=new Map(),moves=new Map(),changes=new Map();
  for(const [state,w] of queue){
    const id=key(state.values),count=w.split('4').length-1;
    if(best.get(id)<=count)continue;
    best.set(id,count);
    const square=id.slice(0,2);
    if(!moves.has(square))moves.set(square,w);
    changes.set(square,Math.min(changes.get(square)??Infinity,count));
    for(const k of '456'){
      const obj=room.objects[Number(k)-1];
      const step=advance(room,{...state,x:obj.at[0]-1,y:obj.at[1]},{type:'interact',id:obj.id});
      if(k==='4')assert.equal(step.changed,square[spec.gate[0]==='A'?0:1]===spec.gate[1]);
      if(step.changed)queue.push([step.state,w+k]);
    }
  }
  return {moves,changes};
}
test('every offered changeover supports both real deliveries and two distinct steering decisions',async()=>{
  const {liftChoices}=await import('../app/game/puzzle-lifts.mjs');
  for(const value of [0,1,2,3])for(const timed of [true,false]){
    const factRoute=timed?'timed':'routing',remembered={...fact,value};
    const target={...ctx.target,factRoute,tags:['resource',factRoute],requiresTimeWindow:timed,requiresReversibleRouting:!timed};
    const c={...ctx,target,remembered},choices=liftChoices(c);
    assert(choices.length>=4);
    assert(new Set(choices.map(o=>o.gate)).size>=2);
    for(const [i,spec] of choices.entries()){
      const program=expandLifts({twinLifts:spec},c);
      const {room,aliases:f,briefs}=compilePuzzle(program,c);
      room.assets=proceduralDrawings(briefs,c);
      const run={room,startFact:remembered,index:c.index,seed:c.seed};
      assert.deepEqual(liftChart(run)?.spec,spec);
      const s=atStart(room,remembered);
      assert.equal(s.values[f.reverse],Number(spec.start==='opposite'));
      const {moves,changes}=steering(room,s,f,spec);
      assert.deepEqual([changes.get(spec.water),changes.get(spec.power)].sort(),[1,2]);
      for(const reward of ['water','power']){
        const word=moves.get(spec[reward]);
        assert(word.length>=5&&word.length<=8);
        const end=win(room,s,word);
        assert(end?.won,word);
        assert.equal(end.values[reward],3);
        const receipt=captureFact(room,end,room.memoryFacts.at(-1).id);
        assert(!walkToExit(room,restoreFact(room,end,receipt))?.won);
      }
      if(i)continue;
      const result=check(program,c);
      assert.equal(result.impact.type,'required');
      assert.deepEqual(missingEnglish(result.room),[]);
      const proof=reviewPuzzle(result.room,remembered,result.solution,c);
      assert(proof.reversibleRoutes>0&&proof.minInteractions>=7);
      const {graph}=checkDeliverySnapshots(result.room,remembered,s,[],true);
      for(const [j,{state}] of graph.nodes.entries())if(state.values[f.phase]>0)
        assert(Number.isFinite(graph.distanceWithoutReset[j]),'stranded lift');
    }
  }
});

test('the recorded stop survives old history, reload and renaming and steers later offers',async()=>{
  const {liftChoices}=await import('../app/game/puzzle-lifts.mjs');
  const {loadSavedRun}=await import('../app/web/saves.mjs');
  const level=await generateRoom(req);
  const {room,brief,quality}=level;
  const row=puzzleHistoryEntry(quality,brief,room,fact);
  assert.match(row.liftStop,/^1[ab][0-3][ot][0-3]{4}$/);
  const renamed=readPuzzleHistory([{...row,title:'False name'}])[0];
  assert.equal(renamed.liftStop,row.liftStop);
  assert(!readPuzzleHistory([{...row,liftStop:'1a0t0000'}])[0].liftStop);
  assert(!liftOffer({...ctx,history:[renamed]}));
  const next={...ctx,history:[renamed,...Array(6).fill(history[0])]};
  assert(liftOffer(next));
  const run={...start,index:req.index,room,startFact:fact,puzzleHistory:[renamed],resetRecord:null,
    current:atStart(room,fact),assetLibrary:room.assets,verification:level,greenhouseExit:null};
  const chart=liftChart(run);
  const first=steering(room,run.current,chart.fields,chart.spec);
  run.undoHistory=[run.current];
  run.current=visit(room,run.current,first.moves.get(chart.spec.water).slice(0,2));
  const copy=structuredClone(run);
  delete copy.room.translations.en[copy.room.objects[3].label];
  copy.room.objects[3].label='假开关';
  copy.room.translations.en['假开关']='Mislabeled switch';
  const restored=loadSavedRun({getItem:()=>JSON.stringify(copy)},{freshRun:()=>assert.fail('lost switchback')});
  assert(!restored.needsBackup);
  assert.deepEqual(restored.run.undoHistory,run.undoHistory);
  assert.deepEqual(restored.run.current,run.current);
  assert.equal(restored.run.room.objects[3].label,room.objects[3].label);
  assert.equal(restored.run.puzzleHistory[0].liftStop,row.liftStop);
  for(const spec of liftChoices(next)){
    assert.notEqual(spec.gate,chart.spec.gate);
    const r=compilePuzzle(liftPuzzle(next,spec),next).room;
    for(const k of ['water','power'])
      assert(!win(r,atStart(r,fact),first.moves.get(chart.spec[k]))?.won,'prior steering still wins');
  }
  room.objects[3].actions[0].when.pop();
  assert(!liftChart(run),'modified switch trusted');
});

test('the designer and client share changeover offers for compact, expanded and patched programs',async()=>{
  const {liftChoices}=await import('../app/game/puzzle-lifts.mjs');
  const {checkProposal}=await import('../app/game/check-proposal.mjs');
  const {modelFromEnvironment}=await import('../app/server/provider.mjs');
  const {deviceRecipe}=await import('./helpers/facts-fixtures.mjs');
  const request={...req,generationMode:'ai',remembered:captureFact(start.room,start.current,'resource_power')};
  const c={...request,target:directorTarget(request)};
  assert(liftOffer(c));
  const chosen=liftChoices(c)[0],valid=liftPuzzle(c,chosen);
  const old=liftPuzzle({...c,history:[]});
  old.title={zh:'流沙',en:'Sands'};
  assert.throws(()=>checkProposal(old,c),/twinLifts/);
  const renamed=JSON.parse(JSON.stringify(old).replaceAll('"a"','"shaft"'));
  const moved=structuredClone(renamed);
  moved.devices[0].at=[2,4];
  const legacy=check(moved,c);
  assert(win(legacy.room,atStart(legacy.room,c.remembered),'6466')?.won,'the hidden free switch actually wins');
  assert.throws(()=>checkProposal(moved,c),/twinLifts/);
  assert.throws(()=>checkProposal(moved,{...c,history:[history[3]]}),/twinLifts/);
  assert.throws(()=>expandLifts({twinLifts:{water:'02',power:'13'}},c),/twinLifts/);
  assert.throws(()=>checkProposal(valid,{...c,history:[history[3]]}),/twinLifts/);
  const stripped=structuredClone(valid);
  stripped.outgoing.property='shipment';
  stripped.title={zh:'云梯',en:'Cloud ladders'};
  assert.throws(()=>checkProposal(stripped,c),/twinLifts/);
  const broken=structuredClone(valid);
  for(const op of broken.devices[1].actions)op.when.pop();
  assert.throws(()=>checkProposal(broken,c),/twinLifts/);
  const wrong=structuredClone(valid);
  wrong.devices[4].actions[1].when.at(-1)[2]=4;
  assert.throws(()=>checkProposal(wrong,c));
  const revised=structuredClone(valid);
  revised.title={zh:'磁力梯',en:'Rails'};
  assert.deepEqual(checkProposal(revised,c).brief.title,valid.title);
  const offers=[old,{twinLifts:chosen}];
  const provider={modelName:'fixture',async planPuzzle(){return offers.shift()},async draw(){return deviceRecipe}};
  const level=await generateRoom(request,{provider});
  assert.equal(level.source,'model');
  assert.equal(level.room.title,'换轨双塔');
  assert.equal(offers.length,0);
  const rejection=await generateRoom(request,{provider:{...provider,async planPuzzle(){return {patch:{outgoing:{property:'shipment'}}}}},
    initialProgram:valid,designAttempts:1});
  assert.equal(rejection.source,'offline');
  assert.match(rejection.attempts[0].reason,/twinLifts/);
  const repair={patch:{devices:[{key:'motor',at:[2,4]}]}};
  const relocated=await generateRoom(request,{provider:{...provider,async planPuzzle(){return repair}},
    initialProgram:renamed,designAttempts:1});
  assert.equal(relocated.source,'offline');
  assert.match(relocated.attempts[0].reason,/twinLifts/);
  const prev={...start,index:request.index-1,puzzleHistory:history};
  const receive=proposal=>advanceRun(prev,request,{generateRemote:async()=>proposal,generateOffline:body=>generateRoom(body)});
  assert.equal((await receive(level)).level.source,'model');
  for(const design of [old,moved,stripped,broken]){
    const fallback=await receive({...level,...check(design,c),design});
    assert.equal(fallback.level.source,'offline');
    assert.equal(fallback.level.room.title,'换轨双塔');
  }
  let prompt;
  const model=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await model.planPuzzle(c);
  assert(prompt.includes(JSON.stringify(chosen)));
  assert.match(prompt,/changeover/i);
  await model.planPuzzle({...c,history:[history[3]]});
  assert.doesNotMatch(prompt,/twinLifts/);
});

test('unrelated delivery controls can use the same field names and station layout',async()=>{
  const {checkProposal}=await import('../app/game/check-proposal.mjs');
  const bins=liftPuzzle({...ctx,history:[]});
  bins.title={zh:'配货柜',en:'Packing bins'};
  // Two independent counters. Neither one can drive the other in reverse.
  for(const [i,field] of [[2,'a'],[3,'b']]){
    const device=bins.devices[i];
    device.actions=[1,-1].map(step=>({...device.actions[0],
      when:[['phase','=',1],['reverse','=',Number(step<0)]],add:{[field]:step}}));
  }
  assert.deepEqual(checkProposal(bins,ctx).program,bins);
});
