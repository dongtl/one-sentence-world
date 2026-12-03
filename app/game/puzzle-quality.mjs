// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {advance,makeState,isBeside,testConditions,replay} from './engine.mjs';

const DIRECTIONS=[[0,-1],[1,0],[0,1],[-1,0]];
const TAGS=['resource','exchange','routing','ordering','timed'];
const fail=message=>{throw new Error(message);};
const hash=text=>{let a=2166136261,b=0x9e3779b9;for(let i=0;i<text.length;i++){
  a=Math.imul(a^text.charCodeAt(i),16777619);b=Math.imul(b^text.charCodeAt(i),2246822519);
}return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');};
const shortHash=value=>typeof value==='string'&&/^[a-f0-9]{16}$/.test(value);

export function readPuzzleHistory(input) {
  if(!Array.isArray(input))return [];
  return input.slice(-20).filter(item=>item&&item.v===1&&shortHash(item.mechanics)&&shortHash(item.strategy)&&
    typeof item.profile==='string'&&item.profile.length<=80&&item.profile.split('+').every(tag=>TAGS.includes(tag))&&
    Number.isInteger(item.interactions)&&item.interactions>=0&&item.interactions<=200&&
    Number.isInteger(item.decisions)&&item.decisions>=0&&item.decisions<=10000&&
    Number.isInteger(item.tier)&&item.tier>=1&&item.tier<=4&&typeof item.title==='string'&&item.title.length<=100)
    .map(({v,mechanics,strategy,profile,interactions,decisions,tier,title})=>({v,mechanics,strategy,profile,interactions,decisions,tier,title}));
}

export function puzzleTarget({index=1,seed=0,history=[]}={}) {
  const previous=readPuzzleHistory(history),tier=Math.min(4,1+Math.floor(Math.max(0,index-1)/4));
  const packs=[['resource','exchange'],['resource','routing'],['routing','ordering'],['resource','timed'],
    ['exchange','routing'],['timed','ordering'],['exchange','ordering']];
  const offset=((seed>>>0)+index)%packs.length;
  const score=tags=>previous.slice(-8).reduce((sum,item)=>sum+tags.filter(tag=>item.profile.split('+').includes(tag)).length,0);
  const tags=[...packs].sort((a,b)=>score(a)-score(b)||
    ((packs.indexOf(a)-offset+packs.length)%packs.length)-((packs.indexOf(b)-offset+packs.length)%packs.length))[0];
  return {tier,tags:[...tags],minInteractions:tier<3?3:4,minDecisions:tier<4?1:2};
}

export function puzzleHistoryEntry(proof,brief={}) {
  return {v:1,mechanics:proof.mechanics,strategy:proof.strategy,profile:proof.tags.join('+'),
    interactions:Math.min(200,proof.interactions),decisions:Math.min(10000,proof.decisions),tier:proof.tier??1,
    title:String(brief.title?.en??brief.title??brief.goal?.en??'Puzzle').slice(0,100)};
}

function graphFor(room,fact,maxStates) {
  const fields=Object.keys(room.fields).sort();
  const valuesKey=state=>fields.map(id=>state.values[id]).join(',');
  const stateKey=state=>state.x+','+state.y+','+Number(state.won)+':'+valuesKey(state);
  const initial=makeState(room,fact),nodes=[{state:initial,edges:[],back:[]}],seen=new Map([[stateKey(initial),0]]);
  let exhaustive=true;
  outer:for(let cursor=0;cursor<nodes.length;cursor++){
    const node=nodes[cursor];if(node.state.won)continue;
    const actions=DIRECTIONS.map(([dx,dy])=>({type:'move',dx,dy}));
    for(const object of room.objects)if(object.actions.length&&isBeside(node.state,object.at))actions.push({type:'interact',id:object.id});
    if(room.timers.some(id=>node.state.values[id]>0))actions.push({type:'wait'});
    for(const action of actions){
      const result=advance(room,node.state,action);if(!result.changed)continue;
      const key=stateKey(result.state);let to=seen.get(key);
      if(to===undefined){
        if(nodes.length>=maxStates){exhaustive=false;break outer;}
        to=nodes.length;seen.set(key,to);nodes.push({state:result.state,edges:[],back:[]});
      }
      const edge={from:cursor,to,action,operation:result.interactionIndex,cost:action.type==='interact'?1:0};
      node.edges.push(edge);nodes[to].back.push(edge);
    }
  }
  const distance=new Array(nodes.length).fill(Infinity),queue=new Map();let head=0,tail=0;
  for(let i=0;i<nodes.length;i++)if(nodes[i].state.won){distance[i]=0;queue.set(tail++,i);}
  while(head<tail){const index=queue.get(head);queue.delete(head++);
    for(const edge of nodes[index].back)if(distance[edge.from]>distance[index]+edge.cost){
      distance[edge.from]=distance[index]+edge.cost;
      if(edge.cost===0)queue.set(--head,edge.from);else queue.set(tail++,edge.from);
    }
  }
  return {nodes,fields,valuesKey,distance,exhaustive};
}

function usedRules(room,graph,terrainUsed) {
  const byId=new Map(room.objects.map(object=>[object.id,object]));
  const possible=new Map();
  for(const node of graph.nodes)for(const edge of node.edges){
    if(edge.action.type!=='interact'||!Number.isFinite(graph.distance[edge.from])||!Number.isFinite(graph.distance[edge.to]))continue;
    const object=byId.get(edge.action.id),operation=object.actions[edge.operation];
    if(![...Object.keys(operation.set),...Object.keys(operation.add)].some(id=>node.state.values[id]!==graph.nodes[edge.to].state.values[id]))continue;
    possible.set(object.id+'/'+edge.operation,{object,operation,index:edge.operation});
  }
  const relevant=new Set([...room.exit.when,...(terrainUsed?room.water??[]:[])].map(([id])=>id));
  let changed=true;
  while(changed){changed=false;
    for(const {operation} of possible.values())if([...Object.keys(operation.set),...Object.keys(operation.add)].some(id=>relevant.has(id))){
      for(const [id] of operation.when)if(!relevant.has(id)){relevant.add(id);changed=true;}
    }
  }
  const used=new Map([...possible].filter(([,item])=>[...Object.keys(item.operation.set),...Object.keys(item.operation.add)].some(id=>relevant.has(id))));
  return {used,relevant};
}

function canonical(room,fact,used,relevant,coarse=false,terrainUsed=false) {
  const base=[],edges=[],fieldNodes=new Map(),deviceNodes=new Map(),actionNodes=new Map();
  const addNode=description=>{base.push(JSON.stringify(description));return base.length-1;};
  const addEdge=(from,to,label)=>{edges.push({from,to,label});};
  const amount=(id,value)=>!coarse?value:room.fields[id].max===1?value:value===0?'zero':
    (value<0?'-':'+')+(Math.abs(value)===room.fields[id].max?'full':'part');
  for(const id of relevant){
    const field=room.fields[id];if(!field)continue;
    fieldNodes.set(id,addNode({type:'field',resource:['water','power'].includes(id)?id:null,
      carry:id===fact.definition.field,max:coarse?(field.max===1?'bit':room.timers.includes(id)?'timer':'counter'):field.max,
      start:amount(id,field.start),timer:room.timers.includes(id)}));
  }
  for(const {object} of used.values())if(!deviceNodes.has(object.id))deviceNodes.set(object.id,addNode({type:'device'}));
  const ranks=new Map();
  for(const [key,item] of [...used].sort((a,b)=>a[1].index-b[1].index)){
    const rank=ranks.get(item.object.id)??0;ranks.set(item.object.id,rank+1);
    const node=addNode({type:'action',rank});actionNodes.set(key,node);addEdge(node,deviceNodes.get(item.object.id),'device');
    for(const [id,operator,value] of item.operation.when)if(fieldNodes.has(id))addEdge(fieldNodes.get(id),node,'when:'+operator+':'+amount(id,value));
    for(const [id,value] of Object.entries(item.operation.set))if(fieldNodes.has(id))addEdge(node,fieldNodes.get(id),'set:'+amount(id,value));
    for(const [id,value] of Object.entries(item.operation.add))if(fieldNodes.has(id))addEdge(node,fieldNodes.get(id),'add:'+amount(id,value));
  }
  const goal=addNode({type:'goal'});
  for(const [id,operator,value] of room.exit.when)if(fieldNodes.has(id))addEdge(fieldNodes.get(id),goal,'goal:'+operator+':'+amount(id,value));
  for(const [id,operator,value] of terrainUsed?room.water??[]:[])if(fieldNodes.has(id))addEdge(fieldNodes.get(id),goal,'terrain:'+operator+':'+amount(id,value));
  let colors=base.map(hash);
  for(let step=0;step<Math.min(12,base.length);step++){
    const links=base.map(()=>[]);
    for(const edge of edges){links[edge.from].push('out:'+edge.label+':'+colors[edge.to]);links[edge.to].push('in:'+edge.label+':'+colors[edge.from]);}
    colors=base.map((value,i)=>hash(value+'|'+links[i].sort().join('|')));
  }
  return {signature:hash([...colors].sort().join('|')),actionColors:new Map([...actionNodes].map(([id,node])=>[id,colors[node]]))};
}

function floorAreas(room,values) {
  const blocked=new Set(room.objects.map(object=>object.at.join(','))),areas=new Map();
  const pass=(x,y)=>{const tile=room.grid[y]?.[x];return (tile==='.'||(tile==='~'&&testConditions(room.water,values)))&&!blocked.has(x+','+y);};
  for(let y=0;y<room.grid.length;y++)for(let x=0;x<room.grid[0].length;x++){
    const first=x+','+y;if(areas.has(first)||!pass(x,y))continue;
    const queue=[[x,y]];areas.set(first,first);
    for(let cursor=0;cursor<queue.length;cursor++)for(const [dx,dy] of DIRECTIONS){
      const a=queue[cursor][0]+dx,b=queue[cursor][1]+dy,key=a+','+b;
      if(!areas.has(key)&&pass(a,b)){areas.set(key,first);queue.push([a,b]);}
    }
  }
  return areas;
}

export function analyzePuzzle(room,fact,solution,{maxStates=16000}={}) {
  if(!Number.isInteger(maxStates)||maxStates<1||maxStates>16000)fail('玩法分析预算无效');
  let terrainUsed=false;
  const witness=replay(room,solution,fact,result=>{if(room.grid[result.state.y][result.state.x]==='~')terrainUsed=true;});
  if(!witness.valid||!witness.state.won)fail('玩法分析需要真实通关解法');
  const graph=graphFor(room,fact,maxStates);
  if(!graph.exhaustive)return {exhaustive:false,states:graph.nodes.length,interactions:solution.filter(a=>a.type==='interact').length};
  const {used,relevant}=usedRules(room,graph,terrainUsed);
  const exact=canonical(room,fact,used,relevant,false,terrainUsed),coarse=canonical(room,fact,used,relevant,true,terrainUsed);
  const groups=new Map(),areaCache=new Map();
  for(const [index,node] of graph.nodes.entries()){
    if(!Number.isFinite(graph.distance[index])||node.state.won||room.timers.some(id=>node.state.values[id]>0))continue;
    const valueKey=graph.valuesKey(node.state);
    if(!areaCache.has(valueKey))areaCache.set(valueKey,floorAreas(room,node.state.values));
    const area=areaCache.get(valueKey).get(node.state.x+','+node.state.y),key=valueKey+'|'+area;
    if(!groups.has(key))groups.set(key,{values:node.state.values,area,options:new Map()});
    const group=groups.get(key);
    for(const edge of node.edges){
      const id=edge.action.id+'/'+edge.operation;if(edge.action.type!=='interact'||!used.has(id))continue;
      const operation=used.get(id).operation,after=graph.nodes[edge.to].state;
      if(![...Object.keys(operation.set),...Object.keys(operation.add)].some(field=>relevant.has(field)&&after.values[field]!==node.state.values[field]))continue;
      const canWin=Number.isFinite(graph.distance[edge.to]);
      const prior=group.options.get(id);
      if(!prior||(!prior.canWin&&canWin))group.options.set(id,{objectId:edge.action.id,operation:edge.operation,
        from:[node.state.x,node.state.y],canWin,remainingInteractions:canWin?graph.distance[edge.to]:null,after:after.values});
    }
  }
  const decisions=[];
  for(const group of groups.values()){
    const options=[...group.options.values()],winning=options.filter(option=>option.canWin);
    if(options.length>=2&&winning.length&&(winning.length<options.length||new Set(winning.map(option=>option.remainingInteractions)).size>1)){
      decisions.push({values:group.values,area:group.area,options:options.slice(0,6)});
    }
  }
  const selected=[],selectedOperations=[];let before=makeState(room,fact).values;
  replay(room,solution,fact,(result,action)=>{if(action.type==='interact'){
    const key=action.id+'/'+result.interactionIndex;selected.push(coarse.actionColors.get(key)??'other');
    selectedOperations.push({object:room.objects.find(o=>o.id===action.id),operation:room.objects.find(o=>o.id===action.id).actions[result.interactionIndex],
      delta:Object.fromEntries(['water','power'].map(id=>[id,result.state.values[id]-before[id]]))});
  }before=result.state.values;});
  const tags=[];
  if(selectedOperations.some(({delta})=>Object.values(delta).some(value=>value<0)))tags.push('resource');
  if(selectedOperations.some(({delta})=>Object.values(delta).some(value=>value>0)&&Object.values(delta).some(value=>value<0)))tags.push('exchange');
  if(selectedOperations.some(({object})=>[...used.values()].filter(item=>item.object.id===object.id).length>1))tags.push('routing');
  const reversible=new Set();
  for(const id of relevant){
    const byDevice=new Map();
    for(const {object,operation} of used.values())if(Object.hasOwn(operation.set,id)){
      if(!byDevice.has(object.id))byDevice.set(object.id,new Set());byDevice.get(object.id).add(operation.set[id]);
    }
    if([...byDevice.values()].some(values=>values.size>1))reversible.add(id);
  }
  const progressField=id=>!['water','power',fact.definition.field].includes(id)&&!room.timers.includes(id)&&!reversible.has(id);
  const changedByRule=new Map();
  for(const node of graph.nodes)for(const edge of node.edges){
    const key=edge.action.id+'/'+edge.operation;if(edge.action.type!=='interact'||!used.has(key)||
      !Number.isFinite(graph.distance[edge.from])||!Number.isFinite(graph.distance[edge.to]))continue;
    if(!changedByRule.has(key))changedByRule.set(key,new Set());
    for(const id of relevant)if(node.state.values[id]!==graph.nodes[edge.to].state.values[id])changedByRule.get(key).add(id);
  }
  const depth=new Map([...relevant].map(id=>[id,0]));
  for(let step=0;step<4;step++)for(const [key,{operation}] of used)for(const id of changedByRule.get(key)??[]){
    if(!progressField(id))continue;
    const parents=operation.when.filter(([input,,value])=>input!==id&&progressField(input)&&value!==room.fields[input].start);
    if(parents.length)depth.set(id,Math.min(4,Math.max(depth.get(id)??0,1+Math.max(...parents.map(([input])=>depth.get(input)??0)))));
    else depth.set(id,Math.max(1,depth.get(id)??0));
  }
  if(Math.max(0,...depth.values())>=3)tags.push('ordering');
  const usedTimers=room.timers.filter(id=>selectedOperations.some(({operation})=>operation.when.some(([field])=>field===id))||
    (terrainUsed&&room.water?.some(([field])=>field===id)));
  if(usedTimers.length)tags.push('timed');
  tags.sort();
  const interactions=selected.length,tier=Math.min(4,1+Number(interactions>=4)+Number(decisions.length>=2)+Number(usedTimers.length>0));
  return {version:1,exhaustive:true,states:graph.nodes.length,interactions,decisions:decisions.length,
    choiceWitness:decisions[0]??null,tags,mechanics:exact.signature,strategy:hash(coarse.signature+'|'+selected.join(',')),tier,
    minInteractions:graph.distance[0],timers:usedTimers.length,dependencyDepth:Math.max(0,...depth.values())};
}

export function reviewPuzzle(room,fact,solution,{history=[],target,maxStates}={}) {
  const proof=analyzePuzzle(room,fact,solution,{maxStates});
  const fail=message=>{throw Object.assign(new Error(message),{quality:proof});};
  if(!proof.exhaustive)fail('玩法状态搜索超出预算，尚不能证明选择与难度');
  const minimum=target?.minInteractions??3;
  if(proof.minInteractions<minimum)fail('需要至少 '+minimum+' 次必要交互，检测器接门闩不能算新挑战');
  if(proof.decisions<(target?.minDecisions??1))fail('没有找到足够的真实资源、顺序或状态选择及其后果');
  if(!proof.tags.some(tag=>['resource','exchange','routing','timed'].includes(tag)))fail('缺少实际资源、换向或计时挑战');
  if(target?.tags?.some(tag=>!proof.tags.includes(tag)))fail('实际玩法未体现目标机制：'+target.tags.filter(tag=>!proof.tags.includes(tag)).join(', '));
  const previous=readPuzzleHistory(history);
  if(previous.some(item=>item.mechanics===proof.mechanics))fail('交互机制重复：最近二十关已经出现相同机制，请重新设计');
  if(previous.slice(-2).some(item=>item.strategy===proof.strategy))fail('近期解题策略重复，调整数值或位置不足以成为新关');
  if(previous.length>=8&&previous.slice(-10).filter(item=>item.profile===proof.tags.join('+')).length>=6)fail('近期同类机制过于集中，请换一种挑战组合');
  return proof;
}

// Bounded, public engine evidence for the next repair request; no model reasoning.
export function puzzleFailureReport(room,fact,{maxStates=4000}={}){
  const graph=graphFor(room,fact,maxStates),changed=new Set();
  let closest=graph.nodes[0].state,best=Infinity;
  for(const node of graph.nodes){
    const missing=room.exit.when.filter(condition=>!testConditions([condition],node.state.values));
    const score=missing.length*100+missing.reduce((sum,[id,,value])=>sum+Math.abs(node.state.values[id]-value),0);
    if(score<best){best=score;closest=node.state;}
    for(const edge of node.edges)if(edge.action.type==='interact'&&Object.keys(room.fields).some(id=>node.state.values[id]!==graph.nodes[edge.to].state.values[id]))changed.add(edge.action.id);
  }
  return {states:graph.nodes.length,exhaustive:graph.exhaustive,closestExitValues:closest.values,
    unmetExit:room.exit.when.filter(condition=>!testConditions([condition],closest.values)),
    ...(graph.exhaustive?{neverChanged:room.objects.filter(object=>object.actions.length&&!changed.has(object.id))
      .map(object=>room.translations?.en?.[object.label]??object.label)}:{})};
}
