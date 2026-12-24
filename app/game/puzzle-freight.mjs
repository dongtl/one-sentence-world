// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {advance,makeState,replay,testConditions} from './engine.mjs';
import {planWalk,walkDevices,walkToExit} from './navigation.mjs';
import {compilePuzzle,programRules} from './puzzle-program.mjs';

export function recentGateRun(history){
  return history.slice(-12).some(h=>h.gateRun===true||
    (h.gateRun===undefined&&h.profile==='ordering+resource+spatial+timed'&&
      (h.pattern?/^abcd?$/.test(h.pattern):/ far shore$/i.test(h.title))));
}

// The resource payment opens the canal, but a late-starting clock makes
// the entire crossing free. Replay the far-side job and actual exit,
// regardless of which route the solver or designer chose to demonstrate.
export function straightGateRun(room,fact){
  if(!room.water?.length||!room.timers.length||fact?.definition?.field!=='power')return false;
  const start=makeState(room,fact);
  if(testConditions(room.water,start.values))return false;
  const clock=s=>room.timers.some(k=>s.values[k]>0);
  const devices=room.objects.filter(o=>o.actions.length);
  const far=devices.filter(d=>d.at[0]>4);
  for(const lift of devices.filter(d=>d.at[0]<4)){
    const open=walkDevices(room,start,[lift]);
    if(!open||open.won||!testConditions(room.water,open.values))continue;
    // An early timer only changes the puzzle if waiting matters. An
    // unrelated clock, or one that gets refilled, must not hide the route.
    let delayed=open;
    while(clock(delayed)&&!delayed.won)delayed=advance(room,delayed,{type:'wait'}).state;
    if(!testConditions(room.water,delayed.values))continue;
    for(const calibrator of far){
      const ready=walkDevices(room,delayed,[calibrator]);
      if(!ready||!clock(ready))continue;
      const direct=delayed===open?ready:walkDevices(room,open,[calibrator]);
      if(!direct)continue;
      for(const seal of far){
        if(seal===calibrator)continue;
        const pays=s=>{
          if(!s)return false;
          const end=walkDevices(room,s,[seal]);
          return end&&end.values.water<s.values.water&&end.values.power<s.values.power&&walkToExit(room,end)?.won;
        };
        if(pays(ready)&&(direct===ready||pays(direct)))return true;
        if(far.some(d=>d!==calibrator&&d!==seal&&pays(walkDevices(room,ready,[d]))&&
          (direct===ready||pays(walkDevices(room,direct,[d])))))return true;
      }
    }
  }
  return false;
}

export function repeatedShoreTrade(room,fact,solution){
  let prior=makeState(room,fact),last,count=0,repeated=false;
  replay(room,solution,fact,({state},action)=>{
    if(action.type==='interact'){
      const before=prior.values,after=state.values;
      const exchange=room.objects.find(d=>d.id===action.id).at[0]<4&&
        (after.water-before.water)*(after.power-before.power)<0&&
        Object.keys(room.fields).every(k=>['water','power'].includes(k)||room.timers.includes(k)||before[k]===after[k]);
      count=exchange?(action.id===last?count+1:1):0;
      if(count>=3)repeated=true;
      last=action.id;
    }else if(action.type==='restore')count=0;
    prior=state;
  });
  return repeated;
}

const pair=(zh,en)=>({zh,en});
const title=pair('赶潮装船','Tide freight');
export function freightOffer({director,target,remembered,history=[]}){
  return director?.mode==='auto'&&target?.avoidGateRun===true&&target.factRoute==='timed'&&
    remembered?.definition?.field==='power'&&!history.slice(-6).some(h=>h.title===title.en);
}

export const piers={
  north:[[3,2],[3,5],[5,1],[5,4],[7,3]],
  bend:[[3,2],[3,4],[6,1],[6,5],[7,3]],
  cove:[[3,2],[3,5],[5,2],[5,4],[6,4]]
};
const eq=(field,value)=>[field,'=',value];
const field=(max,zh,en)=>({start:0,max,label:pair(zh,en)});
const action=(when,set,zh,en,add={})=>({when,set,add,text:pair(zh,en)});
const active=[eq('line',1),eq('sent',0),['clock','>=',1]];
const beats=charge=>9+charge;

