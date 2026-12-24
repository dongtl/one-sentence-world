// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {directorTarget} from '../game/director.mjs';
import {choiceHistory} from './progression.mjs';

// A timer may reward waiting. Different operations on one device need
// not be reversible. Describe only what reviewPuzzle checks on the path.
const pairs={
  'exchange+resource':{
    zh:['水电兑换','用一种资源换另一种，算好能花多少。'],
    en:['Trading reserves','Trade one reserve for the other. How much water or charge can you spare?']},
  'resource+routing':{
    zh:['一机多用','同一台设备有多种操作，留意水电消耗。'],
    en:['Device modes','Use one device in different ways. Watch your water and charge.']},
  'ordering+routing':{
    zh:['分步操控','同一台设备有多种操作，哪一步要先做？'],
    en:['Modes in sequence','Try different actions on one device. Which comes first?']},
  'resource+timed':{
    zh:['倒计时调度','观察倒计时，算好何时消耗水或电。'],
    en:['Timed budgeting','Watch the countdown and plan when to spend water or charge.']},
  'exchange+routing':{
    zh:['多档兑换','试试同一设备的不同操作，再考虑如何兑换水电。'],
    en:['Trading modes','Try different actions on one device. Plan a trade between water and charge.']},
  'ordering+timed':{
    zh:['倒计时联动','根据倒计时安排操作顺序。'],
    en:['Timing a sequence','Watch the countdown to work out the order of actions.']},
  'exchange+ordering':{
    zh:['按序兑换','理清操作顺序，找出该在哪一步兑换水电。'],
    en:['Trading in sequence','Work out the order. When should you trade water or charge?']},
  'reset+resource':{
    zh:['调配与重置','算好水电，关内还要留一句重置。'],
    en:['Budget and reset','Budget water or charge. You must reset with one fact.']},
  'resource+spatial':{
    zh:['开路渡水','规划水电用量，打通水道到对岸。'],
    en:['Open a crossing','Budget water or charge and open a way across the water.']}
};

// Automatic exit offers only. Match the same history (including paired
// choices) and next index that advanceRun sends to the verifier.
export function devicePreview(run,fact,language='zh-CN'){
  if(!run.current.won||fact.definition.type!=='boolean')return null;
  const en=language==='en';
  const target=directorTarget({remembered:fact,seed:run.seed,index:run.index+1,
    history:choiceHistory(run,fact,'auto'),director:{version:1,mode:'auto'}});
  if(target.usesPrism){
    return {label:en?'Twin prism':'双面棱镜',description:en?
      'Aim this lighthouse with linked mirrors. Choose which face lights first.':'用联动镜引导灯光，选择棱镜先从哪一面收光。'};
  }
  if(target.usesBloom){
    const timed=target.factRoute==='timed';
    return {label:en?(timed?'Pollination':'Overwintering'):(timed?'限时授粉':'霜夜留种'),
      description:timed?(en?'Gather pollen from this flower and deliver it before it fades.':'从这株花采粉，趁新鲜完成授粉。'):
        (en?'Harvest seeds from this flower. Keep one fact through winter.':'收下种子，靠一句话越冬。')};
  }
  if(target.deviceRoute){
    return target.deviceRoute==='tune'?
      {label:en?'Gear calibration':'换向调校',description:en?'Switch gears and return. No timer.':'换向后回来调节装置，不限时。'}:
      {label:en?'Timed echo':'限时回声',description:en?'Send, switch and return in time.':'发信，换档，赶回来收信。'};
  }
  if(target.journey){
    if(target.journey==='exchange')return {label:en?'Device trade':'装置兑换',
      description:en?'Trade at this device. Finish with more water or more charge.':'用它兑换水电，通关时多留水还是多留电？'};
    if(target.journey==='reset')return {label:en?'Store and reset':'蓄能重置',
      description:en?'Use it to store a reserve. Keep one fact to reset.':'用它蓄能，再留一句重置。'};
    if(target.journey==='spatial')return {label:en?'Open the canal':'开辟水道',
      description:en?'Use it to cross and work on the far bank.':'用它开路，到对岸完成任务。'};
    return {label:en?'Switch workshop':'换向工坊',
      description:en?'Operate it and switch routes to finish.':'用上它，再来回换向完成任务。'};
  }
  const offer=pairs[[...target.tags].sort().join('+')];
  if(!offer)return null;
  const [label,description]=en?offer.en:offer.zh;
  return {label,description};
}
