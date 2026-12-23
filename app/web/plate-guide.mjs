// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {plateChart} from '../game/puzzle-plate.mjs';

const el=id=>document.getElementById(id);
const letters=[...'ABCD'];
function strip(id,label,lit,en){
  const row=el(id);
  if(!row.childElementCount){
    row.append(document.createElement('b'));
    for(const c of letters){
      const star=document.createElement('span');
      star.textContent=c;
      star.setAttribute('aria-hidden','true');
      row.append(star);
    }
    row.setAttribute('role','img');
  }
  row.firstElementChild.textContent=label;
  for(const [i,c] of letters.entries())row.children[i+1].dataset.lit=String(lit.includes(c));
  row.setAttribute('aria-label',label+' '+(lit?(en?'lit ':'亮 ')+[...lit].join(' '):en?'all dark':'全暗'));
}

export function renderPlate(run,en,selected,busy){
  const panel=el('plate-tools'),c=plateChart(run);
  panel.hidden=!c;
  if(!c)return;
  const {room,current}=run,v=current.values,phase=v[c.phase];
  const reserve=v.water===3?'water':v.power===3?'power':null;
  const carrier=!!v[c.carrier],first=c.first==='water';
  const film=reserve??(first===(phase===0)?'water':'power');
  const opposite=film==='water'?'power':'water';
  const name=f=>f==='water'?(en?'Water':'水片'):(en?'Charge':'电片');
  const lit=letters.filter((_,i)=>v[c.lamps[i]]).join('');
  const idle=carrier&&phase<2;
  const match=lit===c[film];
  const buttons=[...panel.querySelectorAll('[data-stop]')],keep=el('plate-keep');
  for(const b of buttons){
    b.hidden=true;b.dataset.stop='';delete b.dataset.objectId;
  }
  const canKeep=idle&&!!reserve;
  keep.hidden=!canKeep;
  keep.disabled=busy;
  keep.dataset.ready=String(canKeep);
  keep.textContent=reserve==='water'?(en?'Keep full water':'保留满水'):(en?'Keep full charge':'保留满电');
  let i=0;
  function stop(n,label){
    const b=buttons[i++],obj=room.objects[n-1];
    b.hidden=false;b.dataset.stop=n;b.dataset.objectId=obj.id;
    b.disabled=busy||current.won;
    b.dataset.ready='true';
    b.setAttribute('aria-pressed',String(selected===obj.id));
    b.textContent=(en?'#':'')+n+' '+label;
  }
  panel.dataset.stage=idle?'film':'lights';
  strip('plate-goal',idle?name(film)+' ✓':en?'Goal':'目标',c[film],en);
  strip('plate-other',idle?name(opposite):en?'Now':'当前',idle?c[opposite]:lit,en);
  let status;
  if(idle){
    if(canKeep)status=en?'Reset with the full reserve':'留满格的那项重置';
    else{
      status=en?'Choose a plate, then expose':'先选底片，再曝光';
      stop(3,en?'Expose':'曝光');
    }
    stop(4,en?'Switch plate':'换片');
  }else if(!reserve){
    status=en?'Lost plate · Restart room':'底片已丢失，请重开本关';
  }else if(phase===0){
    status=en?'Reset complete · Load the plate':'重置成功，装入底片';
    stop(8,en?'Load':'装片');
  }else if(phase===3){
    status=en?'Chart printed · Exit #9':'星图已冲印，去 9 号出口';
  }else if(match){
    status=en?'Exact match · Ready to print':'星图吻合，可以冲印';
    stop(8,en?'Print':'冲印');
  }else{
    status=en?'Flip the listed stars':'翻转标出的星，亮暗互换';
    c.controls.forEach((group,j)=>stop(j+4,group));
  }
  if(el('plate-status').textContent!==status)el('plate-status').textContent=status;
  el('plate-keys').dataset.count=String(i+Number(canKeep));
  const slot=room.objects.findIndex(o=>o.id===selected)+1;
  const group=c.controls[slot-4];
  if(phase===2&&group){
    const next=letters.filter(s=>lit.includes(s)!==group.includes(s)).join('');
    return en?'After #'+slot+' · '+(next?'Lit '+next:'All dark'):'操作 '+slot+' 号后 · '+(next?'亮起 '+next:'全暗');
  }
  if(phase===2&&!match)return en?'Light only '+c[film]:'只让 '+c[film]+' 亮起';
  return status;
}
