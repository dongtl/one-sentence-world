// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {makeState,testConditions} from './engine.mjs';
import {walkDevices,walkToExit} from './navigation.mjs';

// One coordinate system for both the optical test and the board. The
// selector sends east (0) or south (1). The corner on the other arm
// always turns away from the prism.
export function prismRay(room,state,proof){
  if(!proof)return;
  const [tower,steer,top,left,glass]=room.objects.slice(2);
  const v=state.values,arm=v[steer.stateField],angle=v[top.stateField];
  const lit=!!v[tower.stateField],open=lit&&!!v[proof.ray];
  const aligned=open&&arm!==angle;
  const first=!open?null:v.water===1?'top':v.power===1?'left':null;
  const face=arm?'left':'top';
  const corner=arm?left:top;
  // Stop against the near edge of the battery on the bottom row.
  // Other missed rays travel into the wall, clear of both gauges.
  const [bx,by]=room.objects[1].at;
  const miss=arm?[corner.at[1]===by?bx+0.5:0,corner.at[1]]:[corner.at[0],0];
  const charged=!!v[glass.stateField];
  return {lit,open,arm,angle,face,aligned,first,charged,complete:open&&charged,
    path:open?[tower.at,steer.at,corner.at,aligned?glass.at:miss]:[]};
}

export function verifyPrism(room,fact,graph){
  if(fact?.value!==1||fact.definition?.type!=='boolean'||room.water?.length||room.timers.length||
      room.objects.length!==7||room.grid.slice(1,-1).some(row=>row.slice(1,-1)!=='.......'))return;
  const [tower,steer,upper,left,glass]=room.objects.slice(2);
  const [tank,battery]=room.objects;
  if(tank.at[0]!==1||tank.at[1]!==2||battery.at[0]!==2||battery.at[1]!==5)return;
  const [x,y]=steer.at,[b,h]=glass.at;
  if(tower.id!==fact.definition.objectId||tower.stateField!==fact.definition.field||
    tower.at[0]!==1||tower.at[1]!==1||y!==1||x<3||b<=x||b>6||h<3||h>5||
    upper.at[0]!==b||upper.at[1]!==1||left.at[0]!==x||left.at[1]!==h||
    left.stateField!==upper.stateField||!room.memoryFacts.some(d=>d.property==='prism'&&d.objectId===glass.id&&d.field===glass.stateField))return;
  const fields=['water','power',tower.stateField,steer.stateField,upper.stateField,glass.stateField];
  const other=Object.keys(room.fields).filter(k=>!fields.includes(k));
  if(other.length!==1||new Set(fields).size!==fields.length||room.fields[other[0]].max!==1)return;
  const proof={ray:other[0]};
  const start=makeState(room,fact),v=start.values;
  if(v.water!==3||v.power!==3||v[proof.ray]!==0||v[glass.stateField]!==0||
      v[steer.stateField]!==v[upper.stateField]||room.fields[tower.stateField].start!==0)return;

  // No hidden way to charge through a wall, pay twice, toggle just one
  // corner, or start with a saved face instead of the original light.
  for(const {state,edges} of graph.nodes){
    const optic=prismRay(room,state,proof);
    if(testConditions(room.exit.when,state.values)!==optic.complete)return;
    const expected=new Map();
    if(optic.lit&&!optic.open)expected.set(tower.id,{[proof.ray]:1});
    if(optic.open&&!optic.complete){
      expected.set(steer.id,{[steer.stateField]:1-optic.arm});
      for(const o of [upper,left])expected.set(o.id,{[upper.stateField]:1-optic.angle});
      if(optic.aligned&&optic.face!==optic.first)expected.set(glass.id,
        optic.first?{[glass.stateField]:1}:optic.arm?{power:1}:{water:1});
    }
    for(const edge of edges){
      if(edge.action.type!=='interact')continue;
      const change=expected.get(edge.action.id);
      if(!change||graph.valuesKey(graph.nodes[edge.to].state)!==graph.valuesKey({values:{...state.values,...change}}))return;
      expected.delete(edge.action.id);
    }
    if(expected.size)return;
  }
  for(const first of [0,1]){
    const adjust=v[steer.stateField]===first?upper:steer;
    const end=walkToExit(room,walkDevices(room,start,[tower,adjust,glass,steer,left,glass]));
    if(!end?.won||end.values.water!==(first?3:1)||end.values.power!==(first?1:3))return;
  }
  return proof;
}
