// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle} from '../../app/game/puzzle-program.mjs';
import {validateRoom} from '../../app/game/schema.mjs';
import {puzzleFact} from './puzzle-fixtures.mjs';
import {deviceRecipe} from './facts-fixtures.mjs';
const pair=(zh,en)=>({zh,en});
export function resetProgram(){
  const action=(when,set,add,zh,en)=>({when,set,add,text:pair(zh,en)});
  return {programVersion:1,title:pair('蓄能回声室','Stored echo room'),
    intro:pair('用保留的开花状态蓄满水，再留下水位恢复电池，完成调谐。','Use the carried bloom to fill the tank, retain its water while restoring the battery, then tune the echo.'),
    challenge:pair('蓄水消耗全部电量。选择重置时保留的真实状态，让水和电在同一轮相遇。','Filling spends all power. Choose the true fact that lets water and power meet after a reset.'),
    resources:{water:0,power:3},fields:{primed:{start:0,max:1},built:{start:0,max:1},ready:{start:0,max:1}},layout:'open',
    devices:[
      {key:'collector',kind:'pump',label:pair('回声蓄水器','Echo reservoir'),hint:pair('开花时用全部电量蓄满水。','With a bloom, spend all power to fill the tank.'),stateField:'primed',
        actions:[action([['memory','=',1],['power','=',3],['water','=',0]],{water:3,power:0,primed:1},{},'水满了，电量耗尽。','Water is full; power is empty.')]},
      {key:'workshop',kind:'console',label:pair('回声调谐台','Echo tuner'),hint:pair('满水和满电时，消耗一格电完成调谐。','With full water and power, spend one power to tune.'),stateField:'built',
        actions:[action([['water','=',3],['power','=',3],['built','=',0]],{built:1},{power:-1},'调谐完成。','Tuning complete.')]},
      {key:'output',kind:'lock',label:pair('回声封印','Echo seal'),hint:pair('调谐后用两格电开启封印。','After tuning, spend two power to open the seal.'),stateField:'ready',
        actions:[action([['built','=',1],['power','>=',2],['ready','=',0]],{ready:1},{power:-2},'封印开启。','The seal opens.')]}
    ],exit:[['ready','=',1]],outgoing:{device:'output',field:'ready',property:'unlocked',label:pair('回声封印状态','Echo seal state'),
      statements:{zh:['回声封印尚未开启','回声封印已经开启'],en:['The echo seal is closed.','The echo seal is open.']}}};
}
export function resetRoom(){const fact=puzzleFact(),plan=compilePuzzle(resetProgram(),{index:1,seed:7,remembered:fact});
  return validateRoom({...plan.room,assets:Object.fromEntries(Object.keys(plan.briefs).map(kind=>[kind,deviceRecipe]))},{library:plan.library});}
