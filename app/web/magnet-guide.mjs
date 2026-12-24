// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from '../game/engine.mjs';
import {magnetChart} from '../game/puzzle-magnet.mjs';

const element=id=>document.getElementById(id);
const labels=[['左站','Left'],['水轮','Wheel'],['磁芯','Magnet'],['电机','Motor'],['右站','Right']];
const side=(right,en)=>right?(en?'Right':'右台'):(en?'Left':'左台');

function needsRestart(run,chart){
  const v=run.current.values;
  return !v[chart.on]&&!run.room.objects[2].actions.some(a=>testConditions(a.when,v));
}

function describe(run,chart,number,en){
  if(number<3||number>7)return;
  const v=run.current.values,object=run.room.objects[number-1],right=v[chart.car];
  const action=object.actions.find(a=>testConditions(a.when,v));
  const t=(zh,english)=>en?english:zh;
  let label=labels[number-3][Number(en)],status,forecast;
  if(needsRestart(run,chart)){
    status=t('重开本关','Restart room');
    forecast=t('重置后失去了启动条件。请点「重开本关」恢复 3 号装置。',
      'The reset removed the start condition. Restart the room to restore device #3.');
  }else if(v[chart.signed]){
    status=t('已签收','Signed');
    forecast=t('余量已锁定，可以去出口了。','Payout locked. Go to the exit.');
  }else if(!v[chart.on]){
    if(number===3)label=t('启动','Start');
    status=action?label:t('先启动','Start at #3');
    forecast=action?(en?run.room.translations.en[object.hint]:object.hint):
      t('先在 3 号装置兑换水电，启动缆车。','Trade at #3 to power the car first.');
  }else if(action){
    const sign=action.set[chart.signed]===1;
    const empty=number===3||number===7;
    const arrow=right?' ←':' →';
    if(sign)label=t('签收','Sign');
    else if(empty)label=t('空车','Car')+arrow;
    status=sign||empty?label:side(v[object.stateField],en)+arrow;
    const destination=action.set[chart.car]?'right':'left';
    forecast=sign?t('将锁定当前水电并解锁出口。','This will lock both reserves and open the exit.'):
      empty?t('空车将开往'+side(action.set[chart.car],false)+'。','The empty car will move '+destination+'.'):
        t(label+'将送至'+side(action.set[chart.car],false)+'。',label+' will move '+destination+'.');
    if(action.set.water!=null){
      const amount=action.set.water+' / '+action.set.power;
      forecast+=t('水 / 电将变为 '+amount+'。',' Water / charge will be '+amount+'.');
    }
  }else if(number===3?!right:number===7?right:v[object.stateField]!==right){
    status=number===3||number===7?t('车已到站','Car here'):side(v[object.stateField],en);
    forecast=number===3||number===7?t('车已在本站。运齐三件货，再到 7 号签收。','Car already here. Deliver all three loads and sign at #7.'):
      t('货物和缆车不在同一侧。先把车开到货物那边。','Car and cargo are on opposite sides. Bring the car to the load.');
  }else{
    status=t('磁芯冲突','Unsafe');
    forecast=t('这样发车，会把磁芯和机器留在没有车保护的平台。','That would leave the magnet with a machine without the car to shield them.');
  }
  return {label,status,forecast,ready:Boolean(action)};
}

export function magnetStatus(run,id,en){
  const chart=magnetChart(run);
  if(chart)return describe(run,chart,run.room.objects.findIndex(o=>o.id===id)+1,en)?.status;
}

export function renderMagnet(run,en,selected,busy){
  const panel=element('magnet-tools'),chart=magnetChart(run);
  panel.hidden=!chart;
  if(!chart)return;
  const v=run.current.values,track=element('magnet-track'),right=v[chart.car],powered=v[chart.on];
  const loads=[chart.wheel,chart.core,chart.motor];
  const count=loads.filter(k=>v[k]).length;
  track.dataset.car=right?'right':'left';
  track.dataset.on=String(Boolean(powered));
  const caption=[en?'Car · '+side(right,en):'缆车在'+side(right,en)];
  [...track.querySelectorAll('.magnet-bay')].forEach((bay,b)=>{
    bay.firstElementChild.textContent=side(b,en);
    const names=[];
    [...bay.querySelectorAll('i')].forEach((slot,i)=>{
      const loaded=v[loads[i]]===b;
      slot.dataset.loaded=String(loaded);
      slot.textContent=loaded?String(i+4):'·';
      if(loaded)names.push(labels[i+1][Number(en)]);
    });
    caption.push(side(b,en)+' · '+(names.join(en?', ':'、')||(en?'Empty':'空')));
  });
  track.setAttribute('aria-label',caption.join(' · '));
  let forecast;
  for(const button of panel.querySelectorAll('button')){
    const n=Number(button.dataset.stop),object=run.room.objects[n-1];
    const view=describe(run,chart,n,en),active=selected===object.id;
    button.dataset.objectId=object.id;
    button.dataset.ready=String(view.ready);
    button.setAttribute('aria-pressed',String(active));
    button.setAttribute('aria-label',n+' '+view.label+' · '+view.status);
    button.lastElementChild.textContent=view.label;
    button.disabled=busy;
    if(active)forecast=view.forecast;
  }
  const goal=needsRestart(run,chart)?(en?'Restart this room to restore #3':'请重开本关，恢复 3 号装置'):
    v[chart.signed]?(en?'Signed · Go to the exit':'已签收，前往出口'):
    !powered?(en?'Start at #3 · One load per trip':'用 3 号启动，每趟一件'):
    count===3?(en?'All delivered · Sign at #7 or move again':'已运齐，可在 7 号签收或改运'):
    (en?'Delivered ':'已送达 ')+count+'/3 · '+caption[0];
  return {goal,forecast,chart};
}
