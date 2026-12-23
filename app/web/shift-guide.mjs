// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {shiftChart} from '../game/puzzle-shift.mjs';
import {testConditions} from '../game/engine.mjs';

const el=id=>document.getElementById(id);
export function renderShift(run,en,selected,busy,routes){
  const bar=el('shift-tools'),chart=shiftChart(run);
  bar.hidden=!chart;
  if(!chart)return;
  const {spec,coils,numbers,phase,arrived,charge}=chart,{objects,timers}=run.room;
  const v=run.current.values,done=!!v[arrived],sent=v[phase]===2,active=v[phase]===1;
  const lost=!done&&!v[phase]&&(v.power!==charge||v.water!==3);
  const high=v.water===1,clock=v[timers[0]];
  // Only the arrival beat can pay out, even when one beat remains here.
  const desk=routes.get(objects[5].id),beat=desk?.arrival.values[timers[0]]??0;
  const total=coils.reduce((sum,k)=>sum+v[k],charge),gap=spec.goal-total;
  const count=coils.filter(k=>v[k]).length;
  const ready=active&&objects[2].actions.some(a=>testConditions(a.when,v));
  const title=en?'Marks':'发车格数';
  const score=el('shift-total');
  score.hidden=sent||done||lost;
  score.textContent=(en?'Carry ':'继承 ')+charge+' · '+total+' / '+spec.goal;
  const pressure=high?(en?'High':'高压'):(en?'Low':'低压');
  const message=done?(en?'Stamped · Exit #9':'已验票，去 9 号出口'):
    lost?(en?'Starting charge lost · Restart room':'起始电量已丢失，请重开本关'):
    sent?!clock?(en?'Expired · Retry free':'已超时，免费重发'):
      !beat?(en?'Too late · Retry at #3 after expiry':'赶不上，超时后回 3 号重发'):
      beat===1&&desk.actions.length?(en?'Arrival 1 · Full charge':'抵达剩 1 拍，补满电'):
      beat===1?(en?'Last beat · Full charge':'最后一拍，补满电'):
      (en?'Early → water · 1 beat → charge':'早验补水，末拍充电'):
    !active?(en?'Latch all 3 coils':'接上三只线圈'):
    ready?(en?'All set · Dispatch':'已对准，可发车'):
    (en?'Latched '+count+'/3':'已接 '+count+'/3')+' · '+
      (gap<0?(en?'Over by '+(-gap):'超出 '+(-gap)+' 格'):
        !gap?(en?'Need all 3':'须接齐三只'):
        (en?'Need '+gap:'差 '+gap+' 格'));
  const status=el('shift-status');
  if(status.textContent!==message)status.textContent=message;
  bar.dataset.ready=String(ready);
  bar.dataset.over=String(active&&gap<0);
  bar.dataset.trip=String(sent||done||lost);
  if(!sent||done)el('counter-meter').hidden=true;
  const selectedNumber=objects.findIndex(o=>o.id===selected)+1;
  let forecast;
  for(const b of bar.querySelectorAll('[data-stop]')){
    const n=Number(b.dataset.stop),obj=objects[n-1];
    const at=n===6?desk?.arrival.values:v;
    const op=at&&obj.actions.find(a=>testConditions(a.when,at));
    b.hidden=!op;
    if(!op){delete b.dataset.objectId;continue;}
    b.disabled=busy;b.dataset.objectId=obj.id;
    b.setAttribute('aria-pressed',String(selectedNumber===n));
    const coil=coils[numbers.indexOf(n)];
    const locked=!!coil&&v[coil]>0;
    b.dataset.latched=String(locked);
    const text=coil?(locked?'✓ '+v[coil]:'+'+op.set[coil]):
      n===5?pressure+(high?' ×2':' ×1'):
      n===6?(en?'Stamp':'验票'):
      ready?(en?'Dispatch':'发车'):sent?(en?'Retry':'重发'):(en?'Power up':'通电');
    b.textContent='#'+n+' '+text;
    const hint=coil?(locked?(en?'Release ':'拆下 ')+v[coil]:(en?'Latch +':'接入 +')+op.set[coil]):
      n===5?(high?(en?'Lower pressure, return 1 water':'降压，退回 1 水'):(en?'Raise pressure, reserve 1 water':'升压，占用 1 水')):text;
    b.setAttribute('aria-label','#'+n+' '+hint);
    b.title=hint;
    if(selectedNumber===n&&coil){
      forecast=hint+' · '+title+' '+total+' → '+(total-v[coil]+op.set[coil])+' / '+spec.goal;
    }
  }
  const goal=active&&!ready?(en?'✓ = latched. Tap to release. #5 doubles new coils only.':
    '✓ 表示已接，再按拆下。5 号升压只让新接线圈翻倍。'):message;
  return {goal,forecast};
}
