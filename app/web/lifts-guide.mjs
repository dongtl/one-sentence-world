// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {advance,testConditions} from '../game/engine.mjs';
import {liftChart} from '../game/puzzle-lifts.mjs';

const el=id=>document.getElementById(id);
const floors=(v,f)=>'A'+v[f.a]+' B'+v[f.b];
const atChangeover=(v,f,gate)=>!!gate&&v[f[gate[0].toLowerCase()]]===Number(gate[1]);

export function liftGateStatus(run,id,en){
  if(id!==run.room.objects[3]?.id)return;
  const chart=liftChart(run),gate=chart?.spec.gate;
  if(!gate)return;
  const v=run.current.values,f=chart.fields;
  if(!v[f.phase])return en?'Start at #3':'先启动 3 号';
  if(v[f.phase]!==1)return en?'Dispatched':'已发货';
  return atChangeover(v,f,gate)?(en?'Ready to switch':'可换轨'):(en?'Needs ':'需到 ')+gate;
}

export function renderLifts(run,en,selected,busy,routes){
  const bar=el('lift-tools'),chart=liftChart(run);
  bar.hidden=!chart;
  if(!chart)return;
  const {room,current}=run,{fields:f,spec,timed}=chart,v=current.values;
  const gate=spec.gate;
  const atGate=values=>atChangeover(values,f,gate);
  const unlocked=atGate(v);
  bar.dataset.gate=gate??'';
  bar.dataset.unlocked=String(!!unlocked);
  const phase=v[f.phase],clock=v[f.clock],ready=phase===1;
  const at=n=>routes.get(room.objects[n-1].id)?.arrival;
  const allowed=n=>{
    const arrival=at(n);
    return !!arrival&&room.objects[n-1].actions.some(a=>testConditions(a.when,arrival.values));
  };
  const lost=!phase&&!allowed(3);
  const aligned=ready&&allowed(7);
  const missed=phase===2&&!allowed(8);
  const mode=v[f.reverse]?(en?'Opposite':'反向'):(en?'Together':'同向');
  const status=lost?(en?'Restart room to restore the motor':'重开本关恢复电机'):
    !phase?(en?'Start at #3':'在 3 号启动'):
    ready?mode+(aligned?(en?' · Dispatch ready':' · 可发货'):''):
    phase===3?(en?'Delivered · Exit':'已送达 · 去出口'):
    !clock?(en?'Expired · Retry at #7':'超时 · 7 号重发'):
    missed?(en?'Too late · Retry at 0':'赶不上 · 归零重发'):
    (en?'Sign at #8 · ':'8 号签收 · ')+clock+(en?' left':' 回合');
  el('lift-status').textContent=status;
  const note=gate+(en?(unlocked?' ready':' locked'):(unlocked?' 可换轨':' 未到站'));
  if(gate&&phase<=1){
    const indicator=document.createElement('span');
    indicator.textContent=phase?note:(en?'Switch at ':'换轨层 ')+gate;
    el('lift-status').append(indicator);
  }
  bar.dataset.late=String(lost||missed);
  let forecast,next;
  const n=room.objects.findIndex(o=>o.id===selected)+1;
  const controls={};
  if(ready)for(const i of [5,6]){
    const arrival=at(i);
    const step=arrival&&advance(room,arrival,{type:'interact',id:room.objects[i-1].id});
    const after=step?.state.values??v;
    const motion=k=>Math.sign(after[k]-v[k])+1;
    const arrow=['↓','–','↑'],words=en?['down','stays','up']:['下降','停住','上升'];
    controls[i]={label:'A'+arrow[motion(f.a)]+' B'+arrow[motion(f.b)],
      name:'A '+words[motion(f.a)]+' · B '+words[motion(f.b)]};
    if(n!==i||!step?.changed)continue;
    next=after;
    const hold=v[f.a]===next[f.a]?'A':v[f.b]===next[f.b]?'B':'';
    forecast=floors(v,f)+' → '+floors(next,f)+(hold?' · '+hold+(en?' stays':' 停住'):'');
    if(gate&&!!unlocked!==atGate(next))forecast+=(atGate(next)?
      (en?' · #4 unlocks':' · 解锁 4 号'):(en?' · #4 locks':' · 4 号锁定'));
  }
  const shafts=el('lift-floors');
  shafts.setAttribute('aria-label',floors(v,f)+(next?' → '+floors(next,f):'')+
    (gate?(en?' · Changeover ':' · 换轨层 ')+gate:''));
  for(const row of shafts.children){
    const k=f[row.dataset.car];
    for(const [i,mark] of [...row.querySelectorAll('b')].entries()){
      mark.setAttribute('aria-current',String(v[k]===i));
      mark.dataset.gate=String(gate===row.dataset.car.toUpperCase()+i);
      mark.dataset.next=String(next?.[k]===i&&v[k]!==i);
    }
  }
  for(const k of ['water','power']){
    const label=k==='water'?(en?'Water':'满水'):(en?'Charge':'满电');
    const order=el('lift-'+k);
    order.textContent=label+' A'+spec[k][0]+' B'+spec[k][1];
    order.dataset.match=String(''+v[f.a]+v[f.b]===spec[k]);
  }
  const labels={3:en?'Start':'启动',4:en?'Switch':'换向',
    7:phase===2?(en?'Retry':'重发'):(en?'Send':'发货'),8:en?'Sign':'签收'};
  for(const b of el('lift-keys').children){
    const i=Number(b.dataset.stop);
    b.hidden=lost||phase===3||(!phase?i!==3:ready?i<4||i>6&&!(aligned&&i===7):i!==(missed?7:8));
    if(b.hidden){delete b.dataset.objectId;delete b.dataset.ready;continue;}
    const o=room.objects[i-1];
    b.dataset.objectId=o.id;
    b.disabled=busy||(ready&&!allowed(i));
    b.dataset.ready=String(i===7&&allowed(i));
    b.textContent='#'+i+' '+(controls[i]?.label??labels[i]);
    b.setAttribute('aria-pressed',String(n===i));
    const command=controls[i]?.name??labels[i];
    b.setAttribute('aria-label','#'+i+' '+command);
  }
  el('lift-keys').hidden=lost||phase===3;
  const goal=ready&&!aligned?(en?'Blue is A, amber is B. A bar means that lift stays put.':'蓝色是 A，橙色是 B。横杠表示这一台会停在原层。'):
    aligned&&timed?(en?'Dispatch starts a 5-turn clock.':'发货后开始 5 回合倒计时。'):status;
  if(gate&&ready&&!aligned){
    const hint=unlocked?(en?'Switch at #4 now or keep moving.':'现在可以用 4 号换向，也可以继续移动。'):
      (en?'Bring '+gate[0]+' to floor '+gate[1]+' to unlock #4.':'让 '+gate[0]+' 到 '+gate[1]+' 层，就能用 4 号换向。');
    if(n===4)forecast=unlocked?(v[f.reverse]?(en?'Opposite → Together':'反向 → 同向'):
      (en?'Together → Opposite':'同向 → 反向')):hint;
    return {goal:hint,forecast};
  }
  return {goal,forecast};
}
