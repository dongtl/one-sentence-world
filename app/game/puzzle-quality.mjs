// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {advance,makeState,isBeside,testConditions,replay} from './engine.mjs';
import {analyzeOrdering} from './puzzle-ordering.mjs';
import {buildPuzzleGraph,needsEdge} from './puzzle-graph.mjs';
import {resetOutcomes} from './reset-outcomes.mjs';
import {copiedSwitchRoute} from './puzzle-yard.mjs';
import {copiedMirrorRoute} from './puzzle-skyline.mjs';
import {straightGateRun,repeatedShoreTrade} from './puzzle-freight.mjs';
import {liftEvidence} from './lift-orders.mjs';
import {verifyFerry} from './puzzle-ferry.mjs';
import {verifyCargo} from './puzzle-cargo.mjs';
import {verifyPulse} from './pulse-proof.mjs';
import {verifyBeacon} from './beacon-proof.mjs';
import {verifyPrism} from './prism-proof.mjs';
import {verifiesReturn} from './device-return.mjs';
import {bankOutcomes,forcedTradeStation,verifiedJourney} from './journey-proof.mjs';
import {ceramicField,verifyKiln} from './kiln-proof.mjs';
import {duetField,verifyBells} from './bells-proof.mjs';
import {verifySprint} from './sprint-proof.mjs';

