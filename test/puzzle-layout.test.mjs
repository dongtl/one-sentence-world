// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {synthesizePuzzle} from '../app/game/puzzle-synthesis.mjs';
import {expandProgramPatch} from '../app/game/puzzle-repair.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {replay} from '../app/game/engine.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
import {choiceProgram,puzzleFact} from './helpers/puzzle-fixtures.mjs';
import * as report from '../scripts/verify-puzzles.mjs';

const fact=puzzleFact(),ctx={index:2,seed:20261204,remembered:fact};
const working=room=>room.objects.filter(o=>o.actions.length);
function six(layout){
  const input=choiceProgram();
  input.layout=layout;
  if(layout==='ford')input.terrainWhen=[['primed','=',1]];
  input.devices.splice(4,0,{...structuredClone(input.devices[0]),key:'extra'});
  return input;
}
const neighbors=([x,y])=>[[x-1,y],[x,y+1],[x+1,y],[x,y-1]];
// Flood the compiled tiles independently, treating the exit as terminal.
function approach(room,open){
  const occupied=new Set([...room.objects.map(o=>String(o.at)),String(room.exit.at)]);
  const seen=new Set([String(room.start)]),queue=[room.start];
  for(const at of queue)for(const point of neighbors(at)){
    const [x,y]=point,tile=room.grid[y]?.[x],id=String(point);
    if((tile==='.'||(open&&tile==='~'))&&!seen.has(id)&&!occupied.has(id)){
      seen.add(id);queue.push(point);
    }
  }
  return at=>neighbors(at).some(p=>seen.has(String(p)));
}

test('six occupied sites leave a dry approach to every tool on its own bank and no dry bypass',()=>{
  for(const layout of ['gallery','ford']){
    const program=six(layout),grids=new Set(),sites=new Set();
    for(let n=0;n<80;n++){
      const request={...ctx,index:n===79?1000000:n+1,seed:n===79?0xffffffff:n*331,remembered:{...fact,value:n%2}};
      const {room}=compilePuzzle(program,request);
      const dry=approach(room,false),wet=approach(room,true);
      assert.equal(dry(room.exit.at),layout==='gallery');
      assert(wet(room.exit.at));
      for(const o of room.objects){
        assert(wet(o.at),String(o.at)+' inaccessible');
        assert.equal(dry(o.at),layout==='gallery'||o.at[0]<4);
      }
      assert.equal(room.grid[4][1],'.');assert(!room.objects.some(o=>String(o.at)==='1,4'));
      assert.equal(working(room).length,6);
      if(layout==='ford')assert.equal(working(room).filter(o=>o.at[0]<4).length,3);
      grids.add(room.grid.join('/'));sites.add(working(room).map(o=>o.at.join(',')).sort().join('/'));
    }
    assert(grids.size>=12,layout+' terrain count '+grids.size);
    assert(sites.size>=40,layout+' site count '+sites.size);
  }
});

test('carried facts change the layout reproducibly while legacy slots and explicit positions stay fixed',()=>{
  const design=six('gallery'),a=compilePuzzle(design,ctx).room;
  assert.deepEqual(compilePuzzle(design,{...ctx,attempt:4}).room,a);
  const b=compilePuzzle(design,{...ctx,remembered:{...fact,value:0}}).room;
  assert.notDeepEqual([a.grid,working(a).map(o=>o.at)],[b.grid,working(b).map(o=>o.at)]);
  const prior=six('ring'),slots=[[3,1],[5,1],[7,3],[3,5],[5,5],[7,5]];
  assert.deepEqual(working(compilePuzzle(prior,ctx).room).map(o=>o.at),slots);
  prior.devices[0].at=[2,3];
  assert.deepEqual(working(compilePuzzle(prior,ctx).room)[0].at,[2,3]);
  const crossing=six('ford');delete crossing.terrainWhen;
  assert.throws(()=>compilePuzzle(crossing,ctx),/terrainWhen/);
  assert.throws(()=>compilePuzzle(six('constructor'),ctx),/布局/);
  assert.throws(()=>compilePuzzle(six(['open']),ctx),/布局/);
});