function program(charge,{pier,weights,water,power}){
  const clock=beats(charge),sites=piers[pier];
  const fields={line:field(1,'航道已开','Canal open'),clock:field(12,'潮汐倒计时','Tide clock'),
    first:field(4,'第一箱编号（A–D）','First crate (A–D)'),second:field(4,'第二箱编号（A–D）','Second crate (A–D)'),
    load:field(12,'货物总重','Total weight'),sent:field(1,'已交货','Delivered')};
  const crates=[...weights].map((digit,i)=>{
    const weight=Number(digit),letter='ABCD'[i],waiting=[...active,eq('second',0)];
    return {key:'crate'+i,kind:'source',at:sites[i],label:pair(letter+' 箱 · '+digit, 'Crate '+letter+' · '+digit),
      hint:pair('重 '+digit+'。只能取一次。取箱和交货各用 1 回合。','Weight '+digit+'. Take once. Pickup and delivery each cost a turn.'),
      actions:[
        action([...waiting,eq('first',0)],{first:i+1,load:weight},'已取 '+letter+' 箱，再选一箱。','Loaded '+letter+'. Pick one more.'),
        ...[1,2,3,4].filter(n=>n!==i+1).map(n=>action([...waiting,eq('first',n)],{second:i+1},
          '已取 '+letter+' 箱，检查重量和抵达码头的时间。','Loaded '+letter+'. Check the weight and time to the dock.',{load:weight}))
      ]};
  });
  const devices=[
    {key:'launch',kind:'relay',at:[1,1],stateField:'line',label:pair('潮汐闸','Tide gate'),
      hint:pair('带来的 '+charge+' 电给你 '+clock+' 回合。用 1 水开闸。可免费重发，清空货物。',
        'Your '+charge+' charge gives you '+clock+' turns. Open for 1 water. Relaunch free to clear the load.'),
      actions:[
        action([eq('line',0),eq('sent',0),eq('memory',charge),eq('water',1)],{line:1,water:0,clock},
          '开闸。还剩 '+clock+' 回合，去取两箱货。','Canal open. '+clock+' turns to collect and deliver two crates.'),
        action([eq('line',1),eq('sent',0)],{first:0,second:0,load:0,clock},'已清空货物，重新计时。','Load cleared. Tide clock restarted.')]},
    ...crates,
    {key:'dock',kind:'lock',at:sites[4],stateField:'sent',label:pair('卸货码头','Freight dock'),
      hint:pair('两箱合重 '+water+' 得满水，合重 '+power+' 得满电。至少留 1 回合交货。','Deliver two crates totaling '+water+' for full water or '+power+' for full charge. Save 1 turn for delivery.'),
      actions:[water,power].map((total,i)=>action([...active,['second','>=',1],eq('load',total)],
        {sent:1,clock:0,water:i?1:3,power:i?3:1},i?'电单交付，满电和 1 水。':'水单交付，满水和 1 电。',
        i?'Power order delivered. Full charge and 1 water.':'Water order delivered. Full water and 1 charge.'))}
  ];
  return {programVersion:1,title:{...title},layout:'canal',resources:{water:1,power:0},fields,devices,timers:['clock'],
    terrainWhen:[eq('line',1)],exit:[eq('sent',1),eq('line',1)],
    intro:pair('3 号开闸，选两箱货，赶在退潮前到 8 号码头交货。先取哪箱会改变路程。',
      'Open #3, collect two crates and deliver at #8 before the tide turns. Pickup order changes the trip.'),
    challenge:pair('合重 '+water+' 得满水和 1 电，合重 '+power+' 得满电和 1 水。移动、取货和交货各耗 1 回合。超时或装错时，回 3 号免费重发。',
      'Total '+water+' earns 3 water and 1 charge. Total '+power+' earns 1 water and 3 charge. Each step, pickup and delivery costs 1 turn. Return to #3 to clear the load and retry for free.'),
    outgoing:{device:'dock',field:'sent',property:['fr',pier,weights,water,power].join('_'),label:pair('潮汐货单','Tide order'),
      statements:{zh:['潮汐货单尚未交付','潮汐货单已经交付'],en:['The tide order is pending.','The tide order has been delivered.']}}};
}

// #3 has exactly one operating tile. Walk each order from that tile with
// the game's own path planner. Time spent picking up and delivering counts.
const tripCache=new Map();
function trips(context,pier){
  if(tripCache.has(pier))return tripCache.get(pier);
  const {remembered}=context;
  const base=program(remembered.value,{pier,weights:'1234',water:3,power:7});
  const {room}=compilePuzzle(base,context);
  const start=walkDevices(room,makeState(room,remembered),[room.objects[2]]);
  const trips=[];
  for(let i=0;i<4;i++)for(let j=0;j<4;j++)if(i!==j){
    let at=start;
    for(const stop of [i,j,4])at=planWalk(room,at,piers[pier][stop],true).arrival;
    trips.push({i,j,cost:at.turn-start.turn+3});
  }
  tripCache.set(pier,trips);
  return trips;
}
function orders(context,pier,weights){
  const budget=beats(context.remembered.value),routes=trips(context,pier);
  const possible=new Set(),directional=new Set();
  for(const {i,j,cost} of routes){
    if(cost>budget)continue;
    const sum=Number(weights[i])+Number(weights[j]);
    possible.add(sum);
    if(routes.some(r=>r.i===j&&r.j===i&&r.cost>budget))directional.add(sum);
  }
  const result=[];
  for(const water of possible)for(const power of possible)
    if(water!==power&&(directional.has(water)||directional.has(power)))result.push({pier,weights,water,power});
  return result;
}
export function freightSpec(context,pier){
  const {index,seed,attempt=0,remembered}=context;
  const code=(Math.imul(seed,31)+index*7+attempt*13+remembered.value)>>>0;
  pier??=Object.keys(piers)[code%3];
  // Distinct pair sums leave a real weight mismatch to recognize on both banks.
  const weights=['1462','3251','6312','4351','5631','4621','1365','2531'][Math.floor(code/3)%8];
  const options=orders(context,pier,weights);
  return options[Math.floor(code/24)%options.length];
}
export function freightPuzzle(context,spec=freightSpec(context)){
  if(!spec||Array.isArray(spec)||Object.keys(spec).length!==4||
    !['pier','weights','water','power'].every(k=>Object.hasOwn(spec,k))||
    typeof spec.pier!=='string'||!Object.hasOwn(piers,spec.pier)||typeof spec.weights!=='string'||
    !/^[1-6]{4}$/.test(spec.weights)||new Set(spec.weights).size!==4||
    !orders(context,spec.pier,spec.weights).some(o=>o.water===spec.water&&o.power===spec.power))
    throw Error('Invalid freight. Both different totals must be deliverable. Reversing a winning pickup order must miss the deadline on at least one route.');
  return program(context.remembered.value,spec);
}