const DIRECTIONS=[[0,-1],[1,0],[0,1],[-1,0]];
const TAGS=['resource','exchange','routing','ordering','timed','reset','spatial'];
const FAMILIES=['sequence','routing','reset','crossing'];
const familyFor=tags=>tags.includes('reset')?'reset':tags.includes('spatial')?'crossing':tags.includes('routing')?'routing':'sequence';
export const historyFamily=item=>item?.family??familyFor((item?.profile??'').split('+'));
export const crowdedProfile=(rows,profile)=>rows.length>=8&&rows.slice(-10).filter(row=>row.profile===profile).length>=6;
const bloomEntry=bloomRoute=>['timed','reset'].includes(bloomRoute)?{bloomRoute}:{};
// A definition number is allocated per seed and room index. Other
// programs for the same index can reuse it, so keep the whole binding.
const lightKeys=['id','sourceRoomId','objectId','subjectId','field','property','kind'];
function lightEntry(marker){
  if(!lightKeys.every(k=>typeof marker?.[k]==='string'&&/^[a-z][a-z0-9_]{0,63}$/i.test(marker[k])))return {};
  return {beaconLight:Object.fromEntries(lightKeys.map(k=>[k,marker[k]]))};
}
export function lighthouseEntry(room,proof){
  const id=proof?.beacon?.light;
  if(!id)return {};
  const d=room?.memoryFacts?.find(d=>d.id===id);
  const source=room?.objects.find(o=>o.id===d?.objectId);
  return d&&source?lightEntry({...d,sourceRoomId:room.id,kind:source.kind}):{};
}
// Older saves have the English title, but no evidence about the devices used.
const productionTitles=new Set(['Cooling chamber','Pressure regulator','Storage plate'].map(name=>name+' control room'));
const chainEntry=value=>typeof value==='boolean'?{productionChain:value}:{};
export const wasProduction=row=>row?.productionChain??productionTitles.has(row?.title);
export function varietyEvidence(history){
  const recent=readPuzzleHistory(history).slice(-10);
  const recentPrisms=recent.slice(-6).filter(row=>row.title==='Prism return room').length;
  const singleVisitSequences=recent.filter(row=>historyFamily(row)==='sequence'&&row.pattern&&
    !row.pattern.includes('R')&&new Set(row.pattern).size===row.pattern.length).length;
  const last=recent.at(-1),lastVisits=visitStructure(last?.pattern);
  return {sampleSize:recent.length,singleVisitSequences,recentPrisms,...(lastVisits?{lastVisits}:{}),
    lastProductionChain:wasProduction(last)};
}
const fail=message=>{throw new Error(message);};
const hash=text=>{let a=2166136261,b=0x9e3779b9;for(let i=0;i<text.length;i++){
  a=Math.imul(a^text.charCodeAt(i),16777619);b=Math.imul(b^text.charCodeAt(i),2246822519);
}return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');};
const shortHash=value=>typeof value==='string'&&/^[a-f0-9]{16}$/.test(value);
// Remember which object did which job, never a second state or a sentence.
// IDs can recur in other programs generated for the same seed and index.
export function deviceKey({sourceRoomId,definition:d,subject}){
  return hash(JSON.stringify([sourceRoomId,d.id,d.objectId,d.subjectId,d.field,d.property,subject?.kind]));
}
export function reserveKey(fact){
  return hash(JSON.stringify([deviceKey(fact),fact.value]));
}
function pairEntry(pair){
  const {older,earned}=pair??{};
  return shortHash(older)&&shortHash(earned)&&older!==earned?{devicePair:{older,earned}}:{};
}
// This hint only belongs to the current request. Keep the selected
// identity and role, never text or the state of the other apparatus.
function choiceEntry(choice){
  const {key,role,index}=choice??{};
  return shortHash(key)&&['older','earned','reserve','alternate'].includes(role)&&Number.isInteger(index)&&index>=2&&index<=1000000?
    {deviceChoice:{key,role,index}}:{};
}
export function devicePairEntry(room,proof,startFact){
  if(!proof?.prism&&!['timed','reset'].includes(proof?.bloomRoute))return {};
  const devices=room?.memoryFacts?.filter(d=>d.type==='boolean');
  if(devices?.length!==2||startFact?.definition?.type!=='boolean')return {};
  const older=devices.find(d=>d.id===startFact.definition.id),earned=devices.find(d=>d!==older);
  if(!older||older.objectId!==room.objects[2]?.id||older.objectId===earned.objectId)return {};
  const key=definition=>{
    const subject=room.objects.find(o=>o.id===definition.objectId);
    if(subject?.actions.length)return deviceKey({sourceRoomId:room.id,definition,subject});
  };
  return pairEntry({older:key(older),earned:key(earned)});
}
export function readInteractionPattern(pattern){
  if(typeof pattern!=='string'||!/^[a-nR]{1,128}$/.test(pattern))return;
  let next=97;
  for(const letter of pattern){
    if(letter==='R')continue;
    const code=letter.charCodeAt(0);
    if(code>next)return;
    if(code===next)next++;
  }
  if(next>97)return pattern;
}
const patternEntry=pattern=>readInteractionPattern(pattern)?{pattern}:{};

// A return means using a different station in between. Repeated presses
// in place and starting over after a reset do not establish a return.
export function visitStructure(pattern){
  if(!readInteractionPattern(pattern))return;
  const returnVisit=pattern.split('R').some(life=>{
    const seen=new Set();
    let previous;
    for(const station of life){
      if(station!==previous&&seen.has(station))return true;
      seen.add(station);
      previous=station;
    }
    return false;
  });
  return {reset:pattern.includes('R'),returnVisit};
}

// Repeated letters mean a return to the same station. No room IDs, names,
// locations or player inputs are collected. This is a solver witness only.
export function interactionPattern(solution){
  const letters=new Map();
  let pattern='';
  for(const action of solution){
    if(action.type==='restore')pattern+='R';
    if(action.type!=='interact')continue;
    if(!letters.has(action.id))letters.set(action.id,String.fromCharCode(97+letters.size));
    pattern+=letters.get(action.id);
  }
  return pattern;
}

export function readPuzzleHistory(input) {
  if(!Array.isArray(input))return [];
  return input.slice(-20).filter(item=>item&&item.v===1&&shortHash(item.mechanics)&&shortHash(item.strategy)&&
    typeof item.profile==='string'&&item.profile.length<=80&&item.profile.split('+').every(tag=>TAGS.includes(tag))&&
    Number.isInteger(item.interactions)&&item.interactions>=0&&item.interactions<=200&&
    Number.isInteger(item.decisions)&&item.decisions>=0&&item.decisions<=10000&&
    Number.isInteger(item.tier)&&item.tier>=1&&item.tier<=4&&typeof item.title==='string'&&item.title.length<=100)
    .map(({v,mechanics,strategy,profile,interactions,decisions,tier,title,family,pattern,productionChain,tradeChoice,kiln,sprint,bells,bloomRoute,ferryChoice,cargoField,beaconLight,devicePair,deviceChoice,canalJob,mirrorLoop,gateRun,chargeReplay,liftStop})=>({v,mechanics,strategy,profile,interactions,decisions,tier,title,...patternEntry(pattern),...chainEntry(productionChain),...bloomEntry(bloomRoute),...lightEntry(beaconLight),...pairEntry(devicePair),...choiceEntry(deviceChoice),
      ...liftEvidence(liftStop),
      ...(chargeReplay===true&&profile.split('+').includes('timed')?{chargeReplay:true}:{}),
      ...(typeof gateRun==='boolean'&&profile.split('+').includes('spatial')?{gateRun}:{}),
      ...(mirrorLoop===true&&profile.split('+').includes('routing')?{mirrorLoop:true}:{}),
      ...(profile.split('+').includes('spatial')&&['convoy','device','other'].includes(canalJob)?{canalJob}:{}),
      ...(['water','power'].includes(cargoField)?{cargoField}:{}),
      ...(sprint===true?{sprint:true,...(bells===true?{bells:true}:{})}:{}),
      ...(tradeChoice===true?{tradeChoice:true,...(kiln===true?{kiln:true}:{})}:{}),
      ...(ferryChoice===true?{ferryChoice:true}:{}),
      ...(FAMILIES.includes(family)?{family}:{} )}));
}

export function puzzleTarget({index=1,seed=0,history=[]}={}) {
  const previous=readPuzzleHistory(history),tier=Math.min(4,1+Math.floor(Math.max(0,index-1)/4));
  const packs=[['resource','exchange'],['resource','routing'],['routing','ordering'],['resource','timed'],
    ['exchange','routing'],['timed','ordering'],['exchange','ordering']];
  if(index>1||previous.length)packs.push(['reset','resource'],['spatial','resource']);
  const offset=((seed>>>0)+index)%packs.length;
  const score=tags=>previous.slice(-8).reduce((sum,item)=>sum+tags.filter(tag=>item.profile.split('+').includes(tag)).length+
    (historyFamily(item)===familyFor(tags)?20:0),0);
  const tags=[...packs].sort((a,b)=>score(a)-score(b)||
    ((packs.indexOf(a)-offset+packs.length)%packs.length)-((packs.indexOf(b)-offset+packs.length)%packs.length))[0];
  return {tier,tags:[...tags],minInteractions:tier<3?3:4,minDecisions:tier<4?1:2};
}

export function puzzleHistoryEntry(proof,brief={},room,startFact) {
  const junction=room?.memoryFacts?.at(-1)?.property;
  const canalJob=proof.journey!=='spatial'?'other':room?.memoryFacts?.at(-1)?.property==='convoy'?'convoy':'device';
  const mirrorLoop=room&&startFact?.definition?.field==='power'&&proof.tags.includes('routing')&&
    !proof.tags.includes('spatial')&&!proof.resetRequired&&copiedMirrorRoute(room,startFact);
  return {v:1,mechanics:proof.mechanics,strategy:proof.strategy,profile:proof.tags.join('+'),...patternEntry(proof.pattern),...chainEntry(proof.productionChain),
    ...(mirrorLoop?{mirrorLoop:true}:{}),
    ...(proof.chargeReplay?{chargeReplay:true}:{}),
    ...(startFact?.definition?.field==='power'&&junction?.startsWith('junction_')?
      liftEvidence(startFact.value+junction.slice(9)):{}),
    ...(room?.timers?.length&&startFact&&proof.tags.includes('spatial')?{gateRun:straightGateRun(room,startFact)}:{}),
    ...(proof.tags.includes('spatial')?{canalJob}:{}),
    ...(proof.sprint?{sprint:true,...(proof.bells?{bells:true}:{})}:{}),
    ...(proof.tradeFinishes?{tradeChoice:true,...(proof.kiln?{kiln:true}:{})}:{}),
    ...(proof.ferry?{ferryChoice:true}:{}),
    ...lighthouseEntry(room,proof),
    ...devicePairEntry(room,proof,startFact),
    ...(proof.cargo?{cargoField:proof.cargo.field}:{}),
    ...bloomEntry(proof.bloomRoute),
    interactions:Math.min(200,proof.interactions),decisions:Math.min(10000,proof.decisions),tier:proof.tier??1,
    title:String(brief.title?.en??brief.title??brief.goal?.en??'Puzzle').slice(0,100),family:proof.family??familyFor(proof.tags)};
}

function graphFor(room,fact,maxStates){return buildPuzzleGraph(room,fact,maxStates,floorAreas);}

// Follow one preparation, a charge reset, then two or three other distinct
// stations. The shared graph includes every reachable operating tile and
// wait, even when the shortest solution avoids resetting entirely.
export function repeatsChargeRoute(room,fact,graph=graphFor(room,fact,16000)){
  const {nodes,distanceWithoutReset}=graph;
  const flags=new Map(room.objects.map(({id},i)=>[id,1<<i]));
  const seen=new Set(),queue=[],forks=new Map();
  function visit(index,mask,count,kept){
    if(kept&&distanceWithoutReset[index]>4-count)return;
    // At most fourteen devices. Count is determined by the mask.
    const key=(index*16384+mask)*2+Number(kept);
    if(seen.has(key))return;
    seen.add(key);
    queue.push({index,mask,count,kept});
  }
  visit(0,0,0,false);
  for(const {index,mask,count,kept} of queue){
    const {state,edges}=nodes[index];
    if(state.won&&kept&&count>=3)return true;
    for(const {to,action} of edges){
      if(action.type==='interact'){
        const bit=flags.get(action.id);
        if((mask&bit)||count===(kept?4:1))continue;
        visit(to,mask|bit,count+1,kept);
      }else if(action.type==='restore'){
        if(kept||count!==1||action.fact.field!=='power'||state.values.power===nodes[0].state.values.power||
          distanceWithoutReset[to]>3)continue;
        // A resource reset drops every other field. The two amounts
        // determine both outcomes, independently of time and position.
        const pair=state.values.water*4+state.values.power;
        if(!forks.has(pair))forks.set(pair,resetOutcomes(room,state));
        if(!forks.get(pair))visit(to,mask,count,true);
      }else visit(to,mask,count,kept);
    }
  }
  return false;
}

// Use actual arrival and first-match effects, never the saved brief or
// solution. Only display a prediction at a fork that commits to one payout.
// A slow or incomplete search should leave the usual immediate preview alone.
const bankCache=new WeakMap();
export function bankForecast(room,fact,arrival,id){
  if(!arrival||arrival.won||!room.water?.length||room.timers.length||
    !fact?.subject||room.objects[2]?.id!==fact.definition.objectId||
    !room.objects[2].actions.length||!testConditions(room.water,arrival.values))return;
  const step=advance(room,arrival,{type:'interact',id});
  if(!step.changed)return;
  let entry=bankCache.get(room);
  if(!entry||entry.fact!==fact){
    const graph=graphFor(room,fact,512);
    entry=graph.exhaustive?{fact,graph,outcomes:bankOutcomes(graph)}:{fact};
    bankCache.set(room,entry);
  }
  const {graph,outcomes}=entry;
  if(!graph||outcomes[graph.indexOf(arrival)]!==-1)return;
  const end=outcomes[graph.indexOf(step.state)];
  if(end>0)return {water:Math.floor((end-1)/4),power:(end-1)%4};
}

// Validate the actual position even when a save has lost its guide. The
// same graph also serves the optional concert display below.
export function checkDeliverySnapshots(room,fact,current,undoHistory,checkedInstrument){
  if(!checkedInstrument&&(fact?.definition?.field!=='power'||!duetField(room)))return {current,undoHistory};
  const graph=graphFor(room,fact,16000);
  if(!graph.exhaustive)throw new Error('Incomplete delivery state graph');
  const reachable=state=>graph.indexOf(state)!==undefined;
  const valid=undoHistory.filter(reachable),recovered=!reachable(current);
  return {current:recovered?(valid.pop()??graph.nodes[0].state):current,undoHistory:valid,recovered,graph};
}

// These optional controls map IDs to actions and make numeric promises.
// Neither a cached label nor a stale timing in a local save is evidence.
export function refreshDeliveryProof(room,fact,quality,snapshots=[],reserve,duetGraph){
  const sprintRole=reserve==='sprint';
  const deviceTrade=quality?.journey==='exchange'&&!sprintRole&&!quality.kiln;
  const ceramic=fact?.definition?.field==='water'&&ceramicField(room);
  if(!quality?.ferry&&!quality?.cargo&&!quality?.pulse&&!quality?.beacon&&!quality?.prism&&
    !quality?.kiln&&!quality?.tradeFinishes&&!deviceTrade&&!ceramic&&!quality?.sprint&&!quality?.bells&&!sprintRole)return quality;
  const {ferry,cargo,pulse,beacon,prism,kiln,tradeFinishes,sprint,bells,...rest}=quality??{};
  if(fact?.definition?.type!==((prism&&!sprintRole)||deviceTrade?'boolean':'resource')||(room.timers.length&&!pulse&&!sprintRole))return rest;
  try{
    const budget=16000,graph=duetGraph??graphFor(room,fact,budget);
    if(!graph.exhaustive)return rest;
    if(sprintRole){
      if(snapshots.some(state=>graph.indexOf(state)===undefined)||!verifySprint(room,graph))return rest;
      if(duetGraph){
        const verified=verifyBells(room,fact,graph);
        if(!verified)return rest;
        rest.bells=verified;
      }
      rest.sprint=true;
    }else if(ceramic||kiln||tradeFinishes||deviceTrade){
      if(snapshots.some(state=>graph.indexOf(state)===undefined))return rest;
      const ends=verifyTrades(room,graph);
      if(!ends||deviceTrade&&!verifiedJourney(room,fact,graph,'exchange'))return rest;
      if(ceramic||kiln){
        const verified=verifyKiln(room,fact,graph,ends);
        if(!verified)return rest;
        rest.kiln=verified;
      }
      rest.tradeFinishes=ends;
    }else if(prism){
      if(snapshots.some(state=>graph.indexOf(state)===undefined))return rest;
      const checked=verifyPrism(room,fact,graph);
      if(checked)rest.prism=checked;
    }else if(pulse&&room.timers.length){
      const checked=verifiedPulse(room,fact,graph);
      if(checked)rest.pulse=checked;
    }else if(beacon&&room.water?.length){
      const checked=verifiedBeacon(room,fact,graph);
      if(checked)rest.beacon=checked;
    }else if(ferry&&room.water?.length){
      const routes=verifyFerry(room,graph);
      if(routes)rest.ferry=routes;
    }else if(cargo){
      const proof=verifyCargo(room,fact,graph,token=>graphFor(room,token,budget),budget);
      if(proof)rest.cargo=proof;
    }
  }catch{/* An unverified guide must never cost the player a valid save. */}
  return rest;
}

function usedRules(room,graph,terrainUsed) {
  const byId=new Map(room.objects.map(object=>[object.id,object]));
  const possible=new Map();
  for(const node of graph.nodes)for(const edge of node.edges){
    if(edge.action.type!=='interact'||!Number.isFinite(graph.distance[edge.from])||!Number.isFinite(graph.distance[edge.to]))continue;
    const object=byId.get(edge.action.id),raw=object.actions[edge.operation],operation={...raw,when:normalConditions(raw.when,room)};
    if(![...Object.keys(operation.set),...Object.keys(operation.add)].some(id=>node.state.values[id]!==graph.nodes[edge.to].state.values[id]))continue;
    possible.set(object.id+'/'+edge.operation,{object,operation,index:edge.operation});
  }
  const relevant=new Set([...normalConditions(room.exit.when,room),...(terrainUsed?normalConditions(room.water??[],room):[])].map(([id])=>id));
  let changed=true;
  while(changed){changed=false;
    for(const {operation} of possible.values())if([...Object.keys(operation.set),...Object.keys(operation.add)].some(id=>relevant.has(id))){
      for(const [id] of operation.when)if(!relevant.has(id)){relevant.add(id);changed=true;}
    }
  }
  const used=new Map([...possible].filter(([,item])=>[...Object.keys(item.operation.set),...Object.keys(item.operation.add)].some(id=>relevant.has(id))));
  return {used,relevant};
}

function intervals(conditions,room){
  const ranges=new Map();
  for(const [id,op,value] of conditions){const range=ranges.get(id)??[0,room.fields[id].max];
    if(op==='='||op==='>=')range[0]=Math.max(range[0],value);
    if(op==='='||op==='<=')range[1]=Math.min(range[1],value);ranges.set(id,range);
  }return ranges;
}
function normalConditions(conditions,room){
  const result=[];for(const [id,[low,high]] of intervals(conditions,room)){
    if(low===high)result.push([id,'=',low]);
    else {if(low>0)result.push([id,'>=',low]);if(high<room.fields[id].max)result.push([id,'<=',high]);}
  }return result;
}
function overlaps(first,second,room){return [...intervals([...first,...second],room).values()].every(([low,high])=>low<=high);}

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
  for(const [key,item] of used){
    const node=addNode({type:'action'});actionNodes.set(key,node);addEdge(node,deviceNodes.get(item.object.id),'device');
    for(const [id,operator,value] of item.operation.when)if(fieldNodes.has(id))addEdge(fieldNodes.get(id),node,'when:'+operator+':'+amount(id,value));
    for(const [id,value] of Object.entries(item.operation.set))if(fieldNodes.has(id))addEdge(node,fieldNodes.get(id),'set:'+amount(id,value));
    for(const [id,value] of Object.entries(item.operation.add))if(value!==0&&fieldNodes.has(id))addEdge(node,fieldNodes.get(id),'add:'+amount(id,value));
  }
  for(const [a,first] of used)for(const [b,second] of used)if(first.object.id===second.object.id&&first.index<second.index&&overlaps(first.operation.when,second.operation.when,room))
    addEdge(actionNodes.get(a),actionNodes.get(b),'priority');
  const goal=addNode({type:'goal'});
  for(const [id,operator,value] of normalConditions(room.exit.when,room))if(fieldNodes.has(id))addEdge(fieldNodes.get(id),goal,'goal:'+operator+':'+amount(id,value));
  for(const [id,operator,value] of terrainUsed?normalConditions(room.water??[],room):[])if(fieldNodes.has(id))addEdge(fieldNodes.get(id),goal,'terrain:'+operator+':'+amount(id,value));
  let colors=base.map(hash);
  for(let step=0;step<Math.min(12,base.length);step++){
    const links=base.map(()=>[]);
    for(const edge of edges){links[edge.from].push('out:'+edge.label+':'+colors[edge.to]);links[edge.to].push('in:'+edge.label+':'+colors[edge.from]);}
    colors=base.map((value,i)=>hash(value+'|'+links[i].sort().join('|')));
  }
  return {signature:hash([...colors].sort().join('|')),actionColors:new Map([...actionNodes].map(([id,node])=>[id,colors[node]]))};
}

