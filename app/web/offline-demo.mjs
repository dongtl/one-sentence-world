// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {greenhouse} from '../game/rooms.mjs';
import {findPlayableSolution,findSolution,makeState,replay} from '../game/engine.mjs';
import {captureFact,factSentence} from '../game/facts.mjs';
import {checkDraft,generateRoom} from '../game/harness.mjs';
import {advanceRun} from './progression.mjs';
import {pressPuzzle} from '../game/puzzle-press.mjs';
import {balancePuzzle} from '../game/puzzle-balance.mjs';
import {loomPuzzle} from '../game/puzzle-loom.mjs';
import {tideLockPuzzle} from '../game/puzzle-tide.mjs';
import {gardenPuzzle} from '../game/puzzle-garden.mjs';
import {ferryPuzzle} from '../game/puzzle-ferry.mjs';
import {convoyPuzzle} from '../game/puzzle-convoy.mjs';
import {journeyPuzzle} from '../game/puzzle-journey.mjs';
import {magnetPuzzle} from '../game/puzzle-magnet.mjs';
import {platePuzzle} from '../game/puzzle-plate.mjs';
import {skyPuzzle} from '../game/puzzle-sky.mjs';
import {bellsPuzzle} from '../game/puzzle-bells.mjs';
import {shiftPuzzle} from '../game/puzzle-shift.mjs';
import {liftPuzzle} from '../game/puzzle-lifts.mjs';
import {yardPuzzle} from '../game/puzzle-yard.mjs';
import {skylinePuzzle} from '../game/puzzle-skyline.mjs';
import {freightPuzzle} from '../game/puzzle-freight.mjs';
import {plotterPuzzle} from '../game/puzzle-plotter.mjs';
import {hourglassPuzzle} from '../game/puzzle-hourglass.mjs';
import {cometPuzzle} from '../game/puzzle-comet.mjs';
import {tramPuzzle} from '../game/puzzle-tram.mjs';
import {kilnPuzzle} from '../game/puzzle-kiln.mjs';
import {placePuzzle,placeEcho,proceduralDrawings} from '../game/puzzle-synthesis.mjs';
import {synthesizeResetPuzzle} from '../game/puzzle-reset.mjs';
import {compilePuzzle} from '../game/puzzle-program.mjs';
import {puzzleHistoryEntry,reviewPuzzle} from '../game/puzzle-quality.mjs';
import {projectVerification} from '../game/diagnostic-data.mjs';

// Start at the actual tutorial exit. The checkpoint, reset and all three
// possible memories come from the same play, with no preselected branch.
export function seedlingRun(seed=29011){
  const {actions}=findPlayableSolution(greenhouse);
  const reset=actions.findIndex(a=>a.type==='restore');
  const before=replay(greenhouse,actions.slice(0,reset)).state;
  const fact=captureFact(greenhouse,before,'resource_'+actions[reset].fact.field);
  return {formatVersion:2,index:0,seed,room:greenhouse,current:replay(greenhouse,actions).state,
    startFact:null,entryPhrase:'',latestPhrase:factSentence(fact),recent:[],puzzleHistory:[],
    undoHistory:[],verification:null,assetLibrary:{},greenhouseExit:null,
    resetRecord:{roomId:greenhouse.id,fact,before:before.values}};
}

// Fix the recipe, not the solution. Use the real greenhouse fact, floor plan,
// renderer and acceptance gates, without fabricating a previous play history.
const placed=build=>context=>placePuzzle(build(context),context);
export const depotRun=()=>demoRun(placed(pressPuzzle),'depot-demo-v1',5);
export const balanceRun=()=>demoRun(placed(balancePuzzle),'balance-demo-v1',7);
export const echoRun=()=>demoRun(placeEcho,'echo-demo-v1',4);
export const loomRun=()=>demoRun(placed(loomPuzzle),'loom-demo-v1',5,'resource_power');
export const kilnRun=()=>demoRun(kilnPuzzle,'kiln-demo-v1',5,'resource_water',
  {factRoute:'exchange',reserve:'mix',useKiln:true,tags:['exchange','resource'],minDecisions:2},20261204,4);
export const plotterRun=()=>demoRun(c=>plotterPuzzle({...c,target:{factRoute:'timed'}},{water:'a3s',power:'c1e'}),
  'plotter-demo-v1',5,'resource_power',{factRoute:'timed',tags:['timed','resource'],requiresTimeWindow:true,minDecisions:2},29013,9);
export const freightRun=()=>demoRun(c=>freightPuzzle(c,{pier:'north',weights:'1423',water:3,power:7}),
  'freight-demo-v1',4,'resource_power',{factRoute:'timed',tags:['timed','resource','spatial'],requiresTimeWindow:true,minDecisions:2},29011,14);
