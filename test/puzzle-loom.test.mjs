// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,makeState,replay} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {planWalk} from '../app/game/navigation.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {synthesizePuzzle} from '../app/game/puzzle-synthesis.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {echoRun} from '../app/web/offline-demo.mjs';

const example=echoRun();
const charge=captureFact(example.room,example.current,'resource_power');
const prism={v:1,mechanics:'abcd000000000001',strategy:'1234000000000001',title:'Prism return room',
  profile:'exchange+resource+routing',pattern:'abcbd',family:'routing',tier:4,interactions:5,decisions:3,productionChain:false};
const previous={...prism,mechanics:'abcd000000000002',strategy:'1234000000000002',title:'Storage plate control room',
  profile:'exchange+resource',pattern:'abcd',family:'sequence',productionChain:true};
const request=value=>({index:20,seed:20261204,qualityVersion:1,protocolVersion:2,history:[prism,previous],
  remembered:{...charge,value},director:{version:1,mode:'auto'},generationMode:'offline'});
const propose=(req,attempt=0)=>synthesizePuzzle({...req,attempt,target:directorTarget(req)});
const loom='Starlight loom';

test('substitute a loom only for a repeated automatic charge prism and retain the retry budget',()=>{
  const req=request(1);
  assert.equal(propose(req).title.en,loom);
  assert.equal(propose(request(3)).title.en,loom);
  assert.equal(propose({...req,history:[]}).title.en,prism.title);
  assert.notEqual(propose({...req,history:[prism,{...previous,title:loom}]}).title.en,loom);
  assert.notEqual(propose(req,8).title.en,loom);
  for(const mode of ['routing','exchange','timed','reset','spatial'])
    assert.notEqual(propose({...req,director:{version:1,mode}}).title.en,loom);
  assert.notEqual(propose({...req,remembered:example.startFact}).title.en,loom);
});

test('when both light and prism are recent, sample an underused route before another mirror',()=>{
  const req=request(0),history=[prism,{...previous,title:loom,family:'routing',productionChain:false},previous];
  const first=propose({...req,history});
  assert(![loom,prism.title].includes(first.title.en),first.title.en);
  assert.equal(propose({...req,history},8).title.en,prism.title);
});

test('a fallback does not chain a third reset or crossing when charge alternatives are already common',()=>{
  const req=request(0),history=[prism,{...previous,family:'crossing',profile:'resource+spatial',productionChain:false},
    {...previous,family:'reset',profile:'resource+reset',productionChain:false}];
  const fallback=propose({...req,history},4);
  assert(!fallback.terrainWhen&&!fallback.devices.some(d=>d.key==='reservoir'),fallback.title.en);
});

// Use real approaches. Search only the three reversible controls between jobs.
function play(level,remembered,finish){
  const {room}=level,devices=room.objects.filter(o=>o.actions.length);
  const buttons=devices.filter(o=>o.kind==='switch'||o.kind==='crank');
  const loom=devices.find(o=>o.kind==='console'),gate=devices.find(o=>o.stateField===room.exit.when[0][0]);
  assert.equal(buttons.length,3);
  const [clock]=room.timers;
  let state=makeState(room,remembered);
  const history=[];
  function act(action){
    const result=advance(room,state,action);
    assert(result.changed,result.note);
    state=result.state;history.push(action);return result.interactionIndex;
  }
  function approach(object,near=true){
    for(const a of planWalk(room,state,object.at,near).actions)act(a);
  }
  function use(object){approach(object);return act({type:'interact',id:object.id})}
  function align(action){
    const fields=buttons.map(b=>b.stateField);
    const target=fields.map(field=>action.when.find(([id])=>id===field)[2]);
    // Try every subset once, independent of the compiler's solution.
    const start=fields.map(id=>state.values[id]);
    for(let mask=0;mask<8;mask++){
      const next=start.slice();
      const chosen=buttons.filter((_,i)=>mask&(1<<i));
      for(const button of chosen)for(const field of Object.keys(button.actions[0].set))next[fields.indexOf(field)]^=1;
      if(next.every((v,i)=>v===target[i])){
        for(const b of chosen)use(b);
        assert.deepEqual(fields.map(id=>state.values[id]),target);
        return chosen.length;
      }
    }
    assert.fail('Unreachable pattern');
  }
  assert(align(loom.actions[0])>=2);
  assert.equal(use(loom),0);
  const switches=align(gate.actions[finish]);
  if(clock){
    approach(gate);
    while(state.values[clock]>0)act({type:'wait'});
    assert(!advance(room,state,{type:'interact',id:gate.id}).changed);
    const spent={...state.values};
    assert.equal(use(loom),1);
    assert.deepEqual(state.values,{...spent,[clock]:room.fields[clock].max});
  }
  assert.equal(use(gate),finish);
  approach(room.exit,false);
  assert(state.won);
  assert(replay(room,history,remembered).state.won);
  assert(!replay(room,history).state.won);
  return {switches,water:state.values.water,power:state.values.power};
}
test('all four charge amounts offer two real endings, a working retry and a necessary carried fact',async()=>{
  for(const n of [0,1,2,3]){
    const req=request(n),level=await generateRoom(req);
    assert.equal(level.brief.title.en,loom,'charge '+n);
    assert.deepEqual(missingEnglish(level.room),[]);
    assert(level.quality.exhaustive&&level.quality.decisions>=2&&level.quality.minInteractions>=5);
    assert(level.quality.reversibleRoutes>=1);
    if(n>=2)assert(level.quality.raceWindows>=1);
    const fast=play(level,req.remembered,0),rich=play(level,req.remembered,1);
    assert(fast.switches<rich.switches);
    assert(fast.water===3&&fast.power<=1);
    assert(rich.water===1&&rich.power>=2);
  }
});

