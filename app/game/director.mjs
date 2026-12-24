// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {crowdedProfile,deviceKey,reserveKey,historyFamily,puzzleTarget,readPuzzleHistory,wasProduction} from './puzzle-quality.mjs';
import {recentLinearReset,playedLinearReset} from './puzzle-comet.mjs';
import {recentSwitchLoop} from './puzzle-yard.mjs';
import {recentMirrorLoop} from './puzzle-skyline.mjs';
import {recentGateRun} from './puzzle-freight.mjs';
import {tideLockTitle} from './puzzle-tide.mjs';
import {harborTarget} from './harbors.mjs';
export const DIRECTOR_MODES=['auto','exchange','routing','timed','reset','spatial'];
export function normalizeDirector(input){
  if(input==null)return {version:1,mode:'auto'};
  if(typeof input!=='object'||Array.isArray(input)||input.version!==1||!DIRECTOR_MODES.includes(input.mode)||
    Object.keys(input).some(k=>!['version','mode','inspiration'].includes(k))||
    (input.inspiration!=null&&(typeof input.inspiration!=='string'||input.inspiration.length>160)))throw new Error('挑战要求格式无效');
  const inspiration=input.inspiration?.trim();
  return {version:1,mode:input.mode,...(inspiration?{inspiration}:{})};
}
export function readDirectorContract(input){
  if(input==null)return null;
  try{const {version,mode}=normalizeDirector({version:input.version,mode:input.mode});return {version,mode}}catch{return null}
}
const routes={water:['reset','spatial'],power:['routing','timed']};
export function readFactRoute(value){
  return value==='cargo'||value==='exchange'||routes.water.includes(value)||routes.power.includes(value)?value:undefined;
}
export function cargoOffer(field,history){
  const rows=readPuzzleHistory(history);
  return ['water','power'].includes(field)&&rows.at(-1)?.ferryChoice===true&&
    !rows.some(row=>row.cargoField===field)&&
    !['ordering+resource+routing','ordering+resource'].some(p=>crowdedProfile(rows,p));
}
// The same automatic choice drives both the exit preview and generation.
// Two rooms can each have BOTH tags. Alternating away from routing in
// that case used to promise a third clock to players with low charge.
export function resourcePlan(remembered,history){
  const rows=readPuzzleHistory(history),factRoute=preferredRoute(remembered,rows);
  if(remembered?.definition?.field==='power'&&['timed','routing'].includes(factRoute)&&
      rows.length>=2&&rows.slice(-2).every(h=>h.profile.split('+').includes('timed')))
    return {factRoute:'routing',noTimers:true};
  return {factRoute};
}
export function resourceRoute(remembered,history){
  return resourcePlan(remembered,history).factRoute;
}
function preferredRoute(remembered,rows){
  const {definition,value}=remembered??{};
  if(definition?.type!=='resource'||!Object.hasOwn(routes,definition.field)||
    !Number.isInteger(value)||value<0||value>3)return;
  const pair=routes[definition.field],index=value<2?0:1;
  if(value>=2&&cargoOffer(definition.field,rows))return 'cargo';
  const recent=rows.slice(-2);
  if(recent.length===2&&recent.every(item=>item.profile.split('+').includes(pair[index])))return pair[1-index];
  // A reset between crossings used to defeat the two-room repeat guard.
  // Look at actual families, including older histories that only have tags.
  if(pair[index]==='spatial'){
    const last=historyFamily(rows.at(-1)),prior=rows.slice(-3,-1);
    // All garden variants have this profile. Avoid promising a challenge
    // whose entire offline pool would be rejected by the density check.
    if(last==='reset'&&prior.some(row=>historyFamily(row)==='crossing')&&
        !crowdedProfile(rows,'exchange+resource+routing')&&
        !rows.slice(-5).some(row=>row.tradeChoice))return 'exchange';
    if(last==='crossing'&&prior.some(row=>row.tradeChoice))return 'reset';
  }
  return pair[index];
}
// The tutorial predates generated gardens. Its fixed identity uses
// "blooming", never infer a plant just from a field, label or truth value.
function greenhouseFlower(fact){
  const d=fact.definition;
  return fact.sourceRoomId==='greenhouse'&&d.id==='greenhouse_bloom'&&d.subjectId==='last_seedling'&&
    d.objectId==='flower'&&d.property==='blooming'&&d.field==='bloom'&&fact.subject.kind==='plant';
}

