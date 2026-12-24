// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from '../game/engine.mjs';
import {skylineChart,outline} from '../game/puzzle-skyline.mjs';
const el=id=>document.getElementById('skyline-'+id);

function display(key,label,shape,hit=false){
  const card=el(key);
  card.dataset.match=String(hit);
  card.querySelector('strong').textContent=(hit?'✓ ':'')+label;
  card.setAttribute('aria-label',label+' '+[...shape].join(' '));
  if(card.dataset.shape===shape)return;
  card.dataset.shape=shape;
  card.querySelector('span').replaceChildren(...[...shape].map(n=>{
    const bar=document.createElement('b');
    bar.textContent=n;
    bar.style.setProperty('--floors',n);
    return bar;
  }));
}

export function renderSkyline(run,en,selected,busy){
  const chart=skylineChart(run);
  el('tools').hidden=!chart;
  if(!chart)return;
  const {room,current}=run,v=current.values,f=chart.fields;
  const a=v[f.a],b=v[f.b],shape=outline(chart,a,b);
  const open=testConditions(room.exit.when,v),lit=!!v[f.lit];
  const can=n=>room.objects[n-1].actions.some(action=>testConditions(action.when,v));
  const id=n=>room.objects[n-1].id;
  const match=can(8),water=shape===chart.water;
  for(const [key,x] of [['a',a],['b',b]])
    display(key,key.toUpperCase(),'0'.repeat(x)+chart[key]+'0'.repeat(3-x));
  display('current',en?'Now':'当前',shape);
  display('water',en?'Water':'水城',chart.water,water);
  display('power',en?'Power':'电城',chart.power,shape===chart.power);
  const lost=!lit&&!can(3);
  const status=open?(en?'Exit open':'出口已开'):lost?(en?'Light lost':'无法点灯'):
    !lit?(en?'Light first':'先点灯'):match?(water?(en?'Full water':'满水'):(en?'Full charge':'满电')):
    (en?'Taller wins':'每列取高');
  el('status').textContent=status;
  const main=el('action'),target=match?8:can(3)?3:null;
  main.hidden=!target&&!lost;
  main.disabled=busy||main.hidden;
  main.textContent=lost?(en?'Restart':'重开本关'):match?(en?'#8 Print':'#8 印影'):(en?'#3 Light':'#3 点灯');
  delete main.dataset.command;delete main.dataset.objectId;
  if(target)main.dataset.objectId=id(target);
  if(lost)main.dataset.command='restart';
  main.setAttribute('aria-controls',target?'inspector':'skyline-tools');
  main.setAttribute('aria-pressed',String(!!target&&selected===id(target)));
  main.dataset.ready=String(!main.hidden);

  let forecast;
  for(let n=4;n<=7;n++){
    const button=el('slide-'+n),enabled=can(n),dx=n%2?1:-1;
    const name=(n<6?'A':'B')+(en?(dx>0?' right':' left'):(dx>0?' 右移':' 左移'));
    const tip=enabled?(en?'After slide · ':'移动后 · ')+outline(chart,n<6?a+dx:a,n<6?b:b+dx):
      !lit||open?status:(en?'End of rail':'已到轨道尽头');
    button.disabled=busy||!enabled;
    button.dataset.objectId=id(n);
    button.setAttribute('aria-label','#'+n+' '+name+' · '+tip);
    button.setAttribute('aria-pressed',String(selected===id(n)));
    if(selected===id(n))forecast=tip;
  }
  if(selected===id(8)&&!open)forecast=match?status:(en?'Match either outline first.':'先拼出任一目标轮廓。');
  // The two exact offsets are the solution. An outline uniquely identifies
  // them, so the player can check the print rule using the visible skyline.
  function printConditions(branch){
    const goal=branch.index===0?chart.water:chart.power;
    return [...branch.conditions.filter(c=>c.field!==f.a&&c.field!==f.b),
      {text:(en?'Skyline = ':'轮廓 = ')+goal,current:shape,met:shape===goal}];
  }
  return {goal:lit&&!open&&!match?(en?'Match Water or Power. Use the higher digit in each column.':'每列取较大的数字，拼出水城或电城。'):status,
    forecast,printConditions:selected===id(8)?printConditions:undefined};
}