test('a simulated designer receives repetition evidence without being assigned a copy of the loom',async()=>{
  const messages=[];
  const model=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    messages.push(JSON.parse(init.body).messages);
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  const req=request(0);
  for(const history of [req.history,[]]){
    const context={...req,history};
    await model.planPuzzle({...context,target:directorTarget(context)});
  }
  assert.equal(JSON.parse(messages[0][1].content).variety.recentPrisms,1);
  assert.match(messages[0][0].content,/linked switches/i);
  assert.doesNotMatch(messages[0][0].content,/Starlight loom/);
  assert.equal(JSON.parse(messages[1][1].content).variety.recentPrisms,0);
  assert.doesNotMatch(messages[1][0].content,/linked switches/i);
});

test('the loom demo uses real retained charge and the board guide reads switches and goals from the room',async()=>{
  const {loomRun}=await import('../app/web/offline-demo.mjs');
  assert.equal(typeof loomRun,'function');
  const {loomGuide}=await import('../app/game/loom-guide.mjs');
  const {room,current,startFact}=loomRun();
  assert.equal(startFact.definition.field,'power');
  assert.equal(startFact.value,3);
  assert.equal(loomGuide(example.room,example.current),null);
  const {deviceRules}=await import('../app/game/assistance.mjs');
  const switches=room.objects.filter(o=>['switch','crank'].includes(o.kind));
  const guide=loomGuide(room,current);
  assert.deepEqual(guide.now,[0,0,0]);
  assert.deepEqual(guide.goals.map(g=>g.bits),[[1,0,0]]);
  const renamed=structuredClone(room);
  renamed.title='Unrelated name';
  for(const object of renamed.objects)object.label=object.id;
  assert.deepEqual(loomGuide(renamed,current),guide);
  const before=structuredClone(current);
  for(const device of switches){
    const rules=deviceRules(room,current,device.id),view=loomGuide(room,current,rules);
    const applied=advance(room,rules.route.arrival,{type:'interact',id:device.id});
    assert.deepEqual(view.next,loomGuide(room,applied.state).now);
  }
  assert.deepEqual(current,before);
  const lost=loomGuide(room,makeState(room));
  assert(lost.blocked);
  const invalid=structuredClone(room);
  invalid.objects.find(o=>o.kind==='console').actions[0].when=[];
  assert.equal(loomGuide(invalid,current),null);
});

