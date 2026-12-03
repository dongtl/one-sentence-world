// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { validateCarriedFact } from './schema.mjs';
import { bindFact, assertInheritance, listMemoryFacts } from './facts.mjs';
import {readState} from './state.mjs';

const DIRECTIONS = [
  { type: 'move', dx: 0, dy: -1 },
  { type: 'move', dx: 1, dy: 0 },
  { type: 'move', dx: 0, dy: 1 },
  { type: 'move', dx: -1, dy: 0 }
];

export function testConditions(conditions, values) {
  return conditions.every(([field, comparison, expected]) => {
    if (comparison === '>=') return values[field] >= expected;
    if (comparison === '<=') return values[field] <= expected;
    return values[field] === expected;
  });
}

export function objectVisualActive(object, values) {
  return object.stateField ? values[object.stateField] === 1 :
    Boolean(object.visualWhen && testConditions(object.visualWhen,values));
}

export function makeState(room, remembered) {
  const values = Object.fromEntries(Object.entries(room.fields).map(([id, field]) => [id, field.start]));
  if (remembered != null) {
    const fact = validateCarriedFact(remembered);
    const binding = assertInheritance(room, fact);
    values[binding.field] = binding.value;
  }
  return { x: room.start[0], y: room.start[1], turn: 0, won: false, values };
}

export function isBeside(state, at) {
  return Math.abs(state.x - at[0]) + Math.abs(state.y - at[1]) === 1;
}

export function terrainAt(room, x, y) {
  return room.grid[y]?.[x] ?? '#';
}

function canStand(room, values, x, y) {
  const terrain = terrainAt(room, x, y);
  if (terrain === '#') return false;
  if (terrain === '~' && !testConditions(room.water, values)) return false;
  return !room.objects.some(object => object.at[0] === x && object.at[1] === y);
}

function unchanged(state, note) {
  return { state, note, changed: false };
}

export function advance(room, state, action) {
  if (state.won) return unchanged(state, '出口已到达');
  const next = { ...state, turn: state.turn + 1, values: { ...state.values } };
  let note = '';
  let changedTimers = {};
  let interactionIndex;

  if (action.type === 'move') {
    if (!DIRECTIONS.some(direction => direction.dx === action.dx && direction.dy === action.dy)) {
      return unchanged(state, '移动只能前往相邻格');
    }
    next.x += action.dx;
    next.y += action.dy;
    if (!canStand(room, next.values, next.x, next.y)) {
      const water = terrainAt(room, next.x, next.y) === '~';
      return unchanged(state, water ? (room.technique === 'bridge' ? '浮桥还没有升起' : '水面还不能跨过') : '这个方向被挡住了');
    }
  } else if (action.type === 'interact') {
    const object = room.objects.find(candidate => candidate.id === action.id);
    if (!object || !isBeside(state, object.at)) return unchanged(state, '靠近设备后再操作');
    interactionIndex = object.actions.findIndex(candidate => testConditions(candidate.when, state.values));
    if (interactionIndex === -1) return unchanged(state, object.hint);
    const behavior = object.actions[interactionIndex];
    for (const [field, value] of Object.entries(behavior.set)) next.values[field] = value;
    for (const [field, delta] of Object.entries(behavior.add)) {
      next.values[field] = Math.max(0, Math.min(room.fields[field].max, next.values[field] + delta));
    }
    changedTimers = { ...behavior.set, ...behavior.add };
    note = behavior.text;
  } else if (action.type === 'wait') {
    if (!room.timers.some(id => state.values[id] > 0)) return unchanged(state, '附近没有正在计时的设备');
    note = '经过了一回合';
  } else {
    return unchanged(state, '未知动作');
  }

  for (const timer of room.timers) {
    if (!Object.hasOwn(changedTimers, timer)) next.values[timer] = Math.max(0, next.values[timer] - 1);
  }
  if (terrainAt(room, next.x, next.y) === '~' && !testConditions(room.water, next.values)) {
    [next.x, next.y] = room.start;
    note = room.technique === 'bridge' ? '浮桥已落下，返回入口' : '冰已融化，返回入口';
  }
  if (next.x === room.exit.at[0] && next.y === room.exit.at[1]) {
    next.won = testConditions(room.exit.when, next.values);
    note = next.won ? '出口已开启，房间完成' : room.exit.hint;
  }
  const outcome = { state: next, note, changed: true };
  if (interactionIndex !== undefined) outcome.interactionIndex = interactionIndex;
  return outcome;
}

