// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from '../game/engine.mjs';

const el=id=>document.getElementById(id);

function timing(p,v,route){
  const remaining=v[p.blue]||v[p.gold];
  const beats=remaining?[p.high+p.low-remaining]:[p.high,p.low];
  const left=(route?.arrival.values??v)[p.clock];
  return {beats,left,at:beats.find(n=>n<=left)};
}

export function bellStatus(run,id,en,route){
  const p=run.verification?.quality?.bells;
  if(!p)return;
  const i=run.room.objects.findIndex(o=>o.id===id),v=run.current.values;
  if(i<2)return;
  const both=v[p.blue]&&v[p.gold],any=v[p.blue]||v[p.gold];
  const arrival=route?.arrival.values??v;
  if(v[p.done])return v[p.wound]?(en?'Saved':'已收曲'):(en?'Restart room':'请重开本关');
  if(i===2){
    if(both)return en?'Collect at #6':'去 6 号收曲';
    if(arrival[p.clock])return en?'In progress':'本趟进行中';
    const canStart=run.room.objects[i].actions.some(a=>testConditions(a.when,arrival));
    return canStart?(en?'Start · '+p.length:'起拍 · '+p.length+' 拍'):(en?'Restart room':'请重开本关');
  }
  if(i===5)return both?(en?'Save duet':'可收曲'):!any||arrival[p.clock]?(en?'Both notes needed':'等待双钟'):(en?'Erase note':'可擦除');
  const own=v[i===3?p.blue:p.gold];
  if(own)return en?'Recorded '+own:'已录 '+own+' 拍';
  if(!v[p.clock])return en?'Start at #3':'先去 3 号';
  const {at,left}=timing(p,v,route);
  if(!at)return en?'Late · Retry #3':'已错过 · 回 3 号';
  if(at===left)return en?'Ring at '+at:'剩 '+at+' 拍可敲';
  return route?.actions.length?(en?'Wait '+(left-at)+' on arrival':'抵达后等 '+(left-at)+' 拍'):
    en?'Wait '+(left-at)+(left-at===1?' beat':' beats'):'再等 '+(left-at)+' 拍';
}

export function bellForecast(run,id,en,route){
  const p=run.verification?.quality?.bells;
  if(!p||!route)return;
  const v=run.current.values,i=run.room.objects.findIndex(o=>o.id===id);
  if(!v[p.clock]||![3,4].includes(i)||v[i===3?p.blue:p.gold])return;
  const {at}=timing(p,v,route);
  return {outcome:bellStatus(run,id,en,route),late:!at,
    hint:at?(en?'Ring when the clock reads '+at+'.':'等到剩 '+at+' 拍时敲钟。'):
      (en?'Start a fresh trip at #3. Your recording stays.':'回 3 号免费重发，已录的钟声保留。')};
}

