// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle} from './puzzle-program.mjs';

const pair=(zh,en)=>({zh,en});
const eq=(id,n)=>[id,'=',n];
const op=(when,set,zh,en)=>({when,set,add:{},text:pair(zh,en)});
const stars='ABCD',letters=[...stars];
const reserves=['water','power'];

export function plateOffer({director,target,remembered,history}){
  if(director?.mode!=='auto'||target?.journey!=='reset'||target.factRoute!=='reset'||target.tier<3||
    remembered?.definition?.type!=='boolean'||remembered.value!==1||!remembered.subject)return false;
  // A storage visit followed by a reset and a linear ending. A darkroom
  // always returns to the printer and does not make itself eligible.
  const prior=history?.findLast(row=>row.profile?.split('+').includes('reset'));
  const [before,after]=prior?.pattern?.split('R')??[];
  return before==='a'&&!!after&&after[0]!==after.at(-1);
}

// One single lamp plus three adjacent pairs span the sixteen patterns.
// The bit at i means "touch control i once". Cancel a shared lamp twice.
function wiring(order){
  return [order[0],order.slice(0,2),order.slice(1,3),order.slice(2,4)];
}
function boards(order){
  const controls=wiring(order),rows=[];
  for(let mask=1;mask<16;mask++){
    if(!(mask&(mask-1)))continue;
    const lit=letters.filter(c=>controls.reduce((on,w,i)=>on^Number(!!(mask&(1<<i))&&w.includes(c)),0)).join('');
    if(lit.length<4)rows.push({lit,mask});
  }
  return rows;
}
function alternatives(rows,a){
  return rows.filter(b=>{const diff=b.mask^a.mask;return Boolean(diff&(diff-1))});
}
export function plateSettings({index,seed,attempt=0,remembered}){
  let n=(seed^Math.imul(index,263)^Math.imul(attempt+1,227))>>>0;
  for(const c of remembered.definition.id)n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;
  const pick=list=>{const i=n%list.length;n=Math.floor(n/list.length);return list[i]};
  const pool=[...letters];
  let order='';
  while(pool.length)order+=pool.splice(pool.indexOf(pick(pool)),1)[0];
  const rows=boards(order),a=pick(rows),b=pick(alternatives(rows,a));
  return {order,water:a.lit,power:b.lit,first:pick(reserves)};
}
function validate({order,water,power,first}={}){
  if(typeof order!=='string'||order.length!==4||[...order].sort().join('')!==stars||
    !reserves.includes(first))throw Error('starPlate needs order as a permutation of ABCD and first as water or power.');
  const rows=boards(order),a=rows.find(r=>r.lit===water);
  if(!a||!alternatives(rows,a).some(r=>r.lit===power)){
    const choice=a??rows[0];
    throw Error('starPlate targets need two or more flips and must differ by at least two switches. For '+order+
      ' try water '+choice.lit+' and power '+alternatives(rows,choice).map(r=>r.lit).join(' or ')+'.');
  }
}
export function expandStarPlate(proposal,context){
  const settings=proposal?.starPlate;
  if(!plateOffer(context)||Array.isArray(proposal)||Object.keys(proposal).length!==1||
    !settings||typeof settings!=='object'||Array.isArray(settings)||Object.keys(settings).length!==4||
    !['order','water','power','first'].every(k=>Object.hasOwn(settings,k)))
    throw Error('Expected only starPlate with order, water, power and first on an offered storage journey.');
  return platePuzzle(context,settings);
}

function flips(group){
  const actions=[];
  for(let i=0;i<2**group.length;i++){
    const when=[eq('phase',2)],set={};
    for(const [bit,c] of [...group].entries()){
      const was=(i>>bit)&1;
      when.push(eq(c,was));set[c]=1-was;
    }
    actions.push(op(when,set,'已翻转 '+group+'。再按一次可以复原。','Flipped '+group+'. Repeat to reverse.'));
  }
  return actions;
}

