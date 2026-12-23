// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {findSolution,replay} from './engine.mjs';
import {harborName,harborSites,harborTarget} from './harbors.mjs';

const pair=(zh,en)=>({zh,en});
const eq=(field,value)=>[field,'=',value];
const act=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});

// The same floor, targets and device rules for either amount. Only the
// inherited resource changes. Visiting the bell costs time, never freight.
export function cargoPuzzle({remembered,index,seed,attempt=0}){
  const field=remembered.definition.field,water=field==='water';
  const {manual,bell}=harborSites(seed,index,field);
  const port=harborTarget(seed,index,field)?.port;
  const stop=port==='near'?pair('近港回铃','Near harbor bell'):
    port==='far'?pair('远港回铃','Far harbor bell'):pair('远端回铃','Return bell');
  const unit=water?'水':'电',enUnit=water?'water':'charge';
  const goal=(water?7:10)+((seed+index+attempt)%2);
  // Leave a slower one-unit win. The wheel alone can never seal a load.
  const spins=water?goal-3:goal-7;
  const title=water?pair('云塔调雨','Rain tower'):pair('极夜灯阵','Polar lights');
  const zh=water?'雨量':'亮度',en=water?'Rain':'Light';
  const out=(water?'云雨瓶 ':'极光灯 ')+index,outEn=(water?'Rain vial ':'Aurora lantern ')+index;
  const start=[eq('ready',0),eq('leg',0)],active=[eq('ready',1),eq('done',0)];
  const price={[field]:-1},fuel=[field,'>=',1];
  const add=water?[act([...active,fuel,['level','<=',goal-3]],{},{...price,level:3},
    '用 1 水，雨量增加 3。','Spent 1 water for 3 rain.')]:
    [2,3,4,5].map(n=>act([...active,fuel,eq('level',n)],{level:n*2},price,
      '用 1 电，亮度翻倍。','Spent 1 charge to double the light.'));
  return {programVersion:1,title,layout:'open',resources:{water:0,power:0},
    intro:pair((port?harborName(port,false)+' · ':'')+'启动'+(water?'云塔':'灯阵')+'，把'+zh+'调到正好 '+goal+'，再封存。',
      (port?harborName(port,true)+' · ':'')+'Start the '+(water?'tower':'array')+', reach exactly '+goal+' '+en.toLowerCase()+' and seal it.'),
    challenge:pair('满载可花 1 '+unit+'直启。手动启动需要两地往返，能省下货物。'+
      (water?'增雨器每次用 1 水增加 3。':'倍光镜每次用 1 电翻倍。')+'手轮每次加 1，可用 '+spins+' 次。不能超过目标。',
      'A full load lets you spend 1 '+enUnit+' to start instantly. A manual round trip keeps the cargo. '+
      (water?'Spend 1 water to add 3 rain.':'Spend 1 charge to double the light.')+' The wheel adds 1, up to '+spins+' times. Stay within the target.'),
    fields:{leg:{start:0,max:2,label:pair('回铃进度','Bell sequence')},
      ready:{start:0,max:1,label:pair('已启动','Running')},
      spins:{start:spins,max:spins,label:pair('手轮剩余次数','Wheel uses left')},
      level:{start:water?0:2,max:goal,label:pair(zh,en)},done:{start:0,max:1,label:pair('已封存','Sealed')}},
    devices:[
      {key:'express',at:[2,4],kind:water?'pump':'relay',label:pair('满载直启台','Express start'),
        hint:pair('需要 3 '+unit+'。花 1 格直接启动，跳过回铃。','Needs 3 '+enUnit+'. Spend 1 to bypass the bell.'),
        actions:[act([...start,eq('memory',3)],{ready:1},price,'已直启。调节'+zh+'，目标 '+goal+'。','Started directly. Tune to '+goal+'.')]},
      {key:'manual',at:manual,kind:'switch',label:pair('手动发令杆','Manual starter'),
        hint:pair('至少带来 2 '+unit+'。拉杆发令，敲响'+stop.zh+'，再回来拉杆，不花货物。',
          'Requires at least 2 '+enUnit+'. Pull, ring the '+stop.en.toLowerCase()+', then pull again for a free start.'),
        actions:[act([...start,['memory','>=',2]],{leg:1},{},'已发令。去敲 5 号回铃。','Signal sent. Ring bell #5.'),
          act([eq('ready',0),eq('leg',2)],{ready:1},{},'手动启动成功。目标 '+goal+'。','Started manually. Target '+goal+'.')]},
      {key:'bell',at:bell,kind:'lamp',label:stop,
        hint:pair('收到发令后敲铃，回 4 号拉杆启动。','Ring after the signal, then return to starter #4.'),
        actions:[act([eq('leg',1)],{leg:2},{},'回铃已响。回 4 号发令杆。','Bell answered. Return to starter #4.')]},
      {key:'boost',at:[5,3],kind:water?'valve':'lamp',
        label:water?pair('增雨器 · +3','Rain jet · +3'):pair('倍光镜 · ×2','Prism · ×2'),
        hint:water?pair('花 1 水增加 3 雨量，不能超过 '+goal+'。','Pay 1 water to add 3 rain, up to '+goal+'.'):
          pair('花 1 电让亮度翻倍，不能超过 '+goal+'。','Pay 1 charge to double the light, up to '+goal+'.'),
        actions:add},
      {key:'wheel',at:[6,2],kind:'crank',label:pair('微调手轮 · +1','Fine wheel · +1'),
        hint:pair('每次加 1，不花货物。整关限用 '+spins+' 次。','Add 1 without spending any cargo. Limit of '+spins+' uses.'),
        actions:[act([...active,['level','<=',goal-1],['spins','>=',1]],{},{level:1,spins:-1},zh+'增加 1。',en+' increased by 1.')]},
      {key:'seal',kind:'lock',at:[7,3],stateField:'done',label:pair(out,outEn),
        hint:pair(zh+'正好为 '+goal+' 时封存。','Seal at exactly '+goal+' '+en.toLowerCase()+'.'),
        actions:[act([...active,eq('level',goal)],{done:1},{},'封存完成，余量可以带走。','Sealed. You can carry a reserve forward.')]}
    ],exit:[eq('done',1)],
    outgoing:{device:'seal',field:'done',property:water?'rain':'aurora',label:pair(out+'状态',outEn+' status'),
      statements:{zh:[out+'尚未封存',out+'已经封存'],en:[outEn+' is open.',outEn+' is sealed.']}}};
}

