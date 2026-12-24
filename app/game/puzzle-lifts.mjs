// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle,programRules} from './puzzle-program.mjs';
import {decodeOrder,orderCode,seenLifts,switchOrders} from './lift-orders.mjs';

const pair=(zh,en)=>({zh,en});
const field=(max,zh,en,start=0)=>({start,max,label:pair(zh,en)});
const eq=(k,v)=>[k,'=',v];
const act=(when,set,zh,en,add={})=>({when,set,add,text:pair(zh,en)});
const title=pair('双塔升降机','Twin lifts');
const switchback=pair('换轨双塔','Switchback lifts');
const steering=eq('phase',1);

// The two stations sit on opposite sides of the shaft. Neither target
// can be reached without reversing relative order. At least one target
// has an even sum, so it also requires letting one car hit a stop.
export function liftOptions(charge){
  const order=s=>charge<2?s:s[1]+s[0];
  return [['10','31'],['20','31'],['20','32']].flatMap(([low,high])=>
    [{water:order(low),power:order(high)},{water:order(high),power:order(low)}]);
}
export function liftChoices(c){
  return c.history?.some(seenLifts)?switchOrders(c):liftOptions(c.remembered.value);
}
export function liftOffer(c){
  const {target,remembered,director,history=[]}=c;
  return director?.mode==='auto'&&target?.avoidProduction===true&&remembered?.definition?.field==='power'&&
    ['routing','timed'].includes(target.factRoute)&&!history.slice(-6).some(seenLifts)&&liftChoices(c).length>0;
}
const matches=(spec,choice)=>spec&&typeof spec==='object'&&!Array.isArray(spec)&&
  Object.keys(spec).length===Object.keys(choice).length&&Object.keys(choice).every(k=>Object.hasOwn(spec,k)&&spec[k]===choice[k]);
