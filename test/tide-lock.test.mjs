// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {findSolution,findPlayableSolution,makeState,replay,transition} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {puzzleHistoryEntry} from '../app/game/puzzle-quality.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {echoRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

const demo=echoRun();
const prior={v:1,mechanics:'1111111111111111',strategy:'2222222222222222',tier:3,interactions:4,decisions:3,
  profile:'ordering+reset+resource',family:'reset',title:'Earlier reset',pattern:'aRbcd'};
const crossing={...prior,profile:'resource+spatial',family:'crossing',pattern:'abcd',title:'Earlier crossing'};
function request(value=1,index=18){
  const remembered={...captureFact(demo.room,demo.current,'resource_water'),value};
  return {protocolVersion:2,qualityVersion:1,remembered,index,seed:20261204,library:{},
    history:value<2?[prior]:[prior,crossing,crossing],director:{version:1,mode:'auto'}};
}

function branch(room,remembered,prefix,field){
  const before=replay(room,prefix,remembered).state;
  const fact=captureFact(room,before,'resource_'+field);
  const restored=transition(room,before,{type:'restore',fact});
  assert(restored.changed);
  const tail=findSolution(room,null,{initialState:restored.state});
  assert.equal(tail.status,'solved',field+' must work without another reset');
  const result=replay(room,[...prefix,{type:'restore',fact},...tail.actions],remembered);
  assert(result.valid&&result.state.won);
  const visits=tail.actions.filter(a=>a.type==='interact').map(a=>a.id);
  return {visits,water:result.state.values.water,power:result.state.values.power};
}

test('at a repeated water reset both one-fact choices really win and leave different reserves',async()=>{
  for(const value of [0,1,2,3]){
    const req=request(value),level=await generateRoom(req);
    const {room,solution}=level;
    assert.equal(level.impact.type,'required');
    assert.equal(findPlayableSolution(room).status,'unsolved');
    assert.equal(findSolution(room,req.remembered).status,'unsolved');
    assert(level.quality.resetRequired&&level.quality.exhaustive);
    const cut=solution.findIndex(a=>a.type==='restore');
    assert(cut>0);
    const prefix=solution.slice(0,cut);
    const water=branch(room,req.remembered,prefix,'water');
    const power=branch(room,req.remembered,prefix,'power');
    assert.notDeepEqual(water.visits,power.visits);
    assert(water.water>=2&&water.power===0);
    assert(power.power>=2&&power.water===0);
    assert(water.visits.length<power.visits.length);
    assert.deepEqual(missingEnglish(room),[]);
  }
});

test('the lock is a spaced proposal, preserving introductory and manual reset play',async()=>{
  const req=request(),level=await generateRoom(req);
  assert.equal(level.brief.title.en,'Twin tide lock');
  const first={...req,history:[]};
  const manual={...req,director:{version:1,mode:'reset'}};
  const again={...req,history:[prior,crossing,puzzleHistoryEntry(level.quality,level.brief),crossing]};
  for(const other of [first,manual,again]){
    assert(!directorTarget(other).preferResetFork);
    assert.notEqual((await generateRoom(other)).brief.title.en,level.brief.title.en);
  }
  const repeated={...puzzleHistoryEntry(level.quality,level.brief),title:'Other',pattern:'abcd'};
  const fallback=await generateRoom({...req,history:[repeated]});
  assert.notEqual(fallback.quality.mechanics,level.quality.mechanics);
  assert.equal(fallback.impact.type,'required');
});

