// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {puzzleHistoryEntry,readPuzzleHistory,reviewPuzzle,repeatsChargeRoute} from '../app/game/puzzle-quality.mjs';
import {resetWarning} from '../app/web/presentation.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {hourglassOffer,glasses,hourglassPuzzle,hourglassChart,expandHourglass} from '../app/game/puzzle-hourglass.mjs';
import {makeState,restoreFact,advance} from '../app/game/engine.mjs';
import {planWalk,walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {resetOutcomes} from '../app/game/reset-outcomes.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {synthesizeResetPuzzle} from '../app/game/puzzle-reset.mjs';
import {placePuzzle,proceduralDrawings} from '../app/game/puzzle-synthesis.mjs';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

// Battery campaign 29013. Comet on 13, long reconstruction on 14, another on 16.
const previous=[
  ['f964647dd25d78ed','ddea3f49b914aa11','reset+resource+routing+timed','aRbcdb','Comet snapshots','reset'],
  ['f3b54299e9270b91','9b7fff4ef82a991e','exchange+ordering+reset+resource+timed','aRbcd','Echo reconstruction room','reset'],
  ['b58ff2412a7e3ed5','b2ee6d4ad55df7e2','resource+routing','abbccd','Skyline theatre','routing']
].map(([mechanics,strategy,profile,pattern,title,family])=>({v:1,mechanics,strategy,profile,pattern,title,family,
  interactions:4,decisions:4,tier:4,productionChain:false}));
const start=seedlingRun(29013);
const battery=captureFact(start.room,start.current,'resource_power');
const request={index:15,seed:29013,protocolVersion:2,qualityVersion:1,director:{version:1,mode:'auto'},
  generationMode:'offline',remembered:{...battery,value:3},history:[
    {...previous[0],mechanics:'4db89e3fc8fa0127',strategy:'e0a5440c8996ce10',title:'Prismatic far shore',
      pattern:'abc',profile:'ordering+resource+spatial+timed',family:'crossing',gateRun:true},
    {...previous[0],mechanics:'c9aa66af2746771f',strategy:'45a4657907d471a1',title:'Tide freight',
      pattern:'abcd',profile:'exchange+resource+routing+spatial+timed',family:'crossing',gateRun:false},...previous]};
const context={...request,target:directorTarget(request)};

test('cooling down the comet must not disable timed replay detection',()=>{
  const [c,r,s]=previous;
  const avoid=(history,mode='auto')=>!!directorTarget({...request,history,director:{version:1,mode}}).avoidChargeReplay;
  assert(avoid(previous));
  assert(!context.target.avoidLinearReset);
  assert(avoid([{...r,title:'Other'},c,s]));
  assert(avoid([{...r,pattern:'aRbc'},...Array(15).fill(s)]));
  assert(!avoid([r,...Array(16).fill(s)]));
  assert(!avoid([c,s]));
  assert(!avoid(previous,'timed'));
});

test('room 16 offers a timed return instead of another prepare, keep charge, tune and seal',async()=>{
  const level=await generateRoom(request);
  assert.equal(level.room.title,'回流沙漏');
  assert.equal(level.quality.pattern,'aRbcb');
  assert(level.quality.resetRequired&&level.quality.raceWindows===2);
  assert.equal(level.impact.type,'required');
});

test('a simulated designer gets actionable replay feedback and chooses a geometry and two target beats',async()=>{
  const old=placePuzzle(synthesizeResetPuzzle(context),context);
  old.title={zh:'新潮汐',en:'New tides'};
  let count=0;
  const level=await generateRoom({...request,generationMode:'ai'},{provider:{modelName:'fixture',
    async planPuzzle({feedback}){
      if(!count++)return old;
      assert.match(feedback,/keep charge/i);
      return {hourglass:{row:3,west:1,east:3}};
    },async draw(){return deviceRecipe;}
  }});
  assert.equal(count,2);
  assert.equal(level.source,'model');
  assert.equal(level.room.title,'回流沙漏');
  const run={...start,index:request.index-1,puzzleHistory:request.history,
    current:{...start.current,values:{...start.current.values,power:request.remembered.value}}};
  const receive=candidate=>advanceRun(run,{...request,generationMode:'ai'},{
    generateRemote:async()=>candidate,generateOffline:body=>generateRoom(body)
  });
  assert.equal((await receive(level)).level.source,'model');
  const p=compilePuzzle(old,context);
  const checked=checkDraft({...p.room,assets:proceduralDrawings(p.briefs,context)},context.remembered,[],
    {protocolVersion:2,library:p.library,plan:{technique:'generated',requireMemory:true}});
  const replacement=await receive({...level,...checked,brief:p.brief,design:old});
  assert.equal(replacement.level.source,'offline');
  assert.equal(replacement.level.room.title,'回流沙漏');
  let prompt;
  const model=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await model.planPuzzle(context);
  assert.match(prompt,/"hourglass"/);
  assert.doesNotMatch(prompt,/"comet"/);
});

test('test the actual battery replay even with a cheaper alternate finish or a reordered list',()=>{
  const old=placePuzzle(synthesizeResetPuzzle(context),context);
  const {room}=compilePuzzle(old,context);
  const [a,b,c,d]=room.objects.splice(2);
  room.objects.push(d,b,a,c);
  b.actions.push({when:[['water','=',3],['power','=',3]],set:{[d.stateField]:1},add:{}});
  assert(walkToExit(room,walkDevices(room,makeState(room,request.remembered),[b]))?.won);
  assert(repeatsChargeRoute(room,request.remembered));
  c.actions=[];
  assert(!repeatsChargeRoute(room,request.remembered));
});

const wait=(r,s,n)=>{
  for(let i=0;i<n;i++)s=advance(r,s,{type:'wait'}).state;
  return s;
};
test('every glass has exactly one different flip for each kept fact, from every inherited charge',()=>{
  assert.equal(glasses.length,10);
  for(const value of [0,1,2,3])for(const spec of glasses){
    const c={...context,remembered:{...battery,value}};
    const {room:r,aliases:f}=compilePuzzle(hourglassPuzzle(c,spec),c);
    const [,,split,glass,west,east]=r.objects;
    const prepared=walkDevices(r,makeState(r,c.remembered),[split]);
    if(value===3)assert.deepEqual(resetOutcomes(r,prepared),{
      water:{interactions:3,water:3,power:1},power:{interactions:3,water:1,power:3}});
    const wins=[];
    for(const key of ['water','power']){
      const home=key==='water'?west:east,other=key==='water'?east:west;
      const kept=restoreFact(r,prepared,captureFact(r,prepared,'resource_'+key));
      assert(!walkDevices(r,kept,[other]));
      const launch=walkDevices(r,kept,[home]);
      const at=planWalk(r,launch,glass.at,true).arrival;
      const success=[];
      for(let steps=0;steps<=at.values[f.sand];steps++){
        const before=wait(r,at,steps),turned=walkDevices(r,before,[glass]);
        if(!turned)continue;
        assert.equal(turned.values[f.sand],7-before.values[f.sand]);
        assert.equal(turned.values[f.gate],before.values[f.gate]-1);
        const back=planWalk(r,turned,home.at,true).arrival;
        for(let pause=0;pause<=back.values[f.gate];pause++){
          const now=wait(r,back,pause),claimed=walkDevices(r,now,[home]);
          if(!walkToExit(r,claimed)?.won)continue;
          assert.equal(now.values[f.gate],1);
          assert.equal(claimed.values[key],3);
          assert.equal(claimed.values[key==='water'?'power':'water'],1);
          success.push(before.values[f.sand]);
        }
      }
      assert.equal(success.length,1,JSON.stringify({spec,key,success}));
      wins.push(success[0]);
      const retry=walkDevices(r,wait(r,at,12),[home]);
      assert.deepEqual(retry.values,launch.values);
    }
    assert.notEqual(...wins);
  }
});
test('charts use the compiled rules and refuse edited timing, malformed and unoffered schedules',()=>{
  const spec=glasses[0],p=expandHourglass({hourglass:spec},context);
  for(const bad of [{...spec,west:0},{...spec,hidden:true},null,[],{...spec,row:'2'}])
    assert.throws(()=>expandHourglass({hourglass:bad},context));
  assert.throws(()=>expandHourglass({hourglass:spec},{...context,director:{mode:'timed'}}));
  const {room,aliases}=compilePuzzle(p,context);
  const run={...request,startFact:request.remembered,room};
  assert.equal(hourglassChart(run).row,spec.row);
  room.objects[3].actions[0].set[aliases.sand]++;
  assert.equal(hourglassChart(run),undefined);
});

test('a timed out-and-back choice also rests before the next hourglass offer',()=>{
  const [comet,,row]=previous;
  const relay={...comet,pattern:'aRbcb',title:'Other relay'};
  const offered=n=>hourglassOffer({...context,history:[relay,...Array(n).fill(row)]});
  assert(!offered(11));
  assert(offered(12));
});

test('the carried hourglass gets its own drawing with sand that moves between the two bulbs',()=>{
  const c={...context,library:{old_console:deviceRecipe}};
  const p=compilePuzzle(hourglassPuzzle(c),c);
  const id=p.room.objects[3].kind;
  assert.notEqual(id,'old_console');
  assert.match(p.briefs[id].description,/沙漏/);
  const recipe=proceduralDrawings(p.briefs,c)[id];
  const sandY=parts=>parts.find(part=>part[5]==='amber'&&part[3]>=14)[2];
  assert(sandY(recipe.idle)<sandY(recipe.active));
});

test('while the glass rests the longer history still admits a rested comet, with no consecutive offers',()=>{
  const [comet,oneWay,row]=previous;
  const relay={...comet,pattern:'aRbcb',title:'Hourglass relay'};
  const history=[oneWay,comet,row,row,relay,...Array(5).fill(row)];
  const target=directorTarget({...request,history});
  assert(target.avoidChargeReplay);
  assert(target.avoidLinearReset);
  assert(!hourglassOffer({...context,target,history}));
  assert(!directorTarget({...request,history:[...history,comet]}).avoidLinearReset);
});

function verified(program,c){
  const p=compilePuzzle(program,c);
  const {room,solution}=checkDraft({...p.room,assets:proceduralDrawings(p.briefs,c)},c.remembered,[],
    {protocolVersion:2,library:p.library,plan:{technique:'generated',requireMemory:true}});
  return {room,solution,brief:p.brief};
}

test('a different approach tile cannot hide a winning charge replay while the comet rests',()=>{
  const trial={...context,attempt:2},draft=placePuzzle(synthesizeResetPuzzle(trial),trial);
  draft.devices[1].actions[0].set.window=8;
  draft.exit.push(['staged','=',1]);
  const {room,solution}=verified(draft,trial);
  assert.throws(()=>reviewPuzzle(room,trial.remembered,solution,trial),/keep charge/);
});

test('remember the charge route even when an alternative wins without resetting',()=>{
  const first={...request,history:[]};
  const c={...first,target:directorTarget(first)};
  const draft=placePuzzle(synthesizeResetPuzzle(c),c);
  draft.title={zh:'双重水道',en:'Two canals'};
  draft.devices[0].actions.push({when:[['primed','=',1],['power','=',2],['water','=',0]],
    set:{water:3,primed:0},add:{},text:{zh:'满水',en:'Refill'}});
  const {room,solution,brief}=verified(draft,c);
  const q=reviewPuzzle(room,c.remembered,solution,c);
  assert(!q.pattern.includes('R'));
  const history=readPuzzleHistory([puzzleHistoryEntry(q,brief,room,c.remembered)]);
  const later={...first,index:16,remembered:{...battery,value:2},history};
  assert(directorTarget(later).avoidChargeReplay);
  assert.throws(()=>reviewPuzzle(room,c.remembered,solution,context),/keep charge/);
});

test('wrong resets give an actionable way out before splitting, before departure and in flight',()=>{
  const {room}=compilePuzzle(hourglassPuzzle(context),context);
  const chart=hourglassChart({...context,room,startFact:context.remembered});
  const start=makeState(room,context.remembered);
  const warn=(s,key,lang)=>resetWarning(room,captureFact(room,s,'resource_'+key),{},lang,2400,s,null,null,null,null,chart);
  const prepared=walkDevices(room,start,[room.objects[2]]);
  for(const lang of ['zh-CN','en']){
    assert.match(warn(start,'water',lang),/3/);
    for(const [key,other,n] of [['water','power',5],['power','water',6]]){
      assert.equal(warn(prepared,key,lang),null);
      const kept=restoreFact(room,prepared,captureFact(room,prepared,'resource_'+key));
      assert.match(warn(kept,other,lang),new RegExp(n));
      const live=walkDevices(room,kept,[room.objects[n-1]]);
      assert.match(warn(live,key,lang),/取消|Cancel/);
    }
  }
});
