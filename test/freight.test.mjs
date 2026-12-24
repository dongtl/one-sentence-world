// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {makeState,advance,restoreFact,findSolution} from '../app/game/engine.mjs';
import {walkDevices,walkToExit,planWalk} from '../app/game/navigation.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {synthesizeCrossingPuzzle} from '../app/game/puzzle-crossing.mjs';
import {proceduralDrawings,synthesizePuzzle} from '../app/game/puzzle-synthesis.mjs';
import {reviewPuzzle,puzzleHistoryEntry,readPuzzleHistory} from '../app/game/puzzle-quality.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

// Seed 29011 just before the repeat at #15.
const history=[
  ['8fc94acc9529b110','06c62b86358eb32e','exchange+resource+routing+timed','abc','Storm Post','sequence',false],
  ['e55dd1ae2482035e','a9cb09a2c73754ee','resource+routing','abcd','Cooling chamber control room','sequence',true],
  ['1b07bde2ba32725a','83f19091958d9739','exchange+ordering+resource+routing+timed','abcbde','Prism return room','routing',false],
  ['9f217ac1f982d681','75cc9a3b26ec4b03','exchange+resource+routing+timed','abcbbde','Twin lifts','sequence',false],
  ['cec07460cbd0bb18','22d1fccf4c488863','exchange+reset+resource+timed','aRbc','Echo reconstruction room','reset',false],
  ['56e17ca59160e9b1','851123701197b458','exchange+resource+routing','abcad','Starlight loom','routing',false],
  ['0a2eb583e7d22bc7','c39ebf8e02f9cdce','ordering+resource+routing+spatial','abcbd','Mist-harbor far shore','crossing',false],
  ['08493d7d5e4ada39','e117bedf8f8ce8f7','exchange+ordering+resource+timed','abc','Storage plate control room','sequence',true],
  ['c4631c152b33048d','426dab6a6a872f42','exchange+ordering+reset+resource+routing','aRbcbde','Echo reconstruction room','reset',false],
  ['f3bc96464337e706','71ab2985f334599d','ordering+resource+spatial+timed','abcd','Mirror-lake far shore','crossing',false],
  ['903580cec6653a26','dc041bac47df0fb0','resource+routing','abbccd','Skyline theatre','routing',false],
  ['2f92af1a676f7f0a','e587db9b4dc5f75b','resource+routing','abcbbd','Twin lifts','sequence',false],
  ['0d1020a2e4d9033a','03aaabd22fb183ca','exchange+reset+resource+routing+timed','aRbcdb','Comet snapshots','reset',false]
].map(([mechanics,strategy,profile,pattern,title,family,productionChain])=>({v:1,mechanics,strategy,profile,pattern,title,family,productionChain,interactions:4,decisions:3,tier:3}));
const start=seedlingRun(29011);
const remembered=captureFact(start.room,start.current,'resource_power');
const req={index:14,seed:29011,protocolVersion:2,qualityVersion:1,generationMode:'offline',
  director:{version:1,mode:'auto'},remembered,history};
const ctx={...req,target:directorTarget(req)};
function check(program,c){
  const p=compilePuzzle(program,c);
  const room={...p.room,assets:proceduralDrawings(p.briefs,c)};
  return {...checkDraft(room,c.remembered,[],{protocolVersion:2,library:p.library,
    plan:{technique:'generated',requireMemory:true}}),brief:p.brief,aliases:p.aliases};
}
function oldJob(){
  const p=synthesizeCrossingPuzzle(ctx);
  p.title={zh:'雪湾',en:'Snow Bay'};
  p.layout='ford';
  p.devices.forEach((d,i)=>{d.at=[[1,3],[6,4],[3,2],[7,4],[6,3]][i]});
  return p;
}
const visit=(r,s,...ns)=>walkDevices(r,s,ns.map(n=>r.objects[n-1]));
test('a timed reset keeps the crossing before a plotter when both are due, even after a rename',()=>{
  assert(ctx.target.repeatProduction&&ctx.target.avoidGateRun);
  const rows=history.map(h=>({...h}));
  const last=rows.at(-1);
  last.title='Snow clock';
  const first=()=>synthesizePuzzle({...ctx,history:rows}).title.en;
  assert.equal(first(),'Tide freight');
  last.profile=last.profile.replace('+timed','');
  assert.equal(first(),'Circuit plotter');
  last.profile+='+timed';
  rows.at(-2).title='Tide freight';
  assert.equal(first(),'Circuit plotter');
});