// A seed chooses the first use of a flower. Only a verified use consumes
// that choice. Neither last round's reserves nor free text enter the draw.
export function bloomRoute(remembered,history,seed,nextIndex){
  const {definition,value,subject}=remembered??{};
  if(definition?.type!=='boolean'||value!==1||!subject)return;
  const rows=readPuzzleHistory(history);
  const opening=nextIndex===1&&!rows.length&&greenhouseFlower(remembered);
  if(!opening&&!(definition.property==='bloom'&&rows.at(-1)?.tradeChoice))return;
  const order=seed%2?['reset','timed']:['timed','reset'];
  const profiles={timed:'resource+routing+timed',reset:'ordering+reset+resource+routing'};
  return order.find(route=>!rows.some(h=>h.bloomRoute===route)&&!crowdedProfile(rows,profiles[route]));
}
export function crossingOpening(fact,history,seed,nextIndex){
  const d=fact?.definition;
  if(nextIndex!==1||fact?.sourceRoomId!=='greenhouse'||fact.value!==3||d?.type!=='resource'||
    d.id!=='resource_water'||d.field!=='water'||d.subjectId!=='world_tank'||d.property!=='amount'||
    readPuzzleHistory(history).length)return;
  return seed%2?'beacon':'ferry';
}
export function pulseOpening(fact,history,nextIndex){
  const d=fact?.definition;
  return nextIndex===1&&fact?.sourceRoomId==='greenhouse'&&fact.value===3&&
    d?.type==='resource'&&d.id==='resource_power'&&d.field==='power'&&d.subjectId==='world_battery'&&
    d.property==='charge'&&!readPuzzleHistory(history).length;
}
export function prismOpening(fact,history,nextIndex){
  if(nextIndex!==2||fact?.definition?.type!=='boolean'||fact.value!==1)return false;
  const rows=readPuzzleHistory(history),marker=rows[0]?.beaconLight;
  return Boolean(rows.length===1&&marker&&marker.sourceRoomId===fact.sourceRoomId&&
    marker.kind===fact.subject?.kind&&['id','objectId','subjectId','field','property'].every(key=>marker[key]===fact.definition[key]));
}
export function deviceRoute(fact,history,nextIndex){
  if(![2,3].includes(nextIndex)||fact?.definition?.type!=='boolean'||!fact.subject)return;
  const rows=readPuzzleHistory(history),pair=rows.at(-1)?.devicePair;
  if(rows.length!==nextIndex-1||!pair)return;
  const key=deviceKey(fact);
  if(key===pair.older)return 'tune';
  if(key===pair.earned)return 'echo';
}
// Offer the two jobs outside the previous room's family. Alternate who
// gets the least recently used job, so a favorite object sees all three.
function journeyJobs(rows){
  const visits=rows.map(row=>{
    const tags=row.profile.split('+');
    return tags.includes('reset')?'reset':tags.includes('spatial')?'spatial':'routing';
  });
  return ['reset','spatial','routing'].filter(job=>job!==visits.at(-1))
    .sort((a,b)=>visits.lastIndexOf(a)-visits.lastIndexOf(b));
}
export function journeyRoute(fact,history,seed,index){
  if(fact?.definition?.type!=='boolean'||!fact.subject)return;
  const rows=readPuzzleHistory(history),choice=rows.at(-1)?.deviceChoice;
  if(!choice||choice.role==='reserve'||choice.index!==index||choice.key!==deviceKey(fact))return;
  if(choice.role==='alternate'){
    const {tags}=puzzleTarget({seed,index,history:rows});
    const job=tags.includes('reset')?'spatial':tags.includes('spatial')?'reset':undefined;
    if(!job)return;
    // Swapping a water reset for a crossing can send the player straight
    // back across a canal. Offer a third, dry job when trades are fresh.
    const family=job==='spatial'?'crossing':'reset';
    if(historyFamily(rows.at(-1))===family&&!rows.slice(-5).some(row=>row.tradeChoice)&&
        !crowdedProfile(rows,'exchange+resource+routing'))return 'exchange';
    return job;
  }
  const pair=journeyJobs(rows);
  return pair[(seed+index+Number(choice.role==='earned'))%2];
}

