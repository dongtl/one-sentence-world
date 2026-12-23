// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {makeState,testConditions} from './engine.mjs';
import {walkDevices,walkToExit} from './navigation.mjs';

// Measure the advertised costs using the same nearest-side walks as the
// player. The relay is a commitment, not an optional stop on the short route.
export function verifyPulse(room,fact,graph){
  if(fact?.definition?.field!=='power'||fact.value!==3||room.timers.length!==1||
    room.objects.length!==7||room.grid.some(row=>row.includes('~')))return;
  const [send,direct,relay,far,sign]=room.objects.slice(2);
  if(room.objects.slice(0,2).some(o=>o.actions.length))return;
  const [clock]=room.timers;
  const initial=makeState(room,fact);
  const launch=walkDevices(room,initial,[send]);
  if(!launch||launch.values.power!==2||launch.values.water!==initial.values.water)return;
  const turns=launch.values[clock];
  const hop=walkDevices(room,launch,[relay]);
  if(!hop||!hop.values[clock])return;
  const one=walkDevices(room,launch,[direct]),two=walkDevices(room,hop,[far]);
  function delivered(state,slack){
    if(!state||state.values[clock]||state.turn-launch.turn!==turns-slack)return;
    const signed=walkDevices(room,state,[sign]);
    if(!walkToExit(room,signed)?.won)return;
    const {water,power}=signed.values;
    if(Math.max(water,power)!==3||Math.min(water,power)!==1||
      state.values.water!==water||state.values.power!==power)return;
    return {cost:turns-slack,water,power};
  }
  const a=delivered(one,2),b=delivered(two,1);
  if(!a||!b||a.water===b.water)return;

  // Derive the allowed changes from the witnesses. Check every reachable
  // position and clock tick between them, including a missed second leg.
  // Voluntary one-fact restores are separate from free retries.
  const id=state=>graph.valuesKey({values:{...state.values,[clock]:0}});
  const start=id(initial),live=id(launch),via=id(hop),short=id(one),long=id(two);
  if(new Set([start,live,via,short,long]).size!==5)return;
  const queue=new Set([0]);
  for(const index of queue){
    const {state,edges}=graph.nodes[index];
    if(!Number.isFinite(graph.distanceWithoutReset[index]))return;
    const tick=state.values[clock],phase=id(state);
    const done=testConditions(room.exit.when,state.values);
    const choices=done?[]:phase===start?[send]:phase===short||phase===long?[sign]:
      !tick?[send]:phase===live?[direct,relay]:[far];
    for(const device of room.objects.slice(2)){
      if(choices.includes(device)!==device.actions.some(a=>testConditions(a.when,state.values)))return;
    }
    for(const edge of edges){
      if(edge.action.type==='restore')continue;
      queue.add(edge.to);
      if(edge.action.type!=='interact')continue;
      const after=graph.nodes[edge.to].state,device=edge.action.id;
      if(device===send.id){
        if(id(after)!==live||after.values[clock]!==turns||after.x!==launch.x||after.y!==launch.y)return;
      }else if(device===relay.id){
        if(id(after)!==via||after.values[clock]!==tick-1)return;
      }else if(device===sign.id){
        if(!testConditions(room.exit.when,after.values)||after.values[clock]||
          after.values.water!==state.values.water||after.values.power!==state.values.power)return;
      }else if(id(after)!==(device===direct.id?short:long)||after.values[clock])return;
    }
  }
  return {turns,direct:a,relay:b};
}