test('the second timed lift changes the task at #15 and starts the clock before crossing',async()=>{
  const level=await generateRoom(req);
  assert.equal(level.room.title,'赶潮装船');
  const {room,quality}=level;
  const lit=visit(room,makeState(room,remembered),3);
  assert(lit.values[room.timers[0]]>0);
  assert(quality.raceWindows===1&&quality.tags.includes('spatial'));
  assert(!walkToExit(room,visit(room,lit,4,6,7))?.won);
});
test('a renamed, reordered lift route is recognized after a real walk even under another witness',()=>{
  const {room,solution}=check(oldJob(),ctx);
  assert(walkToExit(room,visit(room,makeState(room,remembered),3,4,6,7)).won);
  [room.objects[3],room.objects[6]]=[room.objects[6],room.objects[3]];
  const original={...ctx,target:{...ctx.target,avoidGateRun:false},history:[]};
  const q=reviewPuzzle(room,remembered,solution,original);
  const row=puzzleHistoryEntry({...q,pattern:'abcde'},{title:{en:'Snow Bay'}},room,remembered);
  assert(readPuzzleHistory([row])[0].gateRun);
  assert.throws(()=>reviewPuzzle(room,remembered,solution,ctx),/timed crossing/i);
});
test('only recent ordinary automatic charge jobs guard the recurring dock pattern',()=>{
  assert(ctx.target.avoidGateRun);
  assert(!directorTarget({...req,history:[]}).avoidGateRun);
  assert(!directorTarget({...req,director:undefined}).avoidGateRun);
  for(const mode of ['routing','timed','spatial'])assert(!directorTarget({...req,director:{version:1,mode}}).avoidGateRun);
  const renamed=history.map((h,i)=>i===9?{...h,title:'Valley'}:h);
  assert(directorTarget({...req,history:renamed}).avoidGateRun);
  const foreign=history.map((h,i)=>i===9?{...h,profile:'resource+routing',family:'routing'}:h);
  assert(!directorTarget({...req,history:foreign}).avoidGateRun);
});

test('automatic bank jobs reject three presses of a pure resource exchanger',()=>{
  const c={...ctx,index:22,seed:20261220,attempt:1,remembered:{...remembered,value:0},
    target:{...ctx.target,factRoute:'routing',tags:['routing','resource'],requiresTimeWindow:false,requiresReversibleRouting:true}};
  const p=synthesizeCrossingPuzzle(c);
  p.layout='ford';
  p.devices.forEach((d,i)=>{d.at=[[3,5],[6,2],[1,3],[2,3],[6,5],[6,4]][i]});
  const {room,solution}=check(p,c);
  assert.equal(solution.filter(a=>a.id===room.objects[4].id).length,3);
  assert.throws(()=>reviewPuzzle(room,c.remembered,solution,{target:c.target}),/shore exchange/i);
  const proof=reviewPuzzle(room,c.remembered,solution,{target:{...c.target,limitShoreTrades:false}});
  assert(proof.tags.includes('routing'));
});

const manifest={pier:'north',weights:'1423',water:3,power:7};
test('every pier and inherited charge admits both payouts and a tempting order that misses the tide',async()=>{
  const {freightPuzzle,freightSpec,piers}=await import('../app/game/puzzle-freight.mjs');
  assert.equal(Object.keys(piers).length,3);
  for(const pier of Object.keys(piers))for(const value of [0,1,2,3]){
    const c={...ctx,remembered:{...remembered,value}};
    const spec=freightSpec(c,pier);
    const {room,aliases:f,solution}=check(freightPuzzle(c,spec),c);
    const proof=reviewPuzzle(room,c.remembered,solution,{target:c.target});
    assert(proof.minInteractions>=4&&proof.decisions>=2&&proof.raceWindows===1&&proof.tags.includes('spatial'));
    const fresh=makeState(room,c.remembered);
    assert(!visit(room,fresh,8)&&!visit(room,fresh,4));
    const loaded=visit(room,fresh,3),clock=f.clock;
    assert.equal(loaded.values[clock],9+value);
    const wins=new Set(),missed=new Set();
    for(let i=4;i<=7;i++){
      const one=visit(room,loaded,i);
      assert(one&&!visit(room,one,i));
      assert(!visit(room,one,8));
      for(let j=4;j<=7;j++)if(j!==i){
        const weight=Number(spec.weights[i-4])+Number(spec.weights[j-4]);
        const reward=weight===spec.water?'water':weight===spec.power?'power':null;
        const two=visit(room,one,j),end=two&&visit(room,two,8);
        if(two){
          assert.equal(two.values[f.load],weight);
          assert(!visit(room,two,i));
          const back=visit(room,two,3);
          assert.deepEqual(back.values,loaded.values);
        }
        if(!end){
          if(reward)missed.add(''+i+j);
          continue;
        }
        assert(reward);
        assert(walkToExit(room,end).won);
        assert.equal(end.values[reward],3);
        assert.equal(end.values[reward==='water'?'power':'water'],1);
        assert(!visit(room,end,3)&&!visit(room,end,8));
        const receipt=captureFact(room,end,room.memoryFacts.at(-1).id);
        const reset=restoreFact(room,end,receipt);
        assert(!walkToExit(room,reset)?.won&&!visit(room,reset,3));
        wins.add(''+i+j);
        wins.add(reward);
      }
    }
    assert(wins.has('water')&&wins.has('power'));
    assert([...missed].some(x=>wins.has(x[1]+x[0])));
    for(const state of [loaded,visit(room,loaded,6)]){
      let s=state;
      while(s.values[clock])s=advance(room,s,{type:'wait'}).state;
      assert(!visit(room,s,8));
      assert.deepEqual(visit(room,s,3).values,loaded.values);
    }
  }
});

