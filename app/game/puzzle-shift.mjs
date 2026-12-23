// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle,programRules} from './puzzle-program.mjs';
import {ticketDesk,ticketFact} from './puzzle-tram.mjs';

const pair=(zh,en)=>({zh,en});
const eq=(k,v)=>[k,'=',v];
const field=(max,zh,en)=>({start:0,max,label:pair(zh,en)});
const act=(when,set,zh,en)=>({when,set,add:{},text:pair(zh,en)});
const slots=['a','b','c'],numbers=[4,7,8],sites=[[3,3],[5,2],[4,4]];
const orders=['123','231','312','213','132','321'];
export function shiftOffer({index,target,remembered,director}){
  // The greenhouse is index zero. The ninth visible room is index eight.
  return director?.mode==='auto'&&target?.reserve==='sprint'&&!target.useBells&&
    index>=8&&remembered?.definition?.field==='power';
}
function pick({index,seed,attempt=0}){
  // Mix the upper bits into the short order/goal cycle. Stepping by 13
  // reaches every combination of six orders, two goals and four stops.
  const hash=seed^Math.imul(index,2654435761);
  const n=((hash^(hash>>>16))>>>0)+13*attempt;
  return {order:orders[n%6],goal:10+Math.floor(n/6)%2,stop:Math.floor(n/12)%4};
}
function validate(spec){
  if(!spec||Array.isArray(spec)||Object.keys(spec).length!==3||
    !['order','goal','stop'].every(k=>Object.hasOwn(spec,k))||
    !orders.includes(spec.order)||![10,11].includes(spec.goal)||![0,1,2,3].includes(spec.stop))
    throw Error('tramShift needs order as a permutation of "123", goal 10 or 11 and stop 0 to 3 only.');
}
export function expandShift(proposal,context){
  if(!shiftOffer(context)||!proposal||Array.isArray(proposal)||Object.keys(proposal).length!==1||
    !Object.hasOwn(proposal,'tramShift'))throw Error('Use only tramShift on a late automatic tram offer.');
  validate(proposal.tramShift);
  return shiftPuzzle(context,proposal.tramShift);
}