export function platePuzzle(context,settings=plateSettings(context)){
  validate(settings);
  const {order,first,water,power}=settings,wires=wiring(order);
  const films=first==='water'?reserves:[...reserves].reverse();
  const film=f=>f==='water'?pair('水','water'):pair('电','charge');
  const expose=films.map((f,i)=>op([eq('memory',1),eq('phase',i),eq('water',2),eq('power',2)],
    {[f]:3,[films[1-i]]:0},'已曝光。保留满'+film(f).zh+'重置，另一项会恢复到 2。也可以在 4 号换片。',
    'Exposed. Keep full '+film(f).en+' to restore the other reserve to 2, or switch at #4.'));
  const select=films.map((f,i)=>op([eq('memory',1),eq('phase',1-i)],{phase:i,water:2,power:2},
    '换成'+film(f).zh+'片，目标 '+settings[f]+'。去 3 号曝光。','Switched to '+film(f).en+'. Target '+settings[f]+'. Expose at #3.'));
  const load=reserves.map((f,i)=>op([eq('memory',0),eq('phase',0),eq(f,3),eq(reserves[1-i],2)],
    {phase:2,[reserves[1-i]]:1},'装片完成。只让 '+settings[f]+' 亮起，然后回到这里冲印。',
    'Plate loaded. Light only '+settings[f]+' and return here to print.'));
  const print=reserves.map(f=>op([eq('phase',2),eq(f,3),...letters.map(c=>eq(c,Number(settings[f].includes(c))))],
    {phase:3,printed:1},'星图已印好。到出口选一句带走。','Star chart printed. Take one fact at the exit.'));
  return {programVersion:1,title:pair('星图暗房','Star darkroom'),layout:'open',resources:{water:2,power:2},
    intro:pair('在 4 号选底片，3 号曝光。保留满格的那项重置，再去 8 号装片。初始为'+film(first).zh+'片。',
      'Choose a plate at #4. Expose at #3, reset keeping the full reserve, then load at #8. Starts on '+film(first).en+'.'),
    challenge:pair('水片只亮 '+water+'，电片只亮 '+power+'。4–7 号翻转标出的星，亮变暗、暗变亮。匹配后回 8 号冲印。',
      'Light only '+water+' for water or '+power+' for charge. #4–7 invert the listed stars. Return to #8 to print an exact match.'),
    fields:{phase:{start:0,max:3,label:pair('底片档位','Plate setting')},
      ...Object.fromEntries(letters.map(c=>[c,{start:0,max:1,label:pair('星 '+c,'Star '+c)}])),
      printed:{start:0,max:1,label:pair('星图已冲印','Chart printed')}},
    devices:[
      {key:'camera',kind:'memory',hint:pair('用带来的装置曝光，选中的资源升到 3，另一项归零。4 号可以换片。',
        'Expose with the device you brought. The chosen reserve fills and the other empties. Change plates at #4.'),actions:expose},
      ...wires.map((w,i)=>({key:'light_'+i,at:[[3,1],[3,3],[5,3],[7,3]][i],kind:'switch',
        label:pair((i?'双星 ':'换片 · ')+w,(i?'Pair ':'Plate · ')+w),
        hint:i?pair('装片后同时翻转 '+w+' 两颗星。再按一次复原。','After loading, invert '+w+' together. Repeat to reverse.'):
          pair('重置前换片并取消旧曝光。装片后只翻转 '+w+'。','Switch plates and clear the exposure before resetting. After loading, flip only '+w+'.'),
        actions:[...(i?[]:select),...flips(w)]})),
      {key:'printer',kind:'console',at:[6,5],label:pair('星图冲印机','Star printer'),
        hint:pair('重置后用 1 格未保留的资源装片。目标星全亮，其他星全暗，才能冲印。','Load using 1 of the restored reserve. Print when only the target stars are lit.'),
        actions:[...load,...print]}],
    exit:[eq('phase',3),eq('printed',1)],outgoing:{device:'printer',field:'printed',property:'charted',
      label:pair('星图底片','Star plate'),statements:{zh:['星图尚未冲印','星图已冲印完成'],en:['The star chart is unprinted.','The star chart is printed.']}}};
}

// Reconstruct a circuit from live operations. A saved brief, a name or
// a carried chart from a different room cannot activate the instrument.
const cache=new WeakMap();
function rules(room){
  return JSON.stringify([room.grid,room.start,room.exit.at,room.exit.when,room.timers,room.water,
    Object.entries(room.fields).map(([key,f])=>[key,f.start,f.max]),
    room.objects.map(o=>[o.id,o.at,o.stateField,o.actions.map(a=>[a.when,a.set,a.add])]),
    room.memoryFacts.map(f=>[f.id,f.objectId,f.subjectId,f.field,f.property])]);
}
function readPlate(room,ctx){
  const sample=compilePuzzle(platePuzzle(ctx),ctx),{aliases}=sample;
  const lamps=letters.map(c=>aliases[c]);
  const [,,camera,...others]=room.objects;
  const first=camera.actions[0].set.water===3?'water':'power';
  let order='';
  for(const device of others.slice(0,4)){
    const fields=device.actions.at(-1).set;
    const next=letters.find((c,i)=>Object.hasOwn(fields,lamps[i])&&!order.includes(c));
    if(!next)return;
    order+=next;
  }
  const goals=others.at(-1).actions.slice(2).map(a=>letters.filter((c,i)=>
    a.when.some(([k,op,n])=>k===lamps[i]&&op==='='&&n===1)).join(''));
  const spec={order,first,water:goals[0],power:goals[1]};
  const expected=compilePuzzle(platePuzzle(ctx,spec),ctx);
  if(rules(room)!==rules(expected.room))return;
  return {...spec,lamps,controls:wiring(order),phase:aliases.phase,carrier:ctx.remembered.definition.field,
    brief:expected.brief,english:expected.room.translations.en};
}
// A reset clears the selector but preserves the chosen full reserve.
export function plateFilm(c,v){
  if(v.water===3)return 'water';
  if(v.power===3)return 'power';
  return (c.first==='water')===(v[c.phase]===0)?'water':'power';
}
export function plateChart({room,startFact,index,seed}){
  if(!startFact?.subject||startFact.value!==1||room?.objects?.length!==8||
    room.objects[2].id!==startFact.definition.objectId||room.memoryFacts?.at(-1)?.property!=='charted')return;
  if(!cache.has(room)){
    try{cache.set(room,readPlate(room,{index,seed,remembered:startFact}))}
    catch{cache.set(room,undefined)}
  }
  const result=cache.get(room);
  if(result?.carrier===startFact.definition.field)return result;
}
