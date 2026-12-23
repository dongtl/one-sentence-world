// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {advance,makeState,stateActions,transition} from './engine.mjs';

// Explore the entire winning graph with one class of edges removed. A
// single shortest replay would miss a longer win using a different device.
export function needsEdge(graph,required){
  const reachable=new Set([0]);
  for(const index of reachable){
    const node=graph.nodes[index];
    if(node.state.won)return false;
    for(const e of node.edges)if(Number.isFinite(graph.distance[e.to])&&!required(e))reachable.add(e.to);
  }
  return true;
}

// With no live clock, walking inside one floor region changes no puzzle value.
// Keep real walking witnesses on edges; clocks retain exact per-tile positions.
export function buildPuzzleGraph(room,fact,maxStates,areasFor){
  const fields=Object.keys(room.fields).sort(),valuesKey=state=>fields.map(id=>state.values[id]).join(',');
  const areaCache=new Map(),resetCache=new Map();
  const active=state=>room.timers.some(id=>state.values[id]>0);
  const key=state=>{const values=valuesKey(state);let position=state.x+','+state.y;
    if(!state.won&&!active(state)){if(!areaCache.has(values))areaCache.set(values,areasFor(room,state.values));position=areaCache.get(values).get(position)??position;}
    return position+','+Number(state.won)+':'+values;};
  const initial=makeState(room,fact),nodes=[{state:initial,edges:[],back:[]}],seen=new Map([[key(initial),0]]);
  let exhaustive=true;
  function successors(state){
    if(active(state))return stateActions(room,state,{withRestore:true,resetCache}).map(action=>({action,result:transition(room,state,action),travel:[]}));
    const walks=[{state,travel:[]}],walked=new Set([state.x+','+state.y]),out=[];
    for(let i=0;i<walks.length;i++){const item=walks[i];
      if(item.state.won){out.push({action:item.travel.at(-1),travel:item.travel.slice(0,-1),result:{state:item.state,changed:true}});continue;}
      for(const action of stateActions(room,item.state)){
        const result=advance(room,item.state,action);if(!result.changed)continue;
        if(action.type==='move'){const coordinate=result.state.x+','+result.state.y;if(!walked.has(coordinate)){walked.add(coordinate);walks.push({state:result.state,travel:[...item.travel,action]});}}
        else out.push({action,result,travel:item.travel});
      }
    }
    for(const action of stateActions(room,state,{withRestore:true,resetCache}))if(action.type==='restore')out.push({action,result:transition(room,state,action),travel:[]});
    return out;
  }
  outer:for(let cursor=0;cursor<nodes.length;cursor++){
    const node=nodes[cursor];if(node.state.won)continue;const duplicates=new Set();
    for(const {action,result,travel} of successors(node.state)){
      if(!result.changed)continue;const id=key(result.state);let to=seen.get(id);
      if(to===undefined){if(nodes.length>=maxStates){exhaustive=false;break outer;}to=nodes.length;seen.set(id,to);nodes.push({state:result.state,edges:[],back:[]});}
      const duplicate=to+'/'+action.type+'/'+(action.id??action.fact?.field??action.fact?.definition?.field??'')+'/'+result.interactionIndex;
      if(duplicates.has(duplicate))continue;duplicates.add(duplicate);
      const edge={from:cursor,to,action,travel,operation:result.interactionIndex,cost:action.type==='interact'?1:0};node.edges.push(edge);nodes[to].back.push(edge);
    }
  }
  function distances(withReset){
    const distance=new Array(nodes.length).fill(Infinity),queue=new Map();let head=0,tail=0;
    for(let i=0;i<nodes.length;i++)if(nodes[i].state.won){distance[i]=0;queue.set(tail++,i);}
    while(head<tail){const index=queue.get(head);queue.delete(head++);
      for(const edge of nodes[index].back){if(!withReset&&edge.action.type==='restore')continue;
        if(distance[edge.from]>distance[index]+edge.cost){distance[edge.from]=distance[index]+edge.cost;if(edge.cost===0)queue.set(--head,edge.from);else queue.set(tail++,edge.from);}}
    }return distance;
  }
  return {nodes,fields,valuesKey,distance:distances(true),distanceWithoutReset:distances(false),exhaustive,indexOf:state=>seen.get(key(state))};
}
