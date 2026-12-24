// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {advanceRun,choiceHistory} from '../app/web/progression.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {checkDraft,generateRoom} from '../app/game/harness.mjs';
import {makeState,replay} from '../app/game/engine.mjs';
import {bankOutcomes} from '../app/game/journey-proof.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {listMemoryFacts,captureFact} from '../app/game/facts.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {synthesizePuzzle,proceduralDrawings} from '../app/game/puzzle-synthesis.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {checkDeliverySnapshots,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

const request=r=>({index:r.index+1,seed:r.seed,qualityVersion:1,protocolVersion:2,
  remembered:listMemoryFacts(r.room,r.current).at(-1),director:{version:1,mode:'auto'},generationMode:'offline'});
const visit=(room,state,...ns)=>walkDevices(room,state,ns.map(n=>room.objects[n-1]));
const reload=r=>loadSavedRun({getItem:()=>JSON.stringify(r)},{greenhouse:seedlingRun().room,
  freshRun:()=>assert.fail('lost save')}).run;

async function opening(seed,n){
  let r=seedlingRun(seed);
  while(r.index<n-1){
    const {level,nextRun}=await advanceRun(r,request(r),{generateOffline:b=>generateRoom(b)});
    nextRun.current=replay(nextRun.room,level.solution,nextRun.startFact).state;
    assert(nextRun.current.won);
    r=nextRun;
  }
  const req=request(r),body={...req,history:choiceHistory(r,req.remembered,'auto')};
  const target=directorTarget(body);
  assert.equal(target.journey,'spatial');
  return {r,req,ctx:{...body,target}};
}
const first=await opening(29015,4);
function checked(program,ctx){
  const plan=compilePuzzle(program,ctx);
  const room={...plan.room,assets:proceduralDrawings(plan.briefs,ctx)};
  return {...checkDraft(room,ctx.remembered,[],{protocolVersion:2,library:plan.library,
    plan:{technique:'generated',requireMemory:true}}),brief:plan.brief};
}
// Build the pre-change program without reading a player save or trusting its proof.
const oldProgram=ctx=>synthesizePuzzle({...ctx,director:undefined,attempt:0});
const hits=(room,actions,num)=>actions.filter(a=>a.type==='interact'&&a.id===room.objects[num-1].id).length;

test('equally long orders are a choice only if the guaranteed final reserves differ',()=>{
  const {ctx}=first;
  const good=synthesizePuzzle(ctx);
  assert(!good.fields.route);
  const {room,solution}=checked(good,ctx);
  const q=reviewPuzzle(room,ctx.remembered,solution,{target:ctx.target});
  assert.equal(q.decisions,1);
  assert.equal(new Set(q.choiceWitness.options.map(o=>o.remainingInteractions)).size,1);
  const same=structuredClone(good);
  // Make route #4 then #5 give exactly the other route's final 1/2 before toll.
  same.devices[2].actions[1].add={water:-2,power:2};
  const flat=checked(same,ctx);
  assert.throws(()=>reviewPuzzle(flat.room,ctx.remembered,flat.solution,{target:ctx.target}),/后果/);
});

test('a real first and repeat crossing replace the three compulsory exchanges with two different payouts',async()=>{
  for(const {r,req,ctx} of [first,await opening(29011,8)]){
    const old=checked(oldProgram(ctx),ctx);
    assert.equal(hits(old.room,old.solution,5),3);
    const {level,nextRun:next}=await advanceRun(r,req,{generateOffline:b=>generateRoom(b)});
    assert.equal(level.impact.type,'required');
    const {room,current}=next;
    assert.equal(room.objects[2].id,req.remembered.definition.objectId);
    assert.equal(level.quality.journey,'spatial');
    assert.equal(hits(room,level.solution,5),1);
    assert.notEqual(room.title,old.room.title);
    for(const name of Object.values(level.design.devices.at(-1).label))assert.doesNotMatch(name,/\d$/);
    assert.deepEqual(missingEnglish(room),[]);
    const signal=Boolean(level.design.fields.route);
    assert.equal(signal,ctx.index===8);
    const armed=visit(room,current,3,...(signal?[6]:[]));
    const ends=[];
    for(const [a,b,w,p] of [[5,4,0,1],[4,5,1,0]]){
      assert.equal(visit(room,current,a),null);
      const start=visit(room,armed,a);
      assert.equal(visit(room,start,a),null);
      assert.deepEqual(reload({...next,current:start}).current,start);
      const joined=visit(room,start,b);
      assert(!visit(room,joined,5));
      const end=walkToExit(room,visit(room,joined,...(signal?[6,7]:[6])));
      assert(end.won);
      assert.deepEqual([end.values.water,end.values.power],[w,p]);
      ends.push(captureFact(room,end,w?'resource_water':'resource_power'));
    }
    assert(ends.every(f=>f.value===1));
    assert.notEqual(ends[0].definition.field,ends[1].definition.field);
  }
});

