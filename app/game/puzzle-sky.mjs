// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle} from './puzzle-program.mjs';
import {makeState} from './engine.mjs';
import {planWalk} from './navigation.mjs';

const pair=(zh,en)=>({zh,en});
const bit=(zh,en)=>({start:0,max:1,label:pair(zh,en)});
const eq=(k,n)=>[k,'=',n];
const action=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});
const sites=[
  [[4,2],[7,4]],[[3,4],[7,5]],[[5,2],[7,3]],[[4,3],[6,5]]
];

export function skyOffer({target:t,history,director,remembered:f}){
  return director?.mode==='auto'&&t?.tier>=3&&!t.factRoute&&t.tags.includes('timed')&&
    t.tags.includes('ordering')&&f?.definition?.type==='boolean'&&f.value===1&&!!f.subject&&
    history?.at(-1)?.sprint===true;
}

export function expandSkyRelay(proposal,context){
  const args=proposal?.skyRelay;
  if(!skyOffer(context)||Array.isArray(proposal)||Object.keys(proposal).length!==1||
    !args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length!==4||
    !['site','direct','returnDock','spare'].every(key=>Object.hasOwn(args,key))||
    !Number.isInteger(args.site)||args.site<0||args.site>=sites.length||
    !['water','power'].includes(args.direct)||typeof args.returnDock!=='boolean'||![0,1].includes(args.spare))
    throw Error('Invalid skyRelay. Supply only site 0–3, direct water or power, returnDock boolean and spare 0 or 1 on an offered flight.');
  return skyPuzzle(context,args);
}

export function skySettings({index,seed,attempt=0,history=[]}){
  const n=(seed+17*index+7*attempt)>>>0;
  const last=history.findLast(row=>['Sky relay','Glider return'].includes(row.title));
  const back=last?last.title==='Sky relay':Boolean(n&1);
  return {site:n%sites.length,direct:(n>>2)&1?'water':'power',spare:(n>>3)&1,
    returnDock:attempt>=2?!back:back};
}

function program({site,direct,returnDock},fast,short,renew){
  const [lift,catcher]=sites[site],water=direct==='water';
  const slow=water?'power':'water',dock=returnDock?(water?4:5):8;
  const dockName=returnDock?(water?'水翼台':'电翼台'):'回收坪';
  const dockEn=returnDock?(water?'Water wing':'Power wing'):'Landing pad';
  const title=returnDock?pair('滑翔归航','Glider return'):pair('云帆接力','Sky relay');
  const pending=[eq('caught',0),eq('done',0)];
  const idle=[...pending,eq('clock',0),eq('memory',1)];
  const fly=(load,range)=>action([...idle,eq(load,3),eq(load==='water'?'power':'water',1)],
    {launched:1,boost:0,clock:range},{},'起飞，航程 '+range+'。归零可回 3 号重飞。',
    'Launched with range '+range+'. Retry at #3 if it runs out.');
  const wing=(wet)=>{
    const key=wet?'water':'power',other=wet?'power':'water';
    const closes=dock===(wet?4:5);
    return {key:wet?'water_wing':'power_wing',at:wet?[3,3]:[3,5],kind:wet?'valve':'crank',
      label:wet?pair('水翼台','Water wing'):pair('电翼台','Power wing'),
      hint:pair((wet?'用 1 电换 1 水。':'用 1 水换 1 电。')+'起飞前或过期后可调配。'+(closes?'接货后回这里收帆。':''),
        (wet?'Trade 1 charge for 1 water. ':'Trade 1 water for 1 charge. ')+'Adjust before launch or after expiry.'+(closes?' Return here to dock after pickup.':'')),
      actions:[action([...idle,[key,'<=',2],[other,'>=',2]],{},{[key]:1,[other]:-1},
        wet?'已增加水量，满水可在 3 号起飞。':'已增加电量，满电可在 3 号起飞。',
        wet?'Water increased. Launch at #3 with a full tank.':'Charge increased. Launch at #3 with a full battery.')]};
  };
  const devices=[
    {key:'launch',kind:'memory',hint:pair('保留的装置负责牵引。满水或满电可起飞。航程归零后可免费重飞。',
      'Your carried device launches the glider with a full tank or battery. Relaunch free at zero.'),
      actions:[fly(direct,fast),fly(slow,short)]},
    wing(true),wing(false),
    {key:'lift',kind:'relay',at:[...lift],label:pair('上升气流','Updraft'),stateField:'boost',
      hint:pair('短程机翼可在航程耗尽前借风一次，航程恢复到 '+renew+'。',
        'On the short-range wing, catch the wind once before expiry to restore range to '+renew+'.'),
      actions:[action([...pending,eq('launched',1),eq('boost',0),eq(slow,3),['clock','>=',1]],
        {boost:1,clock:renew},{},'已借风，航程恢复到 '+renew+'。飞去 7 号。','Wind caught. Range restored to '+renew+'. Fly to #7.')]},
    {key:'catcher',kind:'console',at:[...catcher],label:pair('空投箱','Airdrop'),stateField:'caught',
      hint:pair('趁航程还剩至少 1 格时接货。接货后不限时。','Collect with at least 1 range left. Docking has no deadline.'),
      actions:[action([...pending,eq('launched',1),['clock','>=',1]],{caught:1,clock:0},{},
        '已接货，去 '+dock+' 号收帆。','Cargo aboard. Dock at #'+dock+'.')]}
  ];
  if(!returnDock)devices.push({key:'landing',kind:'lock',at:[5,1],label:pair(dockName,dockEn),
    hint:pair('接货后在这里收帆。','Dock here after collecting the cargo.'),actions:[]});
  const port=devices[dock-3];
  port.stateField='done';
  port.actions.push(action([eq('caught',1),eq('done',0)],{done:1},{},
    '物资安全抵达。去出口选一句话。','Cargo safe. Keep one fact at the exit.'));
  return {programVersion:1,layout:'open',title,resources:{water:2,power:2},timers:['clock'],
    intro:pair('4 号加水，5 号充电。选一项装满，在 3 号用继承的装置起飞。到 7 号接货，再去 '+dock+' 号收帆。',
      'Fill water at #4 or charge at #5. Launch from your carried device at #3. Collect at #7 and dock at #'+dock+'.'),
    challenge:pair('满水航程 '+(water?fast:short)+'，满电航程 '+(water?short:fast)+'。每步减 1，接货至少剩 1。短程可在 6 号借风恢复到 '+renew+'。归零后免费重飞。水电余量可以带到下一关。',
      'Range is '+(water?fast:short)+' with full water or '+(water?short:fast)+' with full charge. Each step costs 1. Keep 1 for pickup. The short wing can renew to '+renew+' at #6. Retry free at zero. Keep one reserve for the next room.'),
    fields:{launched:bit('已起飞','Launched'),boost:bit('本趟已借风','Wind used'),caught:bit('已接货','Cargo aboard'),
      done:bit('物资已入库','Cargo safe'),clock:{start:0,max:Math.max(fast,short,renew),label:pair('剩余航程','Range')}},
    devices,exit:[eq('launched',1),eq('caught',1),eq('done',1)],
    outgoing:{device:port.key,field:'done',property:'airlift',label:pair('滑翔货物','Glider cargo'),
      statements:{zh:['滑翔货物还未入库','滑翔货物已安全入库'],en:['The glider cargo is not stored.','The glider cargo is safely stored.']}}};
}

