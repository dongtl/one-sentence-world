// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from './engine.mjs';

// Examine all winnable paths. Two visits to one physical state can differ
// in how the player reached it. Track up to four proof states per node.
// Once a path fulfills the promise there is no need to explore it further.
const fulfilled=-1;
function requiredOnEveryWin(graph,step){
  const seen=graph.nodes.map(()=>new Set());
  const queue=[[0,0]];
  seen[0].add(0);
  for(const [index,mark] of queue){
    const node=graph.nodes[index];
    if(node.state.won)return false;
    for(const edge of node.edges){
      if(!Number.isFinite(graph.distance[edge.to]))continue;
      const next=step(mark,edge,node.state,graph.nodes[edge.to].state);
      if(next===fulfilled||seen[edge.to].has(next))continue;
      seen[edge.to].add(next);
      queue.push([edge.to,next]);
    }
  }
  return true;
}

// Work backwards from all wins, without discarding the current sentence.
// Unknown -> one reserve pair -> mixed is monotonic even with reversible
// controls. Each node enters the queue at most twice.
export function bankOutcomes(graph){
  const scores=new Int8Array(graph.nodes.length),queue=[];
  if(graph.exhaustive)for(const [i,{state}] of graph.nodes.entries()){
    if(!state.won)continue;
    scores[i]=1+4*state.values.water+state.values.power;
    queue.push(i);
  }
  for(const i of queue)for(const {from,action} of graph.nodes[i].back){
    if(action.type==='restore'||scores[from]===-1||scores[from]===scores[i])continue;
    scores[from]=scores[from]===0?scores[i]:-1;
    queue.push(from);
  }
  return scores;
}

// A candidate replay only tells us where to look. Block a converter only
// when no winning route avoids a third pure trade at that one station.
export function forcedTradeStation(room,graph,steps){
  const counts=new Map();
  const fields=graph.fields.filter(id=>!['water','power'].includes(id)&&!room.timers.includes(id));
  for(const {object,delta} of steps){
    if(delta.water*delta.power>=0)continue;
    const n=(counts.get(object)??0)+1;
    counts.set(object,n);
    if(n!==3)continue;
      const forced=requiredOnEveryWin(graph,(count,{action},{values:a},{values:b})=>{
      if(action.type!=='interact'||action.id!==object.id||
        (b.water-a.water)*(b.power-a.power)>=0||fields.some(k=>a[k]!==b[k]))return count;
        // Writing an expired clock back to zero is still just an exchange.
        if(room.timers.some(k=>b[k]!==Math.max(0,a[k]-1)))return count;
      return count===2?fulfilled:count+1;
    });
    if(forced)return room.objects.indexOf(object)+1;
  }
}

function needsStoredReset(graph,operated){
  const resources=['water','power'];
  // Track exactly which reserves still hold an increase supplied by #3.
  // Changing a reserve elsewhere cancels credit even if it is later refilled.
  return requiredOnEveryWin(graph,(mask,{action},{values:from},{values:after})=>{
    if(action.type==='restore'){
      const kept=resources.indexOf(action.fact.field??action.fact.definition.field);
      if(kept<0||!(mask&(1<<kept)))return 0;
      const id=resources[kept],other=resources[1-kept];
      return after[id]===from[id]&&after[other]>from[other]?fulfilled:0;
    }
    for(const [i,id] of resources.entries()){
      if(from[id]===after[id])continue;
      const other=resources[1-i];
      const stored=operated(action,from)&&after[id]>from[id]&&from[other]>0&&after[other]===0;
      mask=stored?mask|(1<<i):mask&~(1<<i);
    }
    return mask;
  });
}

function needsCrossing(room,graph,operated){
  // Both legal water layouts put the canal at column 4. With no active
  // clock, walking to a far station is folded into its interaction.
  const far=new Set(room.objects.filter(o=>o.at[0]>4).map(o=>o.id));
  const open=1,crossed=2;
  return requiredOnEveryWin(graph,(mark,{action},before,after)=>{
    if(action.type==='restore')return 0;
    if(mark&&action.type==='interact'&&far.has(action.id))return fulfilled;
    if(mark===crossed)return crossed;
    // A timed opening may expire on the step onto dry ground.
    if(mark===open&&action.type==='move'&&before.x+action.dx>4)return crossed;
    if(!testConditions(room.water,after.values))return 0;
    return operated(action,before.values)&&!testConditions(room.water,before.values)?open:mark;
  });
}

function needsSwitch(room,graph,relevant,memory){
  // Match reversible settings including shuttles that flip two lamps at
  // once. A one-way progress counter never earns credit for a switch.
  const fields=[...relevant].filter(id=>!['water','power',memory,...room.timers].includes(id));
  const states=graph.nodes.map(n=>fields.map(id=>n.state.values[id]).join(','));
  const changes=new Set();
  for(const node of graph.nodes)for(const {from,to,action} of node.edges){
    if(action.type==='interact'&&states[from]!==states[to]&&Number.isFinite(graph.distance[to]))
      changes.add(states[from]+'>'+states[to]);
  }
  return requiredOnEveryWin(graph,(_,{action,from,to})=>
    action.type==='interact'&&changes.has(states[to]+'>'+states[from])?fulfilled:0);
}

export function verifiedJourney(room,fact,graph,journey,relevant,waterUsed,resets,reversible){
  const device=room.objects[2],memory=fact.definition.field;
  if(fact.definition.type!=='boolean'||device?.id!==fact.definition.objectId||!device.actions.length||
    room.timers.includes(memory)||room.objects.some(o=>o.actions.some(a=>
      Object.hasOwn(a.set,memory)||Object.hasOwn(a.add,memory))))return false;
  const operated=(action,values)=>action.type==='interact'&&action.id===device.id&&values[memory]===fact.value;
  const needsReset=!Number.isFinite(graph.distanceWithoutReset[0]);
  if(journey==='reset')return needsReset&&!room.water?.length&&needsStoredReset(graph,operated);
  if(needsReset||resets)return false;
  if(journey==='spatial')return waterUsed&&needsCrossing(room,graph,operated);
  // The two endings are proved independently by verifyTrades. A trade at
  // a different station cannot stand in for operating the carried device.
  if(journey==='exchange')return requiredOnEveryWin(graph,(_,{action},{values:from},{values:to})=>
    operated(action,from)&&(to.water-from.water)*(to.power-from.power)<0?fulfilled:0);
  if(journey!=='routing'||room.water?.length||!reversible||!needsSwitch(room,graph,relevant,memory))return false;
  return requiredOnEveryWin(graph,(_,{action},{values:from},{values:to})=>
    operated(action,from)&&[...relevant].some(id=>!room.timers.includes(id)&&from[id]!==to[id])?fulfilled:0);
}
