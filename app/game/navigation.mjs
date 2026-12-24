// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {advance, isBeside} from './engine.mjs';
import {timedApproach,timedChain} from './timed-approach.mjs';

const steps = [[0,-1],[1,0],[0,1],[-1,0]].map(([dx,dy])=>({type:'move',dx,dy}));

function unwind(node) {
  const actions = [], tiles = [];
  const arrival = node.state;
  for (; node.parent; node = node.parent) {
    actions.push(node.move);
    tiles.push([node.state.x,node.state.y]);
  }
  return {actions:actions.reverse(),tiles:tiles.reverse(),arrival};
}

// Only position and clocks can vary during a walk. Clocks tick together
// down to zero, so each tile has at most max(initial clocks) + 1 states.
function* walkNodes(room,state,staticFloor=false) {
  if (state.won) return;
  const key = staticFloor?s=>s.x+','+s.y:s=>[s.x,s.y,...room.timers.map(id=>s.values[id])].join(',');
  const queue = [{state}], visited = new Set([key(state)]);
  yield queue[0];
  for (const parent of queue) {
    for (const move of steps) {
      const {state:next,changed} = advance(room,parent.state,move);
      // A collapsed bridge can return the player to spawn. This is not a
      // walkable connection. Nor may approaching a device end the level.
      if (!changed || next.x!==parent.state.x+move.dx || next.y!==parent.state.y+move.dy) continue;
      const id = key(next);
      if (visited.has(id)) continue;
      visited.add(id);
      const node = {state:next,move,parent};
      yield node;
      if (!next.won) queue.push(node);
    }
  }
}

// On a static floor with only lower-bound clock checks, a later arrival
// at the same square cannot help. Inspect at most four sides per device.
function* sides(room,state,device){
  for(const node of walkNodes(room,state,true)){
    if(!node.state.won&&isBeside(node.state,device.at))yield unwind(node);
  }
}

export function planWalk(room,state,target,adjacent=false) {
  for(const node of walkNodes(room,state)){
    const s=node.state;
    if(!adjacent){
      if(s.x===target[0]&&s.y===target[1])return unwind(node);
    }else if(!s.won&&isBeside(s,target)){
      const chain=timedChain(room),device=chain&&room.objects.find(o=>o.at[0]===target[0]&&o.at[1]===target[1]);
      return timedApproach(room,state,device,unwind(node),chain,sides);
    }
  }
  return null;
}

// Follow the same device walks and operations as the inspector.
// No edits to the run and no shortcut through an already won exit.
export function walkDevices(room,state,devices){
  for(const device of devices){
    const walk=device&&planWalk(room,state,device.at,true);
    if(!walk)return null;
    const step=advance(room,walk.arrival,{type:'interact',id:device.id});
    if(!step.changed)return null;
    state=step.state;
  }
  return state;
}

export function walkToExit(room,state){
  if(!state)return null;
  // Signing on the exit tile can already end a delivery.
  return state.won?state:planWalk(room,state,room.exit.at)?.arrival;
}

// One breadth-first traversal serves the catalogue and inspector together.
export function deviceRoutes(room,state){
  const chain=timedChain(room);
  const pending=new Set(room.objects.filter(o=>o.actions.length));
  const routes=new Map();
  for(const node of walkNodes(room,state)){
    if(node.state.won)continue;
    for(const device of pending){
      if(!isBeside(node.state,device.at))continue;
      routes.set(device.id,timedApproach(room,state,device,unwind(node),chain,sides));
      pending.delete(device);
    }
    if(!pending.size)break;
  }
  return routes;
}
