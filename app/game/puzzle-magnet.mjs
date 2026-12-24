// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle,programRules} from './puzzle-program.mjs';

const pair=(zh,en)=>({zh,en});
const eq=(id,value)=>[id,'=',value];
const flag=(zh,en)=>({start:0,max:1,label:pair(zh,en)});
const op=(when,set,zh,en)=>({when,set,add:{},text:pair(zh,en)});
const running=[eq('on',1),eq('signed',0)];
const sides=['左台','右台'],names=['left','right'];
const payout=([water,power])=>({water,power});
const display=([water,power])=>water+' / '+power;

export function magnetOffer({director,target,remembered,history=[],seed,index}){
  if(director?.mode!=='auto'||target?.journey!=='exchange'||target.factRoute!=='exchange'||
    remembered?.definition?.type!=='boolean'||!remembered.subject)return false;
  // One crossing pattern regardless of which machine finished last.
  const last=history.findLast(h=>h.tradeChoice);
  return last?last.pattern!=='abacbdabe':(seed+index)%2===0;
}

const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
function validate(spec){
  const valid=(v,i)=>Array.isArray(v)&&v.length===2&&Number.isInteger(v[i])&&v[i]>=2&&v[i]<=3&&
    Number.isInteger(v[1-i])&&v[1-i]>=0&&v[1-i]<=1;
  if(!exact(spec,['start','water','power'])||!['water','power'].includes(spec.start)||
    !valid(spec.water,0)||!valid(spec.power,1))
    throw Error('magnetYard requires start water or power and [water,charge] payouts. Use [2–3,0–1] for water and [0–1,2–3] for power. Integers only.');
}
export function expandMagnet(proposal,context){
  if(!magnetOffer(context)||!exact(proposal,['magnetYard']))
    throw Error('Only submit magnetYard on an offered device trade.');
  validate(proposal.magnetYard);
  return magnetPuzzle(context,proposal.magnetYard);
}

function settings({seed,index,attempt=0}){
  const n=((seed>>>1)+7*index+attempt*13)%32;
  return {start:n&16?'water':'power',water:[2+(n&1),(n>>1)&1],power:[(n>>2)&1,2+((n>>3)&1)]};
}

// A magnet may share a platform with a machine only under the car's
// shield. The side we leave is safe if either the magnet or both
// machines are absent. Disjoint guards fit the four-action limit.
function empty(to){
  const common=[...running,eq('car',1-to)];
  return [[eq('core',to)],[eq('core',1-to),eq('wheel',to),eq('motor',to)]].map(clear=>
    op([...common,...clear],{car:to},'空车到达'+sides[to]+'。','Empty car arrived on the '+names[to]+'.'));
}
function cargo(key,other,kind,x,zh,en,reward){
  const actions=[];
  for(const to of [1,0]){
    const at=1-to,where=[...running,eq('car',at),eq(key,at)];
    const guards=other?[[eq('core',to)],[eq('core',at),eq(other,to)]]:[[]];
    for(const safe of guards){
      const update=to&&reward;
      actions.push(op([...where,...safe],{car:to,[key]:to,...(update?payout(reward):{})},
        zh+'已送到'+sides[to]+'。'+(update?'水 / 电变为 '+display(reward)+'。':''),
        en+' moved '+names[to]+'.'+(update?' Water / charge is now '+display(reward)+'.':'')));
    }
  }
  const hint=reward?pair('随车往返。送到右台时，水 / 电变为 '+display(reward)+'。运回不变。',
    'Ride with the car. Deliver right to set water / charge to '+display(reward)+'. Returning keeps the payout.'):
    pair('磁芯随车往返。没有车保护时，它不能和任何机器同台。',
      'Carry the magnet either way. Never leave it with a machine on a platform without the car.');
  return {key,kind,at:[x,3],label:pair(zh,en),hint,stateField:key,actions};
}

