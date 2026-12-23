// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from '../game/engine.mjs';
import {convoyChart,waterBerths,winches} from '../game/puzzle-convoy.mjs';

const el=id=>document.getElementById(id);
function ticket(id,label,word,match){
  const item=el('convoy-'+id);
  item.querySelector('span').textContent=label;
  item.querySelector('b').textContent=word;
  item.dataset.match=String(match);
}

export function renderConvoy(run,en,selected,busy){
  const bar=el('convoy-tools'),chart=convoyChart(run);
  bar.hidden=!chart;
  if(!chart)return;
  const v=run.current.values,objects=run.room.objects;
  const {orders,slots,delivered,carrier,value}=chart;
  const launched=!!v[slots[0]],lost=v[carrier]!==value;
  const done=launched&&!!v[delivered],now=waterBerths(chart,v);
  const match=orders.water===now||orders.power===now;
  ticket('current',en?'Water boats':'水船',now||'–',false);
  ticket('water',en?'Keep water':'留满水',orders.water,orders.water===now);
  ticket('power',en?'Keep charge':'留满电',orders.power,orders.power===now);
  for(const b of bar.querySelectorAll('button[data-stop]')){
    const n=Number(b.dataset.stop),obj=objects[n-1];
    const visible=!lost&&!done&&(n===3?!launched:launched&&(n!==8||match));
    b.hidden=!visible;
    if(!visible){delete b.dataset.objectId;delete b.dataset.ready;continue;}
    const ready=obj.actions.some(a=>testConditions(a.when,v));
    b.dataset.objectId=obj.id;
    b.dataset.ready=String(ready);
    b.disabled=busy||run.current.won||!ready;
    b.setAttribute('aria-pressed',String(obj.id===selected));
    const label=n===3?(en?'Launch':'放船'):n===8?(en?'Send':'签收'):winches[n-4];
    b.textContent=(en?'#':'')+n+' '+label;
    b.setAttribute('aria-label',b.textContent+(ready?'':en?' · same cargo':' · 货物相同'));
  }
  const message=lost?(en?'Lost #3 · Restart room':'3 号已失效，请重开本关'):
    done?(en?'Signed · Exit #9':'已签收，去 9 号出口'):
    !launched?(en?'Launch at #3':'用 3 号放船'):
    match?(en?'Ready at #8 · or keep swapping':'可去 8 号签收，或继续交换'):
    en?'Swap adjacent boats':'交换相邻的水船和电船';
  const status=el('convoy-status');
  if(status.textContent!==message)status.textContent=message;
  bar.dataset.done=String(done||lost);
  const n=objects.findIndex(o=>o.id===selected)+1;
  let forecast;
  if(n>=3){
    if(lost||done)forecast=message;
    else if(!launched)forecast=en?'#3 launches water at '+orders.start+'.':'3 号放船后，水船在 '+orders.start+'。';
    else if(n===3)forecast=en?'Canal already open.':'水道已开通。';
    else if(n===8)forecast=!match?
      (en?'Move water to '+orders.water+' or '+orders.power+'.':'先把水船移到 '+orders.water+' 或 '+orders.power+'。'):
      now===orders.water?(en?'Sign for 3 water · 1 charge':'签收后剩 3 水 1 电'):(en?'Sign for 1 water · 3 charge':'签收后剩 1 水 3 电');
    else{
      const op=objects[n-1].actions.find(a=>testConditions(a.when,v));
      forecast=op?(en?'Water boats ':'水船 ')+now+' → '+waterBerths(chart,{...v,...op.set}):
        (en?'Same cargo. Choose a different pair.':'这两艘船货物相同，换一组。');
    }
  }
  return {goal:forecast??message,forecast};
}
