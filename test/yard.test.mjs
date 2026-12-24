// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {makeState,restoreFact,findSolution,replay} from '../app/game/engine.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {synthesizeResetPuzzle} from '../app/game/puzzle-reset.mjs';
import {proceduralDrawings} from '../app/game/puzzle-synthesis.mjs';
import {reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {resetOutcomes} from '../app/game/reset-outcomes.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

// Real visit history immediately before #20 of seed 29013.
const history=[
 ['8fc94acc9529b110','d1ac7301c31bd889','exchange+resource+routing+timed','abcd','Storm Post','sequence'],
 ['7864d00d4c8e009d','1d0cf646b80b4d22','exchange+resource+timed','abc','Storage plate control room','sequence'],
 ['212dc44b0da27fe3','8ef0ffcb0ea43f97','exchange+ordering+resource+routing','abcbde','Prism return room','routing'],
 ['627b985f7e6e6103','5823804db1a8d275','exchange+resource+routing','abcbbd','Twin lifts','sequence'],
 ['cec07460cbd0bb18','22d1fccf4c488863','exchange+reset+resource+timed','aRbc','Pressure reconstruction room','reset'],
 ['4db89e3fc8fa0127','e0a5440c8996ce10','ordering+resource+spatial+timed','abc','Prismatic far shore','crossing'],
 ['b3a8cf6bb37efa1b','75cefb67637a93bb','exchange+resource+routing','abcde','Starlight loom','routing'],
 ['3896a31050bf44ac','895869795a5dc551','exchange+reset+resource+routing','aRbcbd','Afterglow reconstruction room','reset'],
 ['c3acafaff505f467','46ff2507ba41e207','exchange+resource+timed','abcd','Pressure regulator control room','sequence'],
 ['5a587fb8e1b7c41c','8ef0ffcb0ea43f97','exchange+ordering+resource+routing','abcbde','Prism return room','routing'],
 ['b1b990630534613b','ea86a70556237281','resource+routing','abcbd','Twin lifts','sequence'],
 ['1c3156df67ab6317','71ab2985f334599d','ordering+resource+spatial+timed','abcd','Mirror-lake far shore','crossing'],
 ['3d33d6bfe122830b','9d233dd0df0cb2b4','reset+resource+routing+timed','aRbcdb','Comet snapshots','reset'],
 ['3e87aafb07916197','56dec3aca12200a4','exchange+resource+routing','abcdce','Starlight loom','routing'],
 ['70f13e1ab94f0eda','71ab2985f334599d','ordering+resource+spatial+timed','abcd','Tidal far shore','crossing'],
 ['c4631c152b33048d','426dab6a6a872f42','exchange+ordering+reset+resource+routing','aRbcbde','Afterglow reconstruction room','reset'],
 ['d78b7641b4b82d81','b25602f2421a4676','exchange+ordering+resource+routing+timed','abac','Echo lighthouse','sequence'],
 ['268ab4a3983312b7','71ab2985f334599d','ordering+resource+spatial+timed','abcd','Tidal far shore','crossing']
].map(([mechanics,strategy,profile,pattern,title,family])=>({v:1,mechanics,strategy,profile,pattern,title,family,interactions:4,decisions:7,tier:4,productionChain:false}));
const start=seedlingRun(29013);
const remembered={...captureFact(start.room,start.current,'resource_power'),value:0};
const req={index:19,seed:29013,protocolVersion:2,qualityVersion:1,generationMode:'offline',
  director:{version:1,mode:'auto'},remembered,history};
const ctx={...req,target:directorTarget(req)};
function check(program,c){
  const plan=compilePuzzle(program,c);
  const room={...plan.room,assets:proceduralDrawings(plan.briefs,c)};
  return {...checkDraft(room,c.remembered,[],{protocolVersion:2,library:plan.library,
    plan:{technique:'generated',requireMemory:true}}),brief:plan.brief,aliases:plan.aliases};
}
function oldJob(c){
  const p=synthesizeResetPuzzle({...c,target:{...c.target,tags:['resource','routing','exchange']}});
  p.title={zh:'另一列车',en:'Another train'};
  p.layout='gallery';
  p.devices.forEach((d,i)=>{d.at=(c.seed===37819?[[2,3],[6,2],[3,5],[7,4],[7,2]]:[[3,1],[6,2],[2,3],[7,2],[7,5]])[i]});
  return p;
}
const visit=(r,s,...ns)=>walkDevices(r,s,ns.map(n=>r.objects[n-1]));
const keep=(r,s,key)=>restoreFact(r,s,captureFact(r,s,'resource_'+key));
test('the selector recipe works even where a different shortest solution was recorded',()=>{
  const c={...ctx,seed:37819,index:22};
  const {room,solution}=check(oldJob(c),c);
  const split=visit(room,makeState(room,remembered),3);
  const reloaded=keep(room,split,'power');
  for(const route of [[7,4,5,7,6],[7,4,7,5,6]])assert(walkToExit(room,visit(room,reloaded,...route))?.won);
  assert.throws(()=>reviewPuzzle(room,remembered,solution,c),/selector.*tuner/i);
});
test('room 20 on the charge route offers real choices instead of a second selector recipe',async()=>{
  const level=await generateRoom(req);
  assert.equal(level.room.title,'车厢编组');
  assert(level.quality.reversibleRoutes>0);
  assert(resetOutcomes(level.room,visit(level.room,makeState(level.room,remembered),3)));
});
test('the replay guard does not commandeer first visits or manual jobs',()=>{
  for(const pattern of ['aRbcbd','aRbcbde','aRbcdbe']){
    const target=directorTarget({...req,history:[{...history.at(-3),title:'Renamed',pattern}]});
    assert.equal(target.avoidSwitchLoop,true);
  }
  assert(!directorTarget({...req,history:[]}).avoidSwitchLoop);
  assert(!directorTarget({...req,director:undefined}).avoidSwitchLoop);
  assert(!directorTarget({...req,director:{version:1,mode:'routing'}}).avoidSwitchLoop);
  assert(!directorTarget({...req,history:[{...history.at(-3),pattern:'aRbcdb'}]}).avoidSwitchLoop);
});

test('every offered order has two distinct exits, reversible swaps and no dispatch shortcut',async()=>{
  const {yardPuzzle,manifests,readCars,swapCars}=await import('../app/game/puzzle-yard.mjs');
  assert.equal(manifests.length,12);
  for(const value of [0,1,2,3])for(const spec of manifests){
    const c={...ctx,remembered:{...remembered,value}};
    const {room,solution,aliases:f}=check(yardPuzzle(c,spec),c);
    const q=reviewPuzzle(room,c.remembered,solution,{target:c.target});
    assert(q.reversibleRoutes>0&&q.resetRequired&&q.minInteractions>=5);
    const split=visit(room,makeState(room,c.remembered),3);
    assert(resetOutcomes(room,split));
    for(const [key,reward] of [['water',[3,1]],['power',[1,3]]]){
      const reset=keep(room,split,key),loaded=visit(room,reset,3);
      assert.equal(readCars(loaded.values,f),spec.start);
      assert(!visit(room,loaded,7));
      const frontier=[loaded],seen=new Set();
      for(const s of frontier){
        const line=readCars(s.values,f);
        if(seen.has(line))continue;
        seen.add(line);
        const sent=visit(room,s,7);
        if(line===spec[key]){
          assert(walkToExit(room,sent)?.won);
          assert.deepEqual([sent.values.water,sent.values.power],reward);
          const receipt=captureFact(room,sent,room.memoryFacts.at(-1).id);
          assert(!walkToExit(room,restoreFact(room,sent,receipt))?.won);
          for(const n of [3,4,5,6])assert(!visit(room,sent,n));
        }else assert(!sent);
        for(let i=0;i<3;i++){
          const next=visit(room,s,4+i);
          if(line[i]===line[i+1]){assert(!next);continue}
          assert.equal(readCars(next.values,f),swapCars(line,i));
          assert.deepEqual(visit(room,next,4+i).values,s.values);
          frontier.push(next);
        }
      }
      assert.equal(seen.size,6);
      const plan=findSolution(room,captureFact(room,split,'resource_'+key));
      assert.equal(plan.status,'solved');
      assert(replay(room,plan.actions,captureFact(room,split,'resource_'+key)).state.won);
    }
  }
});
test('designer repairs a renamed switch job and both client and server enforce the same guard',async()=>{
  const {expandYard,manifests,yardOffer}=await import('../app/game/puzzle-yard.mjs');
  const draft=oldJob(ctx),old=check(draft,ctx);
  const yard=manifests[4];
  for(const item of [{yard:null},{yard:{...yard,power:yard.water}},{yard,extra:1},{yard:{...yard,start:'XXXX'}}])
    assert.throws(()=>expandYard(item,ctx));
  assert(!yardOffer({...ctx,history:[{...history[0],title:'Switchyard'}]}));
  let n=0;
  const level=await generateRoom({...req,generationMode:'ai'},{provider:{modelName:'fixture',
    async planPuzzle({feedback}){
      if(n++===0)return draft;
      assert.match(feedback,/selector.*tuner/i);
      return {yard};
    },async draw(){return deviceRecipe}
  }});
  assert.equal(n,2);assert.equal(level.source,'model');assert.equal(level.room.title,'车厢编组');
  const previous={...start,index:req.index-1,puzzleHistory:history,current:{...start.current,values:{...start.current.values,power:remembered.value}}};
  const receive=candidate=>advanceRun(previous,{...req,generationMode:'ai'},{
    generateRemote:async()=>candidate,generateOffline:b=>generateRoom(b)
  });
  assert.equal((await receive(level)).level.source,'model');
  const replaced=await receive({...level,...old,design:draft});
  assert.equal(replaced.level.source,'offline');
  assert.equal(replaced.level.room.title,'车厢编组');
  let prompt;
  const mock=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await mock.planPuzzle(ctx);
  assert.match(prompt,/"yard"/);
});

test('a delayed first success still tries a fresh non-reset layout after shunting',async()=>{
  const recent=[
    {...history[3],mechanics:'5f6edd9a5496bfee',strategy:'4ee93e5b4bde8d57',profile:'resource+routing',pattern:'abcbd'},
    {...history.at(-3),mechanics:'c30bf8c983793da9',strategy:'a0cd028392492ec7',profile:'reset+resource+routing',title:'Switchyard',pattern:'aRabcd'}
  ];
  const job=await generateRoom({...req,history:recent,index:13,seed:29011,remembered:{...remembered,value:1}});
  assert(!job.quality.resetRequired,job.room.title);
  assert(job.quality.raceWindows>0);
});

test('saved trains restore the real order, repair stale text and ignore lookalike rooms',async()=>{
  const {yardRun}=await import('../app/web/offline-demo.mjs');
  const {loadSavedRun}=await import('../app/web/saves.mjs');
  const {yardChart,readCars}=await import('../app/game/puzzle-yard.mjs');
  const run=yardRun(),{room}=run;
  const chart=yardChart(run);
  const split=visit(room,run.current,3);
  const loaded=visit(room,keep(room,split,'power'),3);
  run.current=visit(room,loaded,4);run.undoHistory=[loaded];
  assert.equal(readCars(run.current.values,chart.fields),'PWPW');
  room.objects[3].label='Wrong swap';
  const restored=loadSavedRun({getItem:()=>JSON.stringify(run)},{freshRun:()=>assert.fail('lost train')}).run;
  assert.deepEqual(restored.current,run.current);assert.deepEqual(restored.undoHistory,[loaded]);
  assert.notEqual(restored.room.objects[3].label,'Wrong swap');
  assert(walkToExit(room,visit(room,restored.current,5,7)).won);
  room.objects[4].actions[0].when[0][2]=99;
  assert.equal(yardChart(run),undefined);
});

test('a recent selector loop should not replace a timed reset with another reset immediately',async()=>{
  const recent=[
    ['aRbcbde','Echo reconstruction room','exchange+ordering+reset+resource+routing','7fd2b7acdc9181ec','dcb639a16c194c21','reset'],
    ['abcdbe','Prism return room','exchange+ordering+resource+routing','39ab2a12ac9304b2','f8e1362cad52c6c4','routing'],
    ['abcd','Cooling chamber control room','exchange+ordering+resource+timed','ad5381fe2aee460e','ea54770f00f35c7b','sequence'],
    ['abcad','Starlight loom','exchange+resource+routing','70412ec08af08588','ae25c6f189372651','routing'],
    ['abcdbe','Mirror-lake far shore','ordering+resource+routing+spatial','a7538d9c3a8c75d4','8e6cbd6ab83f7626','crossing'],
    ['abcbbde','Twin lifts','exchange+resource+routing+timed','dbd50e2ae66a4d8e','16c5562956798bf9','sequence'],
    ['aRbcd','Echo reconstruction room','ordering+reset+resource+timed','47d2659658d3ce1a','5ae9076f4aaed87b','reset']
  ].map(([pattern,title,profile,mechanics,strategy,family])=>({...history[0],pattern,title,profile,mechanics,strategy,family}));
  const room=await generateRoom({...req,index:29,seed:29011,history:recent,remembered:{...remembered,value:1}});
  assert(!room.quality.resetRequired,room.room.title);
  assert(room.quality.reversibleRoutes>0);
});

test('losing an active load never suggests retaining its depleted reserves',async()=>{
  const {yardRun}=await import('../app/web/offline-demo.mjs');
  const {yardChart}=await import('../app/game/puzzle-yard.mjs');
  const {resetWarning}=await import('../app/web/presentation.mjs');
  const run=yardRun(),{room}=run,chart=yardChart(run);
  const split=visit(room,run.current,3),loaded=visit(room,keep(room,split,'power'),3);
  const sent=visit(room,loaded,4,5,7);
  const warn=(s,id,lang)=>resetWarning(room,captureFact(room,s,id),run.verification,lang,undefined,s,null,null,null,chart);
  assert.match(warn(run.current,'resource_water','zh-CN'),/取消.*3 号.*领单/);
  for(const [chosen,other] of [['water','power'],['power','water']]){
    const waiting=keep(room,split,chosen);
    assert.match(warn(waiting,'resource_'+other,'en'),/Cancel.*load.*#3/);
    assert.match(warn(waiting,'resource_'+other,'zh-CN'),/取消.*3 号.*装车/);
  }
  assert.equal(warn(split,'resource_power','en'),null);
  assert.match(warn(loaded,'resource_water','zh-CN'),/取消.*车厢/);
  assert.match(warn(sent,room.memoryFacts.at(-1).id,'en'),/Cancel.*exit/);
});

test('adding a faster local return at the tuner cannot hide the original selector recipe',()=>{
  const p=oldJob(ctx);
  p.layout='open';
  p.devices.forEach((d,i)=>{d.at=[[3,1],[6,3],[6,5],[7,4],[1,3]][i]});
  p.devices[1].actions.push(structuredClone(p.devices[4].actions[1]));
  const {room,solution}=check(p,ctx);
  const split=visit(room,makeState(room,remembered),3);
  const s=keep(room,split,'power');
  for(const order of [[7,4,4,5,6],[7,4,7,5,6]])assert(walkToExit(room,visit(room,s,...order))?.won);
  assert.equal(solution.filter(a=>a.type==='interact'&&a.id===room.objects[6].id).length,1);
  assert.throws(()=>reviewPuzzle(room,remembered,solution,ctx),/selector.*tuner/i);
});
