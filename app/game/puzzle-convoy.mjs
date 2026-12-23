// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle,programRules} from './puzzle-program.mjs';

const berths=[...'ABCDE'],pairs=berths.flatMap((a,i)=>berths.slice(i+1).map(b=>a+b));
const pair=(zh,en)=>({zh,en});
const title=pair('运河编队','Canal convoy');
const eq=(key,n)=>[key,'=',n];
const cargo=(word,c)=>word.includes(c)?2:1; // 0 empty, 1 battery, 2 water
export const winches=['AB','BC','CD','DE'];

export function lastDeviceCrossing(history){
  return history?.findLast(row=>{
    if(row.canalJob)return row.canalJob!=='other';
    // Older saves did not record the job. Exclude known ferries and beacons.
    const tags=row.profile.split('+');
    return tags.includes('spatial')&&!tags.includes('reset')&&!row.ferryChoice;
  });
}
export function convoyOffer({director,target,history,remembered}){
  if(director?.mode!=='auto'||target?.journey!=='spatial'||target.factRoute!=='spatial'||target.tier<3||
    remembered?.definition?.type!=='boolean'||!remembered.subject)return false;
  const last=lastDeviceCrossing(history);
  return !!last&&(last.canalJob?last.canalJob==='device':last.title!==title.en);
}

// Like cargo is interchangeable. Matching the two water boats in order
// gives the exact adjacent-swap distance without enumerating a solution.
const apart=(a,b)=>Math.abs(a.charCodeAt(0)-b.charCodeAt(0))+Math.abs(a.charCodeAt(1)-b.charCodeAt(1))>=3;
const manifests=[];
for(const start of pairs)for(const water of pairs)for(const power of pairs){
  if(apart(start,water)&&apart(start,power)&&apart(water,power))manifests.push({start,water,power});
}
function pick({index,seed,attempt=0}){
  const offset=(seed^Math.imul(index,2654435761))>>>0;
  return manifests[(offset+attempt*5)%manifests.length];
}
function validate(orders){
  const keys=['start','water','power'];
  if(!orders||typeof orders!=='object'||Array.isArray(orders)||Object.keys(orders).length!==3||
    !keys.every(k=>Object.hasOwn(orders,k)&&pairs.includes(orders[k]))||
    !manifests.some(m=>keys.every(k=>m[k]===orders[k])))
    throw Error('canalConvoy needs start, water and power as two sorted water berths A–E each. Every pair needs at least three adjacent swaps. Try BD, AB and DE.');
}
export function expandConvoy(proposal,context){
  if(!convoyOffer(context)||!proposal||Array.isArray(proposal)||Object.keys(proposal).length!==1||
    !Object.hasOwn(proposal,'canalConvoy'))throw Error('Use only canalConvoy on an offered repeat crossing.');
  validate(proposal.canalConvoy);
  return convoyPuzzle(context,proposal.canalConvoy);
}

