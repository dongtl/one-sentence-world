// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// A finite grammar of resource transformations and dependencies; never an authored solution list.
import {validateCarriedFact} from './schema.mjs';
import {historyFamily,puzzleTarget,varietyEvidence} from './puzzle-quality.mjs';
import {synthesizeRoutingPuzzle} from './puzzle-routing.mjs';
import {semanticRecipe} from './semantic-art.mjs';
import {synthesizeResetPuzzle} from './puzzle-reset.mjs';
import {tideLockPuzzle} from './puzzle-tide.mjs';
import {magnetOffer,magnetPuzzle} from './puzzle-magnet.mjs';
import {gardenPuzzle} from './puzzle-garden.mjs';
import {bloomPuzzle} from './puzzle-bloom.mjs';
import {pulsePuzzle} from './puzzle-pulse.mjs';
import {lighthousePuzzle} from './puzzle-lighthouse.mjs';
import {prismPuzzle} from './puzzle-prism.mjs';
import {ferryPuzzle} from './puzzle-ferry.mjs';
import {cargoPuzzle} from './puzzle-cargo.mjs';
import {synthesizeCrossingPuzzle} from './puzzle-crossing.mjs';
import {floorPlan} from './puzzle-layout.mjs';
import {pressPuzzle} from './puzzle-press.mjs';
import {balancePuzzle,scaleTitle} from './puzzle-balance.mjs';
import {echoPuzzle,echoTitle} from './puzzle-echo.mjs';
import {loomPuzzle,loomTitle} from './puzzle-loom.mjs';
import {compilePuzzle} from './puzzle-program.mjs';
import {makeState,isBeside} from './engine.mjs';
import {planWalk} from './navigation.mjs';
import {sharesOperatingTile} from './device-return.mjs';
import {journeyPuzzle} from './puzzle-journey.mjs';
import {bellsPuzzle} from './puzzle-bells.mjs';
import {plateOffer,platePuzzle} from './puzzle-plate.mjs';
import {convoyOffer,convoyPuzzle} from './puzzle-convoy.mjs';
import {skyOffer,skyPuzzle} from './puzzle-sky.mjs';
import {shiftOffer,shiftPuzzle} from './puzzle-shift.mjs';
import {liftOffer,liftPuzzle} from './puzzle-lifts.mjs';
import {hourglassOffer,hourglassPuzzle} from './puzzle-hourglass.mjs';
import {cometOffer,cometPuzzle} from './puzzle-comet.mjs';
import {recentSwitchLoop,yardOffer,yardPuzzle} from './puzzle-yard.mjs';
import {skylineOffer,skylinePuzzle} from './puzzle-skyline.mjs';
import {freightOffer,freightPuzzle} from './puzzle-freight.mjs';
import {plotterOffer,plotterPuzzle} from './puzzle-plotter.mjs';
import {tramPuzzle} from './puzzle-tram.mjs';
import {kilnPuzzle} from './puzzle-kiln.mjs';

function randomFor(seed,index,attempt){let state=(seed^Math.imul(index,2654435761)^Math.imul(attempt+1,2246822519))>>>0;
  return maximum=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)%maximum;};}

function alternateFamily(context){
  const {history=[],attempt=0}=context;
  const families=history.map(historyFamily);
  const resetFirst=families.lastIndexOf('reset')<=families.lastIndexOf('crossing');
  const build=(attempt%4<2)===resetFirst?synthesizeResetPuzzle:synthesizeCrossingPuzzle;
  if(build===synthesizeCrossingPuzzle&&attempt<8&&freightOffer(context))return freightPuzzle(context);
  if(build===synthesizeResetPuzzle&&hourglassOffer(context))return hourglassPuzzle(context);
  if(build===synthesizeResetPuzzle&&cometOffer(context))return cometPuzzle(context);
  if(build===synthesizeResetPuzzle&&yardOffer(context))return yardPuzzle(context);
  return placePuzzle(build({...context,target:context.target??puzzleTarget(context)}),context);
}