// Propagate only actual state changes on remaining winning edges. A timer or
// selector that cannot help any remaining operation is not a useful option.
function futureNeeds(room,graph,used,terrainUsed){
  const pairs=[],bits=new Map(),masks=graph.nodes.map(()=>0n);
  const queue=[],queued=new Set();
  for(const [from,node] of graph.nodes.entries())for(const edge of node.edges){
    if(graph.distance[from]!==graph.distance[edge.to]+edge.cost)continue;
    const rule=used.get(edge.action.id+'/'+edge.operation);
    if(!rule||!Number.isFinite(graph.distance[from])||!Number.isFinite(graph.distance[edge.to]))continue;
    for(const id of Object.keys(room.fields))if(node.state.values[id]!==graph.nodes[edge.to].state.values[id]){
      const key=edge.action.id+'/'+edge.operation+'/'+id;
      if(!bits.has(key)){bits.set(key,1n<<BigInt(pairs.length));pairs.push({id,operation:rule.operation,bit:bits.get(key)});}
      masks[from]|=bits.get(key);
    }
  }
  for(let i=0;i<masks.length;i++)if(masks[i]){queue.push(i);queued.add(i);}
  for(let cursor=0;cursor<queue.length;cursor++){
    const index=queue[cursor];queued.delete(index);
    for(const edge of graph.nodes[index].back){if(!Number.isFinite(graph.distance[edge.from])||graph.distance[edge.from]!==graph.distance[index]+edge.cost)continue;
      const next=masks[edge.from]|masks[index];if(next===masks[edge.from])continue;
      masks[edge.from]=next;if(!queued.has(edge.from)){queue.push(edge.from);queued.add(edge.from);}
    }
  }
  const cache=new Map();return index=>{
    const mask=masks[index];if(cache.has(mask))return cache.get(mask);
    const conditions=[...normalConditions(room.exit.when,room),...(terrainUsed?normalConditions(room.water??[],room):[])];
    const fields=new Set(conditions.map(([id])=>id));let changed=true;
    while(changed){changed=false;for(const pair of pairs)if((pair.bit&mask)&&fields.has(pair.id))for(const condition of pair.operation.when){
      conditions.push(condition);if(!fields.has(condition[0])){fields.add(condition[0]);changed=true;}
    }}
    const value={fields,conditions};cache.set(mask,value);return value;
  };
}

