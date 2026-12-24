// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from '../game/engine.mjs';
import {yardChart,readCars,swapCars,railwayText} from '../game/puzzle-yard.mjs';
const el=id=>document.getElementById(id);
function draw(row,cars,en){
  if(row.dataset.cars===cars&&row.dataset.lang===String(en))return;
  row.dataset.cars=cars;row.dataset.lang=String(en);
  row.replaceChildren(...[...cars].map(letter=>{
    const car=document.createElement('b');
    car.dataset.type=letter;car.textContent=railwayText(letter,en);
    return car;
  }));
}
export function renderYard(run,en,selected,busy){
  const chart=yardChart(run),panel=el('yard-tools');
  panel.hidden=!chart;
  if(!chart)return;
  const {room,current}=run,v=current.values,f=chart.fields;
  const text=s=>railwayText(s,en),cars=readCars(v,f);
  const id=n=>room.objects[n-1].id;
  const open=testConditions(room.exit.when,v),order=v[f.order];
  const loaded=order>0&&!open;
  const ticket=room.objects[2].actions.findIndex(a=>testConditions(a.when,v));
  const ready=order||Math.max(0,ticket);
  const goal=ready===1?chart.water:ready===2?chart.power:'';
  const matching=loaded&&goal===cars;
  const split=!ready&&!v[f.sent]&&v.water===3&&ticket<0;
  const main=el('yard-action'),choices=el('yard-levers');
  const swapping=loaded&&!matching;
  const target=matching?7:!loaded&&ticket>=0?3:null;
  let label,status;
  if(open)status=en?'Dispatched · Exit open':'列车已发出 · 出口开启';
  else if(matching){label=en?'Dispatch':'发车';status=en?'Order matched':'编组完成'}
  else if(loaded)status=en?'Swap neighbors':'交换相邻车厢';
  else if(ticket===0){label=en?'Get orders':'领单';status=en?'Pick up both orders':'领取两份货单'}
  else if(ticket>0){label=en?'Load':'装车';status=en?'Ready to load':'已选货单'}
  else if(split){label=en?'Keep one':'留一句';status=en?'Which order?':'选择货单'}
  else {label=en?'Restart':'重开本关';status=en?'Orders lost':'货单丢失'}
  el('yard-status').textContent=status;
  el('yard-choices').hidden=!!goal;
  el('yard-choices').textContent=(en?'Water ':'留水 ')+text(chart.water)+(en?' · Charge ':' · 留电 ')+text(chart.power);
  el('yard-view').hidden=!goal;
  if(goal){
    draw(el('yard-cars'),cars,en);draw(el('yard-order'),goal,en);
    el('yard-view').setAttribute('aria-label',(en?'Now ':'当前 ')+text(cars)+(en?', target ':'，目标 ')+text(goal));
  }
  main.hidden=!label;main.disabled=busy;main.textContent=label?(target?'#'+target+' ':'')+label:'';
  delete main.dataset.objectId;delete main.dataset.command;
  if(target)main.dataset.objectId=id(target);
  else if(label)main.dataset.command=split?'memory':'restart';
  main.setAttribute('aria-controls',target?'inspector':split?'memory-sheet':'yard-tools');
  main.setAttribute('aria-pressed',String(!!target&&selected===id(target)));
  choices.hidden=!swapping;
  let forecast;
  for(let i=0;i<3;i++){
    const n=4+i,b=el('yard-swap-'+n),next=swapCars(cars,i);
    const tip=next===cars?(en?'Matching cars stay put':'同类车厢无需交换'):(en?'After swap · ':'交换后 · ')+text(next);
    b.disabled=busy||!swapping||next===cars;b.dataset.objectId=id(n);
    b.setAttribute('aria-pressed',String(selected===id(n)));
    b.setAttribute('aria-label',b.textContent+' · '+tip);
    if(loaded&&selected===id(n))forecast=tip;
  }
  if(loaded&&selected===id(7))forecast=matching?status:(en?'Required · ':'目标 · ')+text(goal);
  return {goal:swapping?(en?'Swap neighbors to match the right-hand order. W = water, P = power.':'按右侧货单排列，扳道器交换相邻两节。'):status,forecast};
}