export function convoyPuzzle(context,orders=pick(context)){
  validate(orders);
  const {start,water,power}=orders;
  const idle=eq('sent',0),open=['A','>=',1];
  const switches=winches.map((w,i)=>{
    const [a,b]=w;
    return {key:'winch_'+i,at:[[3,1],[5,2],[3,4],[5,5]][i],kind:'switch',
      label:pair(w+' 绞盘',w+' winch'),
      hint:pair('交换 '+a+'、'+b+' 两个泊位的船。货物相同不能换，再按一次换回。','Swap berths '+a+' and '+b+' if their cargo differs. Repeat to reverse.'),
      actions:[1,2].map(left=>({
        when:[idle,eq(a,left),eq(b,3-left)],set:{[a]:3-left,[b]:left},add:{},
        text:pair(w+' 交换完毕，水船移到 '+(left===1?a:b)+'。',w+' swapped. Water moved to '+(left===1?a:b)+'.')
      }))};
  });
  return {programVersion:1,title:{...title},layout:'canal',resources:{water:3,power:3},
    intro:pair('用 3 号放船入河。让两艘水船停在同一张订单指定的位置，到对岸 8 号交货。',
      'Launch at #3. Move both water boats to the berths on either order. Dispatch across the canal at #8.'),
    challenge:pair('泊位从上到下是 A 至 E。4–7 号交换相邻的水船与电船。水船停 '+water+' 留满水，停 '+power+' 留满电。交货前随时能改。',
      'A to E run north to south. Winches #4–7 swap a water boat with an adjacent battery boat. Keep full water at '+water+' or full charge at '+power+'. Replan until dispatch.'),
    fields:{...Object.fromEntries(berths.map(c=>[c,{start:0,max:2,label:pair('泊位 '+c,'Berth '+c)}])),
      sent:{start:0,max:1,label:pair('船队已交货','Convoy delivered')}},
    terrainWhen:[open],exit:[open,eq('sent',1)],
    devices:[
      {key:'launch',kind:'memory',hint:pair('放行五艘船，水船在 '+start+'。字母从上往下读。','Launch five boats with water at '+start+'. Read the letters from top to bottom.'),
        actions:[{when:[eq('memory',context.remembered.value),eq('A',0),idle],
          set:Object.fromEntries(berths.map(c=>[c,cargo(start,c)])),add:{},
          text:pair('已开闸。水船在 '+start+'，用绞盘交换相邻船只。','Canal open. Water at '+start+'. Use winches to swap adjacent boats.')}]},
      ...switches,
      {key:'quay',kind:'console',at:[7,3],label:pair('河港签收处','Canal quay'),
        hint:pair('水船在 '+water+' 时交 2 电，在 '+power+' 时交 2 水。签收后不能换船。','With water at '+water+' spend 2 charge. At '+power+' spend 2 water. Dispatch locks the order.'),
        actions:[water,power].map((goal,i)=>({
          when:[idle,...berths.map(c=>eq(c,cargo(goal,c)))],set:{sent:1},add:{[i?'water':'power']:-2},
          text:i?pair('签收完成，剩 1 水 3 电。去 9 号出口。','Delivered. 1 water, 3 charge left. Exit at #9.'):
            pair('签收完成，剩 3 水 1 电。去 9 号出口。','Delivered. 3 water, 1 charge left. Exit at #9.')
        }))}
    ],
    outgoing:{device:'quay',field:'sent',property:'convoy',label:pair('船队运单','Convoy waybill'),
      statements:{zh:['船队运单尚未签收','船队运单已签收'],en:['The convoy waybill is unsigned.','The convoy waybill is signed.']}}};
}

export const waterBerths=(chart,values)=>berths.filter((c,i)=>values[chart.slots[i]]===2).join('');
const cache=new WeakMap();
function readConvoy(room,ctx){
  const {aliases}=compilePuzzle(convoyPuzzle(ctx),ctx);
  const slots=berths.map(c=>aliases[c]);
  const start=waterBerths({slots},room.objects[2].actions[0].set);
  const [water,power]=room.objects[7].actions.map(a=>waterBerths({slots},
    Object.fromEntries(a.when.map(([k,,v])=>[k,v]))));
  const orders={start,water,power};
  const expected=compilePuzzle(convoyPuzzle(ctx,orders),ctx);
  if(programRules(room)!==programRules(expected.room))return;
  return {orders,slots,delivered:aliases.sent,carrier:aliases.memory,value:ctx.remembered.value,
    brief:expected.brief,convoySource:expected.room};
}
export function convoyChart({room,startFact,index,seed}){
  if(!startFact?.subject||room?.objects?.length!==8||room.objects[2].id!==startFact.definition.objectId||
    room.memoryFacts?.at(-1)?.property!=='convoy')return;
  const known=cache.get(room);
  if(known&&known.fact===startFact&&known.index===index&&known.seed===seed)return known.chart;
  let chart;
  try{chart=readConvoy(room,{remembered:startFact,index,seed})}catch{/* A different program keeps its ordinary controls. */}
  cache.set(room,{fact:startFact,index,seed,chart});
  return chart;
}
