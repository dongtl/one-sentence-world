// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {advance,testConditions} from '../game/engine.mjs';
import {planWalk} from '../game/navigation.mjs';
import {freightChart} from '../game/puzzle-freight.mjs';

const el=name=>document.getElementById('freight-'+name);
const miss=(n,en)=>en?'Short by '+n+' turns':'差 '+n+' 回合';
const wrong=en=>en?'No order matches':'重量不符';
const total=(n,en)=>(en?'Total ':'合重 ')+n;
const payout=(chart,load,en)=>load===chart.water?(en?'Full water':'满水'):load===chart.power?(en?'Full charge':'满电'):null;

// Preview the chosen trip only. Start at the actual side the player will
// approach from, take the crate and reserve a final turn at the dock.
function preview(room,chart,device,route,en){
  const {fields:f}=chart;
  if(!route||!route.arrival.values[f.clock])return en?'Too late to pick up.':'来不及取货。';
  const step=advance(room,route.arrival,{type:'interact',id:device.id});
  if(!step.changed)return;
  const v=step.state.values,load=v[f.load],left=v[f.clock],label=total(load,en)+' · ';
  if(!v[f.second])return label+(en?left+' turns left':'余 '+left+' 回合');
  const reward=payout(chart,load,en);
  if(!reward)return label+wrong(en);
  const dock=planWalk(room,step.state,room.objects[7].at,true);
  if(!dock)return label+(en?'Dock out of reach':'无法靠近码头');
  const need=dock.actions.length+1;
  const timing=need>left?miss(need-left,en):need===left?(en?'Last turn':'最后 1 回合'):
    (en?(left-need)+' spare':'余 '+(left-need)+' 回合');
  return label+(en?'Dock needs '+need:'交货需 '+need+' 回合')+' · '+timing;
}

function voyage(run,chart,routes){
  const {room,current:{values:v}}=run,f=chart.fields;
  const ready=n=>room.objects[n-1].actions.some(a=>testConditions(a.when,v));
  const dock=routes.get(room.objects[7].id),needed=dock?dock.actions.length+1:Infinity;
  const phase=testConditions(room.exit.when,v)?'done':!v[f.line]?(ready(3)?'gate':'lost'):!v[f.clock]?'expired':
    !v[f.second]?'sailing':!ready(8)?'mismatch':needed>v[f.clock]?'late':'deliver';
  return {phase,dock,needed,ready};
}

// Do not select the destructive re-launch or suggest a particular pair
// while loading. Highlight the dock once the shipment can reach it.
export function freightFocus(run,chart,routes){
  const {phase}=voyage(run,chart,routes);
  if(phase==='sailing')return;
  return run.room.objects[phase==='deliver'?7:2].id;
}

export function renderFreight(run,en,selected,busy,routes){
  const bar=el('tools'),chart=freightChart(run);
  bar.hidden=!chart;
  if(!chart)return;
  const {room,current}=run,v=current.values,f=chart.fields;
  const opened=!!v[f.line],left=v[f.clock],load=v[f.load],done=testConditions(room.exit.when,v);
  const first=v[f.first],second=v[f.second],reward=payout(chart,load,en);
  const {phase,dock,needed,ready}=voyage(run,chart,routes);
  const id=n=>room.objects[n-1].id;
  const canDeliver=phase==='deliver',lost=phase==='lost';
  bar.dataset.phase=phase;
  const clear=en?'Clear load and restart free':'清空货物，免费重发';
  const status={
    done:en?'Exit open':'出口已开',
    gate:en?'Open #3 for 1 water. Take two crates.':'用 1 水开闸，选两箱货。',
    lost:en?'Gate lost. Restart the room.':'无法开闸，重开本关。',
    expired:en?'Time up. Retry free at #3.':'退潮了，回 3 号免费重发。',
    mismatch:wrong(en)+(en?'. Undo or retry at #3.':'，可撤销或回 3 号重发。'),
    late:dock?miss(needed-left,en)+(en?'. Undo or retry at #3.':'，可撤销或回 3 号重发。'):(en?'Dock out of reach':'无法靠近码头'),
    deliver:reward+(en?' · Deliver in '+needed+' turns':' · 交货需 '+needed+' 回合'),
    sailing:first?(en?'One more crate. Save time for delivery.':'再取一箱，留足到码头交货的时间。'):
      (en?'Match an order with two crates. Choose your route.':'选两箱凑够订单重量，留意取货顺序。')
  }[phase];
  el('clock').dataset.turns=String(left);
  el('clock').textContent=done?(en?'Sent':'已交货'):(en?'Tide ':'潮汐 ')+(opened?left:chart.turns);
  el('load').dataset.weight=String(load);
  el('load').textContent=total(load,en);
  el('water').textContent=(second&&load===chart.water?'✓ ':'')+(en?'Water ':'水单 ')+chart.water;
  el('power').textContent=(second&&load===chart.power?'✓ ':'')+(en?'Power ':'电单 ')+chart.power;
  const main=el('action'),target=canDeliver?8:3;
  main.hidden=done;
  main.disabled=busy||done;
  main.textContent=lost?(en?'Restart':'重开本关'):canDeliver?(en?'#8 Deliver':'#8 交货'):
    opened?(en?'#3 Retry':'#3 重发'):(en?'#3 Open':'#3 开闸');
  main.title=opened&&!canDeliver?clear:status;
  delete main.dataset.command;delete main.dataset.objectId;
  if(lost)main.dataset.command='restart';
  else main.dataset.objectId=id(target);
  main.setAttribute('aria-controls',lost?'freight-tools':'inspector');
  main.setAttribute('aria-pressed',String(!lost&&selected===id(target)));
  main.dataset.ready=String(phase!=='sailing'&&!done);
  let forecast;
  if(!done&&selected===id(3)&&opened)forecast=clear;
  if(!done&&selected===id(8))forecast=status;
  for(let n=4;n<=7;n++){
    const button=el('crate-'+n),name='ABCD'[n-4],weight=chart.weights[n-4];
    const taken=first===n-3||second===n-3,device=room.objects[n-1];
    button.disabled=busy||!ready(n);
    button.dataset.objectId=id(n);
    button.dataset.taken=String(taken);
    button.textContent=(taken?'✓ ':n+' ')+name+'·'+weight;
    const tip=(en?'Crate ':'箱 ')+name+(en?', weight ':'，重量 ')+weight+(taken?(en?', loaded':'，已装船'):'');
    button.setAttribute('aria-label','#'+n+' '+tip);
    button.setAttribute('aria-pressed',String(selected===id(n)));
    if(selected===id(n))forecast=taken?tip:ready(n)?preview(room,chart,device,routes.get(device.id),en):status;
  }
  return {goal:status,forecast};
}
