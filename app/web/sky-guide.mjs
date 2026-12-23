// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from '../game/engine.mjs';
import {skyChart} from '../game/puzzle-sky.mjs';

const el=id=>document.getElementById(id);
export function renderSky(run,en,selected,busy,routes){
  const chart=skyChart(run),panel=el('sky-tools');
  panel.hidden=!chart;
  if(!chart)return;
  const {room,current,startFact}=run,v=current.values;
  const {clock,launched,boost,caught,done,trip,water,power,dock,direct}=chart;
  const left=v[clock],buttons=[...panel.querySelectorAll('[data-stop]')];
  for(const b of buttons){
    b.hidden=true;
    b.dataset.stop='';
    delete b.dataset.objectId;
  }
  const wait=el('sky-wait');
  wait.hidden=!left;
  wait.disabled=busy;
  wait.textContent=en?'Wait 1':'等 1 回合';
  let index=0;
  function stop(n,label){
    const btn=buttons[index++],o=room.objects[n-1],route=routes.get(o.id);
    btn.hidden=false;
    btn.textContent=(en?'#':'')+n+' '+label;
    btn.dataset.stop=n;
    btn.dataset.objectId=o.id;
    btn.dataset.ready=String(!!route&&o.actions.some(a=>testConditions(a.when,route.arrival.values)));
    btn.setAttribute('aria-pressed',String(selected===o.id));
    btn.disabled=busy||current.won;
  }
  function leg(n,name){
    const steps=routes.get(room.objects[n-1].id)?.actions.length;
    if(steps===undefined)return en?'No path':'不可达';
    const lack=steps+1-left;
    return lack>0?(en?lack+' short':'差 '+lack+' 格'):name+' '+steps+(en?'':' 步');
  }
  const intact=v[startFact.definition.field]===startFact.value;
  let text;
  if(testConditions(room.exit.when,v)){
    text=en?'Cargo safe · Leave at #'+(room.objects.length+1):'收帆完成 · 去 '+(room.objects.length+1)+' 号出口';
  }else if(!intact||v[done]){
    text=en?'Launch item lost · Restart room':'已失去牵引装置，请重开本关';
  }else if(v[caught]){
    text=en?'Cargo aboard · No time limit':'已接货 · 收帆不限时';
    stop(dock,en?'Dock':'收帆');
  }else if(left){
    const canLift=!v[boost]&&v[direct]!==3;
    text=en?'Range '+left+' · Keep 1 to act':'剩余航程 '+left+' · 操作至少留 1 格';
    if(canLift)stop(6,leg(6,en?'Lift':'借风'));
    stop(7,leg(7,en?'Pick up':'接货'));
  }else{
    text=v[launched]?(en?'Retry free at #3 or change wing':'回 3 号免费重飞，也能换翼'):
      (en?'Direct '+trip.direct+' steps · Keep 1 to act':'直飞 '+trip.direct+' 步 · 操作至少留 1 格');
    stop(4,(en?'Water · Range ':'水翼 · 航程 ')+water);
    stop(5,(en?'Power · Range ':'电翼 · 航程 ')+power);
    stop(3,en?'Launch':'起飞');
  }
  el('sky-status').textContent=text;
  panel.dataset.columns=String(index+Number(!!left));
}