export const skylineRun=()=>demoRun(c=>skylinePuzzle(c,{a:'312',b:'231',rail:0,water:'323100',power:'031231'}),
  'skyline-demo-v1',5,'resource_power',{factRoute:'routing',tags:['routing','resource'],requiresReversibleRouting:true,minDecisions:2},29013,10);
export const yardRun=()=>demoRun(c=>yardPuzzle(c,{start:'WPPW',water:'WWPP',power:'PPWW'}),'yard-demo-v1',5,
  'resource_power',{factRoute:'routing',tags:['routing','resource','reset'],requiresReversibleRouting:true,minDecisions:2},29013,19);
export const hourglassRun=()=>demoRun(c=>hourglassPuzzle(c,{row:3,west:1,east:3}),'hourglass-demo-v1',4,
  'resource_power',{factRoute:'timed',tags:['timed','resource','reset'],requiresTimeWindow:true,minDecisions:2},29013,15);
export const cometRun=()=>demoRun(c=>cometPuzzle(c,{water:'57',power:'76'}),'comet-demo-v1',5,
  'resource_power',{factRoute:'timed',tags:['timed','resource','reset'],requiresTimeWindow:true,minDecisions:2},29013,16);
// Same gallery and battery as the recorded room 33. The nearest tuner
// approach loses the last tick at the seal.
export function resonanceRun(){
  const target={factRoute:'timed',tags:['timed','resource'],minInteractions:4,minDecisions:2,requiresTimeWindow:true};
  return demoRun(c=>placePuzzle(synthesizeResetPuzzle({...c,target}),c),
    'resonance-demo-v1',4,'resource_power',target,20261224,32);
}
export function switchbackRun(){
  const target={factRoute:'timed',tags:['timed','resource','routing'],requiresTimeWindow:true,requiresReversibleRouting:true};
  return demoRun(c=>liftPuzzle({...c,target},{gate:'A1',start:'opposite',water:'33',power:'20'}),
    'switchback-demo-v1',8,'resource_power',target,29011,11);
}
export function liftsRun(){
  const target={factRoute:'timed',tags:['timed','resource'],requiresTimeWindow:true};
  return demoRun(c=>liftPuzzle({...c,target},{water:'02',power:'13'}),
    'lifts-demo-v1',6,'resource_power',target,29011,4);
}
export function banksRun(){
  const target={journey:'spatial',factRoute:'spatial',tags:['spatial','resource'],tier:2,minInteractions:3,minDecisions:1};
  return demoRun(c=>journeyPuzzle({...c,target,director:{version:1,mode:'auto'},history:[]},placePuzzle),
    'banks-demo-v1',4,'greenhouse_bloom',target,29015,4);
}
export const convoyRun=()=>demoRun(c=>convoyPuzzle(c,{start:'BD',water:'AB',power:'DE'}),
  'convoy-demo-v1',5,'greenhouse_bloom',{journey:'spatial',factRoute:'spatial',tags:['spatial','resource'],minDecisions:2},20261204,9);
export const magnetRun=()=>demoRun(c=>magnetPuzzle(c,{start:'water',water:[3,1],power:[1,3]}),
  'magnet-demo-v1',9,'greenhouse_bloom',{journey:'exchange',factRoute:'exchange',tags:['exchange','resource'],minDecisions:2},29011,9);
export const plateRun=()=>demoRun(c=>platePuzzle(c,{order:'ABCD',water:'AD',power:'B',first:'water'}),
  'plate-demo-v1',5,'greenhouse_bloom',{journey:'reset',factRoute:'reset',tags:['reset','resource'],minDecisions:2},20261204,6);
export function skyRun(){
  const {room,startFact}=bellsRun();
  const won=replay(room,findPlayableSolution(room,startFact).actions,startFact).state;
  const box=captureFact(room,won,room.memoryFacts.at(-1).id);
  return demoRun(c=>skyPuzzle(c,{site:0,direct:'power',spare:0,returnDock:false}),
    'sky-demo-v1',4,box,{tags:['timed','ordering'],requiresTimeWindow:true,minDecisions:2},20261204,5);
}
export const bellsRun=()=>demoRun(bellsPuzzle,'bells-demo-v1',5,'resource_power',
  {factRoute:'timed',reserve:'sprint',useBells:true,tags:['timed','resource'],requiresTimeWindow:true,minDecisions:2},20261204,4);
export const shiftRun=()=>demoRun(c=>shiftPuzzle(c,{order:'312',goal:11,stop:0}),
  'shift-demo-v1',7,'resource_power',
  {factRoute:'timed',reserve:'sprint',tags:['timed','resource'],requiresTimeWindow:true,minDecisions:2},20261204,9);
export const tramRun=()=>demoRun(tramPuzzle,'tram-demo-v1',4,'resource_power',
  {factRoute:'timed',reserve:'sprint',tags:['timed','resource'],requiresTimeWindow:true,minDecisions:2},20261204,4);
