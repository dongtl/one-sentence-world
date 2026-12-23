// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {generateRoom} from '../app/game/harness.mjs';
import {advance,makeState,replay} from '../app/game/engine.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {planWalk} from '../app/game/navigation.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import * as quality from '../app/game/puzzle-quality.mjs';
import {synthesizePuzzle} from '../app/game/puzzle-synthesis.mjs';
import {pressRequest,paths} from './helpers/press-fixture.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {inspectMarker} from '../app/web/presentation.mjs';
import {conditionView} from '../app/game/assistance.mjs';
import {projectVerification} from '../app/game/diagnostic-data.mjs';

test('the direct demo uses the same accepted depot without importing an invented player history',async()=>{
  const {depotRun}=await import('../app/web/depot-demo.mjs');
  const run=depotRun(),level=await generateRoom(pressRequest());
  assert.deepEqual(run.room,level.room);
  assert.deepEqual(run.current,makeState(level.room,run.startFact));
  assert.deepEqual(run.puzzleHistory,[quality.puzzleHistoryEntry(level.quality,level.brief)]);
  assert.equal(run.verification.source,'offline');
  assert.deepEqual(run.recent,[level.signature]);
});

test('the solver trace records station reuse and resets, ignoring IDs, waits, walking and cosmetics',()=>{
  const trace=quality.interactionPattern;
  assert.equal(typeof trace,'function');
  const touches=ids=>ids.map(id=>({type:'interact',id}));
  assert.equal(trace(touches(['in','switch','mirror','switch','seal'])),'abcbd');
  assert.equal(trace([...touches(['p','q']),{type:'move'},{type:'wait'},...touches(['r','q','t'])]),'abcbd');
  assert.equal(trace([...touches(['p']),{type:'restore'},...touches(['p','t'])]),'aRab');
  const [old]=pressRequest().history;
  assert.deepEqual(quality.readPuzzleHistory([old]),[old]);
  for(const pattern of ['raw text','bad','aca','a'.repeat(800),42,null]){
    const [item]=quality.readPuzzleHistory([{...old,pattern}]);
    assert.equal(item.pattern,undefined);assert.equal(item.mechanics,old.mechanics);
    assert.equal(projectVerification({quality:{pattern}}).quality.pattern,undefined);
  }
  assert.equal(projectVerification({quality:{pattern:'aRbc'}}).quality.pattern,'aRbc');
});

test('a prior switchback triggers a fresh challenge while timed, zero-resource and old histories stay valid',()=>{
  const req=pressRequest(),target={tags:['routing','ordering','resource'],minInteractions:4};
  const build=options=>synthesizePuzzle({...req,target,...options});
  const isPress=p=>p.devices.some(d=>d.key==='press');
  assert(isPress(build({})));
  assert(isPress(build({history:[{...req.history[0],title:'Prism return room',pattern:undefined}]})));
  assert(!isPress(build({history:[]})));
  assert(!isPress(build({target:{...target,tags:['routing','timed']}})));
  assert(!isPress(build({attempt:1})));
  // If the press is a duplicate, early retries must explore other families
  // before returning to the same prism selector yet again.
  const repeated=[req.history[0],{...req.history[0],pattern:'ababc'},req.history[0]];
  const prism=attempt=>build({history:repeated,attempt}).devices.some(d=>d.key==='mirror_route');
  assert(!prism(2));assert(!prism(4));assert(prism(16));
  for(const attempt of [2,4]){
    const alt=build({history:repeated,attempt});
    const position=key=>alt.devices.find(d=>d.key===key).at[0];
    assert(position('collector')<4&&position('selector')<4,
      'Returning to the line selector should not demand two extra trips across the wall');
  }
  const state=makeState(greenhouse);
  const empty=captureFact(greenhouse,{...state,values:{...state.values,water:0}},'resource_water');
  assert(!isPress(build({remembered:empty})));
});


test('two tested finishes leave different transferable reserves and depend on the carried fact',async()=>{
  const req=pressRequest(),level=await generateRoom(req),{room,design}=level;
  assert.equal(level.source,'offline');assert.equal(level.quality.pattern,'ababc');
  assert.equal(level.quality.family,'routing');assert(level.quality.reversibleRoutes>=1);
  assert.equal(level.quality.minInteractions,5);assert.equal(level.quality.dependencyDepth,3);
  assert.deepEqual(missingEnglish(room),[]);
  const entry=quality.puzzleHistoryEntry(level.quality,level.brief);
  assert.equal(entry.pattern,'ababc');
  const devices=room.objects.filter(o=>o.actions.length);
  const station=key=>devices[design.devices.findIndex(d=>d.key===key)];
  for(const locale of ['zh-CN','en']){
    const exit=conditionView(room,makeState(room,req.remembered),room.exit.when[0],locale);
    const name=locale==='en'?'Freight gate':'货运闸';
    assert.equal(exit.text.split(name).length,2,'Do not repeat the gate name in the objective');
  }
  for(const path of paths){
    const actions=[];
    let state=makeState(room,req.remembered);
    function operate(key,expect=true){
      const device=station(key);
      const route=planWalk(room,state,device.at,true);
      const action={type:'interact',id:device.id};
      const result=advance(room,route.arrival,action);
      assert.equal(result.changed,expect,key);
      if(expect){state=result.state;actions.push(...route.actions,action);}
    }
    operate('press',false);
    for(const [i,key] of path.keys.entries()){
      operate(key);
      if(i===0){
        operate(key==='powerValve'?'waterValve':'powerValve',false);
        assert.equal(inspectMarker(room,state,station('press').id).status,'可操作');
      }
      if(i===1)operate('press',false);
      if(i===2&&path.keep==='power'){
        operate('press',false);
        assert.equal(inspectMarker(room,state,station('vent').id).status,'可操作');
      }
    }
    actions.push(...planWalk(room,state,room.exit.at).actions);
    const result=replay(room,actions,req.remembered);
    assert(result.valid&&result.state.won);
    assert.equal(replay(room,actions).state.won,false);
    assert.deepEqual([result.state.values.water,result.state.values.power],[path.water,path.power]);
    const remembered=captureFact(room,result.state,'resource_'+path.keep);
    const next=await generateRoom({...req,index:2,remembered,library:room.assets,history:[...req.history,entry],
      recent:[level.signature],director:{version:1,mode:'reset'}});
    assert.equal(makeState(next.room,remembered).values[path.keep],path[path.keep]);
    assert(replay(next.room,next.solution,remembered).state.won);
    assert(!replay(next.room,next.solution).state.won);
  }
});

test('the model sees the bounded prior pattern and its meaning without being given a solution',async()=>{
  let instructions,body;
  const model=modelFromEnvironment({OSW_MODEL_URL:'https://model.example/planner',OSW_MODEL_NAME:'test'},async(_,init)=>{
    const {messages}=JSON.parse(init.body);
    instructions=messages[0].content;body=JSON.parse(messages[1].content);
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await model.planPuzzle({...pressRequest(),target:{tags:['routing','exchange']}});
  assert.equal(body.history[0].pattern,'abcbd');
  assert.match(instructions,/pattern.*same device/i);assert.equal(body.solution,undefined);
});
