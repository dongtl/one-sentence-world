// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceRun,choiceHistory} from '../app/web/progression.mjs';
import {depotRun,seedlingRun} from '../app/web/offline-demo.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {captureFact,listMemoryFacts} from '../app/game/facts.mjs';
import {findPlayableSolution,findSolution,replay,restoreFact,testConditions} from '../app/game/engine.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {readPuzzleHistory,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {projectVerification,projectGenerationRecord} from '../app/game/diagnostic-data.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {paintDevice} from '../app/web/visuals.mjs';

const reload=run=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:seedlingRun().room,
  freshRun:()=>assert.fail('invalid save')}).run;
const finish=run=>({...run,current:replay(run.room,findPlayableSolution(run.room,run.startFact).actions,run.startFact).state});
const depot=finish(depotRun());
function exit(amount=2,prior=[],index=96){
  return {...depot,index,puzzleHistory:[...prior,...depot.puzzleHistory].slice(-20),
    current:{...depot.current,values:{...depot.current.values,water:amount}}};
}
function request(run,mode='auto'){
  return {protocolVersion:2,qualityVersion:1,index:run.index+1,seed:run.seed,
    remembered:captureFact(run.room,run.current,'resource_water'),director:{version:1,mode},generationMode:'offline'};
}
function proposal(run,mode='auto'){
  const req=request(run,mode);
  return {...req,history:choiceHistory(run,req.remembered,mode)};
}
async function follow(run){
  const calls=[];
  const {nextRun,level}=await advanceRun(run,request(run),{generateOffline:body=>{calls.push(body);return generateRoom(body)}});
  assert.equal(calls.length,1);
  assert.equal(level.impact.type,'required');
  assert(!nextRun.puzzleHistory.some(h=>h.deviceChoice));
  return {body:calls[0],next:nextRun,level};
}
const garden=(await follow(exit())).next;
const after=(amount=2)=>exit(amount,garden.puzzleHistory);

test('only a repeated automatic recipe changes the job, even with pre-wheel history',async()=>{
  assert.equal(garden.room.title,'雨电花房');
  assert(!garden.verification.quality.kiln);
  const run=after(),body=proposal(run);
  assert.equal(directorTarget(body).useKiln,true);
  assert.equal(directorTarget({...body,director:undefined}).useKiln,undefined);
  assert.equal(directorTarget(proposal(run,'exchange')).useKiln,undefined);
  assert.equal(directorTarget(proposal(exit(3,Array(21).fill(depot.puzzleHistory[0])))).useKiln,undefined);
  const {next}=await follow(run);
  assert.equal(next.room.title,'双釉窑');
  assert.equal(next.puzzleHistory.at(-1).kiln,true);
  const again=await follow(exit(1,reload(next).puzzleHistory));
  assert.equal(again.next.room.title,'雨电花房');
  const row=next.puzzleHistory.at(-1);
  assert.equal(readPuzzleHistory([{...row,tradeChoice:false}])[0].kiln,undefined);
  assert.equal(readPuzzleHistory([{...row,kiln:'text'}])[0].kiln,undefined);
  assert.equal(projectGenerationRecord({target:directorTarget(body)}).target.useKiln,true);
});

