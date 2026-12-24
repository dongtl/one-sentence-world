// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {makeState} from './engine.mjs';
import {planWalk,walkDevices} from './navigation.mjs';
import {compilePuzzle,programRules} from './puzzle-program.mjs';

const pair=(zh,en)=>({zh,en});
const title=pair('光刻工坊','Circuit plotter');
const directions='nesw',letters='abc';
export const commands={L:4,F:5,R:6};
export const pose=(v,f)=>letters[v[f.col]]+(v[f.row]+1)+directions[v[f.facing]];
export const displayPad=pad=>pad.slice(0,2).toUpperCase()+'↑→↓←'[directions.indexOf(pad[2])];

export function plotterOffer({director,target,remembered,history=[]}){
  return director?.mode==='auto'&&target?.repeatProduction===true&&remembered?.definition?.field==='power'&&
    ['routing','timed'].includes(target.factRoute)&&!history.slice(-8).some(h=>h.title===title.en);
}

const field=(start,max,zh,en)=>({start,max,label:pair(zh,en)});
const eq=(k,v)=>[k,'=',v];
const action=(when,set,zh,en,add={})=>({when,set,add,text:pair(zh,en)});
const place=pad=>[eq('col',letters.indexOf(pad[0])),eq('row',Number(pad[1])-1),eq('facing',directions.indexOf(pad[2]))];
const corner=pad=>/^[ac][13][nesw]$/.test(pad);

function program(charge,{water,power},limit){
  const fields={online:field(0,1,'已通电','Powered'),col:field(1,2,'列（0 为 A）','Column (0 is A)'),
    row:field(1,2,'行（0 为首行）','Row (0 is top)'),facing:field(charge,3,'方向（北起顺时针）','Heading (0 north, clockwise)'),
    welded:field(0,1,'已焊接','Welded')};
  if(limit)fields.clock=field(0,limit,'剩余热量','Heat left');
  const time=limit?{clock:limit}:{},powered=[eq('online',1),eq('welded',0)];
  const live=limit?[...powered,['clock','>=',1]]:powered;
  const turn=(key,at,d)=>({key,at,kind:'crank',label:d<0?pair('左转台','Turn left'):pair('右转台','Turn right'),
    hint:d<0?pair('焊头原地逆时针转 90°。','Rotate the head 90° counterclockwise.'):
      pair('焊头原地顺时针转 90°。','Rotate the head 90° clockwise.'),
    actions:[0,1,2,3].map(i=>action([...live,eq('facing',i)],{facing:(i+d+4)%4},
      d<0?'焊头左转。':'焊头右转。',d<0?'Turned left.':'Turned right.'))});
  const initial={online:1,col:1,row:1,facing:charge,...time};
  const devices=[
    {key:'switch_on',at:[1,1],kind:'relay',stateField:'online',label:pair('光刻电源','Plotter power'),
      hint:pair('用 1 水通电。继承电量决定焊头的起始方向。可免费归中重试。',
        'Spend 1 water. The inherited charge sets the starting direction. Recenter for free.'),
      actions:[action([eq('memory',charge),eq('water',1),eq('online',0),eq('welded',0)],{...initial,water:0},
        '焊头就位。先排指令，再执行。','Head ready. Queue commands and run them.'),
        action(powered,initial,'焊头已回到起点。','Head returned to the starting pose.')]},
    turn('left',[4,1],-1),
    {key:'feed',at:[2,2],kind:'source',label:pair('前进一格','Step forward'),
      hint:pair('朝箭头方向进一格，不能越过边缘。','Move one square along the arrow. Stop at the edge.'),
      actions:[['row',-1],['col',1],['row',1],['col',-1]].map(([axis,d],i)=>
        action([...live,eq('facing',i),[axis,d>0?'<=':'>=',1]],{},'焊头前进一格。','Moved one square.',{[axis]:d}))},
    turn('right',[4,2],1),
    {key:'weld',at:[5,3],kind:'lock',stateField:'welded',label:pair('焊接台','Welding bench'),
      hint:pair('位置和箭头都要对准同一个焊盘。只能焊一次。','Match both position and arrow on one pad. Weld once.'),
      actions:[water,power].map((pad,i)=>action([...live,...place(pad)],
        {welded:1,water:i?1:3,power:i?3:1,...(limit?{clock:0}:{})},
        i?'电路接通，满电和 1 水。':'水路接通，满水和 1 电。',
        i?'Power connected. Full charge and 1 water.':'Water connected. Full water and 1 charge.'))}
  ];
  const w=displayPad(water),p=displayPad(power),h='↑→↓←'[charge];
  return {programVersion:1,title:{...title},layout:'open',resources:{water:1,power:0},fields,devices,
    ...(limit?{timers:['clock']}:{}),exit:[eq('welded',1),eq('online',1)],
    intro:pair('在 3 号通电。焊头从 B2'+h+' 出发。让位置和箭头都匹配水盘或电盘，再到 7 号焊接。',
      'Power up at #3. Start at B2'+h+'. Match a pad and its arrow, then weld at #7.'),
    challenge:pair('水盘 '+w+' 得满水和 1 电，电盘 '+p+' 得满电和 1 水。排指令可免费预演。'+
        (limit?'通电后有 '+limit+' 回合，走路、转向、前进和焊接都耗时。':'')+'回 3 号免费归中。',
      'Water '+w+' pays 3 water and 1 charge. Power '+p+' pays 1 water and 3 charge. Preview commands for free. '+
        (limit?'You have '+limit+' turns including walks, commands and welding. ':'')+'Retry free at #3.'),
    outgoing:{device:'weld',field:'welded',property:'pcb_'+water+'_'+power+'_'+limit,label:pair('光刻焊点','Solder joint'),
      statements:{zh:['焊点尚未接通','焊点已经接通'],en:['The joint is open.','The joint is connected.']}}};
}

