// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {advance,makeState,restoreFact} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {deviceRules} from '../app/game/assistance.mjs';
import {deviceRoutes,planWalk,walkDevices,walkToExit} from '../app/game/navigation.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {synthesizeResetPuzzle} from '../app/game/puzzle-reset.mjs';
import {placePuzzle} from '../app/game/puzzle-synthesis.mjs';
import {seedlingRun} from '../app/web/offline-demo.mjs';

const start=seedlingRun();
const battery=captureFact(start.room,start.current,'resource_power');
const cases=[[29011,26,3],[29017,23,3],[37819,33,1],[20261224,33,3],[96737,12,1]];
function prepared([seed,number,value]){
  const remembered={...battery,value},target={factRoute:'timed',tags:['timed','resource'],minInteractions:4};
  const c={seed,index:number-1,remembered,target};
  const {room}=compilePuzzle(placePuzzle(synthesizeResetPuzzle(c),c),c);
  const [, ,store,tune,steady,seal]=room.objects;
  const initial=makeState(room,remembered);
  const primed=walkDevices(room,initial,[store]);
  const current=restoreFact(room,primed,captureFact(room,primed,'resource_power'));
  return {room,initial,current,tune,steady,seal,clock:room.timers[0]};
}
const use=(room,at,o)=>advance(room,at,{type:'interact',id:o.id});

test('all five missed seals are reachable with the same decisions and unchanged time budget',()=>{
  const missed=[];
  for(const sample of cases){
    const {room,current,tune,steady,seal,clock}=prepared(sample);
    assert.equal(room.fields[clock].max,12);
    const before=structuredClone(current);
    let state=current,changed=0;
    for(const device of [tune,steady,seal]){
      const route=planWalk(room,state,device.at,true);
      const routes=deviceRoutes(room,state);
      assert.deepEqual(route,routes.get(device.id));
      assert.deepEqual(route,deviceRules(room,state,device.id,'en',routes).route);
      const walked=route.actions.reduce((s,a)=>advance(room,s,a).state,state);
      assert.deepEqual(walked,route.arrival);
      assert.equal(walked.turn,state.turn+route.actions.length);
      if(route.timedApproach)changed++;
      const result=use(room,walked,device);
      if(!result.changed){missed.push(sample[0]);break;}
      state=result.state;
    }
    assert.deepEqual(current,before);
    if(!missed.includes(sample[0])){
      assert(changed>0);
      assert(walkToExit(room,state)?.won);
      assert.deepEqual(walkDevices(room,current,[tune,steady,seal]),state);
    }
  }
  assert.deepEqual(missed,[]);
});

test('choose a better side on equal walks, but never move a literal tile or spend a preview turn',()=>{
  const {room,current,tune,steady,seal,clock}=prepared(cases[0]);
  const active=walkDevices(room,current,[tune]);
  const before=structuredClone(active);
  const literal=planWalk(room,active,[7,1]);
  assert.equal(literal.actions.length,7);
  assert.deepEqual(literal.tiles.at(-1),[7,1]);
  assert(!walkDevices(room,use(room,literal.arrival,steady).state,[seal]));
  const approach=planWalk(room,active,steady.at,true);
  assert.equal(approach.actions.length,7);
  assert.deepEqual(approach.tiles.at(-1),[6,2]);
  assert.equal(approach.timedApproach,'left');
  assert.equal(approach.arrival.values[clock],5);
  assert.deepEqual(active,before);
  const last={...active,values:{...active.values,[clock]:11}};
  const staged=walkDevices(room,last,[steady]);
  const arrival=planWalk(room,staged,seal.at,true).arrival;
  assert.equal(arrival.values[clock],1);
  assert(use(room,arrival,seal).changed);
  const late={...active,values:{...active.values,[clock]:10}};
  assert(!planWalk(room,late,steady.at,true).timedApproach);
  assert(!walkDevices(room,late,[steady,seal]));
});

test('a manual approach keeps its zero-step operation and offers a distinct reposition',()=>{
  const {room,current,tune,steady,seal}=prepared(cases[4]);
  const wrongSide=planWalk(room,current,[1,4]).arrival;
  const here=planWalk(room,wrongSide,tune.at,true);
  assert.equal(here.actions.length,0);
  assert.deepEqual(here.arrival,wrongSide);
  assert(use(room,wrongSide,tune).changed);
  assert(here.reposition?.actions.length>0);
  assert.deepEqual(deviceRoutes(room,wrongSide).get(tune.id),here);
  const better=here.reposition.arrival;
  assert.deepEqual(planWalk(room,wrongSide,[better.x,better.y]).actions,here.reposition.actions);
  const path=planWalk(room,current,tune.at,true);
  assert.deepEqual(path.tiles.at(-1),[tune.at[0],tune.at[1]-1]);
  assert.equal(path.timedApproach,'top');
  assert(path.actions.length>1);
  assert(walkToExit(room,walkDevices(room,better,[tune,steady,seal]))?.won);
});

test('one-way walks depend on operations, not labels, and leave exact beats, alternate choices and terrain alone',()=>{
  const {room,current,tune,steady,seal,clock}=prepared(cases[0]);
  const active=walkDevices(room,current,[tune]);
  room.title='Another title';
  room.objects.reverse();
  room.memoryFacts.at(-1).property='cargo';
  assert(planWalk(room,active,steady.at,true).timedApproach);
  const normal=()=>{
    const route=planWalk(room,active,steady.at,true);
    assert(!route.timedApproach);
    assert.deepEqual(route.tiles.at(-1),[7,1]);
    assert.deepEqual(route,deviceRoutes(room,active).get(steady.id));
  };
  const condition=seal.actions[0].when.find(c=>c[0]===clock);
  condition[1]='=';normal();condition[1]='>=';
  steady.actions.push(structuredClone(steady.actions[0]));normal();steady.actions.pop();
  room.grid[5]=room.grid[5].replace('.','~');room.water=[];normal();
});
