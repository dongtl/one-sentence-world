// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from '../game/engine.mjs';
import {displayPad,plotterChart,pose,projectPlot} from '../game/puzzle-plotter.mjs';

const el=id=>document.getElementById('plotter-'+id);
const symbols={L:'↶',F:'↑',R:'↷'};
const turnCount=(n,en)=>en?n+(n===1?' turn':' turns'):n+' 回合';
let draft;

// A move, undo, restart or new room invalidates the uncommitted draft.
// A language, palette or viewport change does not change its origin.
function pending(run){
  if(draft?.start!==run.current||draft.room!==run.room)draft={start:run.current,room:run.room,word:''};
  return draft;
}

export function plotCommand(run,token){
  if(!plotterChart(run))return;
  const queue=pending(run);
  if(token==='back')queue.word=queue.word.slice(0,-1);
  else if(token==='run'){
    const preview=queue.word&&projectPlot(run,queue.word);
    if(preview&&!preview.late)return preview;
  }else if(Object.hasOwn(symbols,token)&&projectPlot(run,queue.word+token))queue.word+=token;
}

export function plotterFocus(run){
  const chart=plotterChart(run);
  if(!chart||run.current.values[chart.fields.welded])return;
  const preview=projectPlot(run,'');
  if(!preview||preview.late)return run.room.objects[2].id;
  if(preview.canWeld&&!pending(run).word)return run.room.objects[6].id;
}

// Both pads retain their arrow when the head occupies the wrong heading.
// The result line identifies the projected pose even without color.
function miniature(chart,current,preview,en){
  const grid=el('grid'),seen=preview?.trail.map(p=>p.slice(0,2))??[];
  const dest=preview?.pad??current;
  if(!grid.childElementCount)for(let i=0;i<9;i++)grid.append(document.createElement('b'));
  for(const [i,cell] of [...grid.children].entries()){
    const key='abc'[i%3]+(Math.floor(i/3)+1);
    const pad=chart.water.startsWith(key)?'water':chart.power.startsWith(key)?'power':'';
    cell.dataset.pad=pad;
    cell.dataset.track=String(seen.includes(key));
    cell.dataset.head=String(dest.startsWith(key));
    cell.textContent=(dest.startsWith(key)?displayPad(dest).at(-1):'')+
      (pad&&dest!==chart[pad]?displayPad(chart[pad]).at(-1):'');
  }
  grid.setAttribute('aria-label',(en?'Head ':'焊头 ')+displayPad(current)+(preview?.cost?' → '+displayPad(dest):''));
}

// With no device selected, use the idle inspector to explain walking costs.
function renderTrace(p,labels,en){
  const turns=n=>turnCount(n,en);
  const status=document.getElementById('inspection-status');
  document.getElementById('inspection-name').textContent=en?'Command preview':'指令预演';
  status.hidden=!p.cost;
  status.dataset.tone=p.late?'blocked':'neutral';
  status.textContent=(en?'Total ':'合计 ')+turns(p.cost);
  const trace=el('trace');
  trace.hidden=!p.steps.length;
  trace.replaceChildren(...p.steps.map(({token,pad,cost},i)=>{
    const row=document.createElement('li');
    Object.assign(row.dataset,{pose:pad,cost});
    for(const text of [(i+1)+'. '+labels[token],displayPad(pad),turns(cost)]){
      const part=document.createElement('span');
      part.textContent=text;
      row.append(part);
    }
    return row;
  }));
  const tip=en?'Moves between stations count. Previewing is free.':'每步耗时包含走到操作台的路程。预演免费。';
  const weld=p.match?(en?' Allow another '+turns(p.delivery)+' to weld.':'另留 '+turns(p.delivery)+' 到台焊接。'):'';
  document.getElementById('inspection-description').textContent=tip+weld;
}