test('actual compulsory swaps are rejected on the server and client and can be repaired by a simulated designer',async()=>{
  const {r,req,ctx}=first;
  const bad=oldProgram(ctx),old=checked(bad,ctx);
  assert.throws(()=>reviewPuzzle(old.room,req.remembered,old.solution,{target:ctx.target}),/5.*exchange/i);
  assert.doesNotThrow(()=>reviewPuzzle(old.room,req.remembered,old.solution,{target:{tags:['resource','spatial']}}));
  let n=0;
  const good=synthesizePuzzle(ctx);
  const ai=await generateRoom({...ctx,generationMode:'ai'},{provider:{modelName:'fixture',
    async planPuzzle({feedback}){if(!n++)return bad;assert.match(feedback,/5.*exchange/i);return good},
    async draw(){return deviceRecipe}}});
  assert.equal(n,2);
  assert.equal(ai.source,'model');
  assert.equal(hits(ai.room,ai.solution,5),1);
  let fallback=false;
  const result=await advanceRun(r,{...req,generationMode:'ai'},{
    generateRemote:async()=>({...ai,...old,design:bad}),
    generateOffline:b=>{fallback=true;return generateRoom(b)}
  });
  assert(fallback);
  assert.equal(result.level.source,'offline');
  let prompt;
  const model=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await model.planPuzzle(ctx);
  assert.match(prompt,/three.*exchanges at the same/i);
});

test('a timer write that does exactly what a normal turn would do cannot disguise compulsory exchanges',()=>{
  const {ctx}=first;
  const timed=value=>{
    const program=oldProgram(ctx);
    program.fields.delay={start:0,max:2,label:{zh:'供水倒计时',en:'Supply countdown'}};
    program.timers=['delay'];
    for(const action of program.devices[2].actions)action.set.delay=value;
    const {room,solution}=checked(program,ctx);
    assert.equal(hits(room,solution,5),3);
    return ()=>reviewPuzzle(room,ctx.remembered,solution,{target:ctx.target});
  };
  assert.throws(timed(0),/5.*exchange/i);
  assert.doesNotThrow(timed(2));
});

test('a working alternative can avoid the exchanger even when the supplied solution uses it three times',()=>{
  const {ctx}=first;
  const program=oldProgram(ctx);
  const {solution}=checked(program,ctx);
  const alternate=structuredClone(program.devices[2]);
  alternate.key='other';
  alternate.label={zh:'备用换能站',en:'Spare converter'};
  delete alternate.at;
  program.devices.push(alternate);
  const {room}=checked(program,ctx);
  assert(replay(room,solution,ctx.remembered).state.won);
  assert.doesNotThrow(()=>reviewPuzzle(room,ctx.remembered,solution,{target:ctx.target}));
});

test('preview follows actual operations, suppresses ambiguity and cannot retain a stale predicted balance',async()=>{
  const {bankForecast}=await import('../app/game/puzzle-quality.mjs');
  const {planWalk}=await import('../app/game/navigation.mjs');
  const {ctx}=first,program=synthesizePuzzle(ctx);
  function preview(draft,station){
    const {room}=checked(draft,ctx),start=makeState(room,ctx.remembered);
    const step=(state,id)=>planWalk(room,state,room.objects[id-1].at,true).arrival;
    assert.equal(bankForecast(room,ctx.remembered,step(start,3),room.objects[2].id),undefined);
    const opened=visit(room,start,3);
    const near=step(opened,station),before=structuredClone(near);
    const result=bankForecast(room,ctx.remembered,near,room.objects[station-1].id);
    assert.deepEqual(near,before);
    return result;
  }
  assert.deepEqual(preview(program,4),{water:1,power:0});
  assert.deepEqual(preview(program,5),{water:0,power:1});
  assert.equal(preview(oldProgram(ctx),5),undefined);
  const changed=structuredClone(program);
  changed.devices.at(-1).actions[0].add.power=0;
  assert.deepEqual(preview(changed,5),{water:0,power:2});
  // An optional second trade after both jobs opens a different reserve pair.
  changed.devices[2].actions.push({when:[['built','=',1],['power','=',2],['water','=',1]],
    add:{power:-1,water:1},set:{},text:{zh:'追加调拨',en:'Extra transfer'}});
  assert.equal(preview(changed,5),undefined);
});

