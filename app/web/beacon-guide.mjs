// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from '../game/engine.mjs';

export function atBeaconChoice({verification,current,room}){
  const proof=verification?.quality?.beacon;
  if(!proof||current.won)return false;
  const {values}=current;
  return values.water===proof.water&&values.power===0&&values[room.objects[3].stateField]===1;
}

export function beaconPreview(run,fact,en){
  if(!atBeaconChoice(run))return;
  const {id}=fact.definition;
  if(id==='resource_water')return {label:en?'Full charge':'保住满电',
    description:en?'Drive the wheel and relight the beacon.':'用水轮渡河，重新点灯。'};
  if(id===run.verification.quality.beacon.light)return {label:en?'Full tank':'收集满水',
    description:en?'Power the fog collector. The light stays on.':'用电集雾渡河，灯塔仍亮着。'};
  return {stranded:true,label:en?'Stranded':'无法渡河',
    description:en?'No water or light to reopen the passage.':'没有水和灯光，航道无法恢复。'};
}

export function beaconGuide(run,en){
  const {room,current,verification}=run;
  if(!verification?.quality?.beacon||current.won||testConditions(room.exit.when,current.values))return;
  if(atBeaconChoice(run))return {phase:'choice',status:en?'High tide · Keep water or light':'涨潮了 · 留下水量还是灯光？',items:[]};
  const [boat,tower,wheel,net,pier]=room.objects.slice(2);
  const can=device=>device.actions.some(a=>testConditions(a.when,current.values));
  const offer=(phase,status,device,text)=>({phase,status,items:[{device,text}]});
  const first=en?'First crossing':'第一次渡河',second=en?'Return crossing':'第二次渡河';
  if(can(boat))return offer('start',first,boat,en?'Sail':'满水启航');
  if(can(wheel))return offer('wheel',en?'Water kept · Save charge':'水量还在 · 保住电量',wheel,en?'Turn wheel':'启动水轮');
  if(can(net))return offer('fog',en?'Light kept · Fill the tank':'灯光还在 · 装满水箱',net,en?'Collect fog':'集雾取水');
  if(can(tower))return current.values.water===3?
    offer('outbound',first,tower,en?'Light the beacon':'点亮灯塔'):
    offer('relight',second,tower,en?'Relight on wheel power':'用水轮重新点灯');
  if(can(pier))return offer('home',second,pier,en?'Guide ship home':'引船归港');
  return {phase:'stuck',status:en?'No passage · Restart the room for full water.':'航道已断 · 重开本关找回满水。',items:[]};
}