export function expandFreight(input,context){
  if(!freightOffer(context)||!input||Array.isArray(input)||Object.keys(input).length!==1||!Object.hasOwn(input,'freight'))
    throw Error('Only use freight for the offered automatic timed job.');
  return freightPuzzle(context,input.freight??null);
}
export function freightBrief(context){
  const costs=Object.keys(piers).map(pier=>pier+' '+trips(context,pier).map(({i,j,cost})=>'ABCD'[i]+'ABCD'[j]+cost).join(' '));
  return 'You may submit only '+JSON.stringify({freight:freightSpec(context)})+
    ' or design your own. Pick a pier and four different weight digits 1..6 for A to D. Choose two different integer totals (water, power), each reachable by taking two crates within '+
    beats(context.remembered.value)+' turns. At least one winning order must miss the tide if reversed. Trip costs include pickups and delivery. '+costs.join('. ');
}

// A saved room can use the generic inspector. A proposed shipment must
// prove its manifest even after edits to the receipt, labels or aliases.
function freightTemplate({room,program}){
  if(/^fr_(north|bend|cove)_/.test(room.memoryFacts.at(-1)?.property))return true;
  if(!room.water?.length||room.objects.length!==8)return false;
  if(['line','clock','first','second','load','sent'].every(k=>Object.hasOwn(program.fields,k)))return true;
  const crates=room.objects.slice(3,7);
  return crates.every(o=>o.actions.length===4)&&Object.values(piers).some(sites=>
    sites.every(([x,y],i)=>room.objects[i+3].at[0]===x&&room.objects[i+3].at[1]===y));
}

export function checkFreightPlan(plan,context){
  if(!freightTemplate(plan))return plan;
  const {remembered,index,seed}=context;
  if(!freightOffer(context))throw Error('Tide freight unavailable. Design another timed task.');
  const room=plan.room,run={room,startFact:remembered,index,seed};
  let chart=freightChart(run);
  // Accept either order only when both complete, mutually exclusive
  // dock branches match. Always transmit the verified canonical order.
  const dock=room.objects[7];
  if(!chart&&dock?.actions.length===2){
    const objects=[...room.objects];
    objects[7]={...dock,actions:[...dock.actions].reverse()};
    chart=freightChart({...run,room:{...room,objects}});
  }
  if(!chart)throw Error('Invalid freight program. Rebuild both deliverable orders with the compact freight schema.');
  const {pier,weights,water,power}=chart;
  return compilePuzzle(freightPuzzle(context,{pier,weights,water,power}),context);
}

const cache=new WeakMap();
export function freightChart({room,startFact,index,seed}){
  if(startFact?.definition?.field!=='power'||room?.objects?.length!==8)return;
  const match=/^fr_(north|bend|cove)_([1-6]{4})_([1-9]|1[01])_([1-9]|1[01])$/.exec(room.memoryFacts?.at(-1)?.property);
  if(!match)return;
  const spec={pier:match[1],weights:match[2],water:Number(match[3]),power:Number(match[4])};
  const charge=startFact.value,ctx={remembered:startFact,index,seed};
  try{
    const known=cache.get(room),rules=programRules(room);
    if(known?.fact===startFact&&known.index===index&&known.seed===seed&&known.charge===charge&&known.rules===rules)return known.chart;
    const plan=compilePuzzle(freightPuzzle(ctx,spec),ctx);
    if(programRules(plan.room)!==rules)return;
    const chart={...spec,turns:beats(charge),fields:plan.aliases,brief:plan.brief,freightSource:plan.room};
    cache.set(room,{fact:startFact,index,seed,charge,rules,chart});
    return chart;
  }catch{/* The normal inspector remains available for custom rooms. */}
}