// An accepted automatic resource room repeated the preceding visit pattern.
// Keep its advertised challenge. Water fixes the family, so vary the need
// to return to a switch. Charge leaves us free to vary the reset itself.
export function synthesizeAlternative(context,visits,variant){
  if(context.target?.reserve)return synthesizePuzzle(context);
  if(context.target?.journey)return journeyPuzzle(context,placePuzzle);
  if(context.target?.deviceRoute)return instrumentPuzzle(context);
  if(context.target?.usesPrism)return prismPuzzle(context);
  if(context.target?.factRoute==='cargo')return cargoPuzzle(context);
  const {target,history=[],remembered}=context;
  if(target.usesBloom)return bloomPuzzle(context);
  if(target.factRoute==='exchange')return placePuzzle(gardenPuzzle(context),context);
  if(visits.reset&&freightOffer(context))return freightPuzzle(context);
  // The beacon offers a real deadline without a second large timed search.
  // Sending adds one charge, so its last-beat full battery needs at least two.
  if(variant===1&&target.factRoute==='timed'&&visits.reset&&remembered.value>=2&&
      !history.slice(-10).some(h=>h.title===echoTitle.en||h.pattern==='abac')){
    const echo=placeEcho(context);
    if(echo)return echo;
  }
  const reset=target.factRoute==='reset'||(target.factRoute!=='spatial'&&!visits.reset);
  const tags=new Set(target.tags);
  if(reset===visits.reset&&!visits.returnVisit)tags.add('routing');
  if(variant===2)tags.add('exchange');
  const build=reset?synthesizeResetPuzzle:synthesizeCrossingPuzzle;
  if(reset&&hourglassOffer(context))return hourglassPuzzle(context);
  if(reset&&cometOffer(context))return cometPuzzle(context);
  if(reset&&yardOffer(context))return yardPuzzle(context);
  return placePuzzle(build({...context,target:{...target,tags:[...tags]}}),context);
}

function recentAlternatives(history){
  return history.length>=2&&history.slice(-2).every(item=>['reset','crossing'].includes(historyFamily(item)));
}

function chargeAlternative(context,program,variety){
  const {target,history=[],attempt=0}=context;
  // Both jobs can be due at once. Give a first train a turn when the
  // player has repeated the reset loop, but never follow another reset.
  if(!attempt&&skylineOffer(context)&&yardOffer(context)&&!variety.lastVisits?.reset&&
    !history.some(h=>h.title==='Switchyard')&&history.filter(h=>recentSwitchLoop([h])).length>=2)
    return yardPuzzle(context);
  // Keep the original compact layouts in the late retry pool. The
  // playability guard still applies to every proposal, including these.
  const mirror=()=>attempt<8&&skylineOffer(context)?skylinePuzzle(context):placePuzzle(program,context);
  if(attempt>=4||!['routing','timed'].includes(target?.factRoute)||!variety.recentPrisms)
    return mirror();
  if(attempt!==0||history.slice(-5).some(row=>row.title===loomTitle.en))
    return recentAlternatives(history)?mirror():alternateFamily(context);
  const loom=placeLoom(context);
  if(!loom.timers)return loom;
  // On a winding bank the shortest walk from one side of the loom can
  // consume the whole clock. Reserve one final beat from every usable side.
  const {room}=compilePuzzle(loom,context);
  const start=makeState(room,context.remembered);
  const station=loom.devices[0],gate=loom.devices.find(d=>d.key==='gate');
  let beats=loom.fields.pulse.max;
  for(const [y,row] of room.grid.entries())for(const [x,tile] of [...row].entries()){
    if(tile!=='.'||!isBeside({x,y},station.at)||room.objects.some(o=>o.at[0]===x&&o.at[1]===y))continue;
    const walk=planWalk(room,{...start,x,y},gate.at,true);
    beats=Math.max(beats,walk.actions.length+1);
  }
  return beats===loom.fields.pulse.max?loom:placeLoom(context,beats);
}

