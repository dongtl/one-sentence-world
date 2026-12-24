// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from '../game/engine.mjs';
import {cometChart} from '../game/puzzle-comet.mjs';

const el=id=>document.getElementById(id);
const routeName=route=>route.map(({station,beat})=>'#'+station+' @ '+beat).join(' → ');
const shotAt=(chart,v)=>chart[v[chart.fields.track]===1?'water':'power'][v[chart.fields.shots]];

// An available retry is destructive after the first shot. Keep the default
// inspection and keyboard interaction on the reachable shutter instead.
export function activeLens(run,routes){
  const chart=cometChart(run),v=run.current.values;
  if(!chart||!v[chart.fields.track])return;
  const shot=shotAt(chart,v);
  if(!shot)return;
  const lens=run.room.objects[shot.station-1];
  if(routes.get(lens.id)?.arrival.values[chart.fields.clock]>=shot.beat)return lens;
}

// Read the same walking result as the inspector, including turns spent
// walking around a lens. A missed window never offers a wait or a shot.
export function shotPreview(run,id,route,en){
  const chart=cometChart(run);
  if(!chart||!route)return;
  const f=chart.fields,v=run.current.values,shot=shotAt(chart,v);
  if(!v[f.track]||!shot||run.room.objects[shot.station-1].id!==id)return;
  const count=route.arrival.values[f.clock],early=count-shot.beat;
  const line=en?'Shoot at '+shot.beat:'在 '+shot.beat+' 拍摄';
  const tip=early<0?(en?'Too late · Retry at #4':'已错过 · 4 号免费重拍'):
    !early?(en?'On time · ':'正好 · ')+line:line+(en?' · Wait '+early:' · 等 '+early+' 回合');
  return {count,early,tip};
}

function drawClock(bar,route,count,shots,en){
  if(!bar.childElementCount)for(let i=12;i>0;i--){
    const tick=document.createElement('b');
    tick.textContent=i;bar.append(tick);
  }
  for(const [i,tick] of [...bar.children].entries()){
    const n=12-i,k=route.findIndex(p=>p.beat===n);
    tick.dataset.mark=k<0?'':k<shots?'✓':'#'+route[k].station;
    tick.dataset.past=String(n>count);
    tick.setAttribute('aria-current',String(n===count));
  }
  bar.setAttribute('aria-label',(en?'Clock ':'倒计时 ')+count+' · '+routeName(route));
}
export function renderComet(run,en,selected,busy,routes){
  const bar=el('comet-tools'),chart=cometChart(run);
  bar.hidden=!chart;
  if(!chart)return;
  const f=chart.fields,v=run.current.values,{room}=run;
  const track=v[f.track],count=v[f.clock],shots=v[f.shots];
  const ready=n=>room.objects[n-1].actions.some(a=>testConditions(a.when,v));
  const clock=el('comet-clock'),btn=el('comet-target');
  const split=ready(3),start=!track&&ready(4);
  const water=track?track===1:v.water===3;
  const route=water?chart.water:chart.power;
  const active=!!track&&shots<2;
  const original=split||(!start&&!track&&v.water===3);
  const schedule=original?(en?'Water ':'留水 ')+routeName(chart.water)+' · '+(en?'Charge ':'留电 ')+routeName(chart.power):
    (water?(en?'Water ':'水轨 '):(en?'Charge ':'电轨 '))+routeName(route);
  el('comet-schedule').textContent=schedule;
  bar.dataset.track=original?'both':water?'water':'power';
  clock.hidden=!active;
  if(active)drawClock(clock,route,count,shots,en);
  let n,command,status,label,preview;
  if(testConditions(room.exit.when,v)){
    status=en?'Developed · Exit open':'已冲印 · 出口开启';
  }else if(shots===2){
    status=en?'Both shots taken':'两张照片已拍齐';
    n=4;label=en?'Develop':'冲印';
  }else if(active){
    const {station}=route[shots],id=room.objects[station-1].id;
    preview=shotPreview(run,id,routes.get(id),en);
    const late=!preview||preview.early<0;
    n=late?4:station;label=late?(en?'Retry':'重拍'):(en?'Lens':'镜头');
    status=late?(en?'Missed · Retry for free':'已错过 · 可免费重拍'):
      (en?'Arrival ':'抵达 ')+preview.count+' · '+preview.tip;
  }else if(split){
    status=en?'Split the beam, then keep one reserve.':'先分光，再留一句重置。';
    n=3;label=en?'Split':'分光';
  }else if(start){
    status=en?'Ready · Start the 12-turn clock':'已选路线 · 启动 12 回合倒计时';
    n=4;label=en?'Start':'开钟';
  }else if(original){
    status=en?'Which track will you follow?':'留水或留电，选择一条观测路线。';
    command='memory';label=en?'Keep one':'留一句';
  }else{
    status=en?'Track lost · Restart to restore the splitter':'轨道已丢失，重开可恢复分光器';
    command='restart';label=en?'Restart':'重开本关';
  }
  el('comet-status').textContent=status;
  btn.hidden=!label;btn.disabled=busy;
  delete btn.dataset.objectId;delete btn.dataset.command;
  if(n)btn.dataset.objectId=room.objects[n-1].id;
  if(command)btn.dataset.command=command;
  btn.textContent=label?(n?'#'+n+' ':'')+label:'';
  btn.setAttribute('aria-controls',command==='memory'?'memory-sheet':command?'comet-tools':'inspector');
  btn.setAttribute('aria-pressed',String(!!n&&selected===btn.dataset.objectId));
  bar.dataset.late=String(active&&n===4);
  const chosen=shotPreview(run,selected,routes.get(selected),en);
  const goal=active?(en?'Read the clock before the shot. A move or first photo costs one turn.':'按下快门前看倒计时。走一步或拍第一张都花一回合。'):status;
  const rewind=active&&shots===1&&selected===room.objects[3].id;
  return {goal,forecast:rewind?(en?'Retrying erases photo 1 and resets the clock to 12.':'重拍会清空第一张照片，倒计时回到 12。'):chosen?.tip,arrival:chosen};
}
