// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from './engine.mjs';
import {sharesOperatingTile} from './device-return.mjs';
import {needsEdge} from './puzzle-graph.mjs';

// A race must genuinely need delivery to a different location. The solver's
// fastest route alone cannot rule out an alternative that waits for expiry.
export function verifySprint(room,graph){
  const [clock]=room.timers;
  if(room.timers.length!==1||room.fields[clock].start!==0||room.water?.length||
    !Number.isFinite(graph.distanceWithoutReset[0]))return false;
  const sources=room.objects.filter(o=>o.actions.some(a=>a.set[clock]>0||a.add[clock]>0));
  if(sources.length!==1)return false;
  const [source]=sources;
  const desks=new Map(room.objects.filter(o=>o.actions.length&&o!==source&&
    !sharesOperatingTile(room,source.at,o.at)).map(o=>[o.id,o]));
  const fields=Object.keys(room.fields).filter(id=>id!==clock);
  const unchanged=(a,b)=>fields.every(id=>a[id]===b[id]);
  // With no active timer each walking area is compressed. An interaction
  // edge from an expired state already includes the walk back to dispatch.
  const canRetry=index=>{
    const {state,edges}=graph.nodes[index];
    return edges.some(({to,action})=>{
      const next=graph.nodes[to].state.values;
      return action.type==='interact'&&action.id===source.id&&next[clock]>0&&
        unchanged(state.values,next)&&Number.isFinite(graph.distanceWithoutReset[to]);
    });
  };
  // A design can send more than one shipment. Validate every reachable
  // clock first, including trips after the first successful handoff.
  const receipts=new Set();
  let expired=false;
  for(const {state,edges} of graph.nodes){
    const before=state.values;
    if(!before[clock])continue;
    for(const edge of edges){
      const {action,operation,to}=edge;
      if(action.type==='restore')continue;
      const after=graph.nodes[to].state.values;
      if(action.type==='interact'){
        const receive=desks.get(action.id)?.actions[operation];
        if(!receive||after[clock]||unchanged(before,after)||
          testConditions(receive.when,{...before,[clock]:0}))return false;
        receipts.add(edge);
      }else if(!after[clock]){
        if(!canRetry(to))return false;
        expired=true;
      }
    }
  }
  return expired&&needsEdge(graph,edge=>receipts.has(edge));
}
