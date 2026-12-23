// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {advance,isBeside} from './engine.mjs';

// The graph compresses walking when all clocks are idle. Two stations
// sharing a usable tile can be worked in succession without taking a step.
export function sharesOperatingTile(room,a,b){
  return room.grid.some((row,y)=>[...row].some((tile,x)=>tile!=='#'&&
    isBeside({x,y},a)&&isBeside({x,y},b)&&!room.objects.some(o=>o.at[0]===x&&o.at[1]===y)));
}

// Look for a win BEFORE completing a round trip. The same world state can
// be reached with different visit histories. Never merge those histories.
export function verifiesReturn(room,fact,graph,route,relevant,windows){
  const source=room.objects[2],timed=route==='echo';
  if(source?.id!==fact.definition.objectId||!source.actions.length||
    !Number.isFinite(graph.distanceWithoutReset[0]))return false;
  const [timer]=room.timers;
  if(timed){
    if(room.timers.length!==1||!windows.includes(timer)||room.fields[timer].start!==0)return false;
    // Only the source can send or resend. Walking or waiting until expiry
    // must leave a way back without resetting the world.
    if(room.objects.some(o=>o!==source&&o.actions.some(a=>a.set[timer]>0||a.add[timer]>0)))return false;
    for(const [i,node] of graph.nodes.entries()){
      if(!node.state.values[timer]||!Number.isFinite(graph.distanceWithoutReset[i]))continue;
      if(node.edges.some(e=>['move','wait'].includes(e.action.type)&&
        !Number.isFinite(graph.distanceWithoutReset[e.to])))return false;
    }
  }else if(room.timers.length)return false;

  const remote=new Set(room.objects.filter(o=>o!==source&&o.actions.length&&
    !sharesOperatingTile(room,source.at,o.at)).map(o=>o.id));
  const fields=[...relevant].filter(id=>id!==timer);
  const changes=(before,after)=>fields.some(id=>before[id]!==after[id]);
  // 0 = untouched, 1 = started at the source, 2 = operated elsewhere.
  // A reset or a missed signal loses unfinished progress.
  const seen=[new Set([0]),new Set(),new Set()],queue=[[0,0]];
  for(const [index,phase] of queue){
    const {state,edges}=graph.nodes[index];
    if(state.won)return false;
    for(const edge of edges){
      if(!Number.isFinite(graph.distance[edge.to]))continue;
      const {action,to}=edge,before=state.values,after=graph.nodes[to].state.values;
      let next=phase;
      if(action.type==='restore')next=0;
      if(action.type==='interact'){
        if(action.id!==source.id){
          if(phase===1&&remote.has(action.id)&&changes(before,after))next=2;
        }else if(before[fact.definition.field]===fact.value){
          if(phase===2&&changes(before,after)){
            if(!timed)continue;
            // A decorative clock or equivalent action at zero cannot count.
            const expired=advance(room,{...state,values:{...before,[timer]:0}},action);
            if(before[timer]>0&&changes(expired.state.values,after))continue;
          }
          const start=timed?before[timer]===0&&after[timer]>0:changes(before,after);
          if(start)next=1;
        }
      }
      if(timed&&!after[timer])next=0;
      if(seen[next].has(to))continue;
      seen[next].add(to);
      queue.push([to,next]);
    }
  }
  return true;
}
