// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advance,makeState,replay} from '../app/game/engine.mjs';
import {deviceRules} from '../app/game/assistance.mjs';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/puzzle-timer-choice.json', import.meta.url)));
const consoleId = 'o_gqnp_5_3';
const switchId = 'o_gqnp_5_2';
const up = {type:'move',dx:0,dy:-1}, right = {type:'move',dx:1,dy:0};
function startClock() {
  const {room,fact} = structuredClone(fixture);
  const result = replay(room,[up,right,right,right,right,right,up,{type:'interact',id:switchId}],fact);
  assert(result.valid);
  assert.equal(result.state.values[room.timers[0]],5);
  return {room, state:result.state, timer:room.timers[0]};
}

test('a remote console cannot run if its clock expires during the approach',()=>{
  const {room,state,timer} = startClock();
  const late = advance(room,state,up).state;
  const before = structuredClone(late);
  const rules = deviceRules(room,late,consoleId);
  assert.equal(rules.branches[0].selected,false,'Five steps away with only four turns left');
  assert.equal(rules.branches[0].conditions.find(c=>c.field===timer).current,0);
  assert.equal(rules.route.actions.length,5);
  assert.equal(rules.route.arrival.turn,14);
  assert.deepEqual(late,before);
});

test('a four-step approach preserves one tick, and operating uses that final tick',()=>{
  const {room,state,timer} = startClock();
  const before = structuredClone(state);
  const rules = deviceRules(room,state,consoleId,'en');
  const effect = rules.branches[0].effects.find(e=>e.field===timer);
  assert.deepEqual([effect.before,effect.after],[1,0]);
  assert.equal(rules.route.tiles.length,4);
  assert.equal(rules.route.arrival.turn,12);
  let walked = state;
  for (const [i,move] of rules.route.actions.entries()) {
    walked = advance(room,walked,move).state;
    assert.deepEqual(rules.route.tiles[i],[walked.x,walked.y]);
  }
  assert.deepEqual(rules.route.arrival,walked);
  const actual = advance(room,walked,{type:'interact',id:consoleId});
  assert.equal(actual.interactionIndex,0);
  assert.equal(actual.state.values[timer],0);
  assert.deepEqual(state,before);
});

test('a branch enabled on the very last step supersedes the old first match',()=>{
  const {room,state,timer} = startClock();
  const console = room.objects.find(o=>o.id===consoleId);
  console.actions.push({when:[[timer,'=',0]],set:{},add:{water:1},text:'补水'});
  const waiting = advance(room,state,{type:'wait'}).state;
  const rules = deviceRules(room,waiting,consoleId);
  assert.deepEqual(rules.branches.map(b=>b.selected),[false,true]);
  assert.equal(rules.branches[1].effects[0].after,2);
  const here = deviceRules(room,rules.route.arrival,consoleId);
  assert.equal(here.nearby,true);
  assert.equal(here.route.actions.length,0);
  assert.deepEqual(here.branches,rules.branches);
});

function corridor() {
  return {grid:['#######','#..~..#','#######'],start:[1,1],
    fields:{clock:{start:2,max:5}},timers:['clock'],water:[['clock','>=',1]],
    exit:{at:[5,1],when:[]},objects:[]};
}

test('the actual crossing must survive each step, with no automatic washback shortcut',async()=>{
  const {planWalk} = await import('../app/game/navigation.mjs');
  const room = corridor(), state = makeState(room);
  assert.equal(planWalk(room,state,room.exit.at),null,'Clock expires on the water');
  state.values.clock=3;
  const crossing=planWalk(room,state,room.exit.at);
  assert.equal(crossing.arrival.won,true);
  assert.equal(crossing.actions.length,4);
  room.start=[5,1];
  state.values.clock=2;
  assert.equal(planWalk(room,state,[4,1]),null,'Cannot walk via an involuntary return to spawn');
});

test('a winning exit is a destination, never a shortcut to another device',async()=>{
  const {planWalk} = await import('../app/game/navigation.mjs');
  const room = corridor();
  room.grid[1]='#.....#';
  room.exit.at=[3,1];
  room.objects=[{id:'gate',at:[4,1],actions:[{when:[],set:{clock:1},add:{}}]}];
  const state=makeState(room);
  assert.equal(planWalk(room,state,room.exit.at).arrival.won,true);
  const blocked=deviceRules(room,state,'gate');
  assert.equal(blocked.route,null);
  assert.equal(blocked.branches.some(b=>b.selected),false);
  assert.equal(planWalk(room,state,[5,1]),null);
});
