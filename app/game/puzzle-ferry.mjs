// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {floorPlan} from './puzzle-layout.mjs';
import {testConditions} from './engine.mjs';
import {placeFerryJobs} from './ferry-placement.mjs';

const pair=(zh,en)=>({zh,en});
const bit=(zh,en,start=0)=>({start,max:1,label:pair(zh,en)});
const eq=(field,n)=>[field,'=',n];
const act=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});

// Place the free switch inland. Two devices operable from the same ford
// tile would let the player claim a return without leaving that tile.
export function ferryPuzzle(context){
  const {remembered,index}=context;
  const slots=floorPlan('ford',context).deviceSlots;
  let near=slots.filter(([x])=>x<4),far=slots.filter(([x])=>x>4);
  let inland=near.findIndex(([x])=>x<=2),layout='ford';
  if(inland<0){
    layout='canal';near=[[3,1],[3,5],[2,3]];far=[[5,1],[6,4],[7,3]];inland=2;
  }
  const [signalSite]=near.splice(inland,1);
  const amount=remembered.value,initial=amount>=2?0:1;
  const open=[eq('memory',amount),eq('cargo',0)];
  const water=eq('cargo',1),power=eq('cargo',2);
  const a=eq('signal',0),b=eq('signal',1);
  const crane=eq('lifted',1),test=eq('tested',1);
  const title=pair('双线渡运','Twin ferries'),stamp='渡运回执 '+index,receipt='Ferry receipt '+index;
  const devices=[
    {key:'waterBoat',kind:'pump',at:near[0],label:pair('净水船','Water ferry'),
      hint:pair('接下水运单，装载 3 水和 1 电。先吊装，再验货。签收消耗 1 电。','Load 3 water and 1 charge. Lift before testing. Signing costs 1 charge.'),
      actions:[act(open,{cargo:1,water:3,power:1},{},'水运已启航。吊装需要信号 A。','Water aboard. The crane needs signal A.')]},
    {key:'powerBoat',kind:'relay',at:near[1],label:pair('蓄电船','Charge ferry'),
      hint:pair('接下电运单，装载 3 电和 1 水。先验货，再吊装。签收消耗 1 水。','Load 3 charge and 1 water. Test before lifting. Signing costs 1 water.'),
      actions:[act(open,{cargo:2,water:1,power:3},{},'电运已启航。验货需要信号 B。','Charge aboard. The tester needs signal B.')]},
    {key:'signal',kind:'switch',at:signalSite,stateField:'signal',label:pair('岸边信号灯','Shore signal'),
      hint:pair('启航后可免费切换。A 管吊装，B 管验货。第二道工序也能花 1 格货物代替信号。','Switch for free after departure. A lifts, B tests. For the second job only, 1 cargo can replace the signal.'),
      actions:[act([['cargo','>=',1],eq('signed',0),a],{signal:1},{},'信号 B，验货免费。','Signal B. Testing is free.'),
        act([['cargo','>=',1],eq('signed',0),b],{signal:0},{},'信号 A，吊装免费。','Signal A. Lifting is free.')]},
    {key:'crane',kind:'crank',at:far[0],stateField:'lifted',label:pair('彼岸吊机','Cargo crane'),
      hint:pair('信号 A 吊装免费。电运要先验货，验货后也可以在 B 档消耗 1 电吊装。','Lift for free on A. Charge must be tested first. After testing, pay 1 charge to lift on B.'),
      actions:[
        act([water,eq('lifted',0),a],{lifted:1},{},'已吊装。返岸切 B 免费验货，或直接花 1 水。','Lifted. Return for B to test for free, or pay 1 water here.'),
        act([power,test,eq('lifted',0),a],{lifted:1},{},'吊装完毕，整船电量保住了。','Lifted with all charge intact.'),
        act([power,test,eq('lifted',0),b],{lifted:1},{power:-1},'花 1 电就地吊装。','Spent 1 charge to lift here.')]},
    {key:'tester',kind:'console',at:far[1],stateField:'tested',label:pair('彼岸验货台','Cargo tester'),
      hint:pair('信号 B 验货免费。水运要先吊装，吊装后也可以在 A 档消耗 1 水验货。','Test for free on B. Water must be lifted first. After lifting, pay 1 water to test on A.'),
      actions:[
        act([power,eq('tested',0),b],{tested:1},{},'已验货。返岸切 A 免费吊装，或直接花 1 电。','Tested. Return for A to lift for free, or pay 1 charge here.'),
        act([water,crane,eq('tested',0),b],{tested:1},{},'验货通过，整船水保住了。','Tested with all water intact.'),
        act([water,crane,eq('tested',0),a],{tested:1},{water:-1},'花 1 水就地验货。','Spent 1 water to test here.')]},
    {key:'receipt',kind:'lock',at:far[2],stateField:'signed',label:pair(stamp,receipt),
      hint:pair('完成吊装和验货，用船上另一种资源签收。','Lift and test the shipment, then spend the other resource to sign.'),
      actions:[act([water,crane,test,eq('signed',0),['power','>=',1]],{signed:1},{power:-1},'水运已签收。','Water shipment signed.'),
        act([power,crane,test,eq('signed',0),['water','>=',1]],{signed:1},{water:-1},'电运已签收。','Charge shipment signed.')]}
  ];
  const program={programVersion:1,title,layout,resources:{water:0,power:0},
    intro:pair('凭带来的 '+amount+' 格水选一艘船，过河交货并签收。','Use the '+amount+' water you carried to charter one ferry. Deliver and sign across the river.'),
    challenge:pair('水运先吊装，电运先验货。信号 A 管吊装，B 管验货。第二项可花 1 格货物就地完成，也可返岸切换信号，保住满载。',
      'Water lifts first. Charge tests first. A lifts, B tests. For the second job, spend 1 cargo on site or return to switch the signal and keep a full load.'),
    fields:{cargo:{start:0,max:2,label:pair('货单 · 1 水运 2 电运','Load · 1 water 2 charge')},
      signal:bit('信号 B','Signal B',initial),lifted:bit('已吊装','Lifted'),tested:bit('已验货','Tested'),signed:bit('已签收','Signed')},
    devices,terrainWhen:[['cargo','>=',1]],exit:[eq('signed',1)],
    outgoing:{device:'receipt',field:'signed',property:'delivered',label:pair(stamp+'状态',receipt+' status'),
      statements:{zh:[stamp+'尚未签收',stamp+'已经签收'],en:[receipt+' is unsigned.',receipt+' is signed.']}}};
  return placeFerryJobs(program,context);
}