// The two apparatus jobs depend on history, not on the resource values.
// Compare the picked card against that pair without transmitting siblings.
export function reserveOffer(fact,history,index){
  if(fact?.definition?.type!=='resource')return;
  const rows=readPuzzleHistory(history),latest=rows.at(-1),hint=latest?.deviceChoice;
  if(hint?.role!=='reserve'||hint.index!==index||hint.key!==reserveKey(fact)||
    (latest.devicePair&&index<=3)||!journeyJobs(rows).includes(resourceRoute(fact,rows)))return;
  return fact.definition.field==='water'?'mix':'sprint';
}
// Use a verified trade in the bounded history, independent of titles,
// seed, locale and the actual amount carried by the player.
export function nextBells(history){
  const recent=readPuzzleHistory(history).findLast(h=>h.sprint);
  return Boolean(recent&&!recent.bells);
}
export function nextKiln(history){
  const recent=readPuzzleHistory(history).findLast(h=>h.tradeChoice);
  return Boolean(recent&&!recent.kiln);
}
export function directorTarget(context){
  const target=puzzleTarget(context),{mode}=normalizeDirector(context.director);
  if(mode==='auto'){
    if(context.director&&prismOpening(context.remembered,context.history,context.index))
      return {...target,factRoute:'routing',usesPrism:true,tags:['resource','routing'],requiresReversibleRouting:true,minInteractions:6};
    // Older clients without a director never offered the tutorial branch.
    const flower=bloomRoute(context.remembered,context.history,context.seed,context.director?context.index:undefined);
    if(flower)return {...target,factRoute:flower,usesBloom:true,tags:[flower,'resource'],
      ...(flower==='timed'?{requiresTimeWindow:true}:{})};
    const device=context.director&&deviceRoute(context.remembered,context.history,context.index);
    if(device)return {...target,deviceRoute:device,...(device==='echo'?
      {factRoute:'timed',tags:['resource','timed'],requiresTimeWindow:true,minInteractions:4}:
      {factRoute:'routing',tags:['resource','routing'],requiresReversibleRouting:true,minInteractions:5})};
    const journey=context.director&&journeyRoute(context.remembered,context.history,context.seed,context.index);
    if(journey)return {...target,journey,factRoute:journey,tags:[journey,'resource'],
      ...(journey==='routing'?{requiresReversibleRouting:true}:{})};
    const plan=resourcePlan(context.remembered,context.history),{factRoute}=plan;
    if(!factRoute)return target;
    const reserve=context.director&&reserveOffer(context.remembered,context.history,context.index);
    if(reserve){
      const route=reserve==='mix'?'exchange':'timed';
      const bells=reserve==='sprint'&&nextBells(context.history);
      const wheel=reserve==='mix'&&nextKiln(context.history);
      return {...target,reserve,factRoute:route,tags:[route,'resource'],minInteractions:wheel||bells?5:4,
        ...(wheel?{useKiln:true}:{}),...(bells?{useBells:true}:{}),
        ...(route==='timed'?{requiresTimeWindow:true}:{})};
    }
    if(context.director&&pulseOpening(context.remembered,context.history,context.index))
      return {...target,factRoute,usesPulse:true,tags:['timed','resource'],requiresTimeWindow:true};
    const crossing=context.director&&crossingOpening(context.remembered,context.history,context.seed,context.index);
    if(crossing)return {...target,factRoute,crossing,...(crossing==='beacon'?
      {tags:['spatial','resource','reset']}:{tags:['spatial','resource'],preferFerry:true})};
    if(factRoute==='cargo'){
      const harbor=harborTarget(context.seed,context.index,context.remembered.definition.field);
      return {...target,factRoute,tags:['resource'],minInteractions:4,minDecisions:2,...(harbor?{harbor}:{})};
    }
    const recent=readPuzzleHistory(context.history).slice(-5);
    const preferFerry=factRoute==='spatial'&&recent.length>=2&&!recent.some(row=>row.ferryChoice);
    const production=context.director&&context.remembered.definition.field==='power'&&
      ['timed','routing'].includes(factRoute)&&readPuzzleHistory(context.history).slice(-10).some(wasProduction);
    const preferResetFork=factRoute==='reset'&&recent.some(row=>row.family==='reset')&&
      !recent.some(row=>row.title===tideLockTitle.en);
    // On a well-stocked crossing, try spending some of the carried water
    // at the near bank before allowing a straight walk across.
    const secondaryPacks=factRoute==='spatial'?[['exchange'],['routing'],[],['timed'],['exchange','routing'],['exchange','timed']]:
      factRoute==='reset'?[[],['routing'],['timed'],['exchange'],['exchange','routing'],['exchange','timed']]:null;
    return {...target,...plan,tags:[factRoute,'resource'],...(secondaryPacks?{secondaryPacks}:{}),
      ...(context.director&&context.remembered.definition.field==='power'&&['routing','timed'].includes(factRoute)?
        {limitShoreTrades:true,...(factRoute==='timed'&&recentGateRun(readPuzzleHistory(context.history))?{avoidGateRun:true}:{})}:{}),
      ...(context.director&&factRoute==='routing'&&context.remembered.definition.field==='power'&&
        recentSwitchLoop(readPuzzleHistory(context.history))?{avoidSwitchLoop:true}:{}),
      ...(context.director&&factRoute==='routing'&&context.remembered.definition.field==='power'&&
        recentMirrorLoop(readPuzzleHistory(context.history))?{avoidMirrorLoop:true}:{}),
      ...(context.director&&factRoute==='timed'&&context.remembered.definition.field==='power'&&
        playedLinearReset(readPuzzleHistory(context.history))?
        {avoidChargeReplay:true,...(recentLinearReset(readPuzzleHistory(context.history))?{avoidLinearReset:true}:{})}:{}),
      ...(production?{avoidProduction:true,...(!recent.slice(-4).some(wasProduction)?{repeatProduction:true}:{})}:{}),
      ...(preferResetFork?{preferResetFork:true}:{}),
      ...(preferFerry?{preferFerry:true}:{}),
      ...(factRoute==='routing'?{requiresReversibleRouting:true}:{}),
      ...(factRoute==='timed'?{requiresTimeWindow:true}:{})};
  }
  if(mode==='reset'||mode==='spatial'){
    const packs=mode==='reset'?[['exchange'],['routing'],['timed'],['exchange','routing'],['exchange','timed'],['routing','timed']]:
      [['exchange'],['routing'],['timed'],['exchange','routing'],['exchange','timed']];
    const history=readPuzzleHistory(context.history).slice(-10),offset=((context.seed>>>0)+(context.index??1))%packs.length;
    if(!history.length)return {...target,tags:[mode,'resource']};
    const score=pack=>history.reduce((sum,h)=>sum+pack.filter(tag=>h.profile.split('+').includes(tag)).length+
      (h.profile===[mode,'resource','ordering',...pack].sort().join('+')?20:0),0);
    const secondaryPacks=[...packs].sort((a,b)=>score(a)-score(b)||
      ((packs.indexOf(a)-offset+packs.length)%packs.length)-((packs.indexOf(b)-offset+packs.length)%packs.length));
    // The preference stays binding; secondary candidates may change after rejection.
    return {...target,tags:[mode,'resource'],secondaryPacks};
  }
  const secondary=['resource','exchange','routing','ordering','timed'].filter(t=>t!==mode);
  const history=readPuzzleHistory(context.history).slice(-10),offset=((context.seed>>>0)+(context.index??1))%secondary.length;
  const predicted=tag=>{
    const tags=new Set([mode,tag,'resource']);if(tags.has('timed')&&!tags.has('routing'))tags.add('exchange');
    return [...tags].sort().join('+');
  };
  const score=tag=>history.filter(h=>h.profile===predicted(tag)).length*20+
    history.filter(h=>h.profile.split('+').includes(tag)).length;
  const chosen=[...secondary].sort((a,b)=>score(a)-score(b)||
    ((secondary.indexOf(a)-offset+secondary.length)%secondary.length)-((secondary.indexOf(b)-offset+secondary.length)%secondary.length))[0];
  return {...target,tags:[mode,chosen],...(mode==='routing'?{requiresReversibleRouting:true}:{}),...(mode==='timed'?{requiresTimeWindow:true}:{})};
}
export function directorLabel(mode,locale='zh-CN'){
  const labels={auto:['自动选择','Choose automatically'],cargo:['满载捷径','Cargo shortcut'],exchange:['资源博弈','Resource tradeoffs'],routing:['双路换向','Reversible routes'],timed:['回合竞速','Timed challenge'],reset:['保留与重启','Memory reset'],spatial:['地形通路','Terrain crossing']};
  return (labels[mode]??labels.auto)[locale==='en'?1:0];
}