export function replay(room, actions, remembered, report) {
  let state = makeState(room, remembered);
  for (const [index, action] of actions.entries()) {
    const result = transition(room, state, action);
    report?.(result, action, index + 1);
    if (!result.changed) return { state, valid: false, note: result.note };
    state = result.state;
  }
  return { state, valid: true };
}

export function restoreFact(room, state, candidate) {
  const fact = validateCarriedFact(candidate);
  const binding = bindFact(room, fact);
  if (state.values[binding.field] !== binding.value) throw new Error('当前房间里，这句话还没有成立');
  return makeState(room, fact);
}

// Solvers, hints and quality analysis share the actions the player can perform.
export function stateActions(room,state,{withRestore=false,resetCache}={}) {
  if(state.won)return [];
  const actions=[...DIRECTIONS,...room.objects.filter(object=>object.actions.length&&isBeside(state,object.at))
    .map(object=>({type:'interact',id:object.id}))];
  if(room.timers.some(id=>state.values[id]>0))actions.push({type:'wait'});
  if(withRestore){
    // One search only needs one immutable token per combination of fact values.
    // Device progress, positions and clocks do not change those token identities.
    const fields=resetCache?.get('fields'),key=fields?'values:'+fields.map(id=>state.values[id]).join(','):null;
    let resets=key?resetCache.get(key):null;
    if(!resets){const facts=listMemoryFacts(room,state);
      resets=facts.map(fact=>({type:'restore',fact:fact.definition.type==='resource'?{field:fact.definition.field,value:fact.value}:fact}));
      if(resetCache){const ids=fields??facts.map(fact=>fact.definition.field);resetCache.set('fields',ids);resetCache.set('values:'+ids.map(id=>state.values[id]).join(','),resets);}
    }
    actions.push(...resets);
  }
  return actions;
}
export function transition(room,state,action) {
  if(action.type!=='restore')return advance(room,state,action);
  if(state.won)return unchanged(state,'出口已到达');
  try{return {state:restoreFact(room,state,action.fact),changed:true,note:'记忆已保留'}}
  catch{return unchanged(state,'当前房间里，这句话还没有成立');}
}

export function findSolution(room, remembered, { maxStates = 16000, withRestore = false, initialState } = {}) {
  const fieldIds = Object.keys(room.fields);
  const initial = initialState == null ? makeState(room, remembered) : readState(room,initialState);
  if(!initial)throw new Error('Invalid search starting state');
  const hash = state => [state.x, state.y, ...fieldIds.map(id => state.values[id])].join(',');
  const seen = new Set([hash(initial)]);
  const records = [{ state: initial, from: -1, action: null }];
  const resetCache=new Map();
  let cutoff = false;

  for (let index = 0; index < records.length; index++) {
    const { state } = records[index];
    if (state.won) {
      const actions = [];
      for (let cursor = index; records[cursor].from >= 0; cursor = records[cursor].from) {
        actions.push(records[cursor].action);
      }
      return { status: 'solved', actions: actions.reverse(), explored: index + 1 };
    }
    const actions = stateActions(room,state,{withRestore,resetCache});
    for (const action of actions) {
      const outcome = transition(room,state,action);
      if (!outcome.changed) continue;
      const signature = hash(outcome.state);
      if (seen.has(signature)) continue;
      if (records.length >= maxStates) {
        cutoff = true;
        continue;
      }
      seen.add(signature);
      records.push({ state: outcome.state, from: index, action });
    }
  }
  return { status: cutoff ? 'budget' : 'unsolved', actions: [], explored: records.length };
}

// A direct valid route is already a proof; expand resets only when needed.
// Quality still analyses all legal actions to measure minimum interactions.
export function findPlayableSolution(room,remembered,options={}){
  const direct=findSolution(room,remembered,{...options,withRestore:false});
  return direct.status==='solved'?direct:findSolution(room,remembered,{...options,withRestore:true});
}
