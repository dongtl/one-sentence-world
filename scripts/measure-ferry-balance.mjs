// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// The original 96 maps or a second set with different seeds and stages.
// No provider, API server, player files or browser storage are involved.
import assert from 'node:assert/strict';
import {generateRoom} from '../app/game/harness.mjs';
import {makeState,advance} from '../app/game/engine.mjs';
import {planWalk} from '../app/game/navigation.mjs';
import {puzzleHistoryEntry} from '../app/game/puzzle-quality.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {gardenRun} from '../app/web/offline-demo.mjs';
import {compareFerry,ferrySnapshot,turnDifference} from '../app/web/ferry-tradeoff.mjs';

const independent=process.argv.includes('--holdout'),maps=independent?48:96;
const common={protocolVersion:2,qualityVersion:1,director:{version:1,mode:'auto'},generationMode:'offline'};
const base=gardenRun(),rows=[];
async function crossing(i){
  const value=i%4,index=independent?4+(i*37)%83:10;
  const seed=independent?(Math.imul(i+1,0x9e3779b1)^0xd15ea5e)>>>0:97542+18638*Math.floor(i/4)+value;
  const startFact={...base.startFact,value};
  const history=[0,1].map(()=>({...base.puzzleHistory[0],family:'sequence',profile:value<2?'reset+resource':'resource+ordering'}));
  const level=await generateRoom({...common,seed,index,remembered:startFact,history,library:{}});
  assert(level.quality.ferry,'No crossing for seed '+seed);
  return {room:level.room,seed,index,startFact,verification:level,assetLibrary:level.room.assets,recent:[level.signature],
    puzzleHistory:[...history,puzzleHistoryEntry(level.quality,level.brief)]};
}

// Independent of the placement scorer. Click the stations in order, then
// check the real transition and the subsequent win against the preview.
function visit(room,current,objects){
  for(const object of objects){
    if(current.won&&object===room.exit)continue;
    const path=planWalk(room,current,object.at,object!==room.exit);
    assert(path);
    current=path.arrival;
    if(object===room.exit)continue;
    const step=advance(room,current,{type:'interact',id:object.id});
    assert(step.changed);
    current=step.state;
  }
  return current;
}
async function measure(run,field){
  const {room,seed,index,startFact}=run;
  const [water,power,signal,lift,test,sign]=room.objects.slice(2);
  const initial=makeState(room,startFact),home=field==='water';
  const switchFirst=initial.values[signal.stateField]!==Number(!home);
  const choice=visit(room,initial,[home?water:power,...(switchFirst?[signal]:[]),home?lift:test]);
  const preview=await compareFerry(ferrySnapshot({...run,current:choice}));
  assert(preview?.next,'Missing follow-up '+seed+' '+field);
  const here=[],next=[];
  let reference;
  for(const amount of [2,3]){
    const end=visit(room,choice,[...(amount===2?[]:[signal]),home?test:lift,sign,room.exit]);
    assert(end.won&&end.values[field]===amount);
    const remembered=captureFact(room,end,'resource_'+field);
    const {nextRun,level}=await advanceRun({...run,current:end},{...common,seed,index:index+1,remembered},
      {generateOffline:body=>generateRoom(body)});
    assert(level.quality.cargo);
    if(reference)assert.deepEqual(level.room,reference);
    reference=level.room;
    const jobs=level.solution.filter(a=>a.type==='interact').map(a=>level.room.objects.find(o=>o.id===a.id));
    const done=visit(level.room,nextRun.current,[...jobs,level.room.exit]);
    assert(done.won);
    here.push(end.turn-choice.turn);next.push(done.turn);
  }
  assert.deepEqual(here,preview.here);assert.deepEqual(next,preview.next);
  assert(here[0]<here[1],'Paying must save time here, seed '+seed+' '+field);
  return {seed,index,value:startFact.value,field,here,next,delta:turnDifference({here,next})};
}
for(let i=0;i<maps;i++){
  const run=await crossing(i);
  rows.push(await measure(run,'water'),await measure(run,'power'));
}
const full=rows.filter(r=>r.delta>0).length,quick=rows.filter(r=>r.delta<0).length;
const split=rows.filter((row,i)=>i%2===0&&row.delta*rows[i+1].delta<0).length;
const report={maps,decisions:rows.length,full,quick,tie:rows.length-full-quick,split,
  savings:[...new Set(rows.map(r=>r.next[0]-r.next[1]))].sort((a,b)=>a-b)};
console.log(JSON.stringify(process.argv.includes('--details')?{report,rows}:report));
assert(split>=maps/2,'Fewer than half the crossings favor different choices');
