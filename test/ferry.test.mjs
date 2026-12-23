// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {gardenRun,ferryRun} from '../app/web/offline-demo.mjs';
import {paintDevice} from '../app/web/visuals.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {makeState,advance,replay,findPlayableSolution} from '../app/game/engine.mjs';
import {planWalk} from '../app/game/navigation.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {analyzePuzzle,puzzleHistoryEntry,readPuzzleHistory} from '../app/game/puzzle-quality.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

const base=gardenRun();
const row=base.puzzleHistory[0];
const request=(value=3,seed=20261204)=>({index:10,protocolVersion:2,qualityVersion:1,seed,
  director:{version:1,mode:'auto'},library:{},remembered:{...base.startFact,value},
  history:[row,row].map(item=>({...item,family:'sequence',profile:value<2?'reset+resource':'resource+ordering'}))});

function sail({room,quality},fact,load,full){
  const [water,power,signal,crane,meter,seal]=room.objects.slice(2);
  const home=load==='water',boat=home?water:power;
  assert.equal(quality.ferry[load],boat.id);
  const actions=[];
  let state=makeState(room,fact);
  function operate(object){
    const path=planWalk(room,state,object.at,true);
    assert(path,object.label);
    const action={type:'interact',id:object.id},result=advance(room,path.arrival,action);
    assert(result.changed,object.label+' '+JSON.stringify(path.arrival.values));
    state=result.state;
    actions.push(...path.actions,action);
  }
  operate(boat);
  const other=home?power:water;
  const arrival=planWalk(room,state,other.at,true).arrival;
  assert(!advance(room,arrival,{type:'interact',id:other.id}).changed);
  if(state.values[signal.stateField]!==Number(!home))operate(signal);
  operate(home?crane:meter);
  if(full)operate(signal);
  operate(home?meter:crane);
  operate(seal);
  actions.push(...planWalk(room,state,room.exit.at).actions);
  const won=replay(room,actions,fact);
  assert(won.valid&&won.state.won);
  assert.equal(won.state.values[load],full?3:2);
  assert.equal(won.state.values[home?'power':'water'],0);
  assert.equal(captureFact(room,won.state,'resource_'+load).value,full?3:2);
  return actions;
}

test('automatic crossings give either cargo a quick delivery and a full-load return for every inherited water level',async()=>{
  for(const [value,seed] of [[3,20261204],[2,10],[1,100],[0,994]]){
    const req=request(value,seed);
    assert(directorTarget(req).preferFerry);
    const level=await generateRoom(req);
    assert(level.quality.ferry);
    assert.equal(level.impact.type,'required');
    assert.equal(level.quality.family,'crossing');
    assert.equal(findPlayableSolution(level.room).status,'unsolved');
    assert.deepEqual(missingEnglish(level.room),[]);
    assert(level.quality.minInteractions>=4&&level.quality.decisions>=2);
    for(const load of ['water','power']){
      const quick=sail(level,req.remembered,load,false);
      const full=sail(level,req.remembered,load,true);
      assert(full.length>quick.length);
    }
  }
});

test('ships have separate cargo marks and only the chosen boat raises a flag in every theme',()=>{
  const {room,current,verification}=ferryRun();
  const boats=verification.quality.ferry,field=room.water[0][0];
  const [water,power]=room.objects.slice(2);
  for(const theme of ['forest','graphite','paper']){
    function paint(object,cargo,proof=boats){
      const strokes=[];
      const ctx=new Proxy({},{get:(_,name)=>(...args)=>strokes.push([name,...args]),
        set:(_,name,value)=>{strokes.push([name,value]);return true}});
      paintDevice(ctx,room,object,{...current.values,[field]:cargo},theme,proof);
      return strokes;
    }
    assert.notDeepEqual(paint(water,0),paint(water,0,null));
    assert.notDeepEqual(paint(water,0),paint(power,0));
    for(const [ship,code] of [[water,1],[power,2]]){
      assert.notDeepEqual(paint(ship,0),paint(ship,code));
      assert.deepEqual(paint(ship,0),paint(ship,3-code));
    }
  }
});