function floorAreas(room,values) {
  const blocked=new Set(room.objects.map(object=>object.at.join(','))),areas=new Map();
  // Stepping onto an unlocked exit ends play. Its two approaches may
  // offer different remaining operations, even with identical values.
  if(testConditions(room.exit.when,values))blocked.add(room.exit.at.join(','));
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

// Follow paid and unpaid paths separately. A trade on a detour cannot
// excuse a direct win. Only consider what the player can carry out on
// foot at first unlock, before any reset or post-unlock manipulation.
function verifyTrades(room,graph){
  if(room.timers.length||room.grid.some(row=>row.includes('~')))return null;
  // Every win, including a detour through a reset, must actually trade.
  // A reset that restores one reserve and drains another is not a trade.
  if(!needsEdge(graph,edge=>{
    if(edge.action.type!=='interact')return false;
    const before=graph.nodes[edge.from].state.values,after=graph.nodes[edge.to].state.values;
    return (after.water-before.water)*(after.power-before.power)<0;
  }))return null;
  // Both promised outcomes must also be attainable without a reset.
  const seen=new Set([0]),ends={};
  for(const index of seen){
    const {state,edges}=graph.nodes[index],{water,power}=state.values;
    if(testConditions(room.exit.when,state.values)){
      if(edges.some(e=>e.action.type==='interact'))return null;
      if(!state.won&&!edges.some(e=>e.action.type==='move'&&graph.nodes[e.to].state.won))continue;
      if(water>=2&&power<=1)ends.water??={water,power};
      if(power>=2&&water<=1)ends.power??={water,power};
      continue;
    }
    for(const edge of edges)if(edge.action.type!=='restore')seen.add(edge.to);
  }
  return ends.water&&ends.power?ends:null;
}

function requiresFreshDelivery(room,graph,flower,timer){
  // Only the flower can replenish this batch. An operation at another
  // station must depend on it on every win, even after taking a detour.
  if(room.fields[timer].start!==0||room.objects.some(o=>o!==flower&&o.actions.some(a=>
    a.set[timer]>0||a.add[timer]>0)))return false;
  return needsEdge(graph,e=>{
    if(e.action.type!=='interact'||e.action.id===flower.id)return false;
    const state=graph.nodes[e.from].state;
    if(!state.values[timer])return false;
    const expired=advance(room,{...state,values:{...state.values,[timer]:0}},e.action);
    const after=graph.nodes[e.to].state.values;
    return Object.keys(after).some(id=>!room.timers.includes(id)&&expired.state.values[id]!==after[id]);
  });
}

function verifiedBloom(room,fact,graph,route,windows){
  const flower=room.objects.find(o=>o.id===fact.definition.objectId);
  if(!flower?.actions.length||!needsEdge(graph,e=>{
    if(e.action.type!=='interact'||e.action.id!==flower.id)return false;
    const from=graph.nodes[e.from].state.values,to=graph.nodes[e.to].state.values;
    if(from[fact.definition.field]!==1)return false;
    return route==='timed'?windows.some(id=>from[id]===0&&to[id]>0):
      Object.keys(room.fields).some(id=>from[id]!==to[id]&&!room.timers.includes(id));
  }))return false;
  if(route==='timed'){
    if(!windows.some(id=>requiresFreshDelivery(room,graph,flower,id)))return false;
    // A missed deadline must allow another try without a memory reset.
    if(!Number.isFinite(graph.distanceWithoutReset[0]))return false;
    for(const [index,node] of graph.nodes.entries()){
      if(!Number.isFinite(graph.distanceWithoutReset[index]))continue;
      if(node.edges.some(e=>['wait','move'].includes(e.action.type)&&
        !Number.isFinite(graph.distanceWithoutReset[e.to])))return false;
    }
    return true;
  }
  const seed=room.memoryFacts.find(f=>f.type==='boolean'&&f.id!==fact.definition.id);
  return seed&&needsEdge(graph,e=>e.action.type==='restore'&&e.action.fact.definition?.id===seed.id&&
    e.action.fact.value!==room.fields[seed.field].start);
}

function verifiedPulse(room,fact,graph){
  const proof=verifyPulse(room,fact,graph);
  if(proof&&requiresFreshDelivery(room,graph,room.objects[2],room.timers[0]))return proof;
}

function verifiedBeacon(room,fact,graph){
  if(Number.isFinite(graph.distanceWithoutReset[0]))return;
  const proof=verifyBeacon(room,fact,graph);
  if(proof&&needsEdge(graph,e=>e.action.type==='interact'&&e.action.id===room.objects[3].id&&
    graph.nodes[e.to].state.values.water===proof.water))return proof;
}

// A different sprite does not change the collection job. Both stations
// spend reserves and mark separate bits, then a third requires both.
// A return mirror gives a resource back, unlike the processing bench.
function collectionJob(room,fact,steps){
  const memory=fact.definition.field;
  const spends=({delta})=>delta.water<0||delta.power<0;
  const source=step=>step.ranges.has(memory);
  if(steps.some(s=>s.object.kind==='pump'&&source(s))&&
     steps.some(s=>s.object.kind==='console'&&spends(s)))return true;
  const jobs=[];
  for(const step of steps){
    if(!spends(step))continue;
    for(const [id,value] of Object.entries(step.operation.set)){
      if(value===1&&room.fields[id].max===1&&step.ranges.get(id)?.[1]===0&&
        id!==memory&&!room.timers.includes(id))jobs.push({step,id});
    }
  }
  for(const {step:collector,id:x} of jobs){
    const range=collector.ranges.get(memory);
    if(!range||range[0]!==fact.value||range[1]!==fact.value)continue;
    for(const {step:bench,id:y} of jobs){
      if(x===y||collector.object===bench.object)continue;
      if(['water','power'].some(k=>bench.delta[k]>0||bench.operation.add[k]>0))continue;
      if(steps.some(s=>s.object!==collector.object&&s.object!==bench.object&&
        s.ranges.get(x)?.[0]===1&&s.ranges.get(y)?.[0]===1))return true;
    }
  }
  return false;
}

export function analyzePuzzle(room,fact,solution,{maxStates=16000,checkTrades=false,checkKiln=false,checkSprint=false,checkBells=false,checkCargo=false,bloomRoute,deviceRoute,journey,checkPulse=false,checkBeacon=false,checkPayment=false,checkPrism=false}={}) {
  if(!Number.isInteger(maxStates)||maxStates<1||maxStates>16000)fail('玩法分析预算无效');
  let terrainUsed=false;
  const witness=replay(room,solution,fact,result=>{if(room.grid[result.state.y][result.state.x]==='~')terrainUsed=true;});
  if(!witness.valid||!witness.state.won)fail('玩法分析需要真实通关解法');
  const graph=graphFor(room,fact,maxStates);
  if(!graph.exhaustive)return {exhaustive:false,states:graph.nodes.length,interactions:solution.filter(a=>a.type==='interact').length};
  const {used,relevant}=usedRules(room,graph,terrainUsed);
  const exact=canonical(room,fact,used,relevant,false,terrainUsed);
  const needed=futureNeeds(room,graph,used,terrainUsed);
  const balances=journey==='spatial'?bankOutcomes(graph):null;
  const payouts=new WeakMap();
  const groups=new Map(),areaCache=new Map();
  function offer(group,index,edge,travel=[]){
    const node=graph.nodes[index],after=graph.nodes[edge.to].state;
    if(edge.action.type==='restore'){
      if(graph.distance[index]>=graph.distanceWithoutReset[index])return;
      const field=edge.action.fact.field??edge.action.fact.definition.field;
      if(![...relevant].some(id=>node.state.values[id]!==after.values[id]))return;
      const id='restore/'+field+'/'+after.values[field],canWin=Number.isFinite(graph.distance[edge.to]),prior=group.options.get(id);
      if(!prior||(!prior.canWin&&canWin))group.options.set(id,{objectId:':restore',resetField:field,from:[node.state.x,node.state.y],before:node.state.values,
        travel,canWin,remainingInteractions:canWin?graph.distance[edge.to]:null,after:after.values});
      return;
    }
    const id=edge.action.id+'/'+edge.operation;
    if(edge.action.type!=='interact'||!used.has(id))return;
    const operation=used.get(id).operation;
    if(![...Object.keys(operation.set),...Object.keys(operation.add)].some(field=>relevant.has(field)&&after.values[field]!==node.state.values[field]))return;
    const canWin=Number.isFinite(graph.distance[edge.to]);
    const future=needed(canWin?edge.to:index),changedFields=[...future.fields].filter(field=>after.values[field]!==node.state.values[field]);
    if(!changedFields.length)return;
    const deficit=(condition,values)=>{const [id,op,value]=condition,current=values[id];return op==='='?Math.abs(current-value):op==='>='?Math.max(0,value-current):Math.max(0,current-value);};
    const beneficial=changedFields.some(field=>future.conditions.some(condition=>condition[0]===field&&
      (deficit(condition,after.values)<deficit(condition,node.state.values)||
        (['water','power'].includes(field)&&after.values[field]>node.state.values[field]&&condition[1]!== '<='))));
    if(!beneficial)return;
    const prior=group.options.get(id),remaining=canWin?graph.distance[edge.to]:null;
    if(!prior||(!prior.canWin&&canWin)||(canWin&&prior.canWin&&remaining<prior.remainingInteractions)){
      const option={objectId:edge.action.id,operation:edge.operation,from:[node.state.x,node.state.y],before:node.state.values,
        travel,canWin,remainingInteractions:remaining,after:after.values};
      group.options.set(id,option);
      if(balances?.[edge.to]>0)payouts.set(option,balances[edge.to]);
    }
  }
  for(const [index,node] of graph.nodes.entries()){
    if(!Number.isFinite(graph.distance[index])||node.state.won||room.timers.some(id=>node.state.values[id]>0))continue;
    const valueKey=graph.valuesKey(node.state);
    if(!areaCache.has(valueKey))areaCache.set(valueKey,floorAreas(room,node.state.values));
    const area=areaCache.get(valueKey).get(node.state.x+','+node.state.y),key=valueKey+'|'+area;
    if(!groups.has(key))groups.set(key,{values:node.state.values,area,options:new Map()});
    const group=groups.get(key);
    for(const edge of node.edges)offer(group,index,edge,edge.travel??[]);
  }
  // Active clocks make positions consequential. At witnessed decision points,
  // explore real earliest walking arrivals to the next operation, preserving
  // timer ticks. Deliberately waiting for a reset is not an additional option.
  const anchors=new Set();
  replay(room,solution,fact,(result,action)=>{if(action.type==='interact')anchors.add(graph.indexOf(result.state));});
  for(const anchor of anchors){const state=graph.nodes[anchor]?.state;
    if(!state||state.won||!room.timers.some(id=>state.values[id]>0))continue;
    const group={values:state.values,area:state.x+','+state.y,options:new Map()},walk=[{index:anchor,travel:[]}],seen=new Set([anchor]),arrival=new Map();
    for(let cursor=0;cursor<walk.length;cursor++){const item=walk[cursor];
      for(const object of room.objects)if(object.actions.length&&isBeside(graph.nodes[item.index].state,object.at)&&!arrival.has(object.id))arrival.set(object.id,item.travel.length);
      for(const edge of graph.nodes[item.index].edges){
        if(edge.action.type==='interact'&&item.travel.length===arrival.get(edge.action.id))offer(group,item.index,edge,item.travel);
        else if(edge.action.type==='move'&&!seen.has(edge.to)){seen.add(edge.to);walk.push({index:edge.to,travel:[...item.travel,edge.action]});}
      }
    }groups.set('clock:'+anchor,group);
  }
  const decisions=[];
  for(const group of groups.values()){
    const options=[...group.options.values()],winning=options.filter(option=>option.canWin);
    const differentPayouts=balances&&new Set(winning.map(o=>payouts.get(o)).filter(Boolean)).size>1;
    if(options.length>=2&&winning.length&&(differentPayouts||winning.length<options.length||new Set(winning.map(option=>option.remainingInteractions)).size>1)){
      decisions.push({values:group.values,area:group.area,options:options.slice(0,6)});
    }
  }
  const selected=[],selectedOperations=[],witnessChanged=new Set();let prior=makeState(room,fact);
  const everPositive=new Set(room.timers.filter(id=>prior.values[id]>0));
  let resets=0;
  replay(room,solution,fact,(result,action)=>{
    const before=prior.values;
    if(action.type==='restore'){
    resets++;const field=action.fact.field??action.fact.definition.field;
    selected.push(JSON.stringify({device:'reset',preserve:['water','power'].includes(field)?field:field===fact.definition.field?'memory':'progress',value:result.state.values[field]}));
  }else if(action.type==='interact'){
    const object=room.objects.find(o=>o.id===action.id),operation=object.actions[result.interactionIndex];
    const role=id=>['water','power'].includes(id)?id:id===fact.definition.field?'memory':room.timers.includes(id)?'timer':room.fields[id].max===1?'progress':'counter';
    selected.push(JSON.stringify({device:room.assets?.[object.kind]?.role??object.kind,
      readsMemory:normalConditions(operation.when,room).some(([id])=>id===fact.definition.field),
      effects:Object.keys(room.fields).filter(id=>before[id]!==result.state.values[id]).map(id=>[role(id),Math.sign(result.state.values[id]-before[id])]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))}));
    // Re-evaluate first-match dispatch after this clock expires. A later
    // unguarded action may still produce the same progress at zero.
    const ranges=intervals(operation.when,room);
    for(const id of room.timers){
      if(!(ranges.get(id)?.[0]>0))continue;
      const late=advance(room,{...prior,values:{...before,[id]:0}},action);
      if(late.changed&&[...relevant].every(field=>room.timers.includes(field)||
        late.state.values[field]===result.state.values[field]))ranges.delete(id);
    }
    selectedOperations.push({object,operation,ranges,
      delta:Object.fromEntries(['water','power'].map(id=>[id,result.state.values[id]-before[id]]))});
    for(const id of relevant)if(before[id]!==result.state.values[id])witnessChanged.add(id);
  }for(const id of room.timers)if(result.state.values[id]>0)everPositive.add(id);prior=result.state;});
  const tags=[];
  if(resets)tags.push('reset');
  if(terrainUsed)tags.push('spatial');
  if(selectedOperations.some(({delta})=>Object.values(delta).some(value=>value<0)))tags.push('resource');
  if(selectedOperations.some(({delta})=>Object.values(delta).some(value=>value>0)&&Object.values(delta).some(value=>value<0)))tags.push('exchange');
  if(selectedOperations.some(({object})=>[...used.values()].filter(item=>item.object.id===object.id).length>1))tags.push('routing');
  const changedByRule=new Map();
  const modeChanges=new Map();
  for(const node of graph.nodes)for(const edge of node.edges){
    const key=edge.action.id+'/'+edge.operation;if(edge.action.type!=='interact'||!used.has(key)||
      !Number.isFinite(graph.distance[edge.from])||!Number.isFinite(graph.distance[edge.to]))continue;
    if(!changedByRule.has(key))changedByRule.set(key,new Set());
    for(const id of relevant)if(node.state.values[id]!==graph.nodes[edge.to].state.values[id]){
      changedByRule.get(key).add(id);
      if(!['water','power',fact.definition.field].includes(id)&&!room.timers.includes(id)){
        const progress=[...relevant].filter(other=>other!==id&&!['water','power'].includes(other)&&!room.timers.includes(other));
        if(progress.some(other=>node.state.values[other]!==graph.nodes[edge.to].state.values[other]))continue;
        if(!modeChanges.has(id))modeChanges.set(id,new Map());
        const group=progress.map(other=>node.state.values[other]).join(','),groups=modeChanges.get(id);
        if(!groups.has(group))groups.set(group,new Set());
        groups.get(group).add(node.state.values[id]+':'+graph.nodes[edge.to].state.values[id]);
      }
    }
  }
  const reversibleRoutes=[...modeChanges].filter(([id,groups])=>witnessChanged.has(id)&&[...groups.values()].some(changes=>
    [...changes].some(pair=>{const [a,b]=pair.split(':');return changes.has(b+':'+a)}))).length;
  const dependencyDepth=analyzeOrdering(room,graph,used,relevant,new Set(['water','power',fact.definition.field]));
  if(dependencyDepth>=3)tags.push('ordering');
  // Inspect each full guard as an interval. A catch at exactly 1 can fail
  // at both 0 and max, while a guard spanning the whole range is irrelevant.
  const ranges=[intervals(room.exit.when,room),...selectedOperations.map(op=>op.ranges)];
  if(terrainUsed)ranges.push(intervals(room.water??[],room));
  const windows=id=>ranges.map(range=>range.get(id)).filter(span=>span&&span[0]<=span[1]);
  const usedTimers=room.timers.filter(id=>everPositive.has(id)&&
    windows(id).some(([low,high])=>low>0||high<room.fields[id].max));
  if(usedTimers.length)tags.push('timed');
  const positiveTimers=usedTimers.filter(id=>windows(id).some(([low])=>low>0));
  const raceWindows=positiveTimers.length;
  tags.sort();
  const interactions=selectedOperations.length,tier=Math.min(4,1+Number(interactions>=4)+Number(decisions.length>=2)+Number(usedTimers.length>0));
  // The exhaustive graph already proves reachability with reset edges removed.
  // A second tile BFS has a different budget and can lose this exact proof.
  const resetRequired=!Number.isFinite(graph.distanceWithoutReset[0]);
  const modeUses=selectedOperations.filter(({object})=>Object.keys(room.fields).some(id=>
    !['water','power',fact.definition.field].includes(id)&&!room.timers.includes(id)&&
    new Set(object.actions.filter(action=>Object.hasOwn(action.set,id)).map(action=>action.set[id])).size>1)).length;
  // Read the actual winning operations. Extra converter visits, cosmetic names,
  // or a different order do not hide the same pair of mandatory jobs.
  const productionChain=!resets&&!terrainUsed&&collectionJob(room,fact,selectedOperations);
  const ferry=terrainUsed&&!resets&&verifyFerry(room,graph,{checkPayment});
  const cargo=checkCargo&&!resets&&verifyCargo(room,fact,graph,token=>graphFor(room,token,maxStates),maxStates);
  const pulse=checkPulse&&!resets&&verifiedPulse(room,fact,graph);
  const beacon=checkBeacon&&verifiedBeacon(room,fact,graph);
  const prism=checkPrism&&!resets&&verifyPrism(room,fact,graph);
  const sprint=checkSprint&&verifySprint(room,graph);
  const tradeFinishes=checkTrades?verifyTrades(room,graph):undefined;
  const repeated=balances&&forcedTradeStation(room,graph,selectedOperations);
  return {version:1,exhaustive:true,states:graph.nodes.length,interactions,decisions:decisions.length,productionChain,
    ...(repeated?{repeatedTrade:repeated}:{}),
    ...(fact?.definition?.field==='power'&&tags.includes('timed')&&repeatsChargeRoute(room,fact,graph)?{chargeReplay:true}:{}),
    ...(cargo?{cargo}:{}),
    ...(pulse?{pulse}:{}),
    ...(beacon?{beacon}:{}),
    ...(prism?{prism}:{}),
    ...(deviceRoute&&verifiesReturn(room,fact,graph,deviceRoute,relevant,positiveTimers)?{deviceRoute}:{}),
    ...(journey&&verifiedJourney(room,fact,graph,journey,relevant,terrainUsed,resets,reversibleRoutes)?{journey}:{}),
    ...(ferry?{ferry}:{}),
    ...(checkTrades?{tradeFinishes}:{}),
    ...(checkKiln?{kiln:verifyKiln(room,fact,graph,tradeFinishes)}:{}),
    ...(checkSprint?{sprint}:{}),
    ...(checkBells&&sprint?{bells:verifyBells(room,fact,graph)}:{}),
    ...(bloomRoute&&verifiedBloom(room,fact,graph,bloomRoute,positiveTimers)?{bloomRoute}:{}),
    choiceWitness:decisions[0]??null,choiceSamples:decisions.slice(0,8),tags,mechanics:exact.signature,strategy:hash(selected.join('|')),tier,
    ...patternEntry(interactionPattern(solution)),
    minInteractions:graph.distance[0],timers:usedTimers.length,reversibleRoutes,raceWindows,dependencyDepth,
    resets,resetRequired,resetAnalysis:resetRequired?'unsolved':'solved',
    family:resetRequired?'reset':terrainUsed?'crossing':
      modeUses>=2?'routing':'sequence'};
}