test('timed previews distinguish reachable and expired dispatch without changing lights',async()=>{
  const {loomGuide}=await import('../app/game/loom-guide.mjs');
  const {deviceRules}=await import('../app/game/assistance.mjs');
  const req=request(3),level=await generateRoom(req),{room}=level;
  const gate=room.objects.find(o=>o.stateField===room.exit.when[0][0]),[clock]=room.timers;
  let checked=false;
  replay(room,level.solution,req.remembered,({state})=>{
    if(checked||state.values[clock]===0)return;
    checked=true;
    const view=loomGuide(room,state,deviceRules(room,state,gate.id));
    assert.equal(view.beats,state.values[clock]);
    assert.equal(view.arrival,planWalk(room,state,gate.at,true).arrival.values[clock]);
    assert.deepEqual(view.goals.map(g=>g.id),['water','power']);
    let expired=state;
    while(expired.values[clock]>0)expired=advance(room,expired,{type:'wait'}).state;
    assert.equal(loomGuide(room,expired).beats,0);
    assert.deepEqual(loomGuide(room,expired).now,view.now);
  });
  assert(checked);
});

test('a matching pattern cannot claim the gate is ready when the walk consumes its last beat',async()=>{
  const {loomGuide}=await import('../app/game/loom-guide.mjs');
  const {deviceRules}=await import('../app/game/assistance.mjs');
  const req=request(3),{room,solution}=await generateRoom(req);
  const gate=room.objects.find(o=>o.stateField===room.exit.when[0][0]),[clock]=room.timers;
  let matched;
  replay(room,solution,req.remembered,({state})=>{
    const guide=loomGuide(room,state);
    if(guide?.beats&&guide.goals.some(g=>g.ready)&&planWalk(room,state,gate.at,true).actions.length)matched=state;
  });
  assert(matched);
  while(matched.values[clock]>1)matched=advance(room,matched,{type:'wait'}).state;
  const view=loomGuide(room,matched,deviceRules(room,matched,gate.id));
  assert.equal(view.arrival,0);
  assert(!view.goals.some(g=>g.ready));
});

test('a free retry from the far side of the loom leaves a beat to light the gate',async()=>{
  const req={...request(3),seed:414};
  const {room,solution}=await generateRoom(req);
  const station=room.objects.find(o=>o.kind==='console'),gate=room.objects.find(o=>o.stateField===room.exit.when[0][0]);
  assert.deepEqual(station.at,[6,3]);
  const [clock]=room.timers;
  let ready,last;
  replay(room,solution,req.remembered,({state},action)=>{
    if(action.type==='interact'&&action.id===gate.id)ready=last;
    last=state;
  });
  assert(ready);
  while(ready.values[clock]>0)ready=advance(room,ready,{type:'wait'}).state;
  const origin=planWalk(room,ready,[5,3]).arrival;
  const retry=advance(room,origin,{type:'interact',id:station.id});
  assert.equal(retry.interactionIndex,1);
  const walk=planWalk(room,retry.state,gate.at,true);
  assert.equal(walk.actions.length,9);
  assert.equal(walk.arrival.values[clock],1);
  assert(advance(room,walk.arrival,{type:'interact',id:gate.id}).changed);
});

test('a goal is ready only if its action wins the first-match check at the device',async()=>{
  const {loomRun}=await import('../app/web/offline-demo.mjs');
  const {loomGuide}=await import('../app/game/loom-guide.mjs');
  const {deviceRules}=await import('../app/game/assistance.mjs');
  const {room,current}=loomRun();
  const [station,ab,b,,gate]=room.objects.filter(o=>o.actions.length);
  const a=ab.stateField;
  let state=current;
  function use(o){
    const arrival=planWalk(room,state,o.at,true).arrival;
    const result=advance(room,arrival,{type:'interact',id:o.id});
    assert(result.changed);
    state=result.state;
  }
  function check(o,id){
    assert(loomGuide(room,state).goals.find(g=>g.id===id).ready);
    const value=state.values[a];
    o.actions.unshift({when:[[station.stateField,'=',state.values[station.stateField]],[a,'=',value]],
      set:{[a]:1-value},add:{},text:'toggle'});
    const rules=deviceRules(room,state,o.id);
    const view=loomGuide(room,state,rules);
    const result=advance(room,rules.route.arrival,{type:'interact',id:o.id});
    assert.equal(result.interactionIndex,0);
    assert.equal(view.next[0],result.state.values[a]);
    assert.equal(view.goals.find(g=>g.id===id).ready,false,id);
    o.actions.shift();
  }
  use(ab);use(b);check(station,'base');
  use(station);use(ab);check(gate,'water');
});