test('compact proposals reject invalid weights, unreachable orders, no timing decision and repeated offers',async()=>{
  const {expandFreight,freightOffer}=await import('../app/game/puzzle-freight.mjs');
  assert.doesNotThrow(()=>expandFreight({freight:manifest},ctx));
  for(const invalid of [null,{...manifest,weights:1423},{...manifest,weights:'1424'},{...manifest,weights:'0923'},
      {...manifest,water:6},{...manifest,power:3},{...manifest,power:11},{...manifest,pier:'unknown'},
      {...manifest,water:'3'},{...manifest,extra:1}])
    assert.throws(()=>expandFreight({freight:invalid},ctx),/freight/i);
  assert.throws(()=>expandFreight({freight:manifest,label:'fast'},ctx));
  assert(!freightOffer({...ctx,director:{version:1,mode:'timed'}}));
  assert(!freightOffer({...ctx,history:[{...history[0],title:'Tide freight'}]}));
  assert(!freightOffer({...ctx,target:{...ctx.target,avoidGateRun:false}}));
});
test('the server and independent client check repaired crossings and complete programs consistently',async()=>{
  const draft=oldJob(),old=check(draft,ctx);
  let n=0;
  const request={...req,generationMode:'ai'};
  const provider={modelName:'fixture',async planPuzzle({feedback}){
    if(n++===0)return draft;
    if(n===2){
      assert.match(feedback,/timed crossing/i);
      return {freight:{...manifest,water:12}};
    }
    assert.match(feedback,/freight/i);
    return {freight:manifest};
  },async draw(){return deviceRecipe}};
  const level=await generateRoom(request,{provider});
  assert.equal(n,3);assert.equal(level.source,'model');assert.equal(level.room.title,'赶潮装船');
  const previous={...start,index:req.index-1,puzzleHistory:history};
  const receive=(candidate,h=history)=>advanceRun({...previous,puzzleHistory:h},request,{
    generateRemote:async()=>candidate,generateOffline:b=>generateRoom(b)
  });
  assert.equal((await receive(level)).level.source,'model');
  const fallback=await receive({...level,...old,design:draft});
  assert.equal(fallback.level.source,'offline');
  assert.equal(fallback.level.room.title,'赶潮装船');
  const recent=history.map((h,i)=>i===10?{...h,title:'Tide freight'}:h);
  const renamed=structuredClone(level.design);
  renamed.title={zh:'另一个名字',en:'Renamed'};
  const full={...provider,async planPuzzle(){return renamed}};
  assert.equal((await generateRoom(request,{provider:full})).brief.title.en,'Tide freight');
  const cooled=await generateRoom({...request,history:recent},{provider:full,designAttempts:1});
  assert.equal(cooled.source,'offline');
  assert.equal((await receive(level,recent)).level.source,'offline');
  let prompt;
  const mock=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await mock.planPuzzle(ctx);
  assert.match(prompt,/"freight"/);
  await mock.planPuzzle({...ctx,history:recent});
  assert.doesNotMatch(prompt,/"freight"/);
});
test('an actual shipment survives reload with the same deadline, cargo and undo, and cannot fake its display',async()=>{
  const {freightRun}=await import('../app/web/offline-demo.mjs');
  const {loadSavedRun}=await import('../app/web/saves.mjs');
  const {freightChart}=await import('../app/game/puzzle-freight.mjs');
  const run=freightRun(),{room}=run;
  const chart=freightChart(run),f=chart.fields;
  const lit=visit(room,run.current,3);
  run.current=visit(room,lit,5);run.undoHistory=[lit];
  assert.equal(run.current.values[f.load],4);
  room.objects[4].label='Wrong load';
  const restored=loadSavedRun({getItem:()=>JSON.stringify(run)},{freshRun:()=>assert.fail('lost cargo')}).run;
  assert.deepEqual(restored.current,run.current);assert.deepEqual(restored.undoHistory,[lit]);
  assert.notEqual(restored.room.objects[4].label,'Wrong load');
  assert(walkToExit(room,visit(room,restored.current,7,8))?.won);
  assert.equal(findSolution(restored.room,run.startFact,{initialState:restored.current}).status,'solved');
  assert.equal(freightChart(restored).water,chart.water);
  room.objects[4].actions[0].set.load=3;
  assert.equal(freightChart(run),undefined);
});

