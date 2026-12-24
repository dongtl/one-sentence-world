// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Nested, typed projections also apply to rejected/untrusted model proposals.
import {validateRoom,validateCarriedFact} from './schema.mjs';
import {readPuzzleHistory,readInteractionPattern} from './puzzle-quality.mjs';
import {roomTexts} from './i18n.mjs';
import {readDirectorContract,readFactRoute} from './director.mjs';
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const text=(max=2048)=>value=>typeof value==='string'?value.slice(0,max):undefined;
const number=value=>Number.isFinite(value)?value:undefined;
const integer=value=>Number.isInteger(value)?value:undefined;
const boolean=value=>typeof value==='boolean'?value:undefined;
const deviceRoute=value=>['tune','echo'].includes(value)?value:undefined;
const journey=value=>['reset','spatial','routing','exchange'].includes(value)?value:undefined;
const reserve=value=>['mix','sprint'].includes(value)?value:undefined;
const nullable=project=>value=>value===null?null:project(value);
const array=(project,max=128)=>value=>Array.isArray(value)?value.slice(0,max).map(project).filter(item=>item!==undefined):undefined;
const shape=spec=>value=>object(value)?Object.fromEntries(Object.entries(spec).flatMap(([key,project])=>{
  if(!Object.hasOwn(value,key))return [];const item=project(value[key]);return item===undefined?[]:[[key,item]];
})):undefined;
const dictionary=project=>value=>object(value)?Object.fromEntries(Object.entries(value).slice(0,64).flatMap(([key,item])=>{
  if(!/^[a-z][a-z0-9_]{0,35}$/i.test(key)||['__proto__','constructor','prototype'].includes(key.toLowerCase()))return [];
  const result=project(item);return result===undefined?[]:[[key,result]];
})):undefined;
const pair=shape({zh:text(640),en:text(640)}),values=dictionary(integer),position=array(integer,2);
const condition=value=>Array.isArray(value)?[text(36)(value[0]),text(2)(value[1]),integer(value[2])]:
  shape({field:text(36),op:text(2),value:integer})(value);
const conditions=array(condition,16);
const action=shape({when:conditions,set:values,add:values,text:pair});
export const projectProgram=shape({programVersion:integer,title:pair,intro:pair,challenge:pair,
  resources:shape({water:integer,power:integer}),fields:dictionary(shape({start:integer,max:integer,label:pair})),
  devices:array(shape({key:text(36),kind:text(36),label:pair,hint:pair,stateField:text(36),at:position,actions:array(action,4)}),6),
  exit:conditions,outgoing:shape({device:text(36),field:text(36),property:text(36),label:pair,
    statements:shape({zh:array(text(120),2),en:array(text(240),2)})}),timers:array(text(36),2),layout:text(12),terrainWhen:conditions});
const provenance=shape({source:text(12),model:nullable(text(120)),promptVersion:text(64)});
const attempts=array(shape({source:text(12),accepted:boolean,reason:text(900),reasonEn:text(900)}));
const stages=array(shape({stage:text(16),status:text(16),attempt:integer,seq:integer,elapsedMs:number,
  subject:text(64),label:text(120),labelEn:text(240),detail:text(1200),detailEn:text(1200)}));
const brief=shape({title:pair,goal:pair,challenge:pair});
const difference=shape({step:integer,action:text(240),kept:text(640),removed:text(640)});
const choice=shape({values,area:text(32),options:array(shape({objectId:text(64),operation:integer,from:position,before:values,
  travel:array(shape({type:text(12),dx:integer,dy:integer}),64),canWin:boolean,remainingInteractions:nullable(integer),after:values,resetField:text(64)}),6)});