// Use the route the player actually selected, including turns spent walking.
// No automatic waits. The earlier of the two readings is itself a choice.
export function bellView(run,en,selected,route,routes){
  const p=run.verification?.quality?.bells;
  if(!p)return;
  const {room,current}=run,v=current.values;
  const blue=v[p.blue],gold=v[p.gold],clock=v[p.clock],sum=p.high+p.low;
  const one=blue||gold,both=blue&&gold;
  const open=testConditions(room.exit.when,v);
  const devices=room.objects.slice(2);
  const arrival=o=>routes?.get(o.id)?.arrival.values??v;
  const ready=devices.map(o=>(!routes||routes.has(o.id))&&o.actions.some(a=>testConditions(a.when,arrival(o))));
  const erase=!both&&one&&!arrival(devices[3])[p.clock];
  const labels=en?['Start','Blue','Gold',erase?'Erase':both?'Save':'Box']:
    ['起拍','蓝钟','金钟',erase?'擦除':both?'收曲':'音盒'];

  if(blue)labels[1]+=' '+blue;
  if(gold)labels[2]+=' '+gold;
  const active=devices.findIndex(d=>d.id===selected);
  const second=blue?5:4,target=sum-one;
  const checking=(active===1&&!blue||active===2&&!gold)&&route;
  const {beats,left,at}=timing(p,v,checking||null);
  let text;
  if(open)text=en?'Duet saved · Exit #7':'已收曲 · 去 7 号出口';
  else if(!v[p.wound])text=!ready[0]?(en?'Restart the room':'请重开本关'):
    en?'Start #3 · Two beats total '+sum:'3 号起拍 · 两声合计 '+sum+' 拍';
  else if(both)text=en?'Both notes · Save at #6':'两声齐了 · 去 6 号收曲';
  else if(!clock)text=en?'Retry #3 · '+(one?'#'+second+' at '+target:'Pick either bell'):
    '3 号重发 · '+(one?second+' 号敲 '+target+' 拍':'任选一口钟');
  else{
    const walking=checking&&route.actions.length>0;
    const prefix=walking?(en?'Arrive on '+left+' · ':'抵达剩 '+left+' 拍 · '):'';
    if(!at)text=prefix+(en?'Late · Retry #3':'已错过 · 回 3 号');
    else if(checking){
      const delay=left-at;
      text=prefix+(delay?(en?'Wait '+delay+' to '+at:'再等 '+delay+' 拍到 '+at):
        (en?'Ring at '+at:'剩 '+at+' 拍可敲'));
    }else text=one?(en?'Ring #'+second+' at '+target:second+' 号钟在剩 '+target+' 拍敲响'):
      (en?'Either bell at '+p.high+' or '+p.low:'剩 '+p.high+' 或 '+p.low+' 拍时敲任一钟');
  }
  return {ready,labels,devices,text,blue,gold,clock,beats,high:p.high,low:p.low,open};
}

export function renderBells(run,en,selected,busy,rules,routes){
  const view=bellView(run,en,selected,rules.route,routes),bar=el('bell-tools'),guide=el('bell-guide');
  bar.hidden=guide.hidden=!view;
  if(!view)return;
  const {devices,ready,labels,blue,gold,clock,high,low,beats,open}=view;
  [...bar.children].forEach((btn,i)=>{
    btn.dataset.objectId=devices[i].id;
    btn.textContent=(en?'#':'')+(i+3)+' '+labels[i];
    btn.setAttribute('aria-pressed',String(selected===devices[i].id));
    btn.dataset.ready=String(ready[i]);
    btn.dataset.recorded=String(Boolean(i===1?blue:i===2?gold:false));
    btn.disabled=busy||run.current.won;
  });
  const meter=el('counter-meter');
  const targets=open||blue&&gold?[]:beats;
  meter.setAttribute('aria-label',[(en?'Beats left ':'本趟余拍 ')+clock,
    targets.length?(en?'Ring at ':'目标拍数 ')+targets.join(', '):'',view.text].filter(Boolean).join(' · '));
  for(const tick of meter.querySelectorAll('.counter-tick')){
    tick.dataset.mark=String(targets.includes(Number(tick.textContent)));
  }
  el('bell-status').textContent=view.text;
  const wait=el('bell-wait');
  wait.textContent=en?'Wait 1':'等 1 拍';
  wait.disabled=busy||!clock;
  for(const [id,a,b] of [['water',high,low],['power',low,high]]){
    const option=el('duet-'+id),water=id==='water';
    option.dataset.complete=String(Boolean(blue&&gold));
    option.dataset.chosen=String(Boolean(blue||gold)&&(!blue||a===blue)&&(!gold||b===gold));
    option.firstElementChild.textContent=en?'Blue '+a+' · Gold '+b:'蓝 '+a+' · 金 '+b;
    option.lastElementChild.textContent=en?(water?'3 water · 1 charge':'1 water · 3 charge'):(water?'3 水 1 电':'1 水 3 电');
  }
}