function placeLoom(context,beats){
  const loom=placePuzzle(loomPuzzle(context,beats),context);
  if(loom.timers){
    // A free retry must leave enough time to reach the gate with both
    // patterns. Put the rearm station on the same connected bank.
    const station=loom.devices[0],other=loom.devices.find(d=>d.at[0]>4&&d.key!=='gate');
    [station.at,other.at]=[other.at,station.at];
  }
  return loom;
}
export function synthesizePuzzle(context){
  if((context.attempt??0)<6&&convoyOffer(context))return convoyPuzzle(context);
  if((context.attempt??0)<8&&magnetOffer(context))return magnetPuzzle(context);
  if((context.attempt??0)<3&&plateOffer(context))return platePuzzle(context);
  if((context.attempt??0)<4&&skyOffer(context))return skyPuzzle(context);
  if(context.target?.useKiln)return kilnPuzzle(context);
  if(context.target?.useBells)return bellsPuzzle(context);
  if((context.attempt??0)<12&&shiftOffer(context))return shiftPuzzle(context);
  if(context.target?.reserve==='sprint')return tramPuzzle(context);
  if(context.target?.journey)return journeyPuzzle(context,placePuzzle);
  if(context.target?.deviceRoute)return instrumentPuzzle(context);
  if(context.target?.usesPrism)return prismPuzzle(context);
  if(context.target?.crossing==='beacon')return lighthousePuzzle(context);
  if(context.target?.crossing==='ferry')return ferryPuzzle(context);
  if(context.target?.usesPulse)return pulsePuzzle(context);
  if(context.target?.factRoute==='cargo')return cargoPuzzle(context);
  if(context.target?.usesBloom)return bloomPuzzle(context);
  if(context.target?.factRoute==='exchange')return placePuzzle(gardenPuzzle(context),context);
  if(context.target?.preferResetFork&&!context.attempt)return placePuzzle(tideLockPuzzle(context),context);
  if(context.target?.preferFerry&&!context.attempt)return ferryPuzzle(context);
  const {attempt=0,history=[]}=context;
  // A quiet routing job can exhaust both the mirror and reset grammars
  // while the other specialists are resting. After the usual eight
  // proposals try the three distinct lamp patterns, using the same floor.
  if(context.target?.noTimers&&attempt>=8&&attempt<11){
    const chart=loomPuzzle({...context,seed:context.seed+(attempt-8)});
    return placePuzzle(chart,context);
  }
  // All three lamp patterns may already be in the 20-room history.
  // Try each winch ratio before resuming the ordinary layout search.
  if(context.target?.noTimers&&(attempt===11||attempt===12))
    return placePuzzle(balancePuzzle(context),context);
  const program=buildProgram(context);
  // Keep specialist proposals and the existing adjacent-room alternation.
  // A battery run can return to the same work after an intervening room.
  const variety=varietyEvidence(history);
  if(program.devices[0].key==='collector'&&context.target?.avoidProduction&&(!variety.lastProductionChain||attempt>=8)){
    if(attempt<3&&plotterOffer(context)){
      // After a timed reset, retain the crossing that trades station
      // revisits for a two-crate delivery. Keep the plotter as a retry.
      if(!attempt&&variety.lastVisits?.reset&&history.at(-1)?.profile?.split('+').includes('timed')&&freightOffer(context))
        return freightPuzzle(context);
      return plotterPuzzle(context);
    }
    if(attempt<4&&liftOffer(context))return liftPuzzle(context);
    // Alternate genuine reversals and timed deadlines without forcing a
    // second lift lesson. Reuse the existing family and location search.
    if(attempt%3===0)return alternateFamily(context);
    return chargeAlternative(context,synthesizeRoutingPuzzle(context),variety);
  }
  // Try another layout family after several failed charge designs. Preserve
  // the later search for the original program, including its compact sites.
  if(attempt>=4&&attempt<8&&['routing','timed'].includes(context.target?.factRoute)&&
    (!recentAlternatives(history)||attempt>=6))
    return alternateFamily(context);
  if(program.devices[0].key==='mirror_route'){
    // The garden and its follow-up still make routing look scarce. Share
    // the first automatic proposal across distinct return trips. All must
    // pass the original target, and the ordinary retry pool stays intact.
    const bloom=history.at(-1)?.bloomRoute;
    if(!attempt&&bloom&&context.director?.mode==='auto'&&!context.target.factRoute&&
        context.remembered.definition.type==='boolean'){
      const choice=(context.seed+context.index)%4;
      const proposal=choice===0?placePuzzle(pressPuzzle(context),context):
        choice===1?placePuzzle(balancePuzzle(context),context):
        choice===2?(bloom==='timed'?placePuzzle(pressPuzzle(context),context):placeEcho(context)):null;
      if(proposal&&!history.some(h=>h.title===proposal.title.en))return proposal;
    }
    return chargeAlternative(context,program,variety);
  }
  if(program.devices[0].key==='collector'&&attempt<8&&variety.lastProductionChain){
    // The usual reset/crossing substitutions also describe the water choice.
    // For charge, try a prism instead. Its return trip can carry a real clock.
    if(context.target?.factRoute==='timed'||context.target?.factRoute==='routing')
      return chargeAlternative(context,synthesizeRoutingPuzzle(context),variety);
    if(context.remembered.definition.type==='boolean'&&!history.some(row=>row.title===echoTitle.en)){
      const echo=placeEcho(context);
      if(echo)return echo;
    }
    // An echo is already in recent memory or cannot fit this board. A crossing
    // or reset can also carry the requested clock, exchange or switch.
    return alternateFamily(context);
  }
  return placePuzzle(program,context);
}

