// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {seedlingRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {generateRoom,checkDraft} from '../app/game/harness.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {findSolution,findPlayableSolution,makeState,replay,restoreFact,advance} from '../app/game/engine.mjs';
import {planWalk,walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {resetOutcomes} from '../app/game/reset-outcomes.mjs';
import {checkDeliverySnapshots,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {proceduralDrawings,synthesizePuzzle} from '../app/game/puzzle-synthesis.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';

// The last three rooms before #17 on a real, continuously retained battery run.
const prior=[
  ['9717098298963372','5ae9076f4aaed87b','ordering+reset+resource+timed','aRbcd','Pressure reconstruction room','reset'],
  ['70412ec08af08588','87cb9ee62eec76ea','exchange+resource+routing','abcbde','Starlight loom','routing'],
  ['da830de2598df12e','71ab2985f334599d','ordering+resource+spatial+timed','abcd','Mirror-lake far shore','crossing']
].map(([mechanics,strategy,profile,pattern,title,family])=>({v:1,mechanics,strategy,profile,pattern,title,family,
  interactions:4,decisions:4,tier:4,productionChain:false}));
const start=seedlingRun(29013);
const token=captureFact(start.room,start.current,'resource_power');
const req={index:16,seed:29013,protocolVersion:2,qualityVersion:1,generationMode:'offline',
  director:{version:1,mode:'auto'},remembered:{...token,value:2},history:prior};
const ctx={...req,target:directorTarget(req)};
// Rebuild the original one-way program with both replacement offers disabled.
const before=()=>synthesizePuzzle({...ctx,attempt:4,target:{...ctx.target,avoidLinearReset:false,avoidChargeReplay:false}});
function checked(program,c){
  const plan=compilePuzzle(program,c);
  const room={...plan.room,assets:proceduralDrawings(plan.briefs,c)};
  return {...checkDraft(room,c.remembered,[],{protocolVersion:2,library:plan.library,
    plan:{technique:'generated',requireMemory:true}}),brief:plan.brief,aliases:plan.aliases};
}
test('the fifth proposal at room 17 replaces a single-choice timed reset with two real trips',async()=>{
  assert.equal(before().devices[0].key,'reservoir');
  const level=await generateRoom(req);
  assert.equal(level.room.title,'彗星快照');
  const split=level.solution.findIndex(a=>a.type==='restore');
  assert(split>0);
  assert(resetOutcomes(level.room,replay(level.room,level.solution.slice(0,split),req.remembered).state));
  assert.equal(level.impact.type,'required');
  assert.equal(level.quality.pattern,'aRbcdb');
});
test('repeated visits trigger the offer even when renamed, with a rest between comets',()=>{
  const [a,b,c]=prior;
  const offered=(history,mode='auto')=>!!directorTarget({...req,history,director:{version:1,mode}}).avoidLinearReset;
  assert(offered([{...a,title:'Dust'},b,c]));
  assert(!offered([b,c]));
  assert(!offered([a,...Array(8).fill(b)]));
  assert(!offered([a,b,c],'timed'));
  assert(!offered([a,{...b,title:'Comet snapshots'},c]));
  assert(!directorTarget({...req,director:undefined}).avoidLinearReset);
});
test('room 25 compares a non-reset alternative after the comet even when the visit letters differ',async()=>{
  const history=[{...prior[2],profile:'ordering+resource+routing+spatial',pattern:'abcbde'},
    {...prior[0],profile:'reset+resource+routing+timed',title:'Comet snapshots',pattern:'aRbcdb'}];
  const level=await generateRoom({...req,index:24,history,remembered:{...token,value:3}});
  assert(!level.quality.resetRequired,level.room.title);
  assert(level.quality.raceWindows>0);
});
test('a simulated designer must change the repeated job and can choose the comet tracks',async()=>{
  const draft=before();
  draft.title={zh:'新任务',en:'New job'};
  const old=checked(draft,ctx);
  assert.throws(()=>reviewPuzzle(old.room,req.remembered,old.solution,ctx),/reset.*charge/i);
  let n=0;
  const level=await generateRoom({...req,generationMode:'ai'},{provider:{modelName:'fixture',
    async planPuzzle({feedback}){
      if(n++===0)return draft;
      assert.match(feedback,/reset.*charge/i);
      return {comet:{water:'57',power:'76'}};
    },async draw(){return deviceRecipe}
  }});
  assert.equal(n,2);assert.equal(level.source,'model');
  assert.equal(level.room.title,'彗星快照');
  const previous={...start,index:req.index-1,puzzleHistory:prior,
    current:{...start.current,values:{...start.current.values,power:req.remembered.value}}};
  const receive=candidate=>advanceRun(previous,{...req,generationMode:'ai'},{
    generateRemote:async()=>candidate,generateOffline:b=>generateRoom(b)
  });
  assert.equal((await receive(level)).level.source,'model');
  const replaced=await receive({...level,...old,design:draft});
  assert.equal(replaced.level.source,'offline');
  assert.equal(replaced.level.room.title,'彗星快照');
  let prompt;
  const mock=modelFromEnvironment({OSW_MODEL_NAME:'mock',OSW_MODEL_URL:'https://fixture.invalid/mock'},async(_,init)=>{
    prompt=JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}));
  });
  await mock.planPuzzle(ctx);
  assert.match(prompt,/"comet"/);
});

