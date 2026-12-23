// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Exercise the browser's level transition in memory. No server, player save,
// environment file, network, or model is needed.
import assert from 'node:assert/strict';
import {findPlayableSolution,findSolution,replay} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {resetOutcomes} from '../app/game/reset-outcomes.mjs';
import {tideLockTitle} from '../app/game/puzzle-tide.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {echoRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';

const sample=[
  ['power',20261204],['power',781045],['power',29011],['power',930217],
  ['water',20261204],['water',29011],['mixed',20032],['mixed',904776],
  ['power',875813],['power',353414],['water',93711],['mixed',538047]
];
const holdout=[
  ['mixed',407721],['power',716821],['water',760654],
  ['power',899097],['mixed',454272],['water',813821]
];
const cycle=['water','power','power','water','power'];

async function play(field,seed){
  const start=echoRun();
  const solution=findPlayableSolution(start.room,start.startFact);
  let run={...start,seed,current:replay(start.room,solution.actions,start.startFact).state};
  const rows=[];
  for(let i=0;i<20;i++){
    const resource=field==='mixed'?cycle[i%cycle.length]:field;
    const remembered=captureFact(run.room,run.current,'resource_'+resource);
    const {nextRun,level}=await advanceRun(run,{remembered,index:run.index+1,seed,
      protocolVersion:2,qualityVersion:1,generationMode:'offline',director:{version:1,mode:'auto'}},
      {generateOffline:body=>generateRoom(body)});
    const result=replay(nextRun.room,level.solution,nextRun.startFact);
    assert(result.valid&&result.state.won);
    assert(!replay(nextRun.room,level.solution).state.won);
    const withoutMemory=findPlayableSolution(nextRun.room);
    assert.equal(withoutMemory.status,'unsolved',field+' / '+seed+' / room '+nextRun.index);
    assert.equal(level.impact.type,'required');
    assert.equal(level.impact.baselineMoves,null);
    assert.deepEqual(missingEnglish(nextRun.room),[]);
    assert(level.quality.exhaustive&&level.quality.pattern);
    const firstReset=level.solution.findIndex(action=>action.type==='restore');
    const prepared=firstReset<0?null:replay(nextRun.room,level.solution.slice(0,firstReset),nextRun.startFact).state;
    const outcomes=prepared&&resetOutcomes(nextRun.room,prepared);
    if(level.brief.title.en===tideLockTitle.en){
      assert(level.quality.resetRequired&&outcomes,'Tide lock requires two verified finishes');
      assert(outcomes.water.water>=2&&outcomes.power.power>=2);
    }
    const trades=nextRun.verification.factRoute==='exchange';
    if(trades){
      const {room}=level;
      for(const field of ['water','power']){
        const goal=level.quality.tradeFinishes[field];
        const exit={...room.exit,when:[...room.exit.when,['water','=',goal.water],['power','=',goal.power]]};
        const route=findSolution({...room,exit},remembered);
        assert.equal(route.status,'solved');
        const finish=replay(room,route.actions,remembered);
        assert(finish.valid&&finish.state.won);
        assert.deepEqual([finish.state.values.water,finish.state.values.power],[goal.water,goal.power]);
      }
    }
    const firstId=level.solution.find(a=>a.type==='interact')?.id;
    rows.push({reset:firstReset>=0,fork:Boolean(outcomes),trades,
      lift:level.room.objects.find(o=>o.id===firstId)?.label==='水道升降机',
      title:level.brief.title.en,pattern:level.quality.pattern,chain:level.quality.productionChain,
      required:withoutMemory.status==='unsolved'});
    run={...nextRun,current:result.state};
  }
  const pairs=key=>rows.filter((row,i)=>i&&row[key]&&row[key]===rows[i-1][key]).length;
  return {rooms:rows.length,required:rows.filter(row=>row.required).length,
    resetRooms:rows.filter(row=>row.reset).length,twoFinishes:rows.filter(row=>row.fork).length,
    dualTrades:rows.filter(row=>row.trades).length,liftFirst:rows.filter(row=>row.lift).length,consecutiveLifts:pairs('lift'),
    adjacent:rows.length-1,matchingVisits:pairs('pattern'),
    matchingTitles:pairs('title'),consecutiveProduction:pairs('chain')};
}

const [flag,...extra]=process.argv.slice(2);
const cases=flag==='--all'?sample:flag==='--holdout'?holdout:flag===undefined?[sample[4]]:null;
if(!cases||extra.length)throw new Error('Usage: node scripts/measure-variety.mjs [--all | --holdout]');
const totals={};
for(const [field,seed] of cases){
  const counts=await play(field,seed);
  for(const [key,value] of Object.entries(counts))totals[key]=(totals[key]??0)+value;
  console.log(JSON.stringify({field,seed,...counts}));
}
console.log(JSON.stringify({runs:cases.length,...totals}));