// A carried object has a fixed home at [1,1]. Give it the first job in
// the program. The switch still needs a separate operating tile.
function instrumentPuzzle(context){
  const timed=context.target.deviceRoute==='echo';
  const slots=floorPlan('gallery',context).deviceSlots;
  const far=slots.filter(([x])=>x>4);
  const finish=far[(context.attempt??0)%far.length];
  const build=(at,turns,layout='gallery')=>{
    const program=timed?echoPuzzle(context,turns):balancePuzzle(context);
    const [source,control,exit]=program.devices;
    program.devices[0]={key:source.key,kind:'memory',hint:source.hint,actions:source.actions};
    program.layout=layout;
    control.at=at;
    exit.at=layout==='gallery'?finish:[7,3];
    return program;
  };
  for(const at of slots.filter(([x])=>x<4)){
    if(isBeside({x:2,y:1},at))continue;
    if(!timed)return build(at);
    const {room}=compilePuzzle(build(at,12),context);
    const turns=echoTurns(room,context.remembered,[1,1],at);
    if(turns<=12)return build(at,turns);
  }
  // A winding gallery can exceed the engine's 12-beat limit.
  return build([3,3],7,'open');
}

function echoTurns(room,fact,source,control){
  const start=planWalk(room,makeState(room,fact),source,true);
  const out=planWalk(room,start.arrival,control,true);
  const back=planWalk(room,out.arrival,source,true);
  return out.actions.length+back.actions.length+3;
}

// Price the round trip from actual click-to-walk arrivals. Allow a switch
// and at least two beats back at the beacon. The player may wait for one.
export function placeEcho(context){
  // Try three site assignments on the same floor. No extra search or solver
  // attempts. Sharing an operating tile would bypass the timing challenge.
  for(let offset=0;offset<3;offset++){
    const placement={...context,attempt:((context.attempt??0)+offset)%3};
    const preview=placePuzzle(echoPuzzle(context,12),placement);
    const {room}=compilePuzzle(preview,context);
    const [beacon,antenna]=preview.devices;
    if(sharesOperatingTile(room,beacon.at,antenna.at))continue;
    const turns=echoTurns(room,context.remembered,beacon.at,antenna.at);
    if(turns<=12)return placePuzzle(echoPuzzle(context,turns),placement);
  }
  return null;
}