const visit=(room,s,n)=>walkDevices(room,s,[room.objects[n-1]]);
test('the shutter clock consumes both reserves, so cancel a losing reset and retry at #4',async()=>{
  const {cometRun}=await import('../app/web/offline-demo.mjs');
  const {cometChart}=await import('../app/game/puzzle-comet.mjs');
  const {resetWarning}=await import('../app/web/presentation.mjs');
  const run=cometRun(),{room,verification}=run;
  const split=visit(room,run.current,3);
  const s=visit(room,restoreFact(room,split,captureFact(room,split,'resource_power')),4);
  for(const key of ['resource_water','resource_power']){
    const fact=captureFact(room,s,key);
    const warning=lang=>resetWarning(room,fact,verification,lang,undefined,s,null,null,cometChart(run));
    assert.match(warning('en'),/Cancel.*#4/);
    assert.match(warning('zh-CN'),/取消.*4 号/);
  }
});
test('saved exposure time and undo survive, false completion and stale lens labels do not',async()=>{
  const {cometRun}=await import('../app/web/offline-demo.mjs');
  const {loadSavedRun}=await import('../app/web/saves.mjs');
  const {cometChart}=await import('../app/game/puzzle-comet.mjs');
  const run=cometRun(),{room}=run,chart=cometChart(run),f=chart.fields;
  const split=visit(room,run.current,3);
  const reset=restoreFact(room,split,captureFact(room,split,'resource_power'));
  const armed=visit(room,reset,4);
  run.undoHistory=[armed];
  run.current=advance(room,armed,{type:'wait'}).state;
  const saved=()=>loadSavedRun({getItem:()=>JSON.stringify(run)},{greenhouse:start.room,freshRun:()=>assert.fail('lost run')});
  room.objects[6].label='坏镜头';
  room.translations.en['坏镜头']='Bad lens';
  run.verification.brief.challenge.en='Wrong schedule';
  const loaded=saved().run;
  assert.deepEqual(loaded.current,run.current);
  assert.deepEqual(loaded.undoHistory,[armed]);
  assert.equal(loaded.room.objects[6].label,'东镜');
  assert.equal(loaded.verification.brief.challenge.en,chart.brief.challenge.en);
  run.current.values[f.album]=1;run.current.values[f.shots]=2;
  const fixed=saved();
  assert(fixed.needsBackup);
  assert.deepEqual(fixed.run.current,armed);
});
test('two real timed photos per route, free retries, no alternative starting or receipt shortcut',async()=>{
  const {cometPuzzle,tracks,cometChart}=await import('../app/game/puzzle-comet.mjs');
  assert.equal(tracks.length,4);
  for(const value of [0,1,2,3])for(const spec of tracks){
    const fact={...req.remembered,value},c={...ctx,remembered:fact};
    const {room,solution,aliases:f,impact}=checked(cometPuzzle(c,spec),c);
    const run={room,startFact:fact,index:c.index,seed:c.seed},chart=cometChart(run);
    assert(chart);
    assert.notDeepEqual(chart.water.map(s=>s.beat),chart.power.map(s=>s.beat),'each route needs its own timing');
    assert.deepEqual(missingEnglish(room),[]);
    assert.equal(impact.type,'required');
    const proof=reviewPuzzle(room,fact,solution,c);
    assert(proof.resetRequired&&proof.raceWindows===1&&proof.minInteractions===5);
    assert.equal(findSolution(room,fact).status,'unsolved');
    assert.equal(findPlayableSolution(room).status,'unsolved');
    const split=visit(room,makeState(room,fact),3);
    const choices=resetOutcomes(room,split);
    assert.deepEqual(choices,{water:{interactions:4,water:3,power:1},power:{interactions:4,water:1,power:3}});
    const {graph}=checkDeliverySnapshots(room,fact,split,[],true);
    assert(graph.exhaustive);
    for(const [i,{state:s}] of graph.nodes.entries()){
      const v=s.values;
      if(v[f.track])assert(Number.isFinite(graph.distanceWithoutReset[i]),'a free retry is always available');
      if(s.won){
        assert.equal(v[f.shots],2);assert.equal(v[f.album],1);
        assert.deepEqual([v.water,v.power],v[f.track]===1?[3,1]:[1,3]);
      }
    }
    for(const key of ['power','water']){
      let from=4,remaining=12;
      for(const {station,beat} of chart[key]){
        const [x,y]=room.objects[from-1].at;
        for(const [u,v] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){
          if(room.objects.some(o=>o.at[0]===u&&o.at[1]===v))continue;
          const steps=planWalk(room,{...split,x:u,y:v},room.objects[station-1].at,true).actions.length;
          assert(remaining-steps>=beat,'#'+from+' from '+[u,v]+' to #'+station+' has '+(remaining-steps)+' at '+beat);
        }
        remaining=beat-1;from=station;
      }
      const kept=captureFact(room,split,'resource_'+key),reset=restoreFact(room,split,kept);
      let s=visit(room,reset,4);
      const launched=s.values;
      const wait=()=>{s=advance(room,s,{type:'wait'}).state};
      assert.equal(launched[f.clock],12);
      for(const [i,{station,beat}] of chart[key].entries()){
        assert.equal(station,Number(spec[key][i]));
        const begin=s;
        s=planWalk(room,s,room.objects[station-1].at,true).arrival;
        assert(s.values[f.clock]>=beat);
        while(s.values[f.clock]>beat)wait();
        const onTime=s;
        wait();assert(!visit(room,s,station));
        while(s.values[f.clock])wait();
        assert.deepEqual(visit(room,s,4).values,launched);
        s=visit(room,onTime,station);
        assert.equal(s.values[f.shots],i+1);
        assert.equal(s.values[f.clock],i?0:beat-1);
        assert(!visit(room,begin,i?Number(spec[key][0]):Number(spec[key][1])));
      }
      const sealed=visit(room,s,4);
      assert(walkToExit(room,sealed)?.won);
      const album=captureFact(room,sealed,room.memoryFacts.at(-1).id);
      assert(!walkToExit(room,restoreFact(room,sealed,album))?.won);
    }
    room.objects[4].actions[0].when.pop();
    assert(!cometChart(run));
  }
});
test('comet recipes cannot change the clock, omit a telescope, or claim an unoffered challenge',async()=>{
  const {expandComet,tracks}=await import('../app/game/puzzle-comet.mjs');
  const comet=tracks[0];
  for(const proposal of [null,[],{comet:null},{comet,exit:[]},{comet:{...comet,time:11}},
    {comet:{water:'57',power:'75'}},{comet:{water:57,power:'76'}}])
    assert.throws(()=>expandComet(proposal,ctx),/comet/i);
  for(const bad of [{director:{version:1,mode:'timed'}},{target:{...ctx.target,avoidLinearReset:false}},
    {target:{...ctx.target,factRoute:'routing'}}])assert.throws(()=>expandComet({comet},{...ctx,...bad}),/comet/i);
});