// All low gives carry + 6 (at most 9), all high gives carry + 12.
// Both targets therefore need a mix. An extra three can be 1+2 OR 3.
// Compile all exact configurations instead of clamping a sum at the goal.
export function shiftPuzzle(context,spec=pick(context)){
  validate(spec);
  const {order,goal,stop}=spec,charge=context.remembered.value;
  const weights=[...order].map(Number),clock=9+stop%3;
  const idle=eq('phase',1),live=[eq('phase',2),eq('arrived',0)];
  const departures=[];
  for(let mask=1;mask<7;mask++){
    const values=weights.map((w,i)=>mask&(1<<i)?2*w:w);
    if(values.reduce((a,b)=>a+b,charge)!==goal)continue;
    departures.push(act([idle,...slots.map((id,i)=>eq(id,values[i]))],{phase:2,clock},
      '发车！去 6 号验票。','Departed! Stamp at #6.'));
  }
  const coils=slots.map((key,i)=>{
    const w=weights[i];
    return {key,kind:'relay',at:[...sites[i]],label:pair(w+' 格线圈','Coil '+w),
      hint:pair('低压接入 +'+w+'，高压接入 +'+2*w+'。再按一次拆下。换压不改变已接线圈。',
        'Latch for +'+w+' at low pressure or +'+2*w+' at high. Tap again to release. Switching pressure leaves it latched.'),
      actions:[2,1].map(water=>{
        const value=w*(3-water);
        return act([idle,eq(key,0),eq('water',water)],{[key]:value},
          numbers[i]+' 号已接入 +'+value+'。','#'+numbers[i]+' latched for +'+value+'.');
      }).concat(act([idle,[key,'>=',1]],{[key]:0},numbers[i]+' 号已拆下。','#'+numbers[i]+' released.'))};
  });
  const platform={key:'tram',kind:'relay',label:pair('发车站台','Platform'),at:[1,1],
    hint:pair('花 1 水通电，起始 '+charge+' 格。三只线圈都接上，刚好 '+goal+' 格才可发车。超时免费重发。',
      'Spend 1 water to start at '+charge+'. Dispatch with all three coils latched at exactly '+goal+'. Retry free on expiry.'),
    actions:[act([eq('memory',charge),eq('phase',0),eq('arrived',0),eq('water',3)],{phase:1,power:0,water:2},
      '低压就绪。5 号可换压。','Low pressure ready. Switch at #5.'),...departures,
      act([...live,eq('clock',0)],{clock},'电车重新出发，水电不变。','Dispatched again at no cost.')]};
  const pressure={key:'pressure',kind:'pump',label:pair('换压泵','Pressure pump'),at:[3,1],
    hint:pair('升压占用 1 水，新接线圈翻倍。降压退回这 1 水，已接线圈保持原值。',
      'Reserve 1 water to double new coils. Return to low to get it back. Latched coils keep their marks.'),
    actions:[act([idle,eq('water',2)],{water:1},'已升压。新接线圈翻倍。','High pressure. New coils count double.'),
      act([idle,eq('water',1)],{water:2},'已降压，退回 1 水。','Low pressure. Returned 1 water.')]};
  return {programVersion:1,title:pair('变压电车','Pressure tram'),layout:'open',
    intro:pair('在 3 号通电。接上三只线圈，凑到 '+goal+' 格，回 3 号发车，去 6 号验票。',
      'Start at #3. Latch all three coils for exactly '+goal+' marks. Dispatch at #3 and stamp at #6.'),
    challenge:pair('起始 '+charge+' 格。5 号切换高低压。高压下新接线圈翻倍，按已接线圈可拆下。发车后有 '+clock+' 拍，提前验票补满水，最后一拍补满电。超时回站台免费重发。',
      'Start at '+charge+'. Switch pressure at #5. High doubles new coils only. Tap a latched coil to release. After dispatch you have '+clock+' beats. Stamp early for full water or at 1 for full charge. Retry free at the platform.'),
    fields:{phase:field(2,'发车阶段','Departure phase'),
      ...Object.fromEntries(slots.map((key,i)=>[key,field(weights[i]*2,numbers[i]+' 号格数','Marks at #'+numbers[i])])),
      clock:field(clock,'验票余拍','Ticket countdown'),arrived:field(1,'车票已验','Ticket stamped')},
    devices:[platform,coils[0],pressure,ticketDesk(live,stop),coils[1],coils[2]],
    resources:{water:3,power:0},timers:['clock'],exit:[eq('arrived',1)],outgoing:ticketFact()};
}

function readShift(room,ctx){
  const {aliases}=compilePuzzle(shiftPuzzle(ctx),ctx);
  const coils=slots.map(k=>aliases[k]);
  const order=coils.map(k=>room.fields[k].max/2).join('');
  const goal=room.objects[2].actions[1].when.reduce((n,[k,,v])=>coils.includes(k)?n+v:n,ctx.remembered.value);
  const stop=[0,1,2,3].find(n=>ticketDesk([],n).at.every((v,i)=>v===room.objects[5].at[i]));
  const spec={order,goal,stop};
  const expected=compilePuzzle(shiftPuzzle(ctx,spec),ctx);
  if(programRules(room)!==programRules(expected.room))return;
  return {spec,coils,numbers,phase:aliases.phase,arrived:aliases.arrived,charge:ctx.remembered.value,
    brief:expected.brief,shiftSource:expected.room};
}
const cache=new WeakMap();
export function shiftChart({room,startFact,index,seed}){
  if(startFact?.definition?.field!=='power'||room?.objects?.length!==8||room.memoryFacts?.at(-1)?.property!=='stamped')return;
  const known=cache.get(room);
  if(known&&known.fact===startFact&&known.index===index&&known.seed===seed)return known.chart;
  let chart;
  try{chart=readShift(room,{remembered:startFact,index,seed})}catch{/* Other programs retain their normal controls. */}
  cache.set(room,{fact:startFact,index,seed,chart});
  return chart;
}
