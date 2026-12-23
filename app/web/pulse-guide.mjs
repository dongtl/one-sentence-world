// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from '../game/engine.mjs';
import {planWalk} from '../game/navigation.mjs';

// Verified dispatches have a dry floor and the exit stays locked during
// delivery. Neither the relay nor the clock changes walking geometry.
// Measure the remaining walk even when it will be too late to interact.
function cost(room,current,devices){
  let total=0;
  for(const device of devices){
    const walk=planWalk(room,current,device.at,true);
    if(!walk)return Infinity;
    total+=walk.actions.length+1;
    current=walk.arrival;
  }
  return total;
}

export function pulseGuide({room,current,verification},en){
  const pulse=verification?.quality?.pulse;
  if(!pulse||current.won||testConditions(room.exit.when,current.values))return;
  const [send,direct,relay,far,sign]=room.objects.slice(2);
  const can=device=>device.actions.some(a=>testConditions(a.when,current.values));
  const remaining=current.values[room.timers[0]];
  const time=n=>n+(en?(n===1?' turn':' turns'):' 回合');
  const retry={device:send,text:en?'Resend free':'免费重发'};
  if(can(sign))return {phase:'received',status:en?'Delivered · No deadline':'已送达 · 不再计时',
    items:[{device:sign,text:en?'Sign':'签收'}]};
  if(!remaining&&!can(send))return {phase:'stuck',items:[],
    status:en?'Restart this room to restore full charge.':'重开本关找回满电电池。'};
  if(!remaining&&current.values.power!==3)return {phase:'retry',items:[retry],
    status:en?'Signal lost · Both routes reopen':'信号消失 · 重发可重选线路'};

  const via=can(far),phase=!remaining?'start':via?'relay':'live';
  const options=via?[[pulse.relay,[far]]]:[[pulse.direct,[direct]],[pulse.relay,[relay,far]]];
  const items=options.map(([reward,route])=>{
    const n=remaining?cost(room,current,route):reward.cost;
    const late=n>(remaining||pulse.turns);
    const prefix=route.length===2?(en?'→ #6 · ':'→ 6 号 · '):'';
    const end=en?reward.water+' water / '+reward.power+' charge':'水 '+reward.water+' 电 '+reward.power;
    return {device:route[0],late,load:reward.water===3?'water':'power',
      text:prefix+time(n),detail:late?(en?'Too late':'来不及'):end};
  });
  if(items.every(item=>item.late))return {phase:'late',items:[{device:send,text:en?'Retry at zero':'归零后重发'}],
    status:en?'Too late · '+time(remaining)+' left':'已来不及 · 还剩 '+time(remaining)};
  if(!remaining)items.unshift({device:send,text:en?'Start · −1 charge':'发报 · −1 电'});
  const status=remaining?(en?time(remaining)+' left · Walk + act':'剩 '+time(remaining)+' · 路线含操作'):
    (en?'Limit · ':'限时 ')+time(pulse.turns);
  return {phase,status,items};
}