// After two open-ended drafts, try a real conversion within reach of the
// clock. Later slots still explore the full set of placements and costs.
function timedExchange({target,remembered,attempt}){
  return target?.factRoute==='timed'&&target.minInteractions>=4&&remembered.value===0&&
    (attempt===2||attempt===3);
}

export function placePuzzle(program,context){
  const attempt=context.attempt??0;
  // A given topology can be too long for a clock. Keep the last quarter
  // of the existing retry budget for the original compact placements.
  if(attempt>=96)return program;
  const crossing=program.layout==='canal';
  const layout=crossing?'ford':'gallery';
  const slots=floorPlan(layout,context).deviceSlots;
  const near=slots.filter(([x])=>x<4),far=slots.filter(([x])=>x>4);
  function rotate(points,by){return points.slice(by).concat(points.slice(0,by));}
  const left=rotate(near,attempt%3),right=rotate(far,Math.floor(attempt/3)%3);
  if(crossing){
    // The crossing grammar declares near/far semantics using its original x.
    for(const device of program.devices)device.at=(device.at[0]<4?left:right).shift();
  }else{
    // Avoid a forced out-and-back before the first job or after completion.
    // Later attempts may move both anchors, e.g. to satisfy a short timer.
    if(attempt<8){
      const entry=program.devices.find(d=>d.actions.some(a=>a.when.some(([field])=>field==='memory')));
      const finish=program.devices.find(d=>d.key===program.outgoing.device);
      if(entry&&entry!==finish)entry.at=left.shift();
      finish.at=right.shift();
      if(timedExchange(context)&&entry?.key==='collector'){
        program.devices.find(d=>d.key==='converter').at=left.shift();
        program.devices.find(d=>d.key==='processor').at=left.shift();
      }
    }
    const order=left.flatMap((slot,i)=>attempt%2?[right[i],slot]:[slot,right[i]]).filter(Boolean);
    for(const device of program.devices)device.at??=order.shift();
    // Keep the switch used before and after collection on the entry side.
    // The processing bench and final station can then share one crossing.
    const selector=program.devices.find(d=>d.key==='selector');
    const bench=program.devices.find(d=>d.key==='processor');
    if(attempt<8&&selector?.at[0]>4&&bench?.at[0]<4)
      [selector.at,bench.at]=[bench.at,selector.at];
  }
  return {...program,layout};
}

