// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {makeState,testConditions} from '../game/engine.mjs';
import {fieldLabel} from '../game/assistance.mjs';

// Only the two built-in tuning rooms have number wheels. Simulate the
// remaining tiny arithmetic puzzle without searching walking paths on paint.
function reachable(value,goal,stock,spins,water){
  if(value>goal)return false;
  if(value+spins>=goal)return true;
  if(!stock)return false;
  for(let n=0;n<=spins;n++){
    const next=water?value+n+3:2*(value+n);
    if(reachable(next,goal,stock-1,spins-n,water))return true;
  }
  return false;
}

export function cargoInstruments(verification){
  const devices=verification?.design?.devices;
  if(verification?.source==='offline'&&Array.isArray(devices)&&
    devices.map(d=>d?.key).join('/')==='express/manual/bell/boost/wheel/seal')return verification.quality?.cargo;
}

export function cargoGuide({room,current,startFact,verification},en){
  const proof=verification?.quality?.cargo;
  if(!proof||!startFact||current.won)return;
  const {field,express,manual,manualTurns,expressTurns}=proof,water=field==='water';
  const fast=room.objects.find(o=>o.id===express),slow=room.objects.find(o=>o.id===manual);
  if(!fast||!slow||field!==startFact.definition?.field)return;
  const values=current.values,stock=values[field];
  const unit=en?(water?' water':' charge'):(water?' 水':' 电');
  const action=o=>o.actions.find(a=>testConditions(a.when,values));
  const items=[];
  const offer=(device,text,load='')=>items.push({device,text,load});
  const initial=makeState(room,startFact).values;
  const atStart=Object.keys(initial).every(id=>initial[id]===values[id]);
  if(atStart&&action(slow)){
    const full=stock===3&&action(fast);
    if(full)offer(fast,(en?'Express':'直启')+' −1'+unit,field);
    offer(slow,en?'Manual start':'手动启动');
    const saved=manualTurns-expressTurns;
    const status=full?(en?'Express saves '+saved+' turns from start':'从起点直启省 '+saved+' 回合'):
      (en?'2'+unit+' · Manual only':'带入 2'+unit+' · 仅可手动');
    return {phase:'choose',status,items};
  }
  if(!cargoInstruments(verification))return;
  const [,,bell,boost,wheel,seal]=room.objects.filter(o=>o.actions.length);
  if(!seal)return;
  if(testConditions(room.exit.when,values))return {phase:'sealed',status:en?'Sealed · Head to the exit':'已封存 · 前往出口',items};
  if(!values[Object.keys(fast.actions[0].set)[0]]){
    if(action(bell))offer(bell,en?'Ring the bell':'敲响回铃');
    else if(action(slow))offer(slow,en?'Pull the lever':'拉下发令杆');
    return {phase:'manual',status:items.length?(en?'Manual start':'手动启动'):
      (en?'Cargo lost · Restart room':'货物不足 · 重开本关'),items};
  }
  const step=wheel.actions[0].add;
  const dial=Object.keys(step).find(id=>step[id]===1),count=Object.keys(step).find(id=>step[id]===-1);
  if(!dial||!count)return;
  const value=values[dial],goal=room.fields[dial].max,spins=values[count];
  const label=fieldLabel(room,dial,en?'en':'zh-CN');
  const gauge={value,goal,field};
  const status=label+' '+value+' / '+goal;
  if(action(seal)){
    offer(seal,en?'Seal':'封存',field);
    return {phase:'seal',status,items,gauge};
  }
  if(!reachable(value,goal,stock,spins,water)){
    return {phase:'stuck',status:status+(en?' · Out of reach. Undo to try again.':' · 无法凑齐，请撤销重试'),items,gauge};
  }
  const burst=action(boost);
  if(burst){
    const after=burst.set[dial]??value+burst.add[dial];
    offer(boost,(water?'+3':'×2')+' → '+after+' · −1'+unit,field);
  }
  if(action(wheel))offer(wheel,'+1 → '+(value+1));
  return {phase:'tune',status:status+(en?' · Wheel ×':' · 手轮 ×')+spins,items,gauge};
}