// Each command uses the very same nearest-side walk as a station click.
// Pose alone is not enough for planning. Walking to the next station also
// depends on where the previous operation left the player.
const routes=new Map();
export function plotterOrders(c){
  const charge=c.remembered.value;
  if(!routes.has(charge)){
    const {room,aliases:f}=compilePuzzle(program(charge,{water:'a1n',power:'c3s'},0),c);
    const start=walkDevices(room,makeState(room,c.remembered),[room.objects[2]]);
    const queue=[{s:start,word:''}],seen=new Map(),best=new Map();
    for(const {s,word} of queue){
      const pad=pose(s.values,f),key=pad+s.x+s.y;
      if(seen.get(key)<=s.turn)continue;
      seen.set(key,s.turn);
      if(corner(pad)){
        const dock=planWalk(room,s,room.objects[6].at,true);
        if(dock){
          const cost=dock.arrival.turn-start.turn+1;
          if(!best.has(pad)||best.get(pad).cost>cost)best.set(pad,{pad,cost,word});
        }
      }
      if(word.length>=8)continue;
      for(const [token,n] of Object.entries(commands)){
        const next=walkDevices(room,s,[room.objects[n-1]]);
        if(next)queue.push({s:next,word:word+token});
      }
    }
    routes.set(charge,[...best.values()]);
  }
  return routes.get(charge).filter(r=>c.target.factRoute!=='timed'||r.cost<=12).map(r=>({...r}));
}

function options(c){
  const orders=plotterOrders(c),choices=[];
  for(const a of orders)for(const b of orders){
    if(a.pad[0]===b.pad[0]||a.pad[1]===b.pad[1]||a.word[0]===b.word[0])continue;
    const limit=c.target.factRoute==='timed'?Math.max(a.cost,b.cost):0;
    choices.push({water:a.pad,power:b.pad,limit});
  }
  return choices;
}

export function plotterSpec(c){
  const choices=options(c);
  const code=(Math.imul(c.seed,53)+c.index*7+(c.attempt??0)*17+c.remembered.value)>>>0;
  const {water,power}=choices[code%choices.length];
  return {water,power};
}

export function plotterPuzzle(c,spec=plotterSpec(c)){
  const hit=spec&&!Array.isArray(spec)&&Object.keys(spec).length===2&&
    ['water','power'].every(k=>Object.hasOwn(spec,k))&&options(c).find(o=>o.water===spec.water&&o.power===spec.power);
  if(!hit)throw Error('Invalid plotter. Choose two offered pads on opposite corners with different approach commands.');
  return program(c.remembered.value,hit,hit.limit);
}

