// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {needsEdge} from './puzzle-graph.mjs';
import {testConditions} from './engine.mjs';

export function ceramicField(room){
  return room.memoryFacts?.find(d=>d.objectId===room.objects[2]?.id&&d.property==='glazed')?.field;
}

// Read actual reachable transitions, including those off the winning
// replay. A label or a pair of attractive but disconnected goals is not
// evidence of a wheel that can be corrected after an overshoot.
export function verifyKiln(room,fact,graph,ends){
  if(!ends||fact?.definition?.field!=='water'||room.objects.length!==5)return;
  const [,,oven,blue,gold]=room.objects;
  const fired=ceramicField(room);
  const other=Object.keys(room.fields).filter(id=>!['water','power',fired].includes(id));
  const dial=other.find(id=>room.fields[id].max>=4),lit=other.find(id=>room.fields[id].max===1);
  if(!fired||!lit||!dial||other.length!==2||[fired,dial,lit].some(id=>room.fields[id].start))return;
  const period=room.fields[dial].max+1;
  const start=graph.nodes[0].state.values;
  if(start.water+start.power!==3)return;
  const marks={},steps={},positions=new Set();
  for(const {state,edges} of graph.nodes){
    const v=state.values,open=testConditions(room.exit.when,v);
    const actions=edges.filter(e=>e.action.type==='interact');
    // A reset may keep the ceramic, but never the fire as a second fact.
    // Include cold pieces and longer paths in the lock and exit checks.
    if(Boolean(v[fired]&&v[lit])!==open)return;
    if(v[fired]){
      if(actions.length)return;
      if(open){
        const key=v.water>=2?'water':'power';
        if(v.water!==ends[key].water||v.power!==ends[key].power||
          (marks[key]!==undefined&&marks[key]!==v[dial]))return;
        marks[key]=v[dial];
      }
      continue;
    }
    if(!v[lit]){
      for(const e of actions){
        const w=graph.nodes[e.to].state.values;
        if(e.action.id!==oven.id||!w[lit]||w[fired]||w[dial]||w.water!==start.water||w.power!==start.power||
          w.water!==v.water||w.power!==v.power)return;
      }
      continue;
    }
    if(v.water+v.power!==3)return;
    positions.add(v.water*period+v[dial]);
    const usable=new Set();
    for(const e of actions){
      const w=graph.nodes[e.to].state.values,id=e.action.id;
      if(id===oven.id){
        if(!w[lit]||!w[fired]||w[dial]!==v[dial]||w.water!==v.water||w.power!==v.power)return;
        continue;
      }
      const delta=id===blue.id?1:id===gold.id?-1:0;
      const step=(w[dial]-v[dial]+period)%period;
      if(!delta||!step||!w[lit]||w[fired]||w.water-v.water!==delta||v.power-w.power!==delta||
        (steps[id]&&steps[id]!==step))return;
      steps[id]=step;
      usable.add(id);
    }
    if((v.power&&!usable.has(blue.id))||(v.water&&!usable.has(gold.id)))return;
  }
  // One coat of each color restores the same reserves. Its net advance
  // must visit every position before repeating, from any starting mark.
  const a=steps[blue.id],b=steps[gold.id];
  if(!a||!b||a===b||positions.size!==4*period||marks.water===undefined||marks.power===undefined||
    marks.water===marks.power)return;
  for(let n=1;n<period;n++)if(n*(a+b)%period===0)return;
  for(const station of [blue,gold])if(!needsEdge(graph,e=>e.action.type==='interact'&&e.action.id===station.id))return;
  return {dial,lit,period,blue:a,gold:b,waterMark:marks.water,powerMark:marks.power};
}
