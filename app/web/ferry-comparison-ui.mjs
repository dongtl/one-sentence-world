// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {ferrySnapshot,nextHarbor,turnDifference} from './ferry-tradeoff.mjs';
import {harborName} from '../game/harbors.mjs';

function node(tag,text,className){
  const result=document.createElement(tag);
  if(text!=null)result.textContent=text;
  if(className)result.className=className;
  return result;
}

function summary(difference,en){
  if(!difference)return en?'Both routes take the same time.':'两条路线用时相同。';
  const turns=Math.abs(difference);
  const quicker=difference>0?(en?'Switching':'切信号'):(en?'Spending one':'花一格货物');
  return en?quicker+' saves '+turns+(turns===1?' turn':' turns')+' on this route':'按这条路线，'+quicker+'省 '+turns+' 回合';
}

function renderEstimate(box,prices,en,water,port,shortest=false){
  const result=shortest?prices.shortest:prices;
  if(!result){
    box.textContent=en?'Comparison unavailable. You can still play.':'暂时无法比较，可以继续操作。';
    return;
  }
  const {here,next}=result;
  const unit=en?(water?'water':'charge'):(water?'水':'电');
  const table=node('table');
  const headings=table.createTHead().insertRow();
  const labels=en?['Delivery','Here','Next','Total']:['交货方式','本关','下关','合计'];
  for(const [i,label] of labels.entries()){
    if(!next&&i>1)break;
    const th=node('th',label);th.scope='col';headings.append(th);
  }
  const body=table.createTBody();
  const totals=here.map((turns,i)=>turns+(next?.[i]??0));
  const scale=100/Math.max(...totals);
  const options=en?['Spend 1 '+unit,'Switch signal']:['花 1 '+unit,'切换信号'];
  for(const [i,label] of options.entries()){
    const row=body.insertRow(),heading=node('th',label);heading.scope='row';
    const left=en?(2+i)+' left':'余 '+(2+i)+' '+unit;
    const route=i?(en?'express':'直启'):(en?'manual':'手动');
    heading.append(node('small',next?left+' · '+route:left));
    row.append(heading,node('td',here[i]));
    if(next)row.append(node('td',next[i]),node('td',totals[i]));
    row.style.setProperty('--here',here[i]*scale+'%');
    row.style.setProperty('--total',totals[i]*scale+'%');
  }
  const basis=shortest?(en?'Fewest turns from here. No resets.':'从当前位置算最短回合，不重置。'):
    (en?'Auto-walk from here. No resets.':'从当前位置点设备自动走，含操作，不重置。');
  const method=node('div',null,'ferry-basis');
  method.append(node('p',basis));
  if(prices.shortest){
    const toggle=node('button',shortest?(en?'Auto-walk':'看自动行走'):(en?'Fewest turns':'看最短回合'),'quiet');
    toggle.type='button';toggle.id='ferry-walk-mode';
    toggle.addEventListener('click',()=>{
      renderEstimate(box,prices,en,water,port,!shortest);
      document.getElementById('ferry-walk-mode').focus({preventScroll:true});
    });
    method.append(toggle);
  }
  box.replaceChildren(method,table);
  if(next){
    if(port){
      const signed=n=>n<0?'−'+Math.abs(n):n>0?'+'+n:'0';
      const now=signed(here[1]-here[0]),later=signed(next[1]-next[0]);
      const name=harborName(port,en);
      box.append(node('p',en?'Switch signal · '+now+' here, '+later+' at '+name:
        '切信号 · 本关 '+now+' 回合，'+name+' '+later+' 回合'));
    }
    box.append(node('strong',summary(turnDifference(result),en),'ferry-delta'),
      node('p',en?'Other actions or detours can reverse the result. Assumes you keep the '+unit+' fact and use automatic offline generation. AI designs may differ.':
        '换操作或绕路，结果可能反转。假设出口保留'+(water?'水量':'电量')+'，下关用「快速内置生成」和「自动选择」。AI 设计可能不同。','ferry-note'));
  }else{
    box.append(node('p',en?'Only this room is verified. Next room costs are unknown.':'仅本关通过复核，暂不计入下一关。','ferry-note'));
  }
}

export function attachFerryComparison(getGame){
  const dialog=document.getElementById('ferry-comparison');
  const box=document.getElementById('ferry-estimate');
  let active;
  function stop(){
    if(!active)return;
    clearTimeout(active.timer);
    active.worker?.terminate();
    active=null;
  }
  dialog.addEventListener('close',()=>{if(!dialog.open)stop()});
  document.getElementById('compare-ferry').addEventListener('click',()=>{
    const game=getGame(),snapshot=game&&ferrySnapshot(game.run);
    if(!snapshot||dialog.open)return;
    stop();
    const en=game.language==='en',water=snapshot.field==='water';
    const port=nextHarbor(game.run,snapshot.field)?.port;
    document.getElementById('ferry-comparison-title').textContent=en?
      (water?'Return for 1 water?':'Return for 1 charge?'):(water?'为 1 格水折返，值吗？':'为 1 格电折返，值吗？');
    box.textContent=en?'Checking both deliveries locally…':'正在本地复算两条路线…';
    dialog.showModal();
    const job={};
    active=job;
    function finish(result){
      if(job!==active)return;
      stop();
      if(dialog.open)renderEstimate(box,result??job.local,en,water,port);
    }
    try{
      const worker=new Worker(new URL('./ferry-tradeoff-worker.mjs',import.meta.url),{type:'module'});
      job.worker=worker;
      job.timer=setTimeout(()=>finish(null),10000);
      worker.addEventListener('message',event=>{
        if(job!==active)return;
        if(event.data?.type==='local')job.local=event.data.prices;
        else finish(event.data);
      });
      worker.addEventListener('error',event=>{event.preventDefault();finish(null)});
      worker.addEventListener('messageerror',()=>finish(null));
      worker.postMessage(snapshot);
    }catch{finish(null)}
  });
  return dialog;
}