export const tideRun=()=>demoRun(placed(tideLockPuzzle),'tide-demo-v1',4,'resource_water',
  {tags:['reset','resource'],minDecisions:2});
export const gardenRun=seed=>demoRun(placed(gardenPuzzle),'garden-demo-v1',4,'resource_water',
  {factRoute:'exchange',tags:['exchange','resource'],minDecisions:2},seed);
export const pollenRun=()=>flowerRun(20261204);
export async function prismRun(){
  const initial=seedlingRun();
  const advance=(run,id)=>{
    const remembered=captureFact(run.room,run.current,id);
    return advanceRun(run,{protocolVersion:2,qualityVersion:1,index:run.index+1,seed:run.seed,
      remembered,phrase:factSentence(remembered),director:{version:1,mode:'auto'},generationMode:'offline'},
      {generateOffline:body=>generateRoom(body)});
  };
  const {level,nextRun:shore}=await advance(initial,'resource_water');
  shore.current=replay(shore.room,level.solution,shore.startFact).state;
  return (await advance(shore,level.quality.beacon.light)).nextRun;
}
export const ferryRun=()=>demoRun(ferryPuzzle,'ferry-demo-v1',4,'resource_water',
  {factRoute:'spatial',tags:['spatial','resource'],minDecisions:2});
export const harborRun=()=>demoRun(ferryPuzzle,'harbor-demo-v1',4,'resource_water',
  {factRoute:'spatial',tags:['spatial','resource'],minDecisions:2},20261226,3);
export const rainRun=()=>cargoRun('water');
export const auroraRun=()=>cargoRun('power');
async function cargoRun(field){
  const run=ferryRun(),{room,startFact,seed}=run;
  const exit={...room.exit,when:[...room.exit.when,[field,'=',3]]};
  const full=findSolution({...room,exit},startFact);
  run.current=replay(room,full.actions,startFact).state;
  const remembered=captureFact(room,run.current,'resource_'+field);
  const {nextRun}=await advanceRun(run,{protocolVersion:2,qualityVersion:1,index:run.index+1,seed,
    remembered,phrase:factSentence(remembered),director:{version:1,mode:'auto'},generationMode:'offline'},
    {generateOffline:body=>generateRoom(body)});
  return nextRun;
}
export const winterRun=()=>flowerRun(29011);
async function flowerRun(seed){
  const run=gardenRun(seed),{room,startFact,verification}=run;
  run.current=replay(room,findPlayableSolution(room,startFact).actions,startFact).state;
  const remembered=captureFact(room,run.current,verification.factProof.next.definitionId);
  const {nextRun}=await advanceRun(run,{protocolVersion:2,qualityVersion:1,index:run.index+1,seed,
    remembered,phrase:factSentence(remembered),director:{version:1,mode:'auto'},generationMode:'offline'},
    {generateOffline:body=>generateRoom(body)});
  return nextRun;
}
function demoRun(build,promptVersion,minInteractions,carry='greenhouse_bloom',challenge,seed=20261204,index=1){
  const remembered=typeof carry==='string'?
    captureFact(greenhouse,replay(greenhouse,findPlayableSolution(greenhouse).actions).state,carry):carry;
  const context={index,seed,remembered};
  const plan=compilePuzzle(build(context),context);
  const assets=proceduralDrawings(plan.briefs,context);
  const checked=checkDraft({...plan.room,assets},remembered,[],{protocolVersion:2,library:plan.library,
    plan:{technique:'generated',requireMemory:Boolean(challenge?.factRoute||challenge?.tags.includes('reset'))}});
  const {room,solution,impact,factProof,assetProof,signature}=checked;
  const target=challenge??{tags:['routing',carry==='resource_power'?'resource':'exchange'],
    requiresReversibleRouting:true,requiresTimeWindow:build===placeEcho};
  const quality=reviewPuzzle(room,remembered,solution,{target:{...target,minInteractions}});
  const verification=projectVerification({source:'offline',qualityVersion:1,quality,brief:plan.brief,
    ...(target.factRoute?{factRoute:target.factRoute}:{}),
    ...(target.reserve?{reserve:target.reserve}:{}),
    provenance:{source:'offline',model:null,promptVersion},design:plan.program,
    impact,factProof,assetProof,attempts:[],collaboration:[]});
  return {formatVersion:2,index,seed,room,current:makeState(room,remembered),
    startFact:remembered,entryPhrase:factSentence(remembered),latestPhrase:'',
    recent:[signature],puzzleHistory:[puzzleHistoryEntry(quality,plan.brief,room,remembered)],undoHistory:[],
    verification,assetLibrary:room.assets,greenhouseExit:null,resetRecord:null};
}