test('a spent launch timer cannot disguise a crossing with a fresh far-bank deadline',()=>{
  const p=oldJob();
  p.devices[0].actions[0].set.window=1;
  const {room,solution}=check(p,ctx);
  const open=visit(room,makeState(room,remembered),3);
  const expired=advance(room,open,{type:'wait'}).state;
  assert.equal(expired.values[room.timers[0]],0);
  for(const state of [open,expired])assert(walkToExit(room,visit(room,state,4,6,7))?.won);
  assert.throws(()=>reviewPuzzle(room,remembered,solution,ctx),/timed crossing/i);
});
test('a verified launch deadline supersedes the legacy history guess and preserves first encounters',async()=>{
  const {straightGateRun,recentGateRun}=await import('../app/game/puzzle-freight.mjs');
  const p=oldJob();
  p.devices[0].actions[0].set.window=12;
  delete p.devices[1].actions[0].set.window;
  const {room,solution}=check(p,ctx);
  assert(!straightGateRun(room,remembered));
  const q=reviewPuzzle(room,remembered,solution,ctx);
  const row=puzzleHistoryEntry(q,{title:p.title},room,remembered);
  assert.equal(row.profile,'ordering+resource+spatial+timed');assert.equal(row.pattern,'abcd');
  const [saved]=readPuzzleHistory(JSON.parse(JSON.stringify([row])));
  assert.equal(saved.gateRun,false);
  assert(!recentGateRun([saved]));
  const before=history.map((h,i)=>i===9?saved:h);
  assert(!directorTarget({...req,history:before}).avoidGateRun);
  delete saved.gateRun;
  assert(recentGateRun(readPuzzleHistory([saved])));
  assert(directorTarget({...req,history:before}).avoidGateRun);
});

test('mutually exclusive reversed dock operations retain freight identity and cooldown',async()=>{
  const {freightPuzzle,checkFreightPlan}=await import('../app/game/puzzle-freight.mjs');
  const p=freightPuzzle(ctx,manifest);
  p.title={zh:'小船',en:'Boat'};
  p.devices.at(-1).actions.reverse();
  const plan=compilePuzzle(p,ctx);
  const accepted=checkFreightPlan(plan,ctx);
  assert.equal(accepted.brief.title.en,'Tide freight');
  assert.deepEqual(accepted.program,freightPuzzle(ctx,manifest));
  assert.throws(()=>checkFreightPlan(plan,{...ctx,history:[{title:'Tide freight'}]}),/unavailable/);
  assert.throws(()=>checkFreightPlan(plan,{...ctx,director:{mode:'timed'}}),/unavailable/);
  const unrelated=compilePuzzle(oldJob(),ctx);
  assert.equal(checkFreightPlan(unrelated,ctx),unrelated);
});

for(const damaged of ['stripped marker','unreachable order'])test('freight fails server and client checks for '+damaged,async()=>{
  const {freightPuzzle,checkFreightPlan}=await import('../app/game/puzzle-freight.mjs');
  const {expandProgramPatch}=await import('../app/game/puzzle-repair.mjs');
  const p=freightPuzzle(ctx,manifest);
  const patch={patch:{outgoing:{property:'shipment'},title:{zh:'大船',en:'Barge'}}};
  const stripped=expandProgramPatch(patch,p);
  const invalid=structuredClone(p);
  invalid.devices.at(-1).actions[1].when.at(-1)[2]=11;
  const request={...req,generationMode:'ai'};
  const previous={...start,index:req.index-1,puzzleHistory:history};
  const [proposal,altered]=damaged==='stripped marker'?[patch,stripped]:[invalid,invalid];
  const plan=compilePuzzle(altered,ctx);
  assert.throws(()=>checkFreightPlan(plan,ctx),/freight/i);
  const provider={modelName:'fixture',async planPuzzle(){return proposal},async draw(){return deviceRecipe}};
  const level=await generateRoom(request,{provider,initialProgram:p,designAttempts:1});
  assert.equal(level.source,'offline');
  assert.match(level.attempts[0].reason,/freight/i);
  const incoming={...level,...check(altered,ctx),source:'model',provenance:{source:'model',model:'fixture'},design:altered};
  const {level:verified}=await advanceRun(previous,request,{generateRemote:async()=>incoming,generateOffline:body=>generateRoom(body)});
  assert.equal(verified.source,'offline');
  assert.equal(verified.room.title,'赶潮装船');
});
