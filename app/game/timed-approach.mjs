// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {advance,testConditions} from './engine.mjs';

const writes=(a,k)=>Object.hasOwn(a.set,k)||Object.hasOwn(a.add,k);

// Recognize three mandatory, one-shot operations by their compiled rules.
// A different timer writer, a choice of branches or an exact beat would
// require a player decision. Never infer a chain from station numbers.
export function timedChain(room){
  if(room.timers.length!==1||room.exit.when.length!==1||room.grid.some(row=>row.includes('~')))return;
  const [clock]=room.timers;
  const devices=room.objects.filter(o=>o.actions.length);
  if(devices.some(o=>o.actions.length!==1))return;
  const rule=o=>o.actions[0];
  const starters=devices.filter(o=>writes(rule(o),clock));
  if(starters.length!==1)return;
  const [start]=starters;
  if(!(rule(start).set[clock]>0))return;
  const timed=devices.filter(o=>rule(o).when.some(([k])=>k===clock));
  if(timed.length!==2||timed.includes(start))return;
  for(const o of timed){
    const guards=rule(o).when.filter(([k])=>k===clock);
    if(guards.length!==1||guards[0][1]!=='>='||guards[0][2]!==1)return;
  }
  const requires=(next,o)=>next.some(([key,op,n])=>op==='='&&n===1&&
    room.fields[key].max===1&&room.fields[key].start===0&&rule(o).set[key]===1&&
    rule(o).when.some(([k,test,v])=>k===key&&test==='='&&v===0)&&
    devices.every(other=>other===o||!writes(rule(other),key)));
  const finish=timed.find(o=>requires(room.exit.when,o));
  if(!finish)return;
  const middle=timed.find(o=>o!==finish);
  if(requires(rule(finish).when,middle)&&requires(rule(middle).when,start))
    return {start,middle,finish};
}

// Walk only to the player's current selection. Later actions are simulated
// against the actual arrival state, including the cost of each operation.
export function timedApproach(room,state,device,nearest,chain,sides){
  if(!chain||!nearest||device!==chain.start&&device!==chain.middle)return nearest;
  const operate=(o,s)=>{
    const step=advance(room,s,{type:'interact',id:o.id});
    return step.changed?step.state:null;
  };
  const finishes=s=>{
    const arrival=sides(room,s,chain.finish).next().value?.arrival;
    const end=arrival&&operate(chain.finish,arrival);
    return end&&testConditions(room.exit.when,end.values);
  };
  const feasible=arrival=>{
    const after=operate(device,arrival);
    if(!after)return false;
    if(device===chain.middle)return finishes(after);
    for(const route of sides(room,after,chain.middle)){
      const staged=operate(chain.middle,route.arrival);
      if(staged&&finishes(staged))return true;
    }
    return false;
  };
  if(!testConditions(device.actions[0].when,nearest.arrival.values)||feasible(nearest.arrival))return nearest;
  for(const route of sides(room,state,device)){
    if(route.arrival.x===nearest.arrival.x&&route.arrival.y===nearest.arrival.y)continue;
    if(!feasible(route.arrival))continue;
    // A manually chosen standing square must keep its Operate button.
    if(!nearest.actions.length)return {...nearest,reposition:route};
    const [x,y]=device.at,at=route.arrival;
    const side=at.x<x?'left':at.x>x?'right':at.y<y?'top':'bottom';
    return {...route,timedApproach:side};
  }
  return nearest;
}
