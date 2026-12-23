// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {advance,findSolution,testConditions} from '../game/engine.mjs';
import {captureFact} from '../game/facts.mjs';
import {planWalk} from '../game/navigation.mjs';
import {cargoOffer} from '../game/director.mjs';

export function builtInFerry(verification){
  const devices=verification?.design?.devices;
  return verification?.source==='offline'&&Array.isArray(devices)&&
    devices.map(d=>d?.key).join('/')==='waterBoat/powerBoat/signal/crane/tester/receipt';
}

// Only the built-in design gives the two jobs these fixed roles.
export function ferryDecision({room,current,verification,puzzleHistory,index}){
  if(!verification?.quality?.ferry||!builtInFerry(verification)||!room.water?.length||current.won)return null;
  const {values}=current;
  const cargo=values[room.water[0][0]];
  if(cargo!==1&&cargo!==2)return null;
  const field=cargo===1?'water':'power';
  const [,,,lift,test]=room.objects.filter(o=>o.actions.length);
  const [first,second]=cargo===1?[lift,test]:[test,lift];
  if(values[field]!==3||!first||!second||!values[first.stateField]||values[second.stateField]||
    second.actions.find(a=>testConditions(a.when,values))?.add[field]!==-1)return null;
  return {field,follow:index<1000000&&cargoOffer(field,puzzleHistory)};
}

export function ferrySnapshot(run){
  const choice=ferryDecision(run);
  if(!choice)return null;
  const {room,current,index,seed,recent,puzzleHistory,assetLibrary}=run;
  return {...choice,room,current,index,seed,recent,puzzleHistory,assetLibrary};
}

// Reproduce the inspector's "walk to device" for each operation. The
// nearest reachable side can be farther from the following station.
function deviceWalk(room,state,actions){
  for(const action of actions){
    if(action.type==='move')continue;
    if(action.type!=='interact')return null;
    const station=room.objects.find(o=>o.id===action.id);
    const walk=station&&planWalk(room,state,station.at,true);
    if(!walk)return null;
    const step=advance(room,walk.arrival,action);
    if(!step.changed)return null;
    state=step.state;
  }
  // Signing while on the exit tile can win immediately.
  return state.won?state:planWalk(room,state,room.exit.at)?.arrival;
}

function delivery({room,current,field},amount){
  const exit={...room.exit,when:[...room.exit.when,[field,'=',amount]]};
  const path=findSolution({...room,exit},null,{initialState:current});
  if(path.status!=='solved')return null;
  // Extra constraints select a goal. Replay on the original board so
  // the player cannot walk through an earlier winning exit.
  let state=current;
  for(const action of path.actions){
    const step=advance(room,state,action);
    if(!step.changed)return null;
    state=step.state;
  }
  if(!state.won||state.values[field]!==amount)return null;
  const end=deviceWalk(room,current,path.actions);
  if(!end?.won||end.values[field]!==amount)return null;
  return {end,steps:path.actions.length,taps:end.turn-current.turn};
}

function estimates(deliveries,continuations){
  const prices=key=>({
    here:deliveries.map(row=>row[key]),
    ...(continuations?{next:continuations.map(row=>row[key])}:{})
  });
  const result=prices('taps');
  if([...deliveries,...(continuations??[])].some(row=>row.steps!==row.taps))result.shortest=prices('steps');
  return result;
}

// Row order throughout is spend one, keep all three. Positive saves turns
// by keeping a full load. Do not compare totals across an unpriced future.
export function turnDifference({here,next}){
  return here[0]+next[0]-here[1]-next[1];
}

export async function compareFerry(snapshot,generateOffline){
  if(!snapshot)return null;
  const deliveries=[delivery(snapshot,2),delivery(snapshot,3)];
  if(deliveries.some(row=>!row))return null;
  const {room,field,follow,seed,index}=snapshot;
  if(!follow)return estimates(deliveries);
  try{
    const {advanceRun}=await import('./progression.mjs');
    generateOffline??=(await import('../game/harness.mjs')).generateRoom;
    const next=[];
    for(const {end} of deliveries){
      const remembered=captureFact(room,end,'resource_'+field);
      const request={protocolVersion:2,qualityVersion:1,index:index+1,seed,remembered,
        director:{version:1,mode:'auto'},generationMode:'offline'};
      const {level,nextRun}=await advanceRun({...snapshot,current:end},request,{generateOffline});
      const proof=level.quality?.cargo;
      const turns=remembered.value===2?proof?.manualTurns:proof?.expressTurns;
      if(proof?.field!==field||turns!==level.solution.length)return estimates(deliveries);
      const finish=deviceWalk(level.room,nextRun.current,level.solution);
      if(!finish?.won)return estimates(deliveries);
      next.push({steps:turns,taps:finish.turn});
    }
    return estimates(deliveries,next);
  }catch{
    return estimates(deliveries);
  }
}
