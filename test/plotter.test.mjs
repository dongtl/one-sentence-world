// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {makeState,advance,restoreFact} from '../app/game/engine.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {synthesizePuzzle,proceduralDrawings} from '../app/game/puzzle-synthesis.mjs';

// A real automatic chain. The seventh preceding room at #10 had a bench.
const history=[
  ['8fc94acc9529b110','d1ac7301c31bd889','exchange+resource+routing+timed','abcd','Storm Post','sequence',false],
  ['7864d00d4c8e009d','1d0cf646b80b4d22','exchange+resource+timed','abc','Storage plate control room','sequence',true],
  ['212dc44b0da27fe3','8ef0ffcb0ea43f97','exchange+ordering+resource+routing','abcbde','Prism return room','routing',false],
  ['627b985f7e6e6103','5823804db1a8d275','exchange+resource+routing','abcbbd','Twin lifts','sequence',false],
  ['cec07460cbd0bb18','22d1fccf4c488863','exchange+reset+resource+timed','aRbc','Pressure reconstruction room','reset',false],
  ['4db89e3fc8fa0127','e0a5440c8996ce10','ordering+resource+spatial+timed','abc','Prismatic far shore','crossing',false],
  ['b3a8cf6bb37efa1b','75cefb67637a93bb','exchange+resource+routing','abcde','Starlight loom','routing',false],
  ['3896a31050bf44ac','895869795a5dc551','exchange+reset+resource+routing','aRbcbd','Afterglow reconstruction room','reset',false]
].map(([mechanics,strategy,profile,pattern,title,family,productionChain])=>({v:1,mechanics,strategy,profile,pattern,title,family,productionChain,interactions:4,decisions:3,tier:3}));
const start=seedlingRun(29013),remembered=captureFact(start.room,start.current,'resource_power');
const req={index:9,seed:start.seed,protocolVersion:2,qualityVersion:1,generationMode:'offline',
  director:{version:1,mode:'auto'},remembered,history};
const ctx={...req,target:directorTarget(req)};
function check(program,c=ctx){
  const p=compilePuzzle(program,c);
  const room={...p.room,assets:proceduralDrawings(p.briefs,c)};
  return {...checkDraft(room,c.remembered,[],{protocolVersion:2,library:p.library,
    plan:{technique:'generated',requireMemory:true}}),brief:p.brief,aliases:p.aliases};
}
const visit=(room,state,...ids)=>walkDevices(room,state,ids.map(n=>room.objects[n-1]));
function oldJob(){
  const target={...ctx.target,avoidProduction:false,repeatProduction:false};
  const p=synthesizePuzzle({...ctx,target,attempt:1});
  p.title={zh:'海风工坊',en:'Coastal workshop'};
  return p;
}

test('the automatic #10 job replaces both interchangeable collector routes, even under new labels',async()=>{
  const {room,solution}=check(oldJob());
  for(const pattern of [[3,6,4,5],[3,4,6,5]])
    assert(walkToExit(room,visit(room,makeState(room,remembered),...pattern))?.won);
  assert.throws(()=>reviewPuzzle(room,remembered,solution,ctx),/collector/);
  const level=await generateRoom(req);
  assert.equal(level.room.title,'光刻工坊');
  assert(!level.quality.productionChain);
});
test('only repeat automatic charge production uses the longer lookback, including pre-flag histories',()=>{
  const recent=[history[1],...Array(9).fill(history[0])];
  assert(directorTarget({...req,history:recent}).avoidProduction);
  assert(!directorTarget({...req,history:[...recent,history[0]]}).avoidProduction);
  assert(!directorTarget({...req,history:[]}).avoidProduction);
  assert(!directorTarget({...req,director:undefined}).avoidProduction);
  for(const mode of ['routing','timed','reset'])assert(!directorTarget({...req,director:{version:1,mode}}).avoidProduction);
  const legacy=structuredClone(history);
  delete legacy[1].productionChain;
  assert(directorTarget({...req,history:legacy}).repeatProduction);
  legacy[1].productionChain=false;
  assert(!directorTarget({...req,history:legacy}).avoidProduction);
  assert(!directorTarget({...req,history:[...history,history[1]]}).repeatProduction);
});
const station={L:4,F:5,R:6};
function trace(room,s,word){
  return visit(room,s,...[...word].map(token=>station[token]));
}