export function expandLifts(proposal,ctx){
  if(!liftOffer(ctx)||!proposal||Array.isArray(proposal)||Object.keys(proposal).length!==1||
    !Object.hasOwn(proposal,'twinLifts'))throw Error('Use only twinLifts on the offered battery challenge.');
  if(!liftChoices(ctx).some(s=>matches(proposal.twinLifts,s)))throw Error('Choose one exact offered twinLifts order.');
  return liftPuzzle(ctx,proposal.twinLifts);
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
export function liftPuzzle(c,spec){
  const {remembered,target,index,seed,attempt=0}=c,p=remembered.value;
  if(spec===undefined){
    const choices=liftChoices(c);
    spec=choices[(((seed^Math.imul(index,2654435761))>>>0)+attempt)%choices.length];
  }
  const gate=spec?.gate;
  if(gate){
    const exact=['gate','start','power','water'].every(k=>typeof spec[k]==='string')&&decodeOrder(p,orderCode(spec));
    if(!exact||!matches(spec,exact))throw Error('Choose a verified twinLifts changeover.');
  }else if(!liftOptions(p).some(s=>matches(spec,s)))throw Error('Choose an exact twinLifts pair.');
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
  if(gate){
    const car=gate[0].toLowerCase(),floor=Number(gate[1]);
    fields.reverse.start=Number(spec.start==='opposite');
    const coupling=devices[1];
    coupling.label=pair(gate+' 换轨开关',gate+' changeover');
    coupling.hint=pair('只有 '+gate+' 处亮起时，才能切换同向和反向。换轨不移动轿厢。',
      'Switch between together and opposite only at '+gate+'. Switching keeps both cars in place.');
    for(const action of coupling.actions)action.when.push(eq(car,floor));
    devices[0].actions[0].text=pair('已启动。让 '+gate+' 亮起后再换轨。','Started. Align '+gate+' to switch.');
  }
  const program={programVersion:1,title:{...title},layout:'open',resources:{water:2,power:0},fields,devices,
    intro:pair('3 号启动。调好 A、B 两台升降机，去 7 号发货。'+(timed?'5 回合内在 8 号签收，超时回 7 号免费重发。':''),
      'Start at #3. Align both lifts and dispatch at #7.'+(timed?' Sign at #8 within 5 turns. Retry free at #7.':'')),
    challenge:pair('4 号切换同向和反向。5 号让 A 上行，6 号下行。到顶或到底时，另一台还能走。'+format(spec.water)+' 补满水，'+format(spec.power)+' 补满电。',
      '#4 switches between same and opposite directions. #5 raises A, #6 lowers A. One car can move while the other stops at 0 or 3. '+format(spec.water)+' fills water. '+format(spec.power)+' fills charge.'),
    ...(timed?{timers:['clock']}:{}),exit:[eq('delivered',1),eq('phase',3)],
    outgoing:{device:timed?'receipt':'loading',field:'delivered',property:'delivered',label:pair('双塔运送状态','Lift delivery'),
      statements:{zh:['双塔尚未收到货物','双塔已收到货物'],en:['The towers await their cargo.','The towers received their cargo.']}}};
  if(gate){
    program.title={...switchback};
    program.challenge=pair(
      '从'+(fields.reverse.start?'反向':'同向')+'起步。只有 '+gate[0]+' 停在 '+gate[1]+' 层时才能用 4 号换向。5、6 号让 A 上下行。到顶或到底后另一台还能走。'+
        format(spec.water)+' 补满水，'+format(spec.power)+' 补满电。',
      'Start '+spec.start+'. Use #4 only when '+gate[0]+' is on floor '+gate[1]+'. #5 raises A, #6 lowers A. One car can keep going when the other stops. '+
        format(spec.water)+' fills water. '+format(spec.power)+' fills charge.');
    program.outgoing.property='junction_'+orderCode(spec);
  }
  return program;
}

// Reconstruct the complete rule shape before attaching the special view.
// A saved title, a designer's prose or a matching device number is insufficient.
const cache=new WeakMap();
export function liftChart({room,startFact,index,seed}){
  if(startFact?.definition?.field!=='power'||![7,8].includes(room?.objects?.length))return;
  const property=room.memoryFacts?.at(-1)?.property;
  const order=property?.startsWith('junction_')&&decodeOrder(startFact.value,property.slice(9));
  if(!order&&property!=='delivered')return;
  const known=cache.get(room),charge=startFact.value;
  const timed=room.objects.length===8,ctx={remembered:startFact,index,seed,target:{factRoute:timed?'timed':'routing'}};
  let chart,rules;
  try{
    rules=programRules(room);
    if(known?.fact===startFact&&known.index===index&&known.seed===seed&&
      known.charge===charge&&known.rules===rules)return known.chart;
    for(const spec of order?[order]:liftOptions(startFact.value)){
      const plan=compilePuzzle(liftPuzzle(ctx,spec),ctx);
      if(programRules(plan.room)===rules){
        chart={spec,timed,fields:plan.aliases,brief:plan.brief,liftSource:plan.room};break;
      }
    }
  }catch{/* Unrelated programs keep the ordinary inspector. */}
  cache.set(room,{fact:startFact,index,seed,charge,rules,chart});
  return chart;
}

// Use resolved conditions and effects. A direction bit pairs the two
// shafts in one mode and opposes them in the other, in both directions.
// This survives renamed fields, moved controls and reordered branches.
function coupledDrives({objects,fields}){
  const moves=objects.flatMap(o=>o.actions).filter(a=>Object.keys(a.add).length>=2);
  for(const {when,add} of moves){
    const axes=Object.keys(add).filter(k=>k!=='water'&&k!=='power'&&fields[k].max===3&&add[k]===1);
    if(axes.length!==2)continue;
    const [a,b]=axes;
    for(const [mode,op,bit] of when){
      if(op!=='='||fields[mode].max!==1)continue;
      const has=(x,y,value)=>moves.some(m=>m.add[a]===x&&m.add[b]===y&&
        m.when.some(([key,test,n])=>key===mode&&test==='='&&n===value));
      if(has(-1,-1,bit)&&has(1,-1,1-bit)&&has(-1,1,1-bit))return true;
    }
  }
  return false;
}

// The standalone recipe and a model's expanded or repaired program have
// the same contract. A different title or outgoing label cannot erase it.
// A generic delivery (e.g. a ferry) does not identify a pair of lifts.
export function checkLiftPlan(plan,c){
  const {room}=plan;
  const marked=/^junction_[ab][0-3][ot][0-3]{4}$/.test(room.memoryFacts.at(-1)?.property);
  if(!marked&&!coupledDrives(room))return plan;
  if(!liftOffer(c))throw Error('No twinLifts offer. Choose another job.');
  const chart=liftChart({room,startFact:c.remembered,index:c.index,seed:c.seed});
  if(!chart||chart.timed!==(c.target.factRoute==='timed')||!liftChoices(c).some(o=>matches(chart.spec,o)))
    throw Error('Rebuild the offered twinLifts order. Preserve its changeover, both deliveries and requested clock.');
  return compilePuzzle(liftPuzzle(c,chart.spec),c);
}