export function renderPlotter(run,en,selected,busy){
  const bar=el('tools'),chart=plotterChart(run);
  el('trace').hidden=true;
  bar.hidden=!chart;
  if(!chart){draft=undefined;return}
  const {room,current}=run,v=current.values,f=chart.fields;
  const online=Boolean(v[f.online]),done=testConditions(room.exit.when,v);
  const lost=!online&&!room.objects[2].actions.some(a=>testConditions(a.when,v));
  const {word}=pending(run),p=projectPlot(run,word);
  const here=pose(v,f),dest=p?.pad??here;
  const phase=done?'done':lost?'lost':!online?'off':p?.late?'late':
    p?.canWeld?(word?'match':'weld'):word?'preview':'ready';
  const left=chart.limit?(online?v[f.clock]:chart.limit):null;
  Object.assign(bar.dataset,{phase,current:here,preview:dest,draft:word,cost:p?.cost??0,left:left??''});
  miniature(chart,here,p,en);
  el('water').textContent=(en?'Water ':'水盘 ')+displayPad(chart.water);
  el('power').textContent=(en?'Power ':'电盘 ')+displayPad(chart.power);
  el('head').textContent=displayPad(here)+(word?' › '+displayPad(dest):'');
  el('budget').textContent=done?(en?'Welded':'已焊接'):chart.limit?
    (en?'Heat ':'热量 ')+left+(word?' → '+p.left:''):(en?'No timer':'不限时');
  el('queue').textContent=word?[...word].map(c=>symbols[c]).join(' '):done?(en?'Exit open':'出口已开'):
    !online?(en?'Power up':'先通电'):phase==='weld'?(en?'Aligned':'已对准'):phase==='late'?(en?'Retry':'需重试'):(en?'Free preview':'免费预演');
  const pad=p?.match==='water'?(en?'Water':'水盘'):(en?'Power':'电盘');
  const dock=p?(en?'Weld in ':'到台焊接需 ')+turnCount(p.delivery,en):'';
  const goal={
    off:en?'Open #3, then queue turns and steps.':'先在 3 号通电，再编排转向和前进。',
    lost:en?'No power. Restart this room.':'无法通电，请重开本关。',
    ready:en?'Queue a path. Match the square and its arrow.':'点左转、前进或右转排指令。位置和箭头都要对上。',
    preview:(en?'Preview ':'预演 ')+displayPad(dest)+(en?' · Match both square and arrow.':' · 要同时对准位置和箭头。'),
    late:word?(en?'Too late to weld. Remove a command.':'时间不够焊接，删掉一条再试。'):
      (en?'Too late. Undo or retry free at #3.':'时间不够，可撤销或回 3 号免费归中。'),
    match:pad+(en?' lined up after Run. ':'将在执行后对准。')+dock,
    weld:pad+(en?' aligned. ':'已对准。')+dock,
    done:en?'Weld complete. Head for the exit.':'焊接完成，前往出口。'
  }[phase];
  const labels=en?{L:'Left',F:'Step',R:'Right'}:{L:'左转',F:'前进',R:'右转'};
  if(!selected&&online&&!done&&p)renderTrace(p,labels,en);
  for(const [key,label] of Object.entries(labels)){
    const button=el(key);
    const next=p&&!p.late&&projectPlot(run,word+key);
    button.textContent=label;
    button.disabled=busy||!next;
    button.title=next?label+' → '+displayPad(next.pad):goal;
    button.setAttribute('aria-label',button.title===goal?label:button.title);
  }
  const back=el('back'),go=el('run'),main=el('action');
  back.disabled=busy||!word;
  back.title=en?'Remove last command':'删掉最后一条指令';
  back.setAttribute('aria-label',back.title);
  go.disabled=busy||!word||!p||p.late;
  go.textContent=en?'Run':'执行';
  go.title=word?(en?'Cost ':'执行耗时 ')+turnCount(p.cost,en):goal;
  const target=room.objects[phase==='weld'?6:2];
  main.hidden=done;
  main.disabled=busy||done||!!word;
  main.textContent=lost?(en?'Restart':'重开本关'):!online?(en?'#3 Power':'#3 通电'):
    phase==='weld'?(en?'#7 Weld':'#7 焊接'):(en?'#3 Retry':'#3 归中');
  delete main.dataset.objectId;delete main.dataset.command;
  if(lost)main.dataset.command='restart';
  else main.dataset.objectId=target.id;
  main.dataset.ready=String(phase!=='ready'&&!main.disabled);
  main.setAttribute('aria-controls',lost?'plotter-tools':'inspector');
  main.setAttribute('aria-pressed',String(!lost&&selected===target.id));
  let forecast;
  if(!done&&online&&selected===room.objects[2].id)
    forecast=en?'Clear the program and return to the start for free.':'清空指令并免费回到起始姿态。';
  if(!done&&selected===room.objects[6].id)forecast=word?(en?'Run the commands first.':'先执行排好的指令。'):goal;
  return {goal,forecast};
}
