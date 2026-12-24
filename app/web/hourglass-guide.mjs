// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {hourglassChart} from '../game/puzzle-hourglass.mjs';
import {advance,testConditions} from '../game/engine.mjs';
import {planWalk} from '../game/navigation.mjs';

function phase(run){
  const chart=hourglassChart(run);
  if(!chart)return;
  const {room,current}=run,v=current.values,f=chart.fields;
  const home=v[f.home],sand=v[f.sand],gate=v[f.gate],returning=v[f.flipped];
  const rest={chart,sand,gate};
  if(v[f.done])return {...rest,step:'done'};
  if(home){
    const expired=!sand||!gate;
    return {...rest,home,goal:home===1?chart.west:chart.east,
      step:expired?'retry':returning?'return':'flip',n:expired||returning?4+home:4};
  }
  const ready=n=>room.objects[n-1].actions.some(a=>testConditions(a.when,v));
  if(ready(3))return {...rest,step:'split',n:3};
  if(ready(5)||ready(6))return {...rest,step:'start',n:ready(5)?5:6};
  if(v.water===3&&!returning)return {...rest,step:'keep',command:'memory'};
  return {...rest,step:'lost',command:'restart'};
}
export function hourglassFocus(run){
  const n=phase(run)?.n;
  return n?run.room.objects[n-1].id:undefined;
}

// Only name the operation that will execute on the selected tile. A
// return to a closed station can restart the trip instead of claiming it.
export function glassOperation(run,id,route,en){
  if(!route)return;
  const chart=hourglassChart(run);
  if(!chart)return;
  const station=run.room.objects.findIndex(o=>o.id===id);
  if(station<2)return;
  const action=run.room.objects[station].actions.find(a=>testConditions(a.when,route.arrival.values));
  if(!action)return;
  const {fields:f}=chart;
  const label=station===2?['分砂','Split']:station===3?['翻转','Flip']:action.set[f.done]?['封存','Seal']:
    route.arrival.values[f.home]?['免费重试','Retry']:['出发','Start'];
  return {button:label[Number(en)],status:en?
    (route.actions.length?label[1]+' on arrival':label[1]+' available'):(route.actions.length?'抵达可':'可')+label[0]};
}

// Forecast the route the player actually selected. Use the arrival tile
// for the return distance, including detours after a manual approach.
export function hourglassPreview(run,p,route,en){
  const {room}=run,{fields:f}=p.chart,v=route.arrival.values;
  const here=route.actions.length===0;
  if(!v[f.gate]||!v[f.sand])return en?'Time up on arrival. Retry at home.':'抵达时已超时，回原站重试。';
  if(p.step==='return'){
    const delta=v[f.sand]-p.goal;
    if(delta<0||delta>=v[f.gate])return en?'Missed the seal. Undo or retry after timeout.':'错过封存时机，可撤销或等超时重试。';
    if(delta>0)return en?'Wait '+delta+' at home.':'回站后等 '+delta+' 拍。';
    return here?(en?'Seal now.':'现在封存。'):(en?'Arrive with exactly '+p.goal+' sand.':'抵达时正好剩 '+p.goal+' 沙。');
  }
  const flip=advance(room,route.arrival,{type:'interact',id:room.objects[3].id});
  if(!flip.changed)return en?'Wait until sand is between 4 and 1 to flip.':'等到余沙为 4 至 1 才能翻转。';
  const d=planWalk(room,flip.state,room.objects[p.home+3].at,true).actions.length;
  const sand=flip.state.values[f.sand],gate=flip.state.values[f.gate];
  return en?(here?'If flipped now':'If flipped on arrival')+' → '+sand+' sand · Gate '+gate+' · '+d+' steps back':
    (here?'若现在翻':'若抵达就翻')+' → '+sand+' 沙 · 关站剩 '+gate+' 拍 · 回程 '+d+' 步';
}

const el=id=>document.getElementById('hourglass-'+id);
export function renderHourglass(run,en,selected,busy,routes){
  const bar=el('tools'),p=phase(run);
  bar.hidden=!p;
  if(!p)return;
  const {step,chart,n,home,command,sand,gate}=p;
  const active=step==='flip'||step==='return',target=n&&run.room.objects[n-1].id;
  const route=routes.get(target);
  const preview=active&&route&&hourglassPreview(run,p,route,en);
  const labels={
    split:['分砂','Split'],keep:['留一句','Keep one'],start:['出发','Start'],flip:['翻砂台','Glass'],
    return:['回站','Home'],retry:['重试','Retry'],lost:['重开','Restart']
  };
  const status=preview||({
    split:['先分砂，再留一句重置。','Split first. Then keep one fact.'],
    keep:['留水得满水，留电得满电。','Keep water or charge to refill it.'],
    start:['出发后，走路和等待都消耗两种时间。','Each step or wait spends both clocks.'],
    retry:['已超时，回原站免费重试。','Out of time. Retry for free at home.'],
    lost:['线索已丢失，重开可恢复。','Lost the split. Restart to recover.'],
    done:['流沙已封存，出口开启。','Sand sealed. Exit open.']
  })[step][Number(en)];
  const heading=home?(en?'#'+(4+home)+' needs '+p.goal+' sand':(4+home)+' 号需 '+p.goal+' 沙'):
    (en?'Water #5 · '+chart.west+' sand   /   Charge #6 · '+chart.east+' sand':'留水 5 号需 '+chart.west+' 沙　留电 6 号需 '+chart.east+' 沙');
  el('heading').textContent=heading;
  el('status').textContent=status;
  bar.dataset.phase=step;
  el('clocks').hidden=!active;
  if(active)for(const [key,value,max,label] of [['sand',sand,7,en?'Sand':'余沙'],['gate',gate,12,en?'Gate':'关站']]){
    const row=el(key);
    row.firstElementChild.textContent=label+' '+value;
    row.lastElementChild.style.setProperty('--amount',100*value/max+'%');
  }
  el('wait').hidden=!active;
  el('wait').disabled=busy;
  el('wait').textContent=en?'Wait 1':'等一拍';
  const button=el('target');
  button.disabled=busy;
  button.hidden=step==='done';
  button.textContent=(n?'#'+n+' ':'')+(labels[step]?.[Number(en)]??'');
  delete button.dataset.objectId;delete button.dataset.command;
  if(target)button.dataset.objectId=target;
  if(command)button.dataset.command=command;
  button.setAttribute('aria-controls',command==='memory'?'memory-sheet':command?'hourglass-tools':'inspector');
  button.setAttribute('aria-pressed',String(!!target&&target===selected));
  return {goal:active?heading+' · '+(en?'Flip to recover spent sand. Keep the gate above zero.':'翻转取回已流走的沙，关站时间必须大于零。'):status,
    forecast:target===selected&&preview?preview:undefined};
}
