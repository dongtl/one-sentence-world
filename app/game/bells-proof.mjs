// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {isBeside,testConditions} from './engine.mjs';
import {planWalk} from './navigation.mjs';

export function duetField(room){
  return room.memoryFacts?.find(d=>d.property==='duet'&&d.objectId===room.objects[5]?.id)?.field;
}

// Called only after the ordinary delivery proof, including unpaid retries.
// Check both trips and all accessible strikes, not only the fastest tune.
export function verifyBells(room,fact,graph){
  if(fact?.definition?.field!=='power'||room.objects.length!==6||room.timers.length!==1)return;
  const [,,source,left,right,box]=room.objects,[clock]=room.timers,done=duetField(room);
  const keys=Object.keys(room.fields).filter(k=>!['water','power',clock,done].includes(k));
  const wound=keys.find(k=>room.fields[k].max===1);
  const writes=o=>keys.filter(k=>k!==wound&&o.actions.some(a=>Object.hasOwn(a.set,k)||a.add[k]));
  const a=writes(left),b=writes(right),blue=a[0],gold=b[0];
  if(!done||!wound||keys.length!==3||a.length!==1||b.length!==1||blue===gold||
    [wound,blue,gold,done].some(k=>room.fields[k].start))return;
  const beats=new Set(),launches=new Set();
  for(const {state,edges} of graph.nodes){
    const v=state.values;
    if(v[clock]&&!v[blue]&&!v[gold]&&edges.some(e=>e.action.type==='interact'))beats.add(v[clock]);
  }
  if(beats.size!==2)return;
  const [low,high]=[...beats].sort((x,y)=>x-y),length=room.fields[clock].max;
  const starts=graph.nodes[0].state.values;
  if(starts.water!==3||starts.power!==fact.value)return;
  const endings=new Set(),notes=[[left,blue,gold],[right,gold,blue]];
  for(const {state,edges} of graph.nodes){
    const v=state.values,open=testConditions(room.exit.when,v);
    const actions=edges.filter(e=>e.action.type==='interact');
    const count=Number(!!v[blue])+Number(!!v[gold]);
    if(open!==Boolean(v[done]&&v[wound]))return;
    if(v[done]){
      if(actions.length||v[clock])return;
      if(open){
        if(count!==2||v[blue]+v[gold]!==high+low||v.water!==(v[blue]===high?3:1)||v.power!==4-v.water)return;
        endings.add(v[blue]);
      }
      continue;
    }
    if(v[wound]&&(v.water!==2||v.power!==0))return;
    if(v[clock]){
      if(!v[wound]||count>1)return;
      // The note is the clock BEFORE the tap. Walking and waiting take
      // one beat each. A later unguarded rule must not bypass a miss.
      for(const [bell,own,other] of notes){
        const legal=isBeside(state,bell.at)&&!v[own]&&beats.has(v[clock])&&
          (!v[other]||v[other]+v[clock]===high+low);
        const hit=actions.find(e=>e.action.id===bell.id);
        if(Boolean(hit)!==legal)return;
        if(hit){
          const w=graph.nodes[hit.to].state.values;
          if(w[own]!==v[clock]||w[other]!==v[other]||w[clock]||!w[wound]||w[done])return;
        }
      }
      if(actions.some(e=>![left.id,right.id].includes(e.action.id)))return;
      continue;
    }
    // At rest each edge includes the walk to one reachable operating tile.
    let sent=false,boxed=false;
    for(const e of actions){
      const w=graph.nodes[e.to].state.values;
      if(e.action.id===source.id){
        if(count===2||w[clock]!==length||!w[wound]||w[done]||w[blue]!==v[blue]||w[gold]!==v[gold])return;
        if(!v[wound]&&(v.power!==fact.value||v.water!==3||count))return;
        sent=true;
        launches.add(e.to);
      }else if(e.action.id===box.id){
        if(!count||w[clock]||!w[wound])return;
        if(count===1?(w[blue]||w[gold]||w[done]):(!w[done]||w[blue]!==v[blue]||w[gold]!==v[gold]))return;
        boxed=true;
      }else return;
    }
    if((v[wound]||v.power===fact.value&&v.water===3)&&count<2&&!sent)return;
    if(count&&!boxed)return;
  }
  // An apparent path from some side of #3 does not help a player who
  // launches from a different side. Waiting can reach every later beat.
  for(const index of launches){
    const state=graph.nodes[index].state,v=state.values;
    for(const [bell,own,other] of notes){
      if(v[own])continue;
      const target=v[other]?high+low-v[other]:high;
      const route=planWalk(room,state,bell.at,true);
      if(!route||route.arrival.values[clock]<target)return;
    }
  }
  if(!launches.size||endings.size!==2)return;
  return {clock,wound,blue,gold,done,low,high,length};
}