test('synthesis changes the actual walkable grid and working sites while retaining near and far roles',()=>{
  for(const kind of ['exchange','routing','reset','spatial']){
    const grids=new Set(),sites=new Set();
    for(let index=1;index<=20;index++){
      const options={...ctx,index,target:{tags:['resource',kind],minInteractions:4}};
      const program=synthesizePuzzle(options);
      const {room}=compilePuzzle(program,options);
      grids.add(room.grid.join('/'));sites.add(working(room).map(o=>o.at.join(',')).sort().join('/'));
      if(kind==='spatial')program.devices.forEach((d,i)=>{
        assert.equal(working(room)[i].at[0]<4,['sluice','selector','balancer'].includes(d.key));
      });
    }
    assert(grids.size>=10,kind+' grids '+grids.size);
    assert(sites.size>=12,kind+' working sites '+sites.size);
  }
});

test('early dry candidates place the carried-fact operation near entry and the final device across the divider',()=>{
  for(const kind of ['exchange','reset','routing'])for(let attempt=0;attempt<8;attempt++){
    const program=synthesizePuzzle({...ctx,attempt,target:{tags:['resource',kind],minInteractions:4}});
    const first=program.devices.find(d=>d.actions.some(a=>a.when.some(([field])=>field==='memory')));
    const finish=program.devices.find(d=>d.key===program.outgoing.device);
    assert(first.at[0]<4,kind+' memory on the far side, attempt '+attempt);
    assert(finish.at[0]>4,kind+' requires crossing back after finishing, attempt '+attempt);
  }
});

test('simulated designer and repair prompts agree with compiled grids, including partial explicit placement',async()=>{
  for(const layout of ['gallery','ford']){
    const guides=[];
    const provider=modelFromEnvironment({OSW_MODEL_URL:'https://model.example/v1/chat/completions',OSW_MODEL_NAME:'fixture'},async(_,init)=>{
      const body=JSON.parse(init.body),guide=JSON.parse(body.messages[1].content).programGuide.floorPlan;
      guides.push(guide);
      return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(six(layout))}}]}));
    });
    const request={...ctx,target:{tags:[layout==='ford'?'spatial':'exchange']}};
    const draft=await provider.planPuzzle(request);
    await provider.planPuzzle({...request,previous:draft,attempt:1});
    const [plan,repair]=guides;
    assert.equal(plan?.layout,layout);assert.deepEqual(plan,repair);
    const {room}=compilePuzzle(draft,request);
    assert.deepEqual(plan.grid,room.grid);assert.deepEqual(plan.deviceSlots,working(room).map(o=>o.at));
    const edited=expandProgramPatch({patch:{devices:[{key:'collector',at:plan.deviceSlots[1]}]}},draft);
    assert.deepEqual(working(compilePuzzle(edited,request).room)[0].at,plan.deviceSlots[1]);
    edited.devices[1].at=edited.devices[0].at;
    assert.throws(()=>compilePuzzle(edited,request),/重叠|占用/);
  }
});

test('a ford cannot finish all work on the near shore, and automatic placement can reserve a far slot',async()=>{
  const request={protocolVersion:2,qualityVersion:1,seed:781045,index:1,remembered:fact,director:{version:1,mode:'spatial'}};
  const feedback=[];
  const provider={async planPuzzle(options){
    const p=synthesizePuzzle(options);
    feedback.push(options.feedback);
    if(feedback.length===1){
      const move=(key,at)=>{p.devices.find(d=>d.key===key).at=at};
      move('sluice',[1,3]);move('far_station',[3,5]);move('balancer',[6,2]);move('seal',[2,3]);
    }
    return p;
  },async draw(){return deviceRecipe}};
  const level=await generateRoom(request,{provider});
  assert.equal(level.source,'model');
  assert.equal(feedback.length,2,'The all-near winning route must be returned for repair');
  assert.match(feedback[1],/far bank|彼岸/i);
  const p=six('ford');p.devices=p.devices.filter(d=>d.key!=='extra');
  const compiled=compilePuzzle(p,ctx);
  assert(working(compiled.room).find(d=>d.label==='出口锁').at[0]>4);
  const delivery=level.room.objects.find(d=>d.id===level.factProof.next.objectId);
  assert(delivery.at[0]>4&&level.solution.some(a=>a.type==='interact'&&a.id===delivery.id));
});