test('model guidance offers two different reset routes without invalidating a sound ordinary draft',async()=>{
  const req=request(),messages=[];
  const model=modelFromEnvironment({OSW_MODEL_NAME:'fixture',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    messages.push(JSON.parse(init.body).messages);
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  for(const input of [req,{...req,history:[]}]){
    await model.planPuzzle({...input,target:directorTarget(input)});
  }
  assert.match(messages[0][0].content,/keep water or keep charge/i);
  assert.doesNotMatch(messages[1][0].content,/keep water or keep charge/i);
  const normal=await generateRoom({...req,history:[]});
  let calls=0;
  const accepted=await generateRoom(req,{provider:{
    modelName:'fixture',async planPuzzle(ctx){
      calls++;
      assert(ctx.target.preferResetFork);
      assert(!ctx.feedbackEvidence?.resetPlan?.mustEmptyBeforeReset);
      return normal.design;
    },async draw(){return deviceRecipe;}
  }});
  assert.equal(calls,1);
  assert.equal(accepted.source,'model');
});

test('a remote room solved by exactly the same moves without memory is not a network outage',async()=>{
  const current=replay(demo.room,findPlayableSolution(demo.room,demo.startFact).actions,demo.startFact).state;
  const run={...demo,current},remembered=captureFact(run.room,current,'resource_power');
  const req={...request(),remembered,index:run.index+1,seed:run.seed};
  const events=[];
  const {level,nextRun}=await advanceRun(run,req,{
    async generateRemote(body){
      const candidate=await generateRoom(body);
      const action=candidate.room.objects.find(o=>o.label==='入射镜').actions[0];
      action.when=action.when.filter(([field])=>field!=='power');
      action.add.power=2;
      assert(replay(candidate.room,candidate.solution).state.won);
      return candidate;
    },
    onProgress:e=>events.push(e),generateOffline:body=>generateRoom(body)
  });
  assert.equal(level.impact.type,'required');
  assert.match(events[0].detail,/无需记忆/);
  assert.match(events[0].detailEn,/without the memory/);
  assert.equal(nextRun.verification.collaboration[0].detailEn,events[0].detailEn);
});

test('local checks and request failures have separate bilingual notices that survive recovery',async()=>{
  const current=replay(demo.room,findPlayableSolution(demo.room,demo.startFact).actions,demo.startFact).state;
  const run={...demo,current},remembered=captureFact(run.room,current,'resource_power');
  const req={...request(),remembered,index:run.index+1,seed:run.seed};
  for(const rejected of [false,true]){
    const events=[];
    const {nextRun,level}=await advanceRun(run,req,{
      async generateRemote(body){
        if(rejected)throw Error('private diagnostic');
        return {...await generateRoom(body),solution:[],collaboration:[{detail:'private diagnostic'}]};
      },
      onProgress:e=>events.push(e),generateOffline:body=>generateRoom(body)
    });
    const first=events[0];
    assert.equal(first.stage,'fallback');
    assert.match(first.detail,rejected?/连接中断/:/未通过本地复核/);
    assert.match(first.detailEn,rejected?/Connection interrupted/:/local validation/);
    const trace=nextRun.verification.collaboration;
    assert.equal(trace[0].detail,first.detail);
    assert.equal(trace[0].detailEn,first.detailEn);
    assert.deepEqual(trace,level.collaboration);
    assert(!JSON.stringify(trace).includes('private diagnostic'));
    assert.equal(nextRun.current.values.power,remembered.value);
  }
});

test('live choice preview requires two verified routes and never exposes the winning sequence',async()=>{
  const req=request(),level=await generateRoom(req);
  const {room,solution}=level;
  const {resetOutcomes}=await import('../app/game/reset-outcomes.mjs');
  const prefix=solution.slice(0,solution.findIndex(a=>a.type==='restore'));
  const current=replay(room,prefix,req.remembered).state;
  const snapshot=structuredClone(current);
  const choices=resetOutcomes(room,current);
  for(const field of ['water','power']){
    const {visits,water,power}=branch(room,req.remembered,prefix,field);
    assert.deepEqual(choices[field],{interactions:visits.length,water,power});
  }
  assert.deepEqual(current,snapshot);
  assert.equal(resetOutcomes(room,current,{maxStates:1}),null);
  assert.equal(resetOutcomes(room,makeState(room,req.remembered)),null);
  const ordinary=await generateRoom({...req,history:[]});
  const first=ordinary.solution.findIndex(a=>a.type==='restore');
  assert.equal(resetOutcomes(ordinary.room,replay(ordinary.room,ordinary.solution.slice(0,first),req.remembered).state),null);
});

test('a timed empty-battery follow-up plans an affordable fourth operation before exhausting alternatives',async()=>{
  const req={...request(0,14),seed:538047,
    remembered:{...captureFact(demo.room,demo.current,'resource_power'),value:0},
    history:[
      {...prior,title:'Twin tide lock',profile:'exchange+reset+resource+routing',pattern:'aRabc'},
      {...crossing,title:'Mirror-lake far shore',profile:'exchange+ordering+resource+routing+spatial+timed',pattern:'abbbcde'}
    ]};
  assert.equal(directorTarget(req).factRoute,'timed');
  let record;
  const level=await generateRoom(req,{onDiagnostic:r=>record=r});
  assert(level.quality.minInteractions>=4);
  assert(level.quality.raceWindows>=1);
  assert.equal(level.impact.type,'required');
  assert(replay(level.room,level.solution,req.remembered).state.won);
  assert(record.searchFailures.length<4,record.searchFailures.length+' discarded designs');
});

test('the isolated tide demo carries an actual greenhouse value and checks both finishes',async()=>{
  const {tideRun}=await import('../app/web/offline-demo.mjs');
  const {greenhouse}=await import('../app/game/rooms.mjs');
  const priorWin=replay(greenhouse,findPlayableSolution(greenhouse).actions).state;
  const run=tideRun();
  assert.deepEqual(run.startFact,captureFact(greenhouse,priorWin,'resource_water'));
  assert.equal(run.verification.impact.type,'required');
  assert.equal(run.verification.quality.resetRequired,true);
  const solution=findPlayableSolution(run.room,run.startFact).actions;
  const prefix=solution.slice(0,solution.findIndex(a=>a.type==='restore'));
  for(const field of ['water','power']){
    const result=branch(run.room,run.startFact,prefix,field);
    assert(result[field]>=2);
  }
});
