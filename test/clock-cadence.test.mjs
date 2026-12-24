// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {directorTarget,resourceRoute} from '../app/game/director.mjs';
import {reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {projectGenerationRecord} from '../app/game/diagnostic-data.mjs';
import {makeState,replay} from '../app/game/engine.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {synthesizePuzzle,proceduralDrawings} from '../app/game/puzzle-synthesis.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

// Actual ordinary battery play. In room 6 low charge used to choose
// another clock because both timed predecessors also had switches.
const history=[
  ['8fc94acc9529b110','06c62b86358eb32e','exchange+resource+routing+timed','abc','Storm Post','sequence',false],
  ['e55dd1ae2482035e','a9cb09a2c73754ee','resource+routing','abcd','Cooling chamber control room','sequence',true],
  ['1b07bde2ba32725a','83f19091958d9739','exchange+ordering+resource+routing+timed','abcbde','Prism return room','routing',false],
  ['9f217ac1f982d681','75cc9a3b26ec4b03','exchange+resource+routing+timed','abcbbde','Twin lifts','sequence',false]
].map(([mechanics,strategy,profile,pattern,title,family,productionChain])=>({v:1,mechanics,strategy,profile,
  pattern,title,family,productionChain,interactions:4,decisions:3,tier:3}));
const start=seedlingRun(29011);
const power=captureFact(start.room,start.current,'resource_power');
const req={index:5,seed:29011,protocolVersion:2,qualityVersion:1,generationMode:'offline',
  director:{version:1,mode:'auto'},remembered:{...power,value:1},history};

test('two mixed clocks lead to a genuinely untimed reversible job with any charge',async()=>{
  for(const value of [1,0,2,3]){
    const remembered={...power,value},body={...req,remembered};
    assert.equal(resourceRoute(remembered,history),'routing');
    const target=directorTarget(body);
    assert(target.noTimers&&target.requiresReversibleRouting&&!target.requiresTimeWindow);
    const level=await generateRoom(body);
    assert.equal(level.impact.type,'required');
    assert.deepEqual(level.room.timers,[]);
    assert(level.quality.reversibleRoutes>=1);
    assert(replay(level.room,level.solution,remembered).state.won);
  }
});

test('only consecutive verified profiles count and dedicated choices still win',()=>{
  const [,quiet,first,last]=history;
  const target=(rows,extra={})=>directorTarget({...req,history:rows,...extra});
  const strong={remembered:{...power,value:3}};
  for(const rows of [[],[last],[quiet,last],[first,quiet],[first,{...last,profile:'timed+foreign'}]]){
    assert.equal(target(rows,strong).factRoute,'timed');
    assert(!target(rows,strong).noTimers);
  }
  assert.equal(target([quiet,quiet]).factRoute,'timed');
  assert(target([{...last,profile:'timed+resource'},first],strong).noTimers);
  assert(target([...Array(23).fill(quiet),first,last]).noTimers);
  const manual=target(history,{director:{version:1,mode:'timed'}});
  assert(manual.requiresTimeWindow&&!manual.noTimers);
  assert(!target(history,{director:{version:1,mode:'routing'}}).noTimers);
  const cargo=target([first,{...last,ferryChoice:true}],strong);
  assert.equal(cargo.factRoute,'cargo');
  assert(!cargo.noTimers);
  const water=captureFact(start.room,start.current,'resource_water');
  assert(!target(history,{remembered:water}).noTimers);
});

function busyHistory(){
  // Campaign 20261224. Preserve this older save independently of future generator changes.
  const rows=[
    ['60f7ffcb04d39c2f','06c62b86358eb32e','exchange+resource+routing+timed','abc','Storm Post','sequence'],
    ['3799a3c353ae193f','0be83800069a649c','exchange+ordering+resource+routing','abcbd','Prism return room','routing'],
    ['23580a707f32ca44','4ec2c4863928fdc6','exchange+ordering+resource+timed','abc','Cooling chamber control room','sequence'],
    ['3193a545012e652d','653588152fa9d465','exchange+resource+routing','abcdbe','Starlight loom','routing'],
    ['9033f7f65097bae6','5fd59e2033d43a68','exchange+reset+resource+routing','aRbcbd','Afterglow reconstruction room','reset'],
    ['ac42533d080944a1','9f6047029de94fe6','resource+routing+timed','abcdef','Twin lifts','sequence'],
    ['4db89e3fc8fa0127','e0a5440c8996ce10','ordering+resource+spatial+timed','abc','Prismatic far shore','crossing'],
    ['659a839806e14f48','a0cd028392492ec7','reset+resource+routing','aRabcd','Switchyard','reset'],
    ['1c8528374b56232b','91e4c0e8d1e19090','resource+routing','abbcd','Skyline theatre','routing'],
    ['15563927592623e3','ce05b29c3a7e48cc','exchange+resource+routing+timed','abcbccd','Circuit plotter','routing'],
    ['849af7382be95398','7375cb92ec6e5ff6','resource+routing+spatial+timed','abcd','Tide freight','crossing']
  ].map(([mechanics,strategy,profile,pattern,title,family])=>({v:1,mechanics,strategy,profile,pattern,title,family,
    interactions:4,decisions:3,tier:3,productionChain:title==='Cooling chamber control room',mirrorLoop:title==='Prism return room'}));
  return rows;
}

test('room 13 still has a legal route after the known production, reset and mirror loops are excluded',async()=>{
  const rows=busyHistory();
  const body={...req,index:12,seed:20261224,history:rows},target=directorTarget(body);
  assert(target.noTimers&&target.avoidProduction&&target.avoidMirrorLoop&&target.avoidSwitchLoop);
  const level=await generateRoom(body);
  assert.equal(level.impact.type,'required');
  assert.deepEqual(level.room.timers,[]);
  assert(level.quality.reversibleRoutes>0&&!level.quality.productionChain);
  assert(!rows.some(h=>h.mechanics===level.quality.mechanics));
  assert(replay(level.room,level.solution,body.remembered).state.won);
});

test('a saved history containing every loom pattern can still leave by an independent untimed route',async()=>{
  const rows=busyHistory();
  // Verified looms from the 20261224 and 29011 campaigns, with all three
  // patterns deliberately present in one normalized history.
  for(const [i,mechanics,strategy,pattern,decisions] of [
    [0,'d7998b8ceaf5c3f8','c49ccef6f233acf2','abcdbe',15],
    [3,'70412ec08af08588','40151bfa43f22156','abcdbe',16],
    [6,'f5f1dbbc453cccd8','cd88a3987cd3bd20','abcde',16]
  ])rows[i]={v:1,mechanics,strategy,profile:'exchange+resource+routing',pattern,productionChain:false,
    interactions:pattern.length,decisions,tier:3,title:'Starlight loom',family:'routing'};
  const body={...req,index:12,seed:20261224,history:rows};
  const level=await generateRoom(body);
  assert(!rows.some(row=>row.mechanics===level.quality.mechanics));
  assert.equal(level.impact.type,'required');
  assert.deepEqual(level.room.timers,[]);
  assert(level.quality.reversibleRoutes>0);
  assert(replay(level.room,level.solution,body.remembered).state.won);
});

test('the backup winch supports both gear ratios and both rewards at every starting charge',()=>{
  for(const value of [0,1,2,3])for(const attempt of [11,12]){
    const remembered={...power,value},body={...req,remembered,history:busyHistory(),index:12,seed:20261224};
    const context={...body,target:directorTarget(body),attempt};
    const draft=synthesizePuzzle(context);
    assert.equal(draft.title.en,'Tide scales');
    const p=compilePuzzle(draft,context);
    const {room,solution}=checkDraft({...p.room,assets:proceduralDrawings(p.briefs,context)},remembered,[],
      {protocolVersion:2,library:p.library,plan:{technique:'generated',requireMemory:true}});
    assert(reviewPuzzle(room,remembered,solution,context).reversibleRoutes>0);
    const [winch,reverse,gate]=room.objects.slice(2);
    const operate=(s,path)=>walkDevices(room,s,path.map(i=>[winch,reverse,gate][i]));
    const fast=attempt===12;
    const marked=operate(makeState(room,remembered),fast?[0,0,1,0,0]:[0,0,0,1,0,0]);
    assert.equal(marked.values.power,3);
    const direct=walkToExit(room,operate(marked,[2]));
    const saving=walkToExit(room,operate(marked,fast?[1,0,1,0,1,0,2]:[1,0,0,2]));
    assert(direct?.won&&saving?.won);
    assert.deepEqual([direct.values.power,saving.values.power],[1,3]);
  }
});

test('even an optional timer cannot hide behind an otherwise acceptable untimed solution',async()=>{
  const body={...req,remembered:{...power,value:3}};
  const {room,solution}=await generateRoom(body);
  const context={history,target:{...directorTarget(body),noTimers:true}};
  reviewPuzzle(room,body.remembered,solution,context);
  const changed=structuredClone(room);
  changed.fields.delay={start:0,max:2};
  changed.timers=['delay'];
  assert.throws(()=>reviewPuzzle(changed,body.remembered,solution,context),/remove all timers/i);
});

test('a model can repair a clock and a stale timed response cannot bypass the browser check',async()=>{
  const body={...req,remembered:{...power,value:3},generationMode:'ai'};
  const ordinary=await generateRoom(body);
  const clock=structuredClone(ordinary.design);
  clock.fields.delay={start:0,max:3,label:{zh:'余拍',en:'Beats'}};
  clock.timers=['delay'];
  const attempts=[];
  const provider={modelName:'fixture',async planPuzzle({feedback,target}){
    attempts.push({feedback,target});
    return attempts.length===1?clock:{patch:{fields:{delay:null},timers:[]}};
  },async draw(){return deviceRecipe;}};
  let diagnostic;
  const repaired=await generateRoom(body,{provider,onDiagnostic:record=>{diagnostic=projectGenerationRecord(record);}});
  assert.equal(diagnostic.target.noTimers,true);
  assert.equal(attempts.length,2);
  assert(attempts[0].target.noTimers);
  assert.match(attempts[1].feedback,/remove all timers/i);
  assert.equal(repaired.source,'model');
  assert.deepEqual(repaired.room.timers,[]);
  // Same usable design, same history, same art. A different challenge could
  // fail local review for reasons unrelated to the unwanted timer.
  const target=directorTarget(body);
  const plan=compilePuzzle(clock,{...body,target});
  const checked=checkDraft({...plan.room,assets:repaired.room.assets},body.remembered,[],
    {protocolVersion:2,library:plan.library,plan:{technique:'generated',requireMemory:true}});
  reviewPuzzle(checked.room,body.remembered,checked.solution,{history,target:{...target,noTimers:false}});
  const older={...repaired,...checked,design:clock,brief:plan.brief};
  const run={...start,index:4,puzzleHistory:history,
    current:{...start.current,values:{...start.current.values,power:3}}};
  const receive=candidate=>advanceRun(run,body,{generateRemote:async()=>candidate,generateOffline:b=>generateRoom(b)});
  assert.equal((await receive(repaired)).level.source,'model');
  const {level}=await receive(older);
  assert.equal(level.source,'offline');
  assert.deepEqual(level.room.timers,[]);
});

test('the model prompt explains the break only when it applies',async()=>{
  let prompt;
  const model=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  for(const body of [req,{...req,history:[]}]){
    await model.planPuzzle({...body,target:directorTarget(body)});
    assert.equal(/omit the timers/i.test(prompt),body===req);
    if(body===req){
      await model.planPuzzle({...body,previous:{timers:['delay']},target:directorTarget(body)});
      assert.match(prompt,/"timers":\[\]/);
    }
  }
});