const operations=actions=>actions.filter(a=>a.type==='interact');
const departures=graph=>graph.nodes[0].edges.filter(e=>e.action.type==='interact');

// Compare the very same room. The graph knows all usable operations,
// including legal resets. Tile BFS measures walking as well as device use.
export function verifyCargo(room,fact,graph,otherGraph,maxStates){
  const field=fact.definition.field;
  if(!['water','power'].includes(field)||![2,3].includes(fact.value)||room.water?.length||room.timers.length)return;
  const two={...fact,value:2},three={...fact,value:3};
  const low=fact.value===2?graph:otherGraph(two),high=fact.value===3?graph:otherGraph(three);
  if(!low.exhaustive||!high.exhaustive||high.distance[0]<4)return;
  const early=departures(low),laden=departures(high);
  if(early.length!==1||laden.length!==2)return;
  const manual=early[0].action.id,fast=laden.find(e=>e.action.id!==manual),slow=laden.find(e=>e.action.id===manual);
  if(!fast||!slow||high.nodes[fast.to].state.values[field]!==2||
    high.nodes[slow.to].state.values[field]!==3||low.nodes[early[0].to].state.values[field]!==2)return;
  const express=fast.action.id;
  if(low.nodes.some(n=>n.edges.some(e=>e.action.id===express)))return;
  // Starting manually must commit to the trip. Otherwise pricing a
  // manual win with express disabled would ignore a faster mid-trip swap.
  const underway=new Set([slow.to,fast.to]);
  for(const id of underway)for(const edge of high.nodes[id].edges){
    if(edge.action.type==='restore')continue;
    if(edge.action.id===express)return;
    underway.add(edge.to);
  }
  const solve=(board,token)=>findSolution(board,token,{maxStates}).actions;
  const regular=solve(room,two),direct=solve(room,three);
  if(!regular||!direct||operations(direct)[0]?.id!==express)return;
  // A long walk can hide a shorter sequence of operations. Check the
  // minimum work after each manual opener, including the opener itself.
  const minimum=operations(direct).length+2;
  if(low.distanceWithoutReset[0]<minimum||1+high.distanceWithoutReset[slow.to]<minimum)return;
  const kept=replay(room,regular,three),ordinary=replay(room,regular,two);
  if(!kept.valid||!kept.state.won||kept.state.values[field]!==ordinary.state.values[field]+1)return;
  // Block the express operation but keep its tile solid. A faster manual
  // route available only at three must not inflate the advertised saving.
  const alternative=solve({...room,objects:room.objects.map(o=>o.id===express?{...o,actions:[]}:o)},three);
  if(!alternative||Math.min(regular.length,alternative.length)<direct.length+8)return;
  return {field,express,manual,manualTurns:fact.value===2?regular.length:alternative.length,
    expressTurns:direct.length,savings:[regular.length-direct.length,alternative.length-direct.length]};
}