test('the offer leaves the first crossing, manual direction and recently played contracts alone',async()=>{
  const req=request();
  assert(!directorTarget({...req,history:[]}).preferFerry);
  assert(!directorTarget({...req,director:{version:1,mode:'spatial'}}).preferFerry);
  const level=await generateRoom(req);
  assert(level.quality.ferry);
  const entry=puzzleHistoryEntry(level.quality,level.brief);
  const history=readPuzzleHistory([...req.history,entry]);
  assert.equal(history.at(-1).ferryChoice,true);
  assert(!directorTarget({...req,history}).preferFerry);
  assert(!readPuzzleHistory([{...entry,ferryChoice:'true'}])[0].ferryChoice);
  const fallback=await generateRoom({...req,history:[{...entry,ferryChoice:undefined},...req.history]});
  assert.notEqual(fallback.quality.mechanics,level.quality.mechanics);
  assert(!fallback.quality.ferry);
  assert(replay(fallback.room,fallback.solution,req.remembered).state.won);
});

test('a second button alone, a late switch, or a free full delivery cannot earn a ferry certificate',async()=>{
  const req=request(),level=await generateRoom(req);
  assert(level.quality.ferry);
  const check=mutate=>{
    const room=structuredClone(level.room);
    mutate(...room.objects.slice(2));
    const solved=findPlayableSolution(room,req.remembered);
    assert.equal(solved.status,'solved');
    assert(!analyzePuzzle(room,req.remembered,solved.actions).ferry);
  };
  check((water,power)=>{power.actions=structuredClone(water.actions)});
  check((water,power)=>{power.actions[0].when=[]});
  check((water,power,signal,crane,meter)=>{
    const pay=meter.actions.find(a=>a.add.water===-1);
    pay.add={};
  });
  check((water,power,signal,crane,meter,seal)=>{
    seal.actions.push({when:[[seal.stateField,'=',1]],set:{water:3},add:{},text:'Load again'});
  });
});

test('a mock designer can offer both contracts, the client rechecks the proof and a saved departure resumes',async()=>{
  const req=request(),messages=[];
  const model=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    messages.push(JSON.parse(init.body).messages);
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  for(const input of [req,{...req,history:[]}])await model.planPuzzle({...input,target:directorTarget(input)});
  assert.match(messages[0][0].content,/two mutually exclusive departures/i);
  assert.doesNotMatch(messages[1][0].content,/two mutually exclusive departures/i);
  const run=structuredClone(base);
  run.current=replay(run.room,findPlayableSolution(run.room,run.startFact).actions,run.startFact).state;
  run.index=req.index-1;run.puzzleHistory=req.history;
  const remembered=captureFact(run.room,run.current,'resource_water');
  const args={...req,remembered,seed:run.seed};
  const {nextRun,level}=await advanceRun(run,args,{async generateRemote(body){
    const proposal=await generateRoom(body);
    const result=await generateRoom(body,{provider:{modelName:'test',async planPuzzle(){return proposal.design},async draw(){return deviceRecipe}}});
    assert.equal(result.source,'model');
    result.quality.ferry={water:'fake',power:'fake'};
    return result;
  }});
  assert.equal(level.source,'model');
  assert.equal(nextRun.verification.quality.ferry.water,level.room.objects[2].id);
  const actions=sail(level,remembered,'power',true);
  nextRun.current=replay(level.room,actions.slice(0,actions.findIndex(a=>a.type==='interact')+1),remembered).state;
  const {run:saved,warning}=loadSavedRun({getItem:()=>JSON.stringify(nextRun)},{freshRun:()=>assert.fail('save discarded')});
  assert(!warning);assert.deepEqual(saved.current,nextRun.current);
  assert.equal(findPlayableSolution(saved.room,saved.startFact,{initialState:saved.current}).status,'solved');
});
