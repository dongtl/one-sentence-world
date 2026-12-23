// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {prismRay} from '../game/prism-proof.mjs';

export function prismStatus(run,id,en){
  const beam=prismRay(run.room,run.current,run.verification?.quality?.prism);
  if(!beam)return;
  const [tower,steer,upper,left,prism]=run.room.objects.slice(2);
  const aim=direction=>en?'Points '+direction[0]:'向'+direction[1];
  if(id===tower.id)return !beam.lit?(en?'Dark':'已熄灭'):beam.open?(en?'Shutter open':'灯罩已开'):(en?'Shutter closed':'灯罩未开');
  if(id===steer.id)return aim(beam.arm?['down','下']:['right','右']);
  if(id===upper.id)return aim(beam.angle?['down','下']:['up','上']);
  if(id===left.id)return aim(beam.angle?['left','左']:['right','右']);
  if(id===prism.id&&beam.aligned&&!beam.complete&&beam.first!==beam.face)
    return beam.face==='top'?(en?'Top ready':'上面可收光'):(en?'Left ready':'左面可收光');
  if(id===prism.id)return beam.complete?(en?'Both lit':'双面已亮'):beam.first==='top'?(en?'Top lit':'上面已亮'):
    beam.first==='left'?(en?'Left lit':'左面已亮'):(en?'Both dark':'等待收光');
}

export function prismGuide({verification,current,room},en){
  const beam=prismRay(room,current,verification?.quality?.prism);
  if(!beam||beam.complete||current.won)return;
  const [tower,,,,glass]=room.objects.slice(2);
  if(!beam.lit)return {phase:'stuck',items:[],status:en?'Dark tower · Restart to recover the light':'灯已熄灭 · 重开本关找回灯光'};
  if(!beam.open)return {phase:'start',items:[{device:tower,text:en?'Open shutter':'打开灯罩'}],
    status:en?'Catch light from two sides':'让棱镜从两面收光'};
  const top=beam.face==='top';
  if(!beam.aligned||beam.first===beam.face){
    const goal=beam.first?beam.first==='top'?(en?'Left face next':'还差左面'):(en?'Top face next':'还差上面'):
      (en?'Beam misses':'光束偏离');
    return {phase:beam.aligned?'repeat':'miss',status:goal+(en?' · #4 steers · #5 & #6 turn together':' · 4 号转向 · 5、6 号联动'),items:[]};
  }
  const face=top?(en?'Top':'上面'):(en?'Left':'左面');
  const cost=beam.first?(en?'Free':'免费'):top?(en?'2 water':'耗 2 水'):(en?'2 charge':'耗 2 电');
  return {phase:beam.face,status:face+' · '+cost,items:[{device:glass,text:en?'Catch light':'收光'}]};
}