export function plotterBrief(c){
  const choices=options(c).map(({water,power})=>water+'-'+power);
  return 'You may design a circuit plotter using only '+JSON.stringify({plotter:plotterSpec(c)})+
    '. Select a water-power pair from '+choices.join(' ')+
    '. Each pad specifies column, row, and required compass heading. The battery sets the start at b2'+
    directions[c.remembered.value]+'. The player queues turns and steps, then welds at the chosen pad.';
}

export function expandPlotter(input,c){
  if(!plotterOffer(c)||!input||Array.isArray(input)||Object.keys(input).length!==1||!Object.hasOwn(input,'plotter'))
    throw Error('Only submit plotter for an offered automatic workshop.');
  return plotterPuzzle(c,input.plotter??null);
}

const cache=new WeakMap();
export function plotterChart({room,startFact,index,seed}){
  if(room?.objects?.length!==7||startFact?.definition?.field!=='power')return;
  const match=/^pcb_([ac][13][nesw])_([ac][13][nesw])_(0|[1-9]|1[012])$/.exec(room.memoryFacts?.at(-1)?.property);
  if(!match)return;
  const [,water,power]=match,limit=Number(match[3]),charge=startFact.value;
  const c={index,seed,remembered:startFact,target:{factRoute:limit?'timed':'routing'}};
  try{
    const known=cache.get(room),rules=programRules(room);
    if(known?.fact===startFact&&known.index===index&&known.seed===seed&&known.charge===charge&&known.rules===rules)return known.chart;
    const plan=compilePuzzle(plotterPuzzle(c,{water,power}),c);
    if(programRules(plan.room)!==rules)return;
    const chart={water,power,limit,fields:plan.aliases,brief:plan.brief,plotterSource:plan.room};
    cache.set(room,{fact:startFact,index,seed,charge,rules,chart});
    return chart;
  }catch{/* A noncanonical saved room keeps the standard inspector. */}
}

export function checkPlotterPlan(plan,c){
  const {room,program:p}=plan;
  const identified=/^pcb_/.test(room.memoryFacts.at(-1)?.property);
  const template=p.devices.length===5&&(['online','col','row','facing','welded'].every(k=>Object.hasOwn(p.fields,k))||
    p.devices.slice(1,4).every(d=>d.actions.length===4)&&
    [[1,1],[4,1],[2,2],[4,2],[5,3]].every(([x,y],i)=>room.objects[i+2]?.at[0]===x&&room.objects[i+2].at[1]===y));
  if(!identified&&!template)return plan;
  if(!plotterOffer(c))throw Error('Circuit plotter unavailable. Choose another task.');
  const run={room,startFact:c.remembered,index:c.index,seed:c.seed};
  let chart=plotterChart(run);
  const dock=room.objects[6];
  if(!chart&&dock?.actions.length===2){
    const objects=[...room.objects];
    objects[6]={...dock,actions:[...dock.actions].reverse()};
    chart=plotterChart({...run,room:{...room,objects}});
  }
  if(!chart||Boolean(chart.limit)!==(c.target.factRoute==='timed'))
    throw Error('Invalid plotter. Rebuild the offered pads with the compact plotter schema.');
  return compilePuzzle(plotterPuzzle(c,{water:chart.water,power:chart.power}),c);
}

// Only L/F/R are programmable. Power-up, restart, welding and choosing a
// fact stay explicit. Recompute on commit from the current authoritative run.
export function projectPlot(run,word){
  const chart=plotterChart(run);
  if(!chart||typeof word!=='string'||!/^[LFR]{0,8}$/.test(word))return;
  const {room,current}=run,f=chart.fields;
  if(current.won||!current.values[f.online]||current.values[f.welded])return;
  let state=current;
  const trail=[pose(current.values,f)],steps=[];
  for(const char of word){
    const before=state;
    state=walkDevices(room,state,[room.objects[commands[char]-1]]);
    if(!state)return;
    trail.push(pose(state.values,f));
    steps.push({token:char,pad:trail.at(-1),cost:state.turn-before.turn});
  }
  const pad=trail.at(-1),match=pad===chart.water?'water':pad===chart.power?'power':null;
  const dock=planWalk(room,state,room.objects[6].at,true);
  if(!dock)return;
  const delivery=dock.actions.length+1,left=chart.limit?state.values[f.clock]:null;
  const late=left!==null&&left<delivery;
  const canWeld=Boolean(match&&walkDevices(room,state,[room.objects[6]]));
  return {state,pad,match,trail,steps,delivery,canWeld,left,late,cost:state.turn-current.turn};
}
