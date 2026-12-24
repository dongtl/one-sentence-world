// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle,programRules} from './puzzle-program.mjs';

const pair=(zh,en)=>({zh,en});
const title=pair('回流沙漏','Hourglass relay');
const eq=(k,v)=>[k,'=',v];
const live=k=>[k,'>=',1];
const field=(max,zh,en)=>({start:0,max,label:pair(zh,en)});
const action=(when,set,zh,en)=>({when,set,add:{},text:pair(zh,en)});
const homes=[[1,1],[7,5]];

// From a corner's operating tile to the glass the two minimum walks
// are row and 6-row. Both adjacent approaches at the east home work.
// Spend t beats before the flip, then t-target on the way home. The
// flip costs one gate beat and delivery needs one left, so the only
// winning t is distance+target if the gate starts at 2*distance+target+2.
export const glasses=[2,3,4].flatMap(row=>[1,2,3].flatMap(west=>[1,2,3].flatMap(east=>{
  const a=row+west,b=6-row+east;
  return west!==east&&a!==b&&Math.min(a,b)>=4&&Math.max(a,b)<=6?[{row,west,east}]:[];
})));

export function restingHourglass(history){
  return history.slice(-12).some(h=>h.title===title.en||h.pattern==='aRbcb'&&h.profile?.split('+').includes('timed'));
}
export function hourglassOffer({target,remembered,director,history=[]}){
  return director?.mode==='auto'&&target?.factRoute==='timed'&&target.avoidChargeReplay===true&&
    !target.avoidLinearReset&&remembered?.definition?.field==='power'&&!restingHourglass(history);
}
export function expandHourglass(input,context){
  if(!hourglassOffer(context)||!input||Array.isArray(input)||Object.keys(input).length!==1||!Object.hasOwn(input,'hourglass'))
    throw Error('Only use the hourglass for the offered timed charge job.');
  return hourglassPuzzle(context,input.hourglass??null);
}

export function hourglassPuzzle({remembered,seed,index,attempt=0},spec){
  if(spec===undefined)spec=glasses[((seed+index+attempt)>>>0)%glasses.length];
  if(!spec||Array.isArray(spec)||Object.keys(spec).length!==3||
    !glasses.some(g=>Object.keys(g).every(k=>Object.hasOwn(spec,k)&&g[k]===spec[k])))
    throw Error('Choose one hourglass schedule from '+JSON.stringify(glasses));
  const {row,west,east}=spec,charge=remembered.value,base=charge===0?1:0,supply=charge===3?2:3;
  const fields={home:field(2,'起点站','Home station'),flipped:field(1,'已翻转','Flipped'),
    sand:field(7,'余沙','Sand'),gate:field(12,'关站倒计时','Gate'),done:field(1,'已封存','Sealed')};
  const fresh=[eq('home',0),eq('done',0)];
  const stations=homes.map((at,i)=>{
    const d=i?6-row:row,beat=i?east:west,gate=2*d+beat+2;
    const launch={home:i+1,flipped:0,sand:7,gate,water:0,power:0};
    const active=[eq('home',i+1),eq('done',0)];
    return {key:i?'east':'west',kind:i?'relay':'pump',at,
      label:i?pair('东电站','East station'):pair('西水站','West station'),
      hint:pair('带'+(i?'电':'水')+'重置后出发。去 4 号翻转，再回到这里。关站前余沙正好 '+beat+' 时封存。超时可免费重来。',
        'Keep '+(i?'charge':'water')+' to depart. Flip at #4 and return here with exactly '+beat+' sand before closing. Retry here for free after timeout.'),
      actions:[
        action([...fresh,eq('water',i?1:3),eq('power',i?supply:base)],launch,
          '已出发。去 4 号翻转，回站时余沙要正好是 '+beat+'。','Go to #4 to flip. Return with exactly '+beat+' sand.'),
        action([...active,eq('flipped',1),eq('sand',beat),live('gate')],
          {done:1,sand:0,gate:0,water:i?1:3,power:i?3:1},'流沙已封存，出口开启。','Sand sealed. The exit is open.'),
        ...['sand','gate'].map(k=>action([...active,eq(k,0)],launch,
          '免费重新出发，去 4 号翻转。','Free retry. Flip at #4.'))
      ]};
  });
  const devices=[
    {key:'splitter',kind:'switch',at:[3,5],label:pair('分砂器','Sand splitter'),
      hint:pair('凭上关的 '+charge+' 电分砂，然后留水去 5 号，或留电去 6 号。',
        'Split with the inherited '+charge+' charge. Keep water for #5 or charge for #6.'),
      actions:[action([...fresh,eq('water',1),eq('memory',charge)],{water:3,power:supply},
        '分砂完成。留水或电重置，只能带走一句。','Split complete. Keep water or charge and reset.')]},
    {key:'glass',kind:'console',at:[4,row],label:pair('翻砂台','Hourglass'),
      hint:pair('余沙 4 到 1 时可翻一次。已流走的沙成为返程余沙，翻转本身花 1 拍关站时间。',
        'Flip once at 4 to 1 sand. Elapsed sand becomes return sand. The flip costs one gate beat.'),
      actions:[4,3,2,1].map(s=>action([live('home'),eq('flipped',0),live('gate'),eq('sand',s)],
        {flipped:1,sand:7-s},'返程余沙 '+(7-s)+'，回起点站。','Return with '+(7-s)+' sand. Go back to your station.'))},
    ...stations
  ];
  return {programVersion:1,title:{...title},layout:'open',resources:{water:1,power:0},fields,devices,timers:['sand','gate'],
    intro:pair('3 号分砂，留一句重置。留水从西站出发，留电从东站出发。去 4 号翻转沙漏，再回原站封存。','Split at #3 and reset. Keep water to start west or charge to start east. Flip at #4 and return to the same station.'),
    challenge:pair('西站 5 号要 '+west+' 沙，得满水。东站 6 号要 '+east+' 沙，得满电。出发有 7 沙，走路和等待各花 1 沙。翻转把余沙换成已流走的沙，关站时间仍减 1。两项都必须大于零。超时回原站免费重试。',
      'West #5 needs '+west+' sand for full water. East #6 needs '+east+' for full charge. Start with 7 sand. Each step or wait costs 1. Flipping gives back the spent sand, but costs a gate beat. Both clocks must stay positive. Retry at home for free after timeout.'),
    exit:[eq('done',1),eq('flipped',1)],outgoing:{device:'glass',field:'flipped',property:'inverted',label:pair('沙漏朝向','Hourglass orientation'),
      statements:{zh:['沙漏尚未翻转','沙漏已翻转'],en:['The hourglass is upright.','The hourglass has been inverted.']}}};
}

const cache=new WeakMap();
export function hourglassChart({room,startFact,index,seed}){
  if(startFact?.definition?.field!=='power'||room?.memoryFacts?.at(-1)?.property!=='inverted'||room.objects.length!==6)return;
  const context={remembered:startFact,index,seed},charge=startFact.value,known=cache.get(room);
  try{
    const rules=programRules(room);
    if(known?.rules===rules&&known.index===index&&known.seed===seed&&known.charge===charge)return known.chart;
    let chart;
    for(const spec of glasses){
      const plan=compilePuzzle(hourglassPuzzle(context,spec),context);
      if(programRules(plan.room)!==rules)continue;
      chart={...spec,fields:plan.aliases,brief:plan.brief,hourglassSource:plan.room};
      break;
    }
    cache.set(room,{rules,index,seed,charge,chart});
    return chart;
  }catch{return;}
}
