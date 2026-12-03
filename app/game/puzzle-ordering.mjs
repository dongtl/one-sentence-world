// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Required progress, not optional erasers or cycles, establishes ordering depth.
export function analyzeOrdering(room,graph,used,relevant,excluded=new Set()) {
  const signs=new Map();
  for(const node of graph.nodes)for(const edge of node.edges){
    if(edge.action.type!=='interact'||!used.has(edge.action.id+'/'+edge.operation)||
      !Number.isFinite(graph.distance[edge.from])||!Number.isFinite(graph.distance[edge.to]))continue;
    for(const id of relevant){const sign=Math.sign(graph.nodes[edge.to].state.values[id]-node.state.values[id]);
      if(sign){if(!signs.has(id))signs.set(id,new Set());signs.get(id).add(sign);}}
  }
  const candidates=[...relevant].filter(id=>!excluded.has(id)&&!room.timers.includes(id)&&
    !(signs.get(id)?.has(1)&&signs.get(id)?.has(-1)));
  function canWinWithout(id){
    const visited=new Set([0]),queue=[0];
    for(let cursor=0;cursor<queue.length;cursor++){const node=graph.nodes[queue[cursor]];if(node.state.won)return true;
      for(const edge of node.edges)if(!visited.has(edge.to)&&graph.nodes[edge.to].state.values[id]===room.fields[id].start){visited.add(edge.to);queue.push(edge.to);}}
    return false;
  }
  const required=new Set(candidates.filter(id=>!canWinWithout(id))),parents=new Map([...required].map(id=>[id,null]));
  // Every viable way to activate a required field must demand the predecessor.
  for(const node of graph.nodes)for(const edge of node.edges){
    const rule=used.get(edge.action.id+'/'+edge.operation);
    if(edge.action.type!=='interact'||!rule||!Number.isFinite(graph.distance[edge.from])||!Number.isFinite(graph.distance[edge.to]))continue;
    for(const id of required)if(node.state.values[id]===room.fields[id].start&&graph.nodes[edge.to].state.values[id]!==room.fields[id].start){
      const inputs=new Set(rule.operation.when.filter(([input,op,value])=>input!==id&&required.has(input)&&
        (op==='='?room.fields[input].start!==value:op==='>='?room.fields[input].start<value:room.fields[input].start>value)).map(([input])=>input));
      const previous=parents.get(id);parents.set(id,previous===null?inputs:new Set([...previous].filter(input=>inputs.has(input))));
    }
  }
  const pending=new Map([...required].map(id=>[id,parents.get(id)?.size??0])),depths=new Map(),queue=[];
  for(const [id,count]of pending)if(count===0){depths.set(id,1);queue.push(id);}
  for(let cursor=0;cursor<queue.length;cursor++)for(const [child,inputs]of parents){
    if(!inputs?.has(queue[cursor]))continue;
    depths.set(child,Math.max(depths.get(child)??0,depths.get(queue[cursor])+1));pending.set(child,pending.get(child)-1);
    if(pending.get(child)===0)queue.push(child);
  }
  // Cycles and descendants of an unresolved cycle never earn depth.
  return Math.max(0,...queue.map(id=>depths.get(id)));
}