function buildProgram({index,seed,remembered,history=[],director,target=puzzleTarget({index,seed,history}),attempt=0}) {
  // Once both flower introductions have been played, the ordinary reset
  // can repeat two exhausted designs. Keep both first tries, then combine
  // the existing reservoir with a switch, a trade, or both.
  const varyAmounts=attempt>=2&&director?.mode==='auto'&&history.at(-1)?.tradeChoice&&remembered.definition.type==='boolean'&&
    !target.factRoute&&!target.secondaryPacks&&target.tags.includes('reset');
  if(varyAmounts){
    target={...target,secondaryPacks:[['routing'],['exchange'],['routing','exchange'],[]]};
    attempt-=2;
  }
  if(target.secondaryPacks?.length){
    const packs=target.secondaryPacks;target={...target,tags:[...new Set([...target.tags,...packs[attempt%packs.length]])]};
    attempt=Math.floor(attempt/packs.length);
  }
  if(target.tags.includes('reset'))return synthesizeResetPuzzle({index,seed,remembered,target,attempt,varyAmounts});
  if(target.tags.includes('spatial'))return synthesizeCrossingPuzzle({index,seed,remembered,target,attempt});
  const offerScale=attempt===0&&!target.tags.includes('timed')&&remembered.definition.type==='boolean'&&
    varietyEvidence(history).singleVisitSequences>=2&&
    !history.some(h=>h.title===scaleTitle.en);
  if(target.tags.includes('routing')&&attempt%2===0){
    const routing=history.filter(h=>historyFamily(h)==='routing');
    const switchback=h=>h?.pattern==='abcbd'||(!h?.pattern&&h?.title==='Prism return room');
    if(attempt===0&&switchback(routing.at(-1))&&!target.tags.includes('timed')&&remembered.definition.type==='boolean')
      return pressPuzzle({index,remembered});
    // If switchbacks are already common in this run, sample other
    // dependencies first. The original grammar stays in the retry budget.
    const repeatPrism=target.factRoute==='routing'&&
      (history.at(-1)?.title==='Prism return room'||varietyEvidence(history).recentPrisms>=2);
    if(!offerScale&&(attempt>=8||(!repeatPrism&&routing.filter(switchback).length<2)))
      return synthesizeRoutingPuzzle({index,seed,remembered,target,attempt});
  }
  if(offerScale)return balancePuzzle({index,remembered});
  const fact=validateCarriedFact(remembered),random=randomFor(seed,index,attempt);
  const routing=target.tags.includes('routing'),timed=target.tags.includes('timed');
  const emptyCarry=fact.definition.type==='resource'&&fact.value===0;
  // When the fact is zero, even consuming the default unit at the bench
  // would recreate it. Positive amounts can still allow an early bench visit.
  const gated=Boolean(target.factRoute);
  const ordered=target.tags.includes('ordering')||(gated&&emptyCarry);
  const collected=gated?[['collected','=',1]]:[];
  const exchange=target.tags.includes('exchange')||(!routing&&timed)||emptyCarry;
  let inputResource=random(2)?'power':'water';
  if(fact.definition.type==='resource'&&fact.value===0&&fact.definition.field===inputResource)
    inputResource=inputResource==='water'?'power':'water';
  const outputResource=inputResource==='water'?'power':'water';
  const name=id=>id==='water'?'水':'电',nameEn=id=>id==='water'?'water':'power';
  const resourceStarts={water:random(3),power:1+random(3)};
  // A zero-valued inherited resource cannot simultaneously pay the collection
  // cost. Give the other resource room to fund collection and later conversion.
  if(fact.definition.type==='resource'&&fact.value===0)resourceStarts[inputResource]=3;
  const sourceCost=1;
  const needsSupply=exchange||(fact.definition.type==='resource'&&fact.value===0);
  const sourceGain=needsSupply?1+random(2):0;
  // With an empty battery, collection leaves two water. Convert one for
  // the one missing unit of charge and leave the other for the exit.
  const workInput=timedExchange({target,remembered,attempt})?sourceGain+1:1+random(2);
  const workOther=emptyCarry?0:random(2),exitCost=1;
  const sourceMode=random(2),workMode=1-sourceMode,window=8+random(5);
  const convertCost=emptyCarry?1:1+random(2),convertGain=1+random(2),convertInput=emptyCarry?inputResource:random(2)?'water':'power';
  const convertOutput=convertInput==='water'?'power':'water';
  const fields={collected:{start:0,max:1},processed:{start:0,max:1},complete:{start:0,max:1}};
  if(routing)fields.route={start:0,max:1};
  if(timed)fields.window={start:0,max:window};
  const fieldLabels={collected:['采集完成','Collection complete'],processed:['处理完成','Processing complete'],
    complete:['目标就绪','Objective ready'],route:['当前线路档位','Line mode'],window:['操作窗口倒计时','Operation window']};
  for(const [id,field] of Object.entries(fields))field.label={zh:fieldLabels[id][0],en:fieldLabels[id][1]};
  const action=(when,set,add,text,en)=>({when,set,add,text:{zh:text,en}});
  const modeCondition=mode=>routing?[['route','=',mode]]:[];
  const sourceWhen=[['memory','=',fact.value],['collected','=',0],[inputResource,'>=',sourceCost],...modeCondition(sourceMode)];
  const sourceSet={collected:1,...(timed?{window}:{}),...(!needsSupply&&fact.subject?{memory:1-fact.value}:{})};
  const device=(key,kind,zh,en,hint,hintEn,stateField,actions)=>({key,kind,label:{zh,en},hint:{zh:hint,en:hintEn},...(stateField?{stateField}:{}),actions});
  const modeHint=mode=>routing?'需在 '+(mode===0?'A':'B')+' 线。':'';
  const modeHintEn=mode=>routing?'Use line '+(mode===0?'A':'B')+'. ':'';
  const labels=[['冷凝采集台','Condensate collector'],['共振采集器','Resonance collector'],['根系回收盘','Root recovery plate']][random(3)];
  const products=[['冷却腔','Cooling chamber','sealed','尚未密封','已经密封','is not sealed.','is sealed.'],
    ['稳压阀','Pressure regulator','calibrated','尚未校准','已经校准','is not calibrated.','is calibrated.'],
    ['储能盘','Storage plate','ready','尚未就绪','已经就绪','is not ready.','is ready.']][random(3)];
  const outputLabel=products[0]+' '+index,outputLabelEn=products[1]+' '+index;
  const devices=[
    device('collector','pump',labels[0],labels[1],
      modeHint(sourceMode)+'继承状态成立时，花 '+sourceCost+' 格'+name(inputResource)+(needsSupply?'回收 '+sourceGain+' 格'+name(outputResource)+'，各资源最多三格。':fact.subject?'完成校准，并切换保留对象的状态。':'完成校准。')+(timed?'启动后窗口为 '+window+' 回合。':''),
      modeHintEn(sourceMode)+'With the carried state, spend '+sourceCost+' '+nameEn(inputResource)+(needsSupply?' to recover '+sourceGain+' '+nameEn(outputResource)+'. Each resource caps at 3.':fact.subject?' to calibrate and switch the carried device state.':' to calibrate.')+(timed?' Starts a '+window+'-turn window.':''),
      'collected',[action(sourceWhen,sourceSet,{[inputResource]:-sourceCost,...(needsSupply?{[outputResource]:sourceGain}:{})},
        gated?'保留的 '+fact.value+' 格'+name(fact.definition.field)+'符合条件。消耗 '+sourceCost+' 格'+name(inputResource)+'完成采集。':'回收完成，检查剩余水电。',
        gated?'Matched '+fact.value+' '+(fact.definition.field==='water'?'water':'charge')+'. Spent '+sourceCost+' '+nameEn(inputResource)+' to collect.':'Collection completed. Check the remaining water and power.')]),
    device('processor','console','处理工作台','Processing bench',
      modeHint(workMode)+(ordered?'先完成采集。':'')+'消耗 '+workInput+' 格'+name(outputResource)+'和 '+workOther+' 格'+name(inputResource)+'。'+(timed?'必须在窗口结束前操作。':''),
      modeHintEn(workMode)+(ordered?'Collect first. ':'')+'Costs '+workInput+' '+nameEn(outputResource)+' and '+workOther+' '+nameEn(inputResource)+'.'+(timed?' Operate before the window ends.':''),
      'processed',[action([['processed','=',0],[outputResource,'>=',workInput],...(workOther?[[inputResource,'>=',workOther]]:[]),
        ...(ordered?[['collected','=',1]]:[]),...modeCondition(workMode),...(timed?[['window','>=',1]]:[])],
        {processed:1},{[outputResource]:-workInput,...(workOther?{[inputResource]:-workOther}:{})},'处理完成。','Processing completed.')]),
    device('output','lock',outputLabel,outputLabelEn,
      '采集和处理均完成后，消耗 '+exitCost+' 格'+name(inputResource)+'完成目标。',
      'After both collection and processing, spend '+exitCost+' '+nameEn(inputResource)+' to complete the objective.',
      'complete',[action([['collected','=',1],['processed','=',1],['complete','=',0],[inputResource,'>=',exitCost]],
        {complete:1},{[inputResource]:-exitCost},products[0]+products[4],products[1]+' '+products[6])])
  ];
  if(exchange){
    const converterMode=routing?random(2):null;
    const cost=convertCost,gain=convertGain;
    devices.push(device('converter','valve','资源转换器','Resource converter',
      modeHint(converterMode)+(gated?'采集后可转换。':'')+'每次用 '+cost+' 格'+name(convertInput)+'换 '+gain+' 格'+name(convertOutput)+'，输出最多三格，溢出部分丢失。',
      modeHintEn(converterMode)+(gated?'Collect first. ':'')+'Exchange '+cost+' '+nameEn(convertInput)+' for '+gain+' '+nameEn(convertOutput)+'. Output caps at 3. Overflow is lost.',null,
      [action([...collected,[convertInput,'>=',cost],[convertOutput,'<=',2],...(routing?modeCondition(converterMode):[])],{},
        {[convertInput]:-cost,[convertOutput]:gain},'转换完成，注意容量上限。','Conversion completed. Watch the resource cap.')]));
  }
  if(routing)devices.push(device('selector','switch','线路换向器','Line selector','切换 A、B 线，不消耗水电。','Switch between lines A and B without spending resources.',
    'route',[action([['route','=',0]],{route:1},{},'已切换到 B 线。','Switched to line B.'),
      action([['route','=',1]],{route:0},{},'已切换到 A 线。','Switched to line A.')]));
  if(emptyCarry)devices.push(device('recirculator','crank','回流平衡器','Recirculation balancer',
    (gated?'采集后可回流。':'')+'用一格'+name(outputResource)+'回收两格'+name(inputResource)+'，容量最多三格。先检查采集状态与剩余工序。',
    (gated?'Collect first. ':'')+'Spend 1 '+nameEn(outputResource)+' to recover 2 '+nameEn(inputResource)+', capped at 3. Check collection state and remaining work first.',null,
    [action([...collected,[outputResource,'>=',1],[inputResource,'<=',2]],{},{[outputResource]:-1,[inputResource]:2},'回流完成，检查资源配比。','Recirculation completed. Check the resource balance.')]));
  const sequence=gated&&timed?{
    zh:'采集后开始 '+window+' 回合倒计时，请在倒计时结束前完成处理。',
    en:'Collection starts a '+window+'-turn timer. Finish processing before it expires.'
  }:{
    zh:(ordered?'处理必须发生在采集之后。':'')+(timed?'准备好资源再启动有限回合窗口。':''),
    en:(ordered?'Processing must follow collection. ':'')+(timed?'Prepare the resources before starting the timed window.':'')
  };
  const challengeZh='为'+products[0]+'分配有限水电，注意资源的三格上限。'+
    (routing?'两台设备使用不同线路，提前选择切换顺序。':'')+(exchange?'转换会改变资源配比，先比较收益和消耗。':'')+
    sequence.zh;
  const challengeEn='Allocate limited water and power to the '+products[1].toLowerCase()+', respecting the cap of 3. '+
    (routing?'Devices require different lines; choose the switching order. ':'')+
    (exchange?'Compare conversion costs and yields before spending resources. ':'')+
    sequence.en;
  return {programVersion:1,title:{zh:products[0]+'调度室',en:products[1]+' control room'},
    intro:{zh:'利用继承状态完成采集、处理和'+products[0]+'目标，再走到出口。',en:'Use the carried state to collect, process and complete the '+products[1].toLowerCase()+', then leave.'},
    challenge:{zh:challengeZh,en:challengeEn},resources:resourceStarts,fields,devices,layout:['open','ring','split'][random(3)],
    exit:[['complete','=',1]],...(timed?{timers:['window']}:{}),
    outgoing:{device:'output',field:'complete',property:products[2],label:{zh:outputLabel+'状态',en:outputLabelEn+' state'},
      statements:{zh:[outputLabel+products[3],outputLabel+products[4]],en:[outputLabelEn+' '+products[5],outputLabelEn+' '+products[6]]}}};
}

export function proceduralDrawings(briefs,{index,seed,attempt=0}) {
  return Object.fromEntries(Object.entries(briefs).map(([id,brief])=>[id,semanticRecipe(id,brief,{index,seed,attempt})]));
}