test('each starting direction reaches two oriented pads by actual walks and a separate weld',async()=>{
  const {plotterPuzzle,plotterSpec,plotterOrders,pose}=await import('../app/game/puzzle-plotter.mjs');
  for(const timed of [false,true])for(const value of [0,1,2,3]){
    const target={...ctx.target,tags:[timed?'timed':'routing','resource'],factRoute:timed?'timed':'routing',
      requiresTimeWindow:timed,requiresReversibleRouting:!timed};
    const c={...ctx,target,remembered:{...remembered,value}};
    const spec=plotterSpec(c),orders=plotterOrders(c);
    assert.notEqual(spec.water.slice(0,2),spec.power.slice(0,2));
    const {room,aliases:f,solution}=check(plotterPuzzle(c,spec),c);
    const q=reviewPuzzle(room,c.remembered,solution,{target});
    assert(q.minInteractions>=5&&q.decisions>=2);
    assert(!q.productionChain);
    assert(timed?q.raceWindows===1:q.reversibleRoutes>=1);
    const init=makeState(room,c.remembered),on=visit(room,init,3);
    assert(!visit(room,init,4)&&!visit(room,init,7));
    assert.equal(pose(on.values,f),'b2'+'nesw'[value]);
    assert(!trace(room,on,'FF'));
    assert.equal(pose(trace(room,on,'LR').values,f),pose(on.values,f));
    for(const reward of ['water','power']){
      const trip=orders.find(r=>r.pad===spec[reward]);
      assert(trip&&trip.word.length>=3);
      const reached=trace(room,on,trip.word);
      assert.equal(pose(reached.values,f),trip.pad);
      const out=visit(room,reached,7);
      assert(out&&out.turn-on.turn===trip.cost);
      assert(walkToExit(room,out)?.won);
      assert.equal(out.values[reward],3);assert.equal(out.values[reward==='water'?'power':'water'],1);
      assert(!visit(room,out,3)&&!visit(room,out,7));
      const receipt=captureFact(room,out,room.memoryFacts.at(-1).id);
      const reset=restoreFact(room,out,receipt);
      assert(!walkToExit(room,reset)?.won&&!visit(room,reset,3));
      if(timed){
        let last=on;
        while(last.values[f.clock]>trip.cost)last=advance(room,last,{type:'wait'}).state;
        assert(visit(room,trace(room,last,trip.word),7));
        const late=advance(room,last,{type:'wait'}).state;
        const close=trace(room,late,trip.word);
        assert(!close||!visit(room,close,7));
      }
      assert.deepEqual(visit(room,reached,3).values,on.values);
    }
  }
});