test('unlocking a bottleneck exit splits the floor and can change which transfers remain reachable',async()=>{
  const {bankForecast}=await import('../app/game/puzzle-quality.mjs');
  const {planWalk}=await import('../app/game/navigation.mjs');
  const {ctx}=first,program=synthesizePuzzle(ctx);
  program.layout='canal';
  program.devices[1].at=[7,3];
  program.devices[2].at=[2,3];
  program.devices[3].at=[6,2];
  for(const [i,at] of [[0,[6,3]],[1,[7,4]]]){
    const key='light'+i,label={zh:'灯 '+i,en:'Light '+i};
    program.fields[key]={start:0,max:1,label};
    program.devices.push({key,kind:'switch',at,label,hint:{zh:'点灯',en:'Light up'},stateField:key,
      actions:[{when:[['complete','=',1],[key,'=',0]],set:{[key]:1},add:{},text:{zh:'已点亮',en:'Lit'}}]});
  }
  program.devices[2].actions.push({when:[['complete','=',1],['power','=',1],['water','=',0]],
    add:{power:-1,water:1},set:{},text:{zh:'追加调拨',en:'Extra transfer'}});
  const {room}=checked(program,ctx);
  const opened=visit(room,makeState(room,ctx.remembered),3);
  const near=planWalk(room,opened,room.objects[4].at,true).arrival;
  const calibrated=visit(room,near,5,4);
  assert.deepEqual([calibrated.x,calibrated.y],[7,2]);
  const signed=visit(room,calibrated,6);
  assert.equal(visit(room,signed,5),null);
  assert.equal(walkToExit(room,signed).values.power,1);
  const west=planWalk(room,calibrated,[5,2]).arrival;
  const alternate=walkToExit(room,visit(room,west,6,5));
  assert(alternate.won);
  assert.equal(alternate.values.water,1);
  assert.equal(bankForecast(room,ctx.remembered,near,room.objects[4].id),undefined);
});

test('both carried truth values are required and the payment cannot be skipped',()=>{
  for(const value of [0,1])for(const routing of [false,true]){
    const ctx={...first.ctx,remembered:{...first.ctx.remembered,value},attempt:Number(routing)};
    const program=synthesizePuzzle(ctx);
    assert.equal(Boolean(program.fields.route),routing);
    const {room,solution,impact}=checked(program,ctx);
    assert.equal(impact.type,'required');
    assert.equal(visit(room,makeState(room),3),null);
    assert(reviewPuzzle(room,ctx.remembered,solution,{target:ctx.target}).journey);
    const start=makeState(room,ctx.remembered);
    const {graph}=checkDeliverySnapshots(room,ctx.remembered,start,[],true);
    assert(graph.exhaustive);
    const wins=graph.nodes.filter(n=>n.state.won);
    const scores=bankOutcomes(graph);
    assert(bankOutcomes({...graph,exhaustive:false}).every(x=>x===0));
    for(const i of graph.nodes.keys()){
      const reachable=new Set([i]),reserves=new Set();
      for(const n of reachable){
        const {state,edges}=graph.nodes[n];
        if(state.won)reserves.add(1+state.values.water*4+state.values.power);
        for(const {action,to} of edges)if(action.type!=='restore')reachable.add(to);
      }
      assert.equal(scores[i],reserves.size>1?-1:[...reserves][0]??0);
    }
    assert.deepEqual(new Set(wins.map(n=>n.state.values.water+'/'+n.state.values.power)),new Set(['1/0','0/1']));
    const opened=visit(room,start,3,...(routing?[6]:[]));
    for(const firstBank of [4,5]){
      const half=visit(room,opened,firstBank,...(routing?[6]:[]));
      assert.equal(visit(room,half,routing?7:6),null);
    }
  }
});
