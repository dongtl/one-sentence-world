// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {makeState,restoreFact,testConditions} from './engine.mjs';
import {captureFact} from './facts.mjs';
import {walkDevices,walkToExit} from './navigation.mjs';

// Both predictions must start at the SAME reachable state, use genuine
// one-fact restores, and work through the inspector's nearest-side walks.
// The five program roles have stable order but no prescribed IDs or labels.
export function verifyBeacon(room,fact,graph){
  if(fact?.definition?.field!=='water'||fact.value!==3||!room.water?.length||room.timers.length||
    room.objects.length!==7||room.grid.some(row=>!['#','~'].includes(row[4])))return;
  const [boat,tower,wheel,net,pier]=room.objects.slice(2);
  if([boat,wheel,net].some(o=>o.at[0]>=4)||[tower,pier].some(o=>o.at[0]<=4)||
    room.start[0]>=4||room.exit.at[0]<=4)return;
  const light=room.memoryFacts.find(d=>d.type==='boolean'&&d.objectId===tower.id);
  if(!light||light.field!==tower.stateField||room.fields[light.field].start!==0)return;
  const open=state=>testConditions(room.water,state.values);
  const balance=(state,w,p,lit)=>state&&state.values.water===w&&state.values.power===p&&state.values[light.field]===lit;
  const start=makeState(room,fact);
  if(!balance(start,3,3,0)||open(start))return;
  const sailing=walkDevices(room,start,[boat]);
  if(!balance(sailing,3,2,0)||!open(sailing))return;
  const fork=walkDevices(room,sailing,[tower]),amount=fork?.values.water;
  if(![1,2].includes(amount)||!balance(fork,amount,0,1)||fork.x<=4||open(fork))return;
  const keep=id=>restoreFact(room,fork,captureFact(room,fork,id));
  const water=keep('resource_water'),beacon=keep(light.id),empty=keep('resource_power');
  if(!balance(water,amount,3,0)||!balance(beacon,0,3,1)||open(water)||open(beacon)||
    Number.isFinite(graph.distance[graph.indexOf(empty)]))return;
  const hydro=walkDevices(room,water,[wheel]),fog=walkDevices(room,beacon,[net]);
  if(!balance(hydro,0,3,0)||!balance(fog,3,0,1)||!open(hydro)||!open(fog))return;
  const relit=walkDevices(room,hydro,[tower]);
  if(!balance(relit,0,3,1)||relit.x<=4)return;
  const batteryEnd=walkDevices(room,relit,[pier]),tankEnd=walkDevices(room,fog,[pier]);
  if(!balance(batteryEnd,0,3,1)||!balance(tankEnd,3,0,1)||
    !walkToExit(room,batteryEnd)?.won||!walkToExit(room,tankEnd)?.won)return;

  // Dry walks cannot change values. Reject extra actions or premature exits,
  // even from reachable alternate restores and after unlocking the pier.
  const key=graph.valuesKey;
  const stages=new Map([[start,boat],[sailing,tower],[water,wheel],[beacon,net],[hydro,tower],[relit,pier],[fog,pier]]
    .map(([state,device])=>[key(state),device]));
  const ends=new Set([key(batteryEnd),key(tankEnd)]);
  if(stages.size!==7||stages.has(key(fork))||ends.has(key(fork)))return;
  for(const {state} of graph.nodes){
    const expected=stages.get(key(state)),finished=ends.has(key(state));
    if(finished!==testConditions(room.exit.when,state.values)||finished&&expected)return;
    for(const device of room.objects){
      if((device===expected)!==device.actions.some(a=>testConditions(a.when,state.values)))return;
    }
  }
  return {water:amount,light:light.id};
}
