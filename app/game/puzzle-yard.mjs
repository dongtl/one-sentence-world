// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle,programRules} from './puzzle-program.mjs';
import {makeState,restoreFact} from './engine.mjs';
import {walkDevices,walkToExit} from './navigation.mjs';
import {captureFact} from './facts.mjs';
import {resetOutcomes} from './reset-outcomes.mjs';

const pair=(zh,en)=>({zh,en});
const eq=(k,v)=>[k,'=',v];
const field=(start,max,zh,en)=>({start,max,label:pair(zh,en)});
const action=(when,set,zh,en)=>({when,set,add:{},text:pair(zh,en)});
const title=pair('车厢编组','Switchyard');
const slots=['west','center','east'];

export function recentSwitchLoop(history){
  return history.slice(-12).some(h=>h.profile.split('+').includes('routing')&&h.profile.split('+').includes('reset')&&
    (h.pattern?/^aRbc(?:bd|bde|dbe)$/.test(h.pattern):/reconstruction room$/i.test(h.title)));
}
// A shorter solution can omit the second lever visit altogether. Assign
// the roles from playable moves on at most six devices, without using
// the solver's witness or the designer's names and object numbering.
function canRepeat(room,state,devices){
  for(const lever of devices){
    const turned=walkDevices(room,state,[lever]);
    if(!turned)continue;
    for(const tuner of devices){
      if(tuner===lever)continue;
      const back=walkDevices(room,turned,[tuner,lever]);
      if(!back)continue;
      const tail=devices.filter(d=>d!==lever&&d!==tuner);
      for(const next of tail){
        const step=walkDevices(room,back,[next]);
        if(!step)continue;
        if(walkToExit(room,step)?.won)return true;
        for(const last of tail)
          if(last!==next&&walkToExit(room,walkDevices(room,step,[last]))?.won)return true;
      }
    }
  }
  return false;
}
export function copiedSwitchRoute(room,fact){
  const start=makeState(room,fact),devices=room.objects.filter(d=>d.actions.length);
  for(const first of devices){
    const split=walkDevices(room,start,[first]);
    if(!split)continue;
    const reset=restoreFact(room,split,captureFact(room,split,'resource_power'));
    if(canRepeat(room,reset,devices.filter(d=>d!==first))&&!resetOutcomes(room,split))return true;
  }
  return false;
}
export function yardOffer({director,target,remembered,history=[]}){
  return director?.mode==='auto'&&target?.avoidSwitchLoop===true&&target.factRoute==='routing'&&
    remembered?.definition?.field==='power'&&!history.slice(-5).some(h=>h.title===title.en);
}

// Two tanks (W) and two batteries (P). Both orders take at least two
// adjacent exchanges. Swapping the rewards changes which fact is useful.
export const manifests=[
  ['WPPW','PPWW','WWPP'],['PWWP','WWPP','PPWW'],
  ['WWPP','PWWP','PPWW'],['PPWW','WPPW','WWPP'],
  ['WPPW','PWWP','WWPP'],['PWWP','WPPW','PPWW']
].flatMap(([start,a,b])=>[{start,water:a,power:b},{start,water:b,power:a}]);
export function expandYard(input,context){
  if(!yardOffer(context)||!input||Array.isArray(input)||Object.keys(input).length!==1||!Object.hasOwn(input,'yard'))
    throw Error('Only use the yard for the offered automatic routing job.');
  return yardPuzzle(context,input.yard??null);
}
const same=(s,m)=>['start','water','power'].every(k=>Object.hasOwn(s,k)&&s[k]===m[k]);
const cars=['WWPP','WPWP','WPPW','PWWP','PWPW','PPWW'];
export const railwayText=(cars,en)=>en?cars:cars.replaceAll('W','水').replaceAll('P','电');
// Store the number of tanks to the left of each lever. A swap changes
// exactly one boundary, so the engine proves it is a reversible setting.
const counts=s=>slots.map((_,i)=>s.slice(0,i+1).split('W').length-1);
const pattern=s=>counts(s).map((v,i)=>eq(slots[i],v));
export function readCars(values,fields){
  const totals=[0,...slots.map(k=>values[fields[k]]),2];
  return totals.slice(1).map((n,i)=>n>totals[i]?'W':'P').join('');
}
export function swapCars(s,i){return s.slice(0,i)+s[i+1]+s[i]+s.slice(i+2)}
function lever(key,i){
  const label=(i+1)+'↔'+(i+2);
  const actions=cars.filter(s=>s[i]!==s[i+1]).map(s=>{
    const next=swapCars(s,i);
    return action([['order','>=',1],eq('sent',0),...pattern(s)],{[key]:counts(next)[i]},
      '交换 '+label+'，现在是 '+railwayText(next,false)+'。','Swapped '+label+'. Now '+next+'.');
  });
  return {key,kind:'switch',label:pair(label+' 扳道器','Swap '+label),at:[2+i*2,2],
    hint:pair('交换第 '+label+' 节车厢。同类不动，再按可换回。','Swap cars '+label+'. Matching cars stay put. Swap again to reverse.'),actions};
}

