// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {advance,testConditions} from '../game/engine.mjs';
import {liftChart} from '../game/puzzle-lifts.mjs';

const el=id=>document.getElementById(id);
const floors=(v,f)=>'A'+v[f.a]+' B'+v[f.b];

export function renderLifts(run,en,selected,busy,routes){
  const bar=el('lift-tools'),chart=liftChart(run);
  bar.hidden=!chart;
  if(!chart)return;
  const {room,current}=run,{fields:f,spec,timed}=chart,v=current.values;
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
  }
  const shafts=el('lift-floors');
  shafts.setAttribute('aria-label',floors(v,f)+(next?' → '+floors(next,f):''));
  for(const row of shafts.children){
    const k=f[row.dataset.car];
    for(const [i,mark] of [...row.querySelectorAll('b')].entries()){
      mark.setAttribute('aria-current',String(v[k]===i));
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
  return {goal,forecast};
}
