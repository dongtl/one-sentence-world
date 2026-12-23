// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {generateRoom} from '../app/game/harness.mjs';
import {advance,makeState,replay,restoreFact} from '../app/game/engine.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {planWalk} from '../app/game/navigation.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import * as quality from '../app/game/puzzle-quality.mjs';
import {synthesizePuzzle} from '../app/game/puzzle-synthesis.mjs';
import {pressRequest,paths} from './helpers/press-fixture.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {inspectMarker} from '../app/web/presentation.mjs';
import {conditionView,deviceRules} from '../app/game/assistance.mjs';
import {projectVerification} from '../app/game/diagnostic-data.mjs';

test('the direct demo uses the same accepted depot without importing an invented player history',async()=>{
  const {depotRun}=await import('../app/web/offline-demo.mjs');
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

test('legacy prism history can select the depot even before families and patterns were saved',async()=>{
  const req=pressRequest(),legacy={...req.history[0],title:'Prism return room'};
  delete legacy.family;
  delete legacy.pattern;
  const [row]=quality.readPuzzleHistory([legacy]);
  assert.deepEqual(row,legacy);
  const next=await generateRoom({...req,index:2,history:[row]});
  assert.equal(next.brief.title.en,'Two-stroke depot');
  assert.equal(next.quality.pattern,'ababc');
});

test('the press skips spent loading branches, permits either order of venting and closing',async()=>{
  const {depotRun}=await import('../app/web/offline-demo.mjs');
  const run=depotRun(),{room}=run;
  const byName=name=>room.objects.find(o=>o.label===name);
  const press=byName('双程压机');
  function use(state,name){
    const device=byName(name);
    const arrival=planWalk(room,state,device.at,true).arrival;
    const result=advance(room,arrival,{type:'interact',id:device.id});
    assert(result.changed,name);return result;
  }
  const loaded=use(use(run.current,'蓄电阀').state,'双程压机').state;
  const cooled=use(loaded,'散热鳍片').state;
  const closed=use(loaded,'蓄电阀').state;
  const packed=use(use(cooled,'蓄电阀').state,'双程压机').state;
  const missing=state=>deviceRules(room,state,press.id).pending.map(c=>c.label);
  assert.deepEqual(missing(loaded),['蓄电阀已打开','压机过热']);
  assert.deepEqual(missing(cooled),['蓄电阀已打开']);
  assert.deepEqual(missing(closed),['压机过热']);
  assert.deepEqual(missing(packed),[]);
});

test('a reset which drops the entry fact gives a recovery instruction instead of a false promise',async()=>{
  const {depotRun}=await import('../app/web/offline-demo.mjs');
  const {room,current}=depotRun(),press=room.objects.find(o=>o.label==='双程压机');
  const reset=restoreFact(room,current,captureFact(room,current,'resource_water'));
  for(const valve of room.objects.filter(o=>o.kind==='valve')){
    const route=planWalk(room,reset,valve.at,true);
    const opened=advance(room,route.arrival,{type:'interact',id:valve.id});
    assert(opened.changed);
    const info=deviceRules(room,opened.state,press.id);
    assert(!info.branches.some(b=>b.selected));
    assert.doesNotMatch(opened.note,/可以装料/);
    assert.doesNotMatch(room.translations.en[opened.note],/can load/);
    assert.match(press.hint,/重开本关/);
    assert.match(room.translations.en[press.hint],/restart/i);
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
