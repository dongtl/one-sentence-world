// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {advance,makeState,replay,findPlayableSolution} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {planWalk} from '../app/game/navigation.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {synthesizePuzzle} from '../app/game/puzzle-synthesis.mjs';
import {puzzleHistoryEntry} from '../app/game/puzzle-quality.mjs';
import {puzzleFact} from './helpers/puzzle-fixtures.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {paintDevice} from '../app/web/visuals.mjs';

test('the winch has a wheel, the battery has cells and the gear lever visibly swings',()=>{
  const shape=(kind,route)=>{
    const trace=[];
    const context=new Proxy({},{get:(_,name)=>(...args)=>{if(['arc','roundRect','fillRect'].includes(name))trace.push([name,...args])}});
    paintDevice(context,{}, {kind}, {power:3,route});
    return trace;
  };
  const wheel=shape('crank',0);
  assert(wheel.some(([kind,x,y,r])=>kind==='arc'&&r>=12));
  assert(!shape('battery',0).some(([kind])=>kind==='arc'));
  assert.notDeepEqual(shape('switch',0),shape('valve',0));
  assert.notDeepEqual(shape('switch',0),shape('switch',1));
});

function request(){
  const history=[1,2].map(i=>({v:1,family:'sequence',profile:'exchange+ordering+resource+timed',
    mechanics:'000000000000000'+i,strategy:'100000000000000'+i,tier:2,interactions:4,decisions:2,pattern:'abcd',title:'Room '+i}));
  return {seed:20261205,index:3,protocolVersion:2,qualityVersion:1,generationMode:'offline',
    remembered:puzzleFact(),history,director:{version:1,mode:'routing'}};
}
test('a repeated sequence opens a numerical challenge without replacing special contracts or using resource memories',()=>{
  const req=request();
  const dial=(tags,changes={})=>synthesizePuzzle({...req,target:{tags},...changes}).devices.some(d=>d.key==='winch');
  assert(dial(['exchange','ordering']));
  assert(dial(['routing','ordering']));
  for(const tag of ['reset','timed','spatial'])assert(!dial([tag,'resource']));
  assert(!dial(['exchange'],{history:[]}));
  assert(!dial(['exchange'],{attempt:1}));
  const room=(synthesizePuzzle({...req,target:{tags:['exchange']}}));
  assert(!dial(['exchange'],{history:[...req.history,{...req.history[0],title:room.title.en}]}));
  const {definition}=req.remembered;
  assert.equal(definition.type,'boolean');
});
test('the needle must pass through one, never clamps, and yields a choice of one or three power',async()=>{
  const req=request(),level=await generateRoom(req),{design,room}=level;
  assert.equal(room.title,'潮汐天平');
  assert.deepEqual(missingEnglish(room),[]);
  assert(level.quality.reversibleRoutes>=1&&level.quality.dependencyDepth>=3);
  assert.equal(findPlayableSolution(room,null).status,'unsolved');
  assert(level.quality.tags.includes('exchange'));
  const devices=room.objects.filter(o=>o.actions.length);
  const station=key=>devices[design.devices.findIndex(d=>d.key===key)];
  const dial=Object.keys(room.fields).find(k=>room.fields[k].max===5);
  for(const reserve of [1,3]){
    let state=makeState(room,req.remembered);
    const actions=[];
    function use(key,expected=true){
      const device=station(key),route=planWalk(room,state,device.at,true);
      const action={type:'interact',id:device.id};
      const result=advance(room,route.arrival,action);
      assert.equal(result.changed,expected,key+' at '+state.values[dial]);
      if(expected){state=result.state;actions.push(...route.actions,action)}
      return state.values[dial];
    }
    use('gate',false);
    assert.equal(use('winch'),0);
    assert.equal(use('winch'),2);
    assert.equal(use('winch'),4);
    use('winch',false);
    use('reverse');
    assert.equal(use('winch'),1);
    use('gate',false);
    assert.equal(use('winch'),1);
    use('winch',false);
    if(reserve===3){
      use('reverse');
      assert.equal(use('winch'),3);
      use('gate',false);
      assert.equal(use('winch'),5);
      use('winch',false);
    }
    use('gate');
    actions.push(...planWalk(room,state,room.exit.at).actions);
    const finish=replay(room,actions,req.remembered);
    assert(finish.valid&&finish.state.won);
    assert(!replay(room,actions).state.won);
    assert.equal(finish.state.values.power,reserve);
    const remembered=captureFact(room,finish.state,'resource_power');
    const history=[...req.history,puzzleHistoryEntry(level.quality,level.brief)];
    assert(!synthesizePuzzle({...req,remembered,target:{tags:['exchange']}}).devices.some(d=>d.key==='winch'));
    const next=await generateRoom({...req,index:4,remembered,history,recent:[level.signature],
      library:room.assets,director:{version:1,mode:'reset'}});
    assert.equal(makeState(next.room,remembered).values.power,reserve);
    assert(replay(next.room,next.solution,remembered).state.won);
    assert(!replay(next.room,next.solution).state.won);
  }
});

test('a model double can act on measured one-pass sequences without seeing a player trace or a prescribed solution',async()=>{
  const req={...request(),generationMode:'ai'};
  let brief,guide;
  const provider=modelFromEnvironment({OSW_MODEL_URL:'https://model.example/planner',OSW_MODEL_NAME:'fixture'},async(_,init)=>{
    const {messages}=JSON.parse(init.body),body=JSON.parse(messages[1].content);
    if(body.task==='plan-puzzle'){brief=body;guide=messages[0].content}
    const result=body.task==='plan-puzzle'?synthesizePuzzle({...req,target:body.target}):deviceRecipe;
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(result)}}]}));
  });
  const level=await generateRoom(req,{provider});
  assert.equal(brief.variety?.singleVisitSequences,2);
  assert.equal(brief.solution,undefined);assert.match(guide,/exact.*counter/i);
  assert.equal(level.source,'model');assert.equal(level.room.title,'潮汐天平');
  assert(replay(level.room,level.solution,req.remembered).state.won);
  assert(!replay(level.room,level.solution).state.won);
  await provider.planPuzzle({...req,history:[{...req.history[0],pattern:'ababc'}],target:{tags:['routing']}});
  assert.equal(brief.variety.singleVisitSequences,0);
});
