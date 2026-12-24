// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle,programRules} from './puzzle-program.mjs';

const pair=(zh,en)=>({zh,en});
const field=(max,zh,en,start=0)=>({start,max,label:pair(zh,en)});
const eq=(k,v)=>[k,'=',v];
const act=(when,set,zh,en,add={})=>({when,set,add,text:pair(zh,en)});
const title=pair('双塔升降机','Twin lifts');
const steering=eq('phase',1);

// The two stations sit on opposite sides of the shaft. Neither target
// can be reached without reversing relative order. At least one target
// has an even sum, so it also requires letting one car hit a stop.
export function liftOptions(charge){
  const order=s=>charge<2?s:s[1]+s[0];
  return [['10','31'],['20','31'],['20','32']].flatMap(([low,high])=>
    [{water:order(low),power:order(high)},{water:order(high),power:order(low)}]);
}
export function liftOffer({target,remembered,director,history=[]}){
  return director?.mode==='auto'&&target?.avoidProduction===true&&remembered?.definition?.field==='power'&&
    ['routing','timed'].includes(target.factRoute)&&!history.slice(-6).some(row=>row.title===title.en);
}
export function expandLifts(proposal,ctx){
  if(!liftOffer(ctx)||!proposal||Array.isArray(proposal)||Object.keys(proposal).length!==1||
    !Object.hasOwn(proposal,'twinLifts'))throw Error('Use only twinLifts on the offered battery challenge.');
  return liftPuzzle(ctx,proposal.twinLifts??null);
}