// With no clocks each graph edge includes the actual walk to one station.
// Track the first far-side job and an inland return separately, even when
// both histories reach the same game state. Exclude all reset edges.
export function verifyFerry(room,graph,{checkPayment=false}={}){
  if(!room.water?.length||room.timers.length||room.grid[0].length!==9||
      testConditions(room.water,graph.nodes[0].state.values))return;
  const departures=graph.nodes[0].edges.filter(e=>e.action.type==='interact');
  const ids=new Set(departures.map(e=>e.action.id));
  if(departures.length!==2||ids.size!==2)return;
  const x=new Map(room.objects.map(o=>[o.id,o.at[0]])),proof={};
  for(const start of departures){
    if(x.get(start.action.id)>=4||!testConditions(room.water,graph.nodes[start.to].state.values))return;
    const seen=[new Set([start.to]),new Set(),new Set()],queue=[[start.to,0]];
    let load,quick=false,full=false;
    for(const [index,phase] of queue){
      const {state,edges}=graph.nodes[index];
      if(state.won){
        const {water,power}=state.values,key=water?'water':'power',amount=water||power;
        if((water&&power)||amount<2||!phase||(load&&key!==load))return;
        load=key;
        if(amount===3){
          if(phase!==2)return;
          full=true;
        }else if(phase===1)quick=true;
        continue;
      }
      const unlocked=testConditions(room.exit.when,state.values);
      for(const edge of edges){
        if(edge.action.type==='restore')continue;
        let next=phase;
        if(edge.action.type==='interact'){
          if(unlocked||ids.has(edge.action.id))return;
          const column=x.get(edge.action.id);
          if(!phase&&column>4)next=1;
          if(phase===1&&column<=2)next=2;
        }
        if(seen[next].has(edge.to))continue;
        seen[next].add(edge.to);queue.push([edge.to,next]);
      }
    }
    if(!quick||!full||proof[load])return;
    if(checkPayment&&!paymentChoice(graph.nodes,x,start.to,load))return;
    proof[load]=start.action.id;
  }
  return proof;
}

// A 2-unit finish and a 3-unit finish alone can hide an early charge and
// a later refund. Only the new opening advertises a choice at the far job.
function paymentChoice(nodes,x,departure,load){
  const cargo=i=>nodes[i].state.values[load];
  if(cargo(departure)!==3)return false;
  const far=e=>e.action.type==='interact'&&x.get(e.action.id)>4;
  const inland=e=>e.action.type==='interact'&&x.get(e.action.id)<=2;

  // Work backwards from actual wins. After payment no return is needed.
  // A free return must preserve the cargo all the way to the exit.
  function winsAt(amount){
    const wins=new Set();
    for(let i=0;i<nodes.length;i++)if(nodes[i].state.won&&cargo(i)===amount)wins.add(i);
    for(const i of wins)for(const e of nodes[i].back){
      if(e.action.type==='restore'||cargo(e.from)!==amount)continue;
      if(amount===2&&e.action.type==='interact'&&!far(e))continue;
      wins.add(e.from);
    }
    return wins;
  }
  const paid=winsAt(2),full=winsAt(3);
  const loaded=new Set([departure]);
  for(const i of loaded)for(const job of nodes[i].edges){
    if(job.action.type==='restore'||cargo(job.to)!==3)continue;
    loaded.add(job.to);
    if(!far(job))continue;
    const choices=nodes[job.to].edges;
    if(choices.some(e=>far(e)&&paid.has(e.to))&&choices.some(e=>inland(e)&&full.has(e.to)))return true;
  }
  return false;
}