test('both opposite finishes need the wheel, both glazes and the inherited amount 0 through 3',async()=>{
  for(const amount of [0,1,2,3]){
    const {next,level}=await follow(after(amount)),{room,startFact}=next;
    assert(level.quality.kiln,'missing kiln proof at '+amount);
    const proof=level.quality.kiln;
    assert.equal(startFact.value,amount);
    assert.equal(next.current.values.water,amount);
    assert.equal(level.quality.reversibleRoutes,0);
    assert(level.quality.minInteractions>=5&&level.quality.decisions>=2);
    assert.deepEqual(missingEnglish(room),[]);
    const [oven,blue,gold]=room.objects.slice(2);
    assert.equal(room.assets[oven.kind].role,'other');
    assert.notDeepEqual(room.assets[oven.kind].idle,room.assets[oven.kind].active);
    assert.notEqual(proof.waterMark,proof.powerMark);
    assert.equal(proof.period,room.fields[proof.dial].max+1);
    for(const field of ['water','power']){
      const goal=level.quality.tradeFinishes[field];
      const sol=findSolution({...room,exit:{...room.exit,when:[...room.exit.when,[field,'=',goal[field]]]}},startFact);
      const state=replay(room,sol.actions,startFact).state;
      assert(state.won);
      assert(!replay(room,sol.actions).state.won);
      const steps=sol.actions.filter(a=>a.type==='interact').map(a=>a.id);
      assert.equal(steps[0],oven.id);
      assert.equal(steps.at(-1),oven.id);
      assert(steps.includes(blue.id)&&steps.includes(gold.id));
      assert.equal(state.values[proof.dial],proof[field+'Mark']);
      assert.equal(state.values.water,goal.water);
      assert.equal(state.values.power,goal.power);
      const item=listMemoryFacts(room,state).find(f=>f.definition.type==='boolean');
      assert.equal(item.definition.property,'glazed');
      assert.deepEqual(item.subject.recipe,room.assets[oven.kind]);
    }
  }
});

test('AI repair and client recheck reject a decorative mark and keep the exchange challenge',async()=>{
  const run=after(1),{body,level}=await follow(run),draft=structuredClone(level.design);
  const fire=draft.devices[0].actions[1];
  fire.when=fire.when.filter(([field])=>field!=='dial');
  const {room,brief}=compilePuzzle(draft,body);
  const checked=checkDraft({...room,assets:level.room.assets},body.remembered,body.recent,
    {protocolVersion:2,plan:{technique:'generated',requireMemory:true},library:body.library});
  assert.throws(()=>reviewPuzzle(checked.room,body.remembered,checked.solution,{target:directorTarget(body)}),/双釉窑/);
  let calls=0;
  const result=await generateRoom({...body,generationMode:'ai'},{provider:{modelName:'mock',
    async planPuzzle(ctx){
      assert(ctx.target.useKiln);
      if(calls)assert.match(ctx.feedback,/双釉窑/);
      return ++calls===1?draft:level.design;
    },async draw(){return Object.values(level.room.assets)[0]}}});
  assert.equal(calls,2);
  assert.equal(result.source,'model');
  const fake={...result,...checked,design:draft,brief};
  const req={...request(run),generationMode:'ai'};
  const fallback=await advanceRun(run,req,{generateRemote:async()=>fake,generateOffline:async()=>level});
  assert.equal(fallback.level.source,'offline');
  assert(fallback.level.quality.kiln);
  const ok=await advanceRun(run,req,{generateRemote:async()=>result,generateOffline:()=>assert.fail('unexpected fallback')});
  assert.equal(ok.level.source,'model');
  const valid=finish(ok.nextRun);
  const ceramic=listMemoryFacts(valid.room,valid.current).find(f=>f.definition.property==='glazed');
  const {nextRun}=await advanceRun(valid,{...request(valid),remembered:ceramic},{generateOffline:body=>generateRoom(body)});
  assert.equal(nextRun.startFact.definition.id,ceramic.definition.id);
  assert.deepEqual(nextRun.room.assets[ceramic.subject.kind],ceramic.subject.recipe);
  assert(finish(nextRun).current.won);
});

test('a disconnected coat is rejected even when the winning replay still works',async()=>{
  const {level,body}=await follow(after(0));
  let seen=new Set(),prior;
  const solution=level.solution,room=structuredClone(level.room),dial=level.quality.kiln.dial;
  replay(room,solution,body.remembered,(result,a)=>{
    if(a.type==='interact')seen.add(prior?.values[dial]);
    prior=result.state;
  });
  const gap=Array.from({length:room.fields[dial].max+1},(_,i)=>i).find(n=>!seen.has(n));
  assert.notEqual(gap,undefined);
  const spans=[];
  if(gap>0)spans.push([dial,'<=',gap-1]);
  if(gap<room.fields[dial].max)spans.push([dial,'>=',gap+1]);
  for(const brush of room.objects.slice(3))brush.actions=brush.actions.flatMap(action=>
    spans.map(limit=>({...action,when:[...action.when,limit]})));
  assert(replay(room,solution,body.remembered).state.won);
  assert.throws(()=>reviewPuzzle(room,body.remembered,solution,{target:directorTarget(body)}),/双釉窑/);
});

