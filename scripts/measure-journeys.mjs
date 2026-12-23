// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Compare the two real choices at each exit. Never read player data.
import assert from 'node:assert/strict';
import {depotRun,echoRun,balanceRun,prismRun,pollenRun,winterRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {listMemoryFacts} from '../app/game/facts.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';
import {generateRoom} from '../app/game/harness.mjs';

const totals={pairs:0,rooms:0,distinctPatterns:0,jobs:{},maxRejected:0};
function won(run,solution=findPlayableSolution(run.room,run.startFact).actions){
  const current=replay(run.room,solution,run.startFact).state;
  assert(current.won);
  return {...run,current};
}
async function play(run,remembered){
  let failures=[];
  try{
    const {level,nextRun}=await advanceRun(run,{protocolVersion:2,qualityVersion:1,index:run.index+1,
      seed:run.seed,remembered,director:{version:1,mode:'auto'},generationMode:'offline'},{
      generateOffline:request=>generateRoom(request,{onDiagnostic:r=>{failures=r.searchFailures}})
    });
    assert.equal(level.impact.type,'required');
    assert.equal(nextRun.room.objects[2].id,remembered.definition.objectId);
    assert(level.solution.some(a=>a.type==='interact'&&a.id===remembered.definition.objectId));
    assert(!nextRun.puzzleHistory.some(row=>row.deviceChoice));
    assert(nextRun.puzzleHistory.length<=20);
    totals.maxRejected=Math.max(totals.maxRejected,failures.length);
    return won(nextRun,level.solution);
  }catch(error){
    console.error(run.seed,run.index,remembered.definition.property,
      run.puzzleHistory.map(r=>[r.title,r.profile]),[...new Set(failures.map(f=>f.reason))].slice(0,10));
    throw error;
  }
}
const choices=run=>listMemoryFacts(run.room,run.current).filter(f=>f.definition.type==='boolean');
async function compare(run){
  const paths=[];
  for(const fact of choices(run)){
    const next=await play(run,fact);
    const job=next.verification.quality.journey;
    assert(job&&job!==run.verification.quality.journey);
    totals.jobs[job]=(totals.jobs[job]??0)+1;
    paths.push(next);
  }
  const [a,b]=paths.map(p=>p.verification.quality);
  assert.notEqual(a.journey,b.journey);
  assert.notEqual(a.mechanics,b.mechanics);
  assert.notEqual(paths[0].room.title,paths[1].room.title);
  if(a.pattern!==b.pattern)totals.distinctPatterns++;
  totals.pairs++;
  totals.rooms+=2;
  return paths;
}
for(const demo of [prismRun,pollenRun,winterRun]){
  const run=won(await demo());
  for(const fact of choices(run)){
    const next=await play(run,fact);
    assert(next.verification.quality.deviceRoute);
    await compare(next);
  }
}
for(const [i,demo] of [depotRun,echoRun,balanceRun].entries()){
  let run=won(demo());
  const jobs=new Set();
  for(let n=0;n<25;n++){
    const pair=await compare(run);
    run=pair[i<2?i:n%2];
    jobs.add(run.verification.quality.journey);
  }
  assert.equal(run.puzzleHistory.length,20);
  if(i<2)assert.equal(jobs.size,3);
  console.log(demo.name,run.index,[...jobs],totals.maxRejected);
}
console.log(JSON.stringify(totals));
