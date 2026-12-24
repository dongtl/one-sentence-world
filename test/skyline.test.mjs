// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {makeState,restoreFact,findSolution} from '../app/game/engine.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {synthesizeRoutingPuzzle} from '../app/game/puzzle-routing.mjs';
import {proceduralDrawings} from '../app/game/puzzle-synthesis.mjs';
import {reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

// Seed 29013 just before the second mirror in room 11.
const history=[
  ['8fc94acc9529b110','d1ac7301c31bd889','exchange+resource+routing+timed','abcd','Storm Post','sequence',false],
  ['7864d00d4c8e009d','1d0cf646b80b4d22','exchange+resource+timed','abc','Storage plate control room','sequence',true],
  ['212dc44b0da27fe3','8ef0ffcb0ea43f97','exchange+ordering+resource+routing','abcbde','Prism return room','routing',false],
  ['627b985f7e6e6103','5823804db1a8d275','exchange+resource+routing','abcbbd','Twin lifts','sequence',false],
  ['cec07460cbd0bb18','22d1fccf4c488863','exchange+reset+resource+timed','aRbc','Pressure reconstruction room','reset',false],
  ['4db89e3fc8fa0127','e0a5440c8996ce10','ordering+resource+spatial+timed','abc','Prismatic far shore','crossing',false],
  ['b3a8cf6bb37efa1b','75cefb67637a93bb','exchange+resource+routing','abcde','Starlight loom','routing',false],
  ['3896a31050bf44ac','895869795a5dc551','exchange+reset+resource+routing','aRbcbd','Afterglow reconstruction room','reset',false],
  ['c3acafaff505f467','46ff2507ba41e207','exchange+resource+timed','abcd','Pressure regulator control room','sequence',true]
].map(([mechanics,strategy,profile,pattern,title,family,productionChain])=>({v:1,mechanics,strategy,profile,pattern,title,family,productionChain,interactions:4,decisions:3,tier:3}));
const start=seedlingRun(29013);
const remembered={...captureFact(start.room,start.current,'resource_power'),value:0};
const req={index:10,seed:29013,protocolVersion:2,qualityVersion:1,generationMode:'offline',
  director:{version:1,mode:'auto'},remembered,history};
const ctx={...req,target:directorTarget(req)};
function check(program,c){
  const p=compilePuzzle(program,c);
  const room={...p.room,assets:proceduralDrawings(p.briefs,c)};
  return {...checkDraft(room,c.remembered,[],{protocolVersion:2,library:p.library,
    plan:{technique:'generated',requireMemory:true}}),brief:p.brief,aliases:p.aliases};
}
function oldJob(){
  const p=synthesizeRoutingPuzzle(ctx);
  p.title={zh:'谷地',en:'Valley'};
  p.layout='gallery';
  p.devices.forEach((d,i)=>{d.at=[[2,4],[3,2],[6,5],[5,5],[3,4]][i]});
  return p;
}
const visit=(r,s,...ns)=>walkDevices(r,s,ns.map(n=>r.objects[n-1]));
test('room 11 changes the job after the first prism ages out of the previous six-room window',async()=>{
  const level=await generateRoom(req);
  assert.equal(level.room.title,'叠影剧场');
  assert(level.quality.reversibleRoutes>0);
});
test('moving a trade or renaming and reordering controls cannot disguise a playable mirror script',()=>{
  const {room,solution}=check(oldJob(),ctx);
  for(const path of [[4,3,5,3,7,6],[4,7,3,5,3,6]])
    assert(walkToExit(room,visit(room,makeState(room,remembered),...path))?.won);
  [room.objects[2],room.objects[4]]=[room.objects[4],room.objects[2]];
  assert.throws(()=>reviewPuzzle(room,remembered,solution,ctx),/mirror.*return/i);
});
test('only recent automatic ordinary charge routing gets the mirror replay check',()=>{
  assert(ctx.target.avoidMirrorLoop);
  assert(!directorTarget({...req,history:[]}).avoidMirrorLoop);
  assert(!directorTarget({...req,director:undefined}).avoidMirrorLoop);
  for(const mode of ['routing','timed'])assert(!directorTarget({...req,director:{version:1,mode}}).avoidMirrorLoop);
  for(const pattern of ['abcdce','abcdbce','abcbd','abcdbe','abcbde']){
    const renamed=history.map((row,i)=>i===2?{...row,title:'Valley',pattern}:row);
    assert(directorTarget({...req,history:renamed}).avoidMirrorLoop);
  }
});

const skyline={a:'312',b:'231',rail:0,water:'032310',power:'023120'};
test('all starting charges require both strips and can reach either reward, never a third print',async()=>{
  const {skylinePuzzle,skylineSpec,outline}=await import('../app/game/puzzle-skyline.mjs');
  for(const value of [0,1,2,3]){
    const c={...ctx,remembered:{...remembered,value}};
    const seen=new Set();
    for(let attempt=0;attempt<6;attempt++){
      const spec=skylineSpec({...c,attempt});
      seen.add(spec.a+spec.b);
      const {room,aliases:f,solution}=check(skylinePuzzle(c,spec),c);
      const q=reviewPuzzle(room,c.remembered,solution,{target:c.target});
      assert(q.minInteractions>=5&&q.reversibleRoutes===2&&!q.resetRequired);
      const start=makeState(room,c.remembered);
      assert(!visit(room,start,8));
      const lit=visit(room,start,3);
      assert.deepEqual([lit.values[f.a],lit.values[f.b],lit.values.water],[value,spec.rail,0]);
      const wins=[];
      for(let i=0;i<4;i++)for(let j=0;j<4;j++){
        const steps=(x,y,n)=>Array(Math.abs(x-y)).fill(y<x?n:n+1);
        const s=visit(room,lit,...steps(value,i,4),...steps(spec.rail,j,6));
        const drawing=Array.from({length:6},(_,n)=>Math.max(spec.a[n-i]||0,spec.b[n-j]||0)).join('');
        assert.equal(outline(spec,s.values[f.a],s.values[f.b]),drawing);
        for(const n of [4,5,6,7]){
          const slide=visit(room,s,n);
          const x=n<6?i:j;
          assert.equal(!!slide,n%2?x<3:x>0);
          if(slide)assert.deepEqual(visit(room,slide,n%2?n-1:n+1).values,s.values);
        }
        const printed=visit(room,s,8);
        const key=['water','power'].find(k=>spec[k]===drawing);
        if(!key){assert(!printed);continue;}
        assert(i!==value&&j!==spec.rail&&Math.abs(i-value)+Math.abs(j-spec.rail)>=3);
        assert(i!==j&&Math.abs(i-j)<3);
        assert(walkToExit(room,printed)?.won);
        assert.deepEqual([printed.values.water,printed.values.power],key==='water'?[3,1]:[1,3]);
        const fact=captureFact(room,printed,room.memoryFacts.at(-1).id);
        const skipped=restoreFact(room,printed,fact);
        assert(!walkToExit(room,skipped)?.won&&!visit(room,skipped,3));
        for(const n of [3,4,5,6,7,8])assert(!visit(room,printed,n));
        wins.push(key);
      }
      assert.deepEqual(wins.sort(),['power','water']);
    }
    assert(seen.size>=4);
  }
});
test('designer specifies real masks and achievable goals with a cooldown',async()=>{
  const {expandSkyline,skylineOffer}=await import('../app/game/puzzle-skyline.mjs');
  assert.doesNotThrow(()=>expandSkyline({skyline},ctx));
  for(const invalid of [null,{...skyline,a:'000'},{...skyline,a:312},{...skyline,b:skyline.a},
    {...skyline,rail:'0'},{...skyline,water:'999999'},{...skyline,water:'332000'},
    {...skyline,water:skyline.power},{...skyline,free:true}])
    assert.throws(()=>expandSkyline({skyline:invalid},ctx),/skyline/i);
  assert.throws(()=>expandSkyline({skyline,more:true},ctx));
  assert(!skylineOffer({...ctx,history:[{...history[0],title:'Skyline theatre'}]}));
  assert(!skylineOffer({...ctx,director:{version:1,mode:'routing'}}));
  assert(!skylineOffer({...ctx,target:{...ctx.target,avoidMirrorLoop:false}}));
});

test('the designer can repair a copied route and impossible silhouette, with the same client-side checks',async()=>{
  const draft=oldJob(),old=check(draft,ctx);
  let n=0;
  const level=await generateRoom({...req,generationMode:'ai'},{provider:{modelName:'fixture',
    async planPuzzle({feedback}){
      if(n++===0)return draft;
      if(n===2){
        assert.match(feedback,/mirror.*return/i);
        return {skyline:{...skyline,water:'333333'}};
      }
      assert.match(feedback,/skyline/i);
      return {skyline};
    },async draw(){return deviceRecipe}
  }});
  assert.equal(n,3);assert.equal(level.source,'model');assert.equal(level.room.title,'叠影剧场');
  const previous={...start,index:req.index-1,puzzleHistory:history,current:{...start.current,values:{...start.current.values,power:remembered.value}}};
  const receive=candidate=>advanceRun(previous,{...req,generationMode:'ai'},{
    generateRemote:async()=>candidate,generateOffline:b=>generateRoom(b)
  });
  assert.equal((await receive(level)).level.source,'model');
  const replaced=await receive({...level,...old,design:draft});
  assert.equal(replaced.level.source,'offline');
  assert.equal(replaced.level.room.title,'叠影剧场');
  let prompt;
  const mock=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await mock.planPuzzle(ctx);
  assert.match(prompt,/"skyline"/);
  await mock.planPuzzle({...ctx,director:{version:1,mode:'routing'},target:{...ctx.target,avoidMirrorLoop:false}});
  assert.doesNotMatch(prompt,/"skyline"/);
});

test('a saved projection retains offsets and undo, restores canonical text and distrusts altered rules',async()=>{
  const {skylineRun}=await import('../app/web/offline-demo.mjs');
  const {loadSavedRun}=await import('../app/web/saves.mjs');
  const {skylineChart,outline}=await import('../app/game/puzzle-skyline.mjs');
  const run=skylineRun(),{room}=run;
  const chart=skylineChart(run),f=chart.fields;
  const lit=visit(room,run.current,3);
  run.current=visit(room,lit,4);run.undoHistory=[lit];
  assert.equal(outline(chart,run.current.values[f.a],run.current.values[f.b]),'233120');
  room.objects[3].label='Wrong rail';
  const restored=loadSavedRun({getItem:()=>JSON.stringify(run)},{freshRun:()=>assert.fail('lost skyline')}).run;
  assert.deepEqual(restored.current,run.current);assert.deepEqual(restored.undoHistory,[lit]);
  assert.notEqual(restored.room.objects[3].label,'Wrong rail');
  assert.equal(skylineChart(restored).water,chart.water);
  assert.equal(findSolution(restored.room,run.startFact,{initialState:restored.current}).status,'solved');
  room.objects[4].actions[0].when[0][2]=99;
  assert.equal(skylineChart(run),undefined);
});

test('a trade on each side of the first switch is still the mirror route',()=>{
  const p=synthesizeRoutingPuzzle({...ctx,attempt:3});
  const {room,solution}=check(p,ctx);
  const s=visit(room,makeState(room,remembered),4,7,3,5,7,3,6);
  assert(walkToExit(room,s)?.won);
  assert.throws(()=>reviewPuzzle(room,remembered,solution,ctx),/mirror.*return/i);
});

test('a far shore with the same visit order cannot displace a first mirror',async()=>{
  const {recentMirrorLoop}=await import('../app/game/puzzle-skyline.mjs');
  const bank={...history[2],title:'Mirror-lake far shore',profile:'exchange+ordering+resource+routing+spatial',pattern:'abcdbe'};
  assert(!recentMirrorLoop([bank]));
  assert(!recentMirrorLoop([history[2],...Array(12).fill(bank)]));
  assert(recentMirrorLoop([history[2],...Array(11).fill(bank)]));
});