export function magnetPuzzle(context,spec=settings(context)){
  const {start,water,power}=spec;
  const wet=start==='water',supplies=wet?[3,0]:[0,3];
  const launch=op([eq('memory',context.remembered.value),eq('on',0),eq('signed',0),eq('water',supplies[0]),eq('power',supplies[1])],
    {on:1,water:wet?2:1,power:wet?1:2},'缆车已通电，停在左台。','The car is running on the left.');
  const sign=op([...running,eq('car',1),eq('wheel',1),eq('core',1),eq('motor',1)],{signed:1},
    '三件货物已签收。水电锁定，前往出口。','Three loads signed for. Reserves locked. Go to the exit.');
  return {programVersion:1,title:pair('磁力货场','Magnet yard'),layout:'open',resources:payout(supplies),
    intro:pair('用 3 号启动缆车。每趟运一件，全部送到右台后在 7 号签收。',
      'Start the car at #3. Move one load per trip. Deliver all three to the right and sign at #7.'),
    challenge:pair('无车的平台不能同时留下磁芯和机器。3 号召回空车，7 号送空车向右。最后送到右台的机器决定余量，水轮留水，电机留电。',
      'Never leave the magnet with a machine without the car. Call the empty car left at #3 or right at #7. Last machine delivered wins its payout.'),
    fields:{on:flag('缆车已启动','Car powered'),car:flag('缆车在右台','Car on right'),wheel:flag('水轮在右台','Wheel on right'),
      core:flag('磁芯在右台','Magnet on right'),motor:flag('电机在右台','Motor on right'),signed:flag('货物已签收','Delivery signed')},
    devices:[
      {key:'depot',kind:'memory',hint:pair((wet?'用 1 水换 1 电':'用 1 电换 1 水')+'启动。之后可把空车召回左台。',
        (wet?'Trade 1 water for 1 charge':'Trade 1 charge for 1 water')+' to start. Then call the empty car back left.'),
        actions:[launch,...empty(0)]},
      cargo('wheel','motor','crank',2,'水轮','Wheel',water),
      cargo('core',null,'relay',4,'磁芯','Magnet'),
      cargo('motor','wheel','pump',6,'电机','Motor',power),
      {key:'dock',kind:'console',at:[6,1],label:pair('右台交货站','Right depot'),
        hint:pair('召唤空车向右。车和三件货物都在右台时，签收并锁定水电。',
          'Call the empty car right. With all three loads and the car here, sign to lock the payout.'),
        actions:[sign,...empty(1)]}],
    // A retained receipt alone is not a delivery in the new round.
    exit:[eq('signed',1),eq('on',1)],outgoing:{device:'dock',field:'signed',property:'magnet_load',
      label:pair('货场签收记录','Yard receipt'),statements:{zh:['磁力货场尚未签收','磁力货场已签收全部货物'],
        en:['The magnet yard delivery is unsigned.','The magnet yard has received all three loads.']}}};
}

// The guide is a projection of a recognized circuit. Do not enable it
// from localized names, a saved flag or a matching payout alone.
const cache=new WeakMap();
export function magnetChart({room,startFact,seed,index}){
  if(!startFact?.subject||room?.objects?.length!==7||room.objects[2].id!==startFact.definition.objectId||
    room.memoryFacts?.at(-1)?.property!=='magnet_load')return;
  const saved=cache.get(room);
  if(saved?.fact===startFact&&saved.seed===seed&&saved.index===index&&saved.value===startFact.value)return saved.chart;
  let chart;
  try{
    const pairAt=i=>{
      const {water,power}=room.objects[i].actions[0].set;
      return [water,power];
    };
    const spec={start:room.fields.water.start===3?'water':'power',water:pairAt(3),power:pairAt(5)};
    validate(spec);
    const ctx={index,seed,remembered:startFact};
    const expected=compilePuzzle(magnetPuzzle(ctx,spec),ctx);
    if(programRules(room)===programRules(expected.room)){
      chart={...expected.aliases,brief:expected.brief,magnetSource:expected.room,
        ends:{water:payout(spec.water),power:payout(spec.power)}};
    }
  }catch{/* Other programs can also define a delivery. They keep ordinary controls. */}
  cache.set(room,{fact:startFact,index,seed,value:startFact.value,chart});
  return chart;
}