const reserves=shape({water:integer,power:integer});
const dispatch=shape({cost:integer,water:integer,power:integer});
const quality=shape({version:integer,exhaustive:boolean,states:integer,interactions:integer,decisions:integer,
  bells:shape({clock:text(64),wound:text(64),blue:text(64),gold:text(64),done:text(64),low:integer,high:integer,length:integer}),
  sprint:boolean,kiln:shape({dial:text(64),lit:text(64),period:integer,blue:integer,gold:integer,waterMark:integer,powerMark:integer}),
  tradeFinishes:shape({water:reserves,power:reserves}),bloomRoute:value=>['timed','reset'].includes(value)?value:undefined,
  ferry:shape({water:text(64),power:text(64)}),
  pulse:shape({turns:integer,direct:dispatch,relay:dispatch}),
  beacon:shape({water:integer,light:text(64)}),
  prism:shape({ray:text(64)}),deviceRoute,journey,
  cargo:shape({field:id=>['water','power'].includes(id)?id:undefined,express:text(64),manual:text(64),
    manualTurns:integer,expressTurns:integer,savings:array(integer,2)}),
  choiceWitness:nullable(choice),choiceSamples:array(choice,8),tags:array(text(16),8),mechanics:text(16),strategy:text(16),pattern:readInteractionPattern,
  tier:integer,minInteractions:integer,timers:integer,reversibleRoutes:integer,raceWindows:integer,dependencyDepth:integer,productionChain:boolean,
  resets:integer,resetRequired:boolean,resetAnalysis:text(12),family:text(16)});
const impact=shape({type:text(16),moves:integer,baselineMoves:nullable(integer),difference});
const factBinding=shape({definitionId:text(64),subjectId:text(64),objectId:nullable(text(64)),field:text(64),value:integer,step:integer});
const factProof=shape({carried:factBinding,next:nullable(factBinding),difference});
const assetProof=array(shape({kind:text(64),label:text(120),step:integer,mode:text(16),wasActive:boolean,active:boolean,opensCrossing:boolean}),3);
export const projectVerification=shape({source:text(12),provenance,qualityVersion:integer,quality,brief,design:projectProgram,director:readDirectorContract,
  factRoute:readFactRoute,reserve,impact,factProof,assetProof,diagnosticId:nullable(text(64)),diagnosticSaved:nullable(boolean),attempts,collaboration:stages});
export function projectRoom(value){try{const room=validateRoom(value);if(room.translations)room.translations.en=Object.fromEntries(roomTexts(room)
  .filter(key=>Object.hasOwn(room.translations.en,key)).map(key=>[key,room.translations.en[key]]));return room;}catch{return undefined;}}
export function projectFact(value){try{const fact=validateCarriedFact(value);if(fact.translations){const keys=[fact.subject?.label,fact.definition.label,...fact.definition.statements];
  fact.translations.en=Object.fromEntries(keys.filter(key=>key&&Object.hasOwn(fact.translations.en,key)).map(key=>[key,fact.translations.en[key]]));}return fact;}catch{return undefined;}}
export const projectGenerationRecord=shape({id:nullable(text(64)),index:integer,seed:integer,qualityVersion:integer,director:readDirectorContract,
  source:text(12),model:nullable(text(120)),target:shape({tier:integer,tags:array(text(16),5),minInteractions:integer,minDecisions:integer,requiresReversibleRouting:boolean,requiresTimeWindow:boolean,noTimers:boolean,factRoute:readFactRoute,usesBloom:boolean,usesPulse:boolean,preferFerry:boolean,
    usesPrism:boolean,deviceRoute,journey,reserve,useKiln:boolean,useBells:boolean,crossing:value=>['beacon','ferry'].includes(value)?value:undefined}),
  history:readPuzzleHistory,remembered:projectFact,brief:nullable(brief),quality:nullable(quality),
  programs:array(shape({attempt:integer,program:projectProgram,compiled:boolean,rejection:text(900)}),4),
  design:nullable(projectProgram),room:nullable(projectRoom),attempts,searchFailures:array(shape({attempt:integer,reason:text(900)}),512),
  stages,error:nullable(text(1200))});