const demoPads={water:'a3s',power:'c1e'};
test('the designer and receiving client reject old jobs and repaired plotters with altered rules or identity',async()=>{
  const {advanceRun}=await import('../app/web/progression.mjs');
  const {deviceRecipe}=await import('./helpers/facts-fixtures.mjs');
  const {modelFromEnvironment}=await import('../app/server/provider.mjs');
  const {checkPlotterPlan,plotterPuzzle,expandPlotter}=await import('../app/game/puzzle-plotter.mjs');
  const offer={plotter:demoPads};
  for(const bad of [null,{...demoPads,water:'b2w'},{...demoPads,power:'a1s'},[1,2],{...demoPads,other:0}])
    assert.throws(()=>expandPlotter({plotter:bad},ctx),/plotter/i);
  assert.throws(()=>expandPlotter({...offer,title:'renamed'},ctx),/plotter/i);
  assert.throws(()=>expandPlotter(offer,{...ctx,director:{mode:'timed'}}),/plotter/i);
  const request={...req,generationMode:'ai'};
  const old=oldJob(),p=plotterPuzzle(ctx,demoPads);
  let n=0;
  const provider={modelName:'fixture',async draw(){return deviceRecipe},async planPuzzle({feedback}){
    n++;
    if(n===1)return old;
    if(n===2){assert.match(feedback,/collector/i);return {plotter:{water:'b2e',power:'a1w'}}}
    assert.match(feedback,/plotter/i);
    return offer;
  }};
  const won=await generateRoom(request,{provider});
  assert.equal(n,3);assert.equal(won.source,'model');assert.equal(won.room.title,'光刻工坊');
  const previous={...start,index:req.index-1,puzzleHistory:history};
  const receive=(candidate,h=history)=>advanceRun({...previous,puzzleHistory:h},request,{
    generateRemote:async()=>candidate,generateOffline:b=>generateRoom(b)});
  assert.equal((await receive(won)).level.source,'model');
  assert.equal((await receive({...won,...check(old),design:old})).level.source,'offline');
  const altered=structuredClone(p);
  altered.title={zh:'小电路',en:'Wires'};
  const full=compilePuzzle(altered,ctx);
  assert.equal(checkPlotterPlan(full,ctx).brief.title.en,'Circuit plotter');
  const recent=history.map((h,i)=>i===5?{...h,title:'Circuit plotter'}:h);
  assert.throws(()=>checkPlotterPlan(full,{...ctx,history:recent}),/plotter/i);
  assert.equal((await receive(won,recent)).level.source,'offline');
  const patch={patch:{outgoing:{property:'shipment'}}};
  const stripped=structuredClone(altered);stripped.outgoing.property='shipment';
  const invalid=structuredClone(p);invalid.devices[4].actions.pop();
  for(const [input,design] of [[patch,stripped],[invalid,invalid]]){
    assert.throws(()=>checkPlotterPlan(compilePuzzle(design,ctx),ctx),/plotter/i);
    const fallback=await generateRoom(request,{provider:{...provider,async planPuzzle(){return input}},initialProgram:altered,designAttempts:1});
    assert.equal(fallback.source,'offline');
    assert.match(fallback.attempts[0].reason,/plotter/i);
    assert.equal((await receive({...won,...check(design),design})).level.source,'offline');
  }
  let prompt;
  const mock=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/model'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await mock.planPuzzle(ctx);assert.match(prompt,/"plotter"/);assert.match(prompt,/ten rooms/);
  await mock.planPuzzle({...ctx,history:recent});assert.doesNotMatch(prompt,/"plotter"/);
});

test('the plotter preview and committed path share one engine, real costs and one undo point',async()=>{
  const {plotterRun}=await import('../app/web/offline-demo.mjs');
  const {plotterChart,projectPlot}=await import('../app/game/puzzle-plotter.mjs');
  const {rememberCommand,undoCommand}=await import('../app/web/undo.mjs');
  const {loadSavedRun}=await import('../app/web/saves.mjs');
  const run=plotterRun(),{room}=run;
  assert(!projectPlot(run,'L'));
  run.current=visit(room,run.current,3);
  const before=structuredClone(run.current),chart=plotterChart(run);
  assert.equal(chart.limit,9);
  for(const word of ['FF','X','R7','LLLLLLLLL',null,['L']])assert(!projectPlot(run,word));
  for(const [word,pad] of [['FLF','a3s'],['RFRF','c1e']]){
    const preview=projectPlot(run,word);
    assert.equal(preview.pad,pad);assert(preview.canWeld);
    assert.deepEqual(preview.state,trace(room,before,word));
    assert.equal(preview.steps.length,word.length);
    assert.equal(preview.steps.reduce((sum,s)=>sum+s.cost,0),preview.cost);
    assert.equal(preview.cost+preview.delivery,word==='FLF'?8:9);
    assert.deepEqual(run.current,before);
    assert(!preview.state.won&&!preview.state.values[chart.fields.welded]);
  }
  const late=projectPlot({...run,current:advance(room,before,{type:'wait'}).state},'RFRF');
  assert(late.match&&!late.canWeld&&late.late);
  run.current=projectPlot(run,'RF').state;
  rememberCommand(run,before);
  room.objects[4].label='Altered';
  const restored=loadSavedRun({getItem:()=>JSON.stringify(run)},{freshRun:()=>assert.fail('lost plotter')}).run;
  assert.notEqual(restored.room.objects[4].label,'Altered');
  assert.deepEqual(restored.current,run.current);assert.equal(projectPlot(restored,'RF').pad,'c1e');
  assert(undoCommand(restored));assert.deepEqual(restored.current,before);
  room.objects[3].actions[0].set[chart.fields.facing]=1;
  assert(!plotterChart(run));
  assert(!projectPlot(run,'R'));
});