function drive(step){
  const up=step===1,actions=[];
  const canMove=(k,d)=>[k,d===1?'<=':'>=',d===1?2:1];
  for(const reverse of [0,1]){
    const other=reverse?-step:step;
    const when=[steering,eq('reverse',reverse)];
    const zh=reverse?'反向运行，到站的一侧会停住。':'同向运行，到站的一侧会停住。';
    const en=reverse?'Opposite directions. Each car stops at its limit.':'Together. Each car stops at its limit.';
    // advance clamps both additions separately. Do not spend a turn if
    // neither car can move. The second guard covers A parked at a limit.
    actions.push(act([...when,canMove('a',step)],{},zh,en,{a:step,b:other}),
      act([...when,eq('a',up?3:0),canMove('b',other)],{},zh,en,{b:other}));
  }
  return {key:up?'raise':'lower',kind:'crank',at:[3,up?3:4],
    label:up?pair('A 上行','A up'):pair('A 下行','A down'),
    hint:pair('每次移动一层。B 随 4 号的方向走，碰到 0 或 3 会单独停住。',
      'Move one floor. #4 sets B’s direction. Each lift stops independently at 0 or 3.'),actions};
}
export function liftPuzzle({remembered,target,index,seed,attempt=0},spec){
  const p=remembered.value,choices=liftOptions(p);
  if(spec===undefined)spec=choices[(((seed^Math.imul(index,2654435761))>>>0)+attempt)%choices.length];
  if(!spec||Array.isArray(spec)||Object.keys(spec).length!==2||
      !['water','power'].every(k=>Object.hasOwn(spec,k))||
      !choices.some(s=>s.water===spec.water&&s.power===spec.power))
    throw Error('Choose an exact twinLifts pair from '+JSON.stringify(choices));
  const timed=target.factRoute==='timed';
  const format=s=>'A'+s[0]+' B'+s[1];
  const complete=(conditions,water)=>act(conditions,{phase:3,delivered:1,water:water?3:1,power:water?1:3},
    water?'送达，水箱已满。':'送达，电池已满。',water?'Delivered. Water full.':'Delivered. Battery full.');
  const fields={phase:field(3,'运送阶段','Delivery phase'),a:field(3,'A 楼层','Floor A',p),b:field(3,'B 楼层','Floor B',3-p),
    reverse:field(1,'反向联动','Opposite directions'),delivered:field(1,'双塔已送达','Twin towers supplied')};
  const devices=[
    {key:'motor',kind:'relay',at:[1,3],label:pair('缆车电机','Lift motor'),
      hint:pair('继承的 '+p+' 电确定起点。用 1 水启动，备用电量调为 1。',
        'The carried '+p+' charge sets the starting floors. Spend 1 water to start with 1 charge in reserve.'),
      actions:[act([eq('memory',p),eq('phase',0),eq('water',2)],{phase:1,water:1,power:1},
        '已启动。用 4 号改变 B 的方向。','Started. Use #4 to change B’s direction.')]},
    {key:'coupling',kind:'switch',at:[3,2],stateField:'reverse',label:pair('联动换向','Coupling'),
      hint:pair('只切换 B 的方向，轿厢不会移动。','Change B’s direction without moving either lift.'),
      actions:[act([steering,eq('reverse',0)],{reverse:1},'已反向。A 上行时 B 下行。','Opposite. B descends when A rises.'),
        act([steering,eq('reverse',1)],{reverse:0},'已同向。两台一起升降。','Together. Both move the same way.')]},
    drive(1),drive(-1),
    {key:'loading',kind:'console',at:[5,2],label:pair('双塔发货台','Dispatch desk'),
      hint:pair('对准 '+format(spec.water)+' 补满水，或 '+format(spec.power)+' 补满电。'+(timed?'超时可免费重发。':''),
        'Align '+format(spec.water)+' for full water or '+format(spec.power)+' for full charge.'+(timed?' Retry free on expiry.':'')),
      actions:['water','power'].map(k=>{
        const [a,b]=[...spec[k]].map(Number),when=[steering,eq('a',a),eq('b',b)];
        return timed?act(when,{phase:2,clock:5},'已发货，5 回合内去 8 号签收。','Dispatched. Sign at #8 within 5 turns.'):
          complete(when,k==='water');
      })}
  ];
  if(timed){
    fields.clock=field(5,'签收倒计时','Receipt clock');
    devices[4].actions.push(act([eq('phase',2),eq('clock',0)],{clock:5},
      '已免费重发，去 8 号签收。','Dispatched again for free. Sign at #8.'));
    devices.push({key:'receipt',kind:'lock',at:[7,4],label:pair('双塔收货窗','Receipt window'),
      hint:pair('倒计时还剩至少 1 回合时签收。超时回 7 号重发。',
        'Sign with at least one turn left. Return to #7 to retry on expiry.'),
      actions:['water','power'].map(k=>complete([eq('phase',2),['clock','>=',1],
        eq('a',Number(spec[k][0])),eq('b',Number(spec[k][1]))],k==='water'))});
  }
  return {programVersion:1,title:{...title},layout:'open',resources:{water:2,power:0},fields,devices,
    intro:pair('3 号启动。调好 A、B 两台升降机，去 7 号发货。'+(timed?'5 回合内在 8 号签收，超时回 7 号免费重发。':''),
      'Start at #3. Align both lifts and dispatch at #7.'+(timed?' Sign at #8 within 5 turns. Retry free at #7.':'')),
    challenge:pair('4 号切换同向和反向。5 号让 A 上行，6 号下行。到顶或到底时，另一台还能走。'+format(spec.water)+' 补满水，'+format(spec.power)+' 补满电。',
      '#4 switches between same and opposite directions. #5 raises A, #6 lowers A. One car can move while the other stops at 0 or 3. '+format(spec.water)+' fills water. '+format(spec.power)+' fills charge.'),
    ...(timed?{timers:['clock']}:{}),exit:[eq('delivered',1),eq('phase',3)],
    outgoing:{device:timed?'receipt':'loading',field:'delivered',property:'delivered',label:pair('双塔运送状态','Lift delivery'),
      statements:{zh:['双塔尚未收到货物','双塔已收到货物'],en:['The towers await their cargo.','The towers received their cargo.']}}};
}

// Reconstruct the complete rule shape before attaching the special view.
// A saved title, a designer's prose or a matching device number is insufficient.
const cache=new WeakMap();
export function liftChart({room,startFact,index,seed}){
  if(startFact?.definition?.field!=='power'||room?.memoryFacts?.at(-1)?.property!=='delivered'||
    ![7,8].includes(room.objects.length))return;
  const known=cache.get(room),charge=startFact.value;
  const timed=room.objects.length===8,ctx={remembered:startFact,index,seed,target:{factRoute:timed?'timed':'routing'}};
  let chart,rules;
  try{
    rules=programRules(room);
    if(known?.fact===startFact&&known.index===index&&known.seed===seed&&
      known.charge===charge&&known.rules===rules)return known.chart;
    for(const spec of liftOptions(startFact.value)){
      const plan=compilePuzzle(liftPuzzle(ctx,spec),ctx);
      if(programRules(plan.room)===rules){
        chart={spec,timed,fields:plan.aliases,brief:plan.brief,liftSource:plan.room};break;
      }
    }
  }catch{/* Unrelated programs keep the ordinary inspector. */}
  cache.set(room,{fact:startFact,index,seed,charge,rules,chart});
  return chart;
}