// Price real nearest-side walks, including the tile reached from the lift.
// Pickup only requires a live clock. No flag forces a detour on the shorter wing.
export function skyPuzzle(context,options=skySettings(context)){
  const {room}=compilePuzzle(program(options,12,10,8),context);
  const {direct,via,last}=distances(room,context.remembered);
  const fast=direct+1+options.spare,short=via+1+options.spare;
  const renew=last+1+options.spare;
  if(short>direct||fast>12||renew>12||renew<=short-via)throw Error('Invalid flight distances');
  return program(options,fast,short,renew);
}

function distances(room,fact){
  const [,,source,,,lift,goal]=room.objects;
  const launch=planWalk(room,makeState(room,fact),source.at,true).arrival;
  const direct=planWalk(room,launch,goal.at,true).actions.length;
  const via=planWalk(room,launch,lift.at,true);
  const last=planWalk(room,via.arrival,goal.at,true).actions.length;
  return {direct,via:via.actions.length,last};
}

// A save contains optional design metadata. Rebuild the chart from actual
// operations and geometry so a stale brief never gets to quote a range.
const charts=new WeakMap();
export function skyChart({room,startFact,index,seed}){
  if(!room?.memoryFacts?.some(f=>f.property==='airlift')||!startFact?.subject)return;
  if(!charts.has(room))charts.set(room,matchChart(room,startFact,index,seed));
  return charts.get(room);
}
function rules(room){
  return JSON.stringify([room.grid,room.start,room.exit.at,room.exit.when,room.timers,room.water,
    Object.entries(room.fields).map(([id,f])=>[id,f.start,f.max]),
    room.objects.map(o=>[o.id,o.at,o.stateField,o.actions.map(a=>[a.when,a.set,a.add])]),
    room.memoryFacts.map(f=>[f.id,f.objectId,f.subjectId,f.field,f.property])]);
}
function matchChart(room,remembered,index,seed){
  if(room.timers.length!==1||![7,8].includes(room.objects.length)||remembered.value!==1)return;
  const [,,source,,,lift,goal]=room.objects;
  const site=sites.findIndex(([a,b])=>a.join()===lift.at.join()&&b.join()===goal.at.join());
  if(site<0||source.id!==remembered.definition.objectId||source.actions.length!==2)return;
  try{
    const trip=distances(room,remembered),[fast,short]=source.actions,[clock]=room.timers;
    const direct=fast.when.some(([k,op,n])=>k==='water'&&op==='='&&n===3)?'water':'power';
    const spare=fast.set[clock]-trip.direct-1,returnDock=room.objects.length===7;
    if(![0,1].includes(spare))return;
    const context={remembered,index,seed};
    const design=program({site,direct,returnDock},trip.direct+1+spare,trip.via+1+spare,trip.last+1+spare);
    const expected=compilePuzzle(design,context);
    if(rules(room)!==rules(expected.room))return;
    const {launched,boost,caught,done}=expected.aliases;
    return {direct,spare,clock,launched,boost,caught,done,trip,
      launcher:remembered.definition.field,brief:expected.brief,
      dock:room.objects.findIndex(o=>o.id===expected.room.memoryFacts.at(-1).objectId)+1,
      water:(direct==='water'?fast:short).set[clock],power:(direct==='power'?fast:short).set[clock]};
  }catch{return;}
}