test('keeping the fired piece before leaving cannot unlock a third finish after reset',async()=>{
  const {kilnRun}=await import('../app/web/offline-demo.mjs');
  const run=kilnRun(),{room,current,startFact}=run;
  const devices=findPlayableSolution(room,startFact).actions.filter(a=>a.type==='interact')
    .map(a=>room.objects.find(o=>o.id===a.id));
  const fired=walkDevices(room,current,devices);
  assert(!fired.won&&testConditions(room.exit.when,fired.values));
  const ceramic=listMemoryFacts(room,fired).find(f=>f.definition.property==='glazed');
  const reset=restoreFact(room,fired,ceramic);
  assert.equal(reset.values[ceramic.definition.field],1);
  assert.equal(reset.values[run.verification.quality.kiln.lit],0);
  assert(!testConditions(room.exit.when,reset.values),'A cold kiln must not unlock the exit');
  assert.equal(findSolution(room,startFact,{initialState:reset}).status,'unsolved');
  assert(reload({...run,current:reset}).verification.quality.kiln);
});

async function coldDraft(tamper){
  const run=after(3),{body,level}=await follow(run),design=structuredClone(level.design);
  tamper(design);
  const {room,brief}=compilePuzzle(design,body);
  const checked=checkDraft({...room,assets:level.room.assets},body.remembered,body.recent,
    {protocolVersion:2,plan:{technique:'generated',requireMemory:true},library:body.library});
  const forged={...level,...checked,source:'model',provenance:{source:'model',model:'mock'},design,brief};
  return {run,body,level,forged};
}

test('the local check rejects a previously fired piece as the only exit condition',async()=>{
  const {run,level,forged}=await coldDraft(d=>{d.exit=[['fired','=',1]]});
  const received=await advanceRun(run,{...request(run),generationMode:'ai'},
    {generateRemote:async()=>forged,generateOffline:async()=>level});
  assert.equal(received.level.source,'offline');
});

test('model repair rejects free reserves after a reset even if the original win is intact',async()=>{
  const {body,level,forged}=await coldDraft(d=>{
    d.devices[1].actions.push({when:[['lit','=',0],['fired','=',1]],set:{power:3},add:{},
      text:{zh:'余热回电。',en:'Recover charge.'}});
  });
  let calls=0;
  const result=await generateRoom({...body,generationMode:'ai'},{provider:{modelName:'mock',
    async planPuzzle(ctx){
      if(calls)assert.match(ctx.feedback,/双釉窑/);
      return ++calls===1?forged.design:level.design;
    },async draw(){return Object.values(level.room.assets)[0]}}});
  assert.equal(result.source,'model');
  assert.equal(calls,2);
  assert.throws(()=>reviewPuzzle(forged.room,body.remembered,forged.solution,{target:directorTarget(body)}),/双釉窑/);
});

test('a missing or false wheel flag cannot expose cached trade goals or change the next offer',async()=>{
  const {next,level}=await follow(after(3));
  for(const marker of [undefined,false]){
    const edited=structuredClone(next);
    edited.verification.quality.kiln=marker;
    edited.verification.quality.tradeFinishes={water:{water:3,power:1},power:{water:1,power:3}};
    const saved=reload(edited);
    assert.deepEqual(saved.verification.quality.kiln,level.quality.kiln);
    assert.deepEqual(saved.verification.quality.tradeFinishes,level.quality.tradeFinishes);
    assert.equal(saved.puzzleHistory.at(-1).kiln,true);
    assert.equal(directorTarget(proposal(exit(1,saved.puzzleHistory))).useKiln,undefined);
    edited.room.exit.when=edited.room.exit.when.filter(([field])=>field!==level.quality.kiln.lit);
    const invalid=reload(edited);
    assert.equal(invalid.verification.quality.kiln,undefined);
    assert.equal(invalid.verification.quality.tradeFinishes,undefined);
    assert.equal(invalid.puzzleHistory.at(-1).tradeChoice,undefined);
  }
});