export function reviewPuzzle(room,fact,solution,{history=[],target,maxStates}={}) {
  const checkTrades=target?.factRoute==='exchange';
  const checkCargo=target?.factRoute==='cargo';
  const proof=analyzePuzzle(room,fact,solution,{maxStates,checkTrades,checkKiln:target?.useKiln,checkSprint:target?.reserve==='sprint',checkBells:target?.useBells,checkCargo,checkPulse:target?.usesPulse,
    checkBeacon:target?.crossing==='beacon',checkPayment:target?.crossing==='ferry',checkPrism:target?.usesPrism,
    deviceRoute:target?.deviceRoute,journey:target?.journey,bloomRoute:target?.usesBloom?target.factRoute:undefined});
  const fail=message=>{throw Object.assign(new Error(message),{quality:proof});};
  if(target?.noTimers&&room.timers.length)
    fail('连续计时后应提供不限时换向。Remove all timers, including optional clocks. Keep both directions useful without deadlines.');
  if(!proof.exhaustive)fail('玩法状态搜索超出预算，尚不能证明选择与难度');
  if(!target?.useBells&&fact?.definition?.field==='power'&&duetField(room))
    fail('本次任务没有安排双钟合奏。The duet recording is reserved for Twin bells. Design the requested challenge instead.');
  if(target?.reserve==='sprint'&&(!proof.sprint||proof.resets))
    fail('计时送达需要真正的行程和免费重发。Require one remote live delivery on every win. After expiry allow the same sender to restart without changing reserves or progress.');
  if(target?.useBells&&!proof.bells)
    fail('双钟合奏必须能先敲任意一口钟。Use two exact complementary beats. Check both orders and rewards, erasure, free retries, every launch tile and a live duet to unlock.');
  if(target?.useKiln&&!proof.kiln)
    fail('双釉窑需要可循环的刻度和两种可达配方。Require both colors on every win. Both recipes must stay reachable after any number of coats. Fire only at the two exact reserve and wheel combinations. Exit needs lit=1 and fired=1. No operations after firing, even after keeping the ceramic.');
  if(target?.reserve==='mix'&&proof.reversibleRoutes)
    fail('配比挑战不应重复换向任务。Use resource transfers instead of a reversible switch.');
  if(target?.journey&&!proof.journey)fail('必须操作继承装置。Require #3 kind memory on every win. Keep memory read-only. '+
    (target.journey==='reset'?'At #3 raise a reserve and drain the other. Require a reset keeping that amount and restoring the other resource. No canal.':
      target.journey==='exchange'?'Trade water for charge or vice versa at #3 on every win. Let each reserve dominate in a different finish.':
      target.journey==='spatial'?'Keep the canal open from #3 until crossing. Require far-bank work without a reset.':'Require a reversible change on every win. Dry land, no reset needed.'));
  if(proof.repeatedTrade)fail('同一装置必须反复兑换。Station #'+proof.repeatedTrade+
    ' requires at least three water/charge exchanges on every win. Change its rates or let the other bank return resources.');
  if(target?.deviceRoute&&!proof.deviceRoute)fail('必须回访继承装置。Keep memory read-only. Use #3 kind memory, operate a separate station without a shared tile and return to #3 on every win. '+
    (target.deviceRoute==='echo'?'Allow free retries after expiry, including at a switch. Start the only timer at #3 and require it live on return.':'Use a reversible setting without timers.'));
  if(target?.usesPrism&&!proof.prism)fail('双面棱镜未通过。Check the rectangle, shared mirror field and both real orders. Require #3, charge top first for 1/3 or left first for 3/1. The second face is free. Bind outgoing.property prism to #7.');
  if(target?.crossing==='beacon'&&!proof.beacon)fail('灯塔两条记忆未通过。At #4 close the ford with 1–2 water, no charge and light on. Require a real reset. Keep water for #5 → #4 → #7 ending at 0/3, or keep light for #6 → #7 ending at 3/0.');
  if(target?.crossing==='ferry'&&!proof.ferry)fail('双线渡运未通过。Both ferries must keep 3 cargo until the same far job offers a local payment (3 to 2) or a return to shore keeping all 3 through delivery.');
  if(target?.usesPulse&&!proof.pulse)fail('双线送达未通过。Start only at full charge, even after resets. Check #3 to #4 (2 spare turns) and #3 via #5 to #6 (1 spare). Keep both resources unchanged at #5 and on every retry. Sign at #7 with opposite 3/1 and 1/3 reserves.');
  if(checkCargo&&!proof.cargo)fail('捷径未通过验证。2 格只能手动启动，3 格可另花 1 格直启。手动路线需在两种起点都能走通并多保留 1 格，直启至少省 8 回合和 2 次操作。');
  if(checkCargo&&target.harbor){
    const {min,max}=target.harbor;
    const {savings}=proof.cargo;
    if(savings.some(turns=>turns<min||turns>max)){
      fail('两种手动起点与直启相比应多用 '+min+'–'+max+' 回合，实测分别为 '+savings.join('、')+
        ' 回合。Move the manual stations or change their work. Both manual delays must be in range.');
    }
  }
  if(target?.usesBloom&&!proof.bloomRoute)fail(target.factRoute==='timed'?
    '必须从继承的花启动授粉倒计时，所有通关路线都要在过期前给其他花授粉，过期能重采。':
    '必须操作继承的花，并保留新装置的变化过冬，不能用资源重置绕过留种。');
  if(checkTrades&&(!proof.tradeFinishes||proof.resets))
    fail('资源博弈需要两种余量。无需重置，在无水道、无计时的房间完成真实兑换，开门时能留高水低电或低水高电，之后停止操作。');
  const minimum=target?.minInteractions??3;
  if(proof.minInteractions<minimum)fail('需要至少 '+minimum+' 次必要交互，检测器接门闩不能算新挑战');
  if(proof.decisions<(target?.minDecisions??1))fail('没有找到足够的真实资源、顺序或状态选择及其后果');
  if(!proof.tags.some(tag=>['resource','exchange','routing','timed'].includes(tag)))fail('缺少实际资源、换向或计时挑战');
  if(target?.requiresTimeWindow&&proof.raceWindows<1)fail('所选回合竞速需要可以错过的正数倒计时窗口，仅等待归零不能替代竞速');
  if(target?.tags?.some(tag=>!proof.tags.includes(tag)))fail('实际玩法未体现目标机制：'+target.tags.filter(tag=>!proof.tags.includes(tag)).join(', '));
  if(target?.tags?.includes('reset')&&!proof.resetRequired)fail('保留与重启挑战必须证明关内重置不可省略');
  if(target?.tags?.includes('spatial')&&testConditions(room.water??[],makeState(room,fact).values))
    fail('地形通路挑战必须先打通水道，不能在开局时就允许通行');
  if(target?.requiresReversibleRouting&&proof.reversibleRoutes<1)fail('所选双路换向需要实际使用可逆档位，分阶段的单向操作不能替代可逆换向');
  if(target?.avoidProduction&&proof.productionChain)
    fail('最近十关已经做过采集加工。Replace the memory-gated collector and consuming console with a different job. Keep the requested timing or routing.');
  if(target?.limitShoreTrades&&room.water?.length&&repeatedShoreTrade(room,fact,solution))
    fail('岸边连续兑换过多。Replace three repeated shore exchanges with a meaningful choice.');
  if(target?.avoidGateRun&&straightGateRun(room,fact))
    fail('旧渡口路线依然能通关。Redesign the timed crossing. Start the clock before crossing or change the task itself.');
  if(target?.avoidMirrorLoop&&!proof.resetRequired&&copiedMirrorRoute(room,fact))
    fail('镜室旧解仍可通关。Replace the mirror → switch → return mirror → switch route. Moving exchanges around is insufficient.');
  if(target?.avoidSwitchLoop&&proof.resetRequired&&copiedSwitchRoute(room,fact))
    fail('旧解法仍能通关。Replace the selector → tuner → selector loop with a different route or two distinct winning reset choices.');
  if(target?.avoidLinearReset&&proof.resetRequired&&/^aRbcd?$/.test(proof.pattern)){
    const cut=solution.findIndex(a=>a.type==='restore');
    const split=replay(room,solution.slice(0,cut),fact).state;
    if(!resetOutcomes(room,split))
      fail('最近已做过单线计时重置。Replace the one-way reset. Give water and charge distinct winning paths and rewards or design a different timed job.');
  }
  if(target?.avoidChargeReplay&&proof.chargeReplay)
    fail('旧的蓄能路线仍然可用。The player can still prepare, keep charge and visit two or three new stations to win. Change the job or offer two winning memories with different routes and rewards.');
  const previous=readPuzzleHistory(history);
  if(previous.some(item=>item.mechanics===proof.mechanics))fail('交互机制重复：最近二十关已经出现相同机制，请重新设计');
  if(previous.slice(-2).some(item=>item.strategy===proof.strategy))fail('近期解题策略重复，调整数值或位置不足以成为新关');
  if(crowdedProfile(previous,proof.tags.join('+')))fail('近期同类机制过于集中，请换一种挑战组合');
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