export function yardPuzzle({remembered,index,seed,attempt=0},spec){
  const k=remembered.value,base=k===0?1:0,supply=k===3?2:3;
  if(spec===undefined)spec=manifests[((seed+index*5+k+attempt)>>>0)%manifests.length];
  if(!spec||Array.isArray(spec)||Object.keys(spec).length!==3||!manifests.some(m=>same(spec,m)))
    throw Error('Choose one offered switchyard manifest exactly.');
  const {start,water,power}=spec,[a,b,c]=counts(start);
  const fields={order:field(0,2,'货单','Order'),west:field(a,1,'前一节水车数','Tanks in first car'),
    center:field(b,2,'前两节水车数','Tanks in first two'),east:field(c,2,'前三节水车数','Tanks in first three'),
    sent:field(0,1,'已发车','Dispatched')};
  const idle=[eq('order',0),eq('sent',0)];
  const devices=[
    {key:'tickets',label:pair('货单站','Ticket office'),at:[1,3],kind:'console',
      hint:pair('用继承电量领取货单，留水或电重置，再来装车。','Use inherited charge to obtain orders. Keep water or charge across a reset, then return to load.'),
      actions:[
        action([...idle,eq('water',1),eq('memory',k)],{water:3,power:supply},'已领单。留水或电重置，再回来装车。','Orders ready. Keep water or charge, then return to load.'),
        action([...idle,eq('water',3),eq('power',base)],{order:1,water:0,power:0},'已装车，按水单编组。','Loaded for the water order.'),
        action([...idle,eq('water',1),eq('power',supply)],{order:2,water:0,power:0},'已装车，按电单编组。','Loaded for the charge order.')
      ]},
    ...slots.map(lever),
    {key:'dispatch',label:pair('发车站','Dispatch'),at:[6,4],kind:'lock',stateField:'sent',
      hint:pair('四节车厢与货单一致才能发车。','Dispatch only when all four cars match the order.'),
      actions:[water,power].map((s,i)=>action([eq('order',i+1),eq('sent',0),...pattern(s)],
        {sent:1,water:i?1:3,power:i?3:1},'列车已出发，出口开启。','Train dispatched. Exit open.'))}
  ];
  return {programVersion:1,title:{...title},layout:'open',resources:{water:1,power:0},fields,devices,
    intro:pair('到 3 号领单，留水或电重置，回 3 号装车。交换相邻车厢排成货单顺序，去 7 号发车。',
      'Get orders at #3. Keep water or charge, then load at #3. Swap neighbors to match your order and dispatch at #7.'),
    challenge:pair('留水排成 '+railwayText(water,false)+'，得满水。留电排成 '+railwayText(power,false)+'，得满电。扳道器可反复使用。',
      'W means water, P means power. Keep water for '+water+' and full water. Keep charge for '+power+' and full charge. Swaps are reversible.'),
    exit:[eq('sent',1),['order','>=',1]],
    outgoing:{device:'dispatch',field:'sent',property:'dispatched',label:pair('货运列车','Freight train'),
      statements:{zh:['货运列车尚未出发','货运列车已经出发'],en:['The freight train is waiting.','The freight train has departed.']}}};
}

const cache=new WeakMap();
export function yardChart({room,startFact,index,seed}){
  if(startFact?.definition?.field!=='power'||room?.memoryFacts?.at(-1)?.property!=='dispatched'||room.objects.length!==7)return;
  const charge=startFact.value,ctx={remembered:startFact,index,seed};
  try{
    const known=cache.get(room),rules=programRules(room);
    if(known?.fact===startFact&&known.index===index&&known.seed===seed&&known.charge===charge&&known.rules===rules)return known.chart;
    let chart;
    for(const manifest of manifests){
      const plan=compilePuzzle(yardPuzzle(ctx,manifest),ctx);
      if(programRules(plan.room)!==rules)continue;
      chart={...manifest,fields:plan.aliases,brief:plan.brief,yardSource:plan.room};
      break;
    }
    cache.set(room,{fact:startFact,index,seed,charge,rules,chart});
    return chart;
  }catch{/* Other rooms use the ordinary inspector. */}
}