test('the designer sees the wheel requirements only on the repeated recipe',async()=>{
  for(const [run,expected] of [[exit(),false],[after(),true]]){
    let prompt;
    const provider=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
      prompt=JSON.parse(init.body).messages[0].content;
      return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
    });
    const body=proposal(run);
    await provider.planPuzzle({...body,target:directorTarget(body)});
    assert.equal(prompt.includes('wheel period'),expected);
    if(expected)assert.match(prompt,/glazed/);
  }
});

test('only bounded proof data survives projection for both reserve variants',()=>{
  const quality={sprint:true,kiln:{dial:'spin',period:7,blue:1,waterMark:4,debug:'secret animation source'}};
  for(const project of [projectVerification,projectGenerationRecord]){
    assert.deepEqual(project({quality}).quality,{sprint:true,kiln:{dial:'spin',period:7,blue:1,waterMark:4}});
    assert.equal(project({quality:{sprint:'yes'}}).quality.sprint,undefined);
  }
});

test('the two brushes have distinct silhouettes instead of the ordinary pump and crank',async()=>{
  const {next}=await follow(after());
  const {room,current,verification}=next;
  const paint=(index,proof,theme)=>{
    const strokes=[];
    const ctx=new Proxy({},{get:(_,key)=>(...args)=>strokes.push([key,...args]),
      set:(_,key,value)=>{strokes.push([key,value]);return true}});
    paintDevice(ctx,room,room.objects[index],current.values,theme,null,null,proof);
    return strokes;
  };
  for(const theme of ['forest','paper','graphite']){
    const [blue,gold]=[3,4].map(index=>{
      const stamps=paint(index,verification.quality.kiln,theme);
      assert.notDeepEqual(stamps,paint(index,null,theme));
      return stamps.filter(([method])=>method==='fillRect');
    });
    assert.notDeepEqual(blue,gold);
  }
});

test('the kiln demo is a fresh verified stand-alone wheel with one inherited water amount',async()=>{
  const {kilnRun}=await import('../app/web/offline-demo.mjs');
  const demo=reload(kilnRun());
  assert(demo.verification.quality.kiln);
  assert.equal(demo.startFact.definition.field,'water');
  assert.equal(demo.current.turn,0);
  assert(finish(demo).current.won);
});

test('an overshoot can reach either mark without resetting, and an edited save cannot forge the guide',async()=>{
  const {next,level}=await follow(after(0)),{room,startFact}=next;
  const [oven,blue,gold]=room.objects.slice(2);
  const proof=level.quality.kiln;
  assert(proof);
  const start=walkDevices(room,next.current,[oven]);
  let current=start;
  const seen=new Set();
  for(let i=0;i<proof.period;i++){
    seen.add(current.values[proof.dial]);
    current=walkDevices(room,current,[blue,gold]);
    assert(current);
  }
  assert.equal(seen.size,proof.period);
  assert.deepEqual(current.values,start.values);
  current=walkDevices(room,current,[blue,blue]);
  const edited=structuredClone({...next,current});
  edited.verification.quality.kiln.waterMark=99;
  edited.verification.quality.tradeFinishes.water.water=0;
  const loaded=reload(edited);
  assert.deepEqual(loaded.verification.quality.kiln,proof);
  assert.deepEqual(loaded.verification.quality.tradeFinishes,level.quality.tradeFinishes);
  for(const field of ['water','power']){
    const goal=level.quality.tradeFinishes[field];
    const sol=findSolution({...room,exit:{...room.exit,when:[...room.exit.when,[field,'=',goal[field]]]}},startFact,{initialState:current});
    const devices=sol.actions.filter(a=>a.type==='interact').map(a=>room.objects.find(o=>o.id===a.id));
    const end=walkToExit(room,walkDevices(room,current,devices));
    assert(end.won&&end.values[field]===goal[field]);
  }
});