test('a near-side duplicate writer cannot bypass the far-bank objective',()=>{
  const program=six('ford');
  program.devices[0].actions[0].set.ready=1;
  assert.throws(()=>compilePuzzle(program,ctx),/far bank|彼岸/i);
  delete program.devices[0].actions[0].set.ready;
  program.exit=[['built','=',1]];
  assert.throws(()=>compilePuzzle(program,ctx),/far bank|彼岸/i);
  program.layout='canal';
  assert.doesNotThrow(()=>compilePuzzle(program,ctx));
});

test('repairing a dry draft for a spatial contract supplies the real ford grid',async()=>{
  let guide;
  const provider=modelFromEnvironment({OSW_MODEL_URL:'https://model.example/v1/chat/completions',OSW_MODEL_NAME:'fixture'},async(_,init)=>{
    guide=JSON.parse(JSON.parse(init.body).messages[1].content).programGuide.floorPlan;
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({patch:{layout:'ford',terrainWhen:[['primed','=',1]]}})}}]}));
  });
  const previous=six('gallery');
  const patch=await provider.planPuzzle({...ctx,previous,target:{tags:['spatial','resource']},attempt:1});
  const {room}=compilePuzzle(expandProgramPatch(patch,previous),ctx);
  assert.equal(guide.layout,'ford');assert.deepEqual(guide.grid,room.grid);
  assert.deepEqual(guide.deviceSlots,working(room).map(o=>o.at));
});

test('an offline model double delivers a reviewed and playable ford with the exact proposed coordinates',async()=>{
  const request={protocolVersion:2,qualityVersion:1,seed:781045,index:1,remembered:fact,director:{version:1,mode:'spatial'}};
  const calls=[];
  const provider=modelFromEnvironment({OSW_MODEL_URL:'https://model.example/v1/chat/completions',OSW_MODEL_NAME:'fixture'},async(_,init)=>{
    const {task,programGuide,target}=JSON.parse(JSON.parse(init.body).messages[1].content);
    calls.push(task);
    const result=task==='plan-puzzle'?synthesizePuzzle({...request,target}):deviceRecipe;
    if(task==='plan-puzzle'){
      assert.equal(programGuide.floorPlan.layout,result.layout);
      assert.deepEqual(programGuide.floorPlan.grid,compilePuzzle(result,request).room.grid);
    }
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(result)}}]}));
  });
  const result=await generateRoom(request,{provider});
  assert.equal(result.source,'model',JSON.stringify(result.attempts));
  assert.deepEqual(calls,['plan-puzzle','draw']);
  assert.equal(result.design.layout,'ford');
  assert.deepEqual(working(result.room).map(o=>o.at),result.design.devices.map(d=>d.at));
  assert(replay(result.room,result.solution,fact).state.won);
  assert(!replay(result.room,result.solution).state.won);
});

test('route diagnostics separate terrain, unordered active positions and winning moves from mechanics',()=>{
  const room=compilePuzzle(choiceProgram(),ctx).room;
  const moves=[{type:'move',dx:0,dy:-1},{type:'interact',id:'unused'},{type:'move',dx:1,dy:0}];
  const row=(map,path)=>({passed:true,source:'offline',quality:{mechanics:'same',strategy:'same',tags:[],minInteractions:1},route:report.routeSample(map,path)});
  const one=row(room,moves),two=row({...room,objects:[...room.objects].reverse()},moves);
  assert.deepEqual(one.route,two.route);
  const summary=report.summarizePuzzleChecks([one,two,row(room,[moves[0]]),{...one,passed:false,route:{}}]);
  assert.deepEqual([summary.terrains,summary.stationSets,summary.walks,summary.mechanics],[1,1,2,1]);
  assert.equal(summary.meanWalkingTurns,1.7);
});
