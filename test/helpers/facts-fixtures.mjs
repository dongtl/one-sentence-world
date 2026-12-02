// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

export const flowerDefinition = {
  id: 'flower_bloom', subjectId: 'seedling_a', property: 'blooming', field: 'bloom',
  objectId: 'flower', type: 'boolean', max: 1, label: '幼苗A开花状态',
  statements: ['这株幼苗还没开花', '这株幼苗已经开花']
};

export function factRoom() {
  return {
    schemaVersion: 2, id: 'fact_chamber', technique: 'circuit', title: '事实实验室',
    intro: '观察两株幼苗。',
    grid: ['#######', '#.....#', '#.....#', '#.....#', '#######'],
    start: [1, 3], exit: { at: [5, 3], when: [['gate', '=', 1]], hint: '打开门闩后离开。' },
    fields: { water: { start: 0, max: 3 }, power: { start: 3, max: 3 },
      bloom: { start: 0, max: 1 }, other_bloom: { start: 1, max: 1 }, gate: { start: 0, max: 1 } },
    objects: [
      { id: 'flower', kind: 'plant', at: [2, 1], label: '幼苗A', hint: '左侧幼苗的状态。', stateField: 'bloom', actions: [] },
      { id: 'flower_b', kind: 'plant', at: [4, 1], label: '幼苗B', hint: '右侧幼苗的状态。', stateField: 'other_bloom', actions: [] },
      { id: 'gate', kind: 'lock', at: [3, 2], label: '门闩', hint: '需要左侧幼苗开花。', stateField: 'gate',
        actions: [{ when: [['bloom', '=', 1]], set: { gate: 1 }, add: {}, text: '门闩已经打开。' }] }
    ],
    memoryFacts: [structuredClone(flowerDefinition), {
      id: 'other_bloom', subjectId: 'seedling_b', property: 'blooming', field: 'other_bloom',
      objectId: 'flower_b', type: 'boolean', max: 1, label: '幼苗B开花状态',
      statements: ['另一株幼苗还没开花', '另一株幼苗已经开花']
    }],
    translations: { en: {
      '事实实验室': 'Fact chamber', '观察两株幼苗。': 'Observe the two seedlings.',
      '打开门闩后离开。': 'Unlock the latch, then leave.', '幼苗A': 'Seedling A', '幼苗B': 'Seedling B',
      '左侧幼苗的状态。': 'The left seedling’s state.', '右侧幼苗的状态。': 'The right seedling’s state.',
      '门闩': 'Latch', '需要左侧幼苗开花。': 'The left seedling must bloom.', '门闩已经打开。': 'The latch is unlocked.',
      '幼苗A开花状态': 'Seedling A bloom', '幼苗B开花状态': 'Seedling B bloom',
      '这株幼苗还没开花': 'This seedling has not bloomed.', '这株幼苗已经开花': 'This seedling is blooming.',
      '另一株幼苗还没开花': 'The other seedling has not bloomed.', '另一株幼苗已经开花': 'The other seedling is blooming.'
    } }
  };
}

export const deviceRecipe = {
  role: 'control', idle: [['rect', 10, 10, 20, 20, 'steel']],
  active: [['rect', 10, 10, 20, 20, 'lime']]
};

export function waitingRoom() {
  return {schemaVersion:2,id:'waiting_chamber',technique:'generated',title:'计时等待间',intro:'启动计时器，等两回合后解锁。',
    grid:['#####','~..##','..###','#####'],start:[1,1],
    exit:{at:[0,2],when:[['unlocked','=',1]],hint:'计时结束后解锁门闩。'},
    fields:{water:{start:0,max:3},power:{start:3,max:3},clock:{start:0,max:2},signal:{start:0,max:1},unlocked:{start:0,max:1}},
    timers:['clock'],water:[['unlocked','=',1]],assets:{waiting_device:deviceRecipe},
    objects:[{id:'timer',kind:'waiting_device',at:[1,2],label:'计时器',hint:'满水时启动，原地等两回合。',stateField:'signal',visualWhen:[['signal','=',1]],
      actions:[{when:[['water','=',3],['signal','=',0]],set:{clock:2,signal:1},text:'计时已启动。'}]},
    {id:'latch',kind:'lock',at:[2,1],label:'门闩',hint:'计时归零后解锁。',stateField:'unlocked',
      actions:[{when:[['signal','=',1],['clock','=',0],['unlocked','=',0]],set:{unlocked:1},text:'门闩已经解锁。'}]}],
    memoryFacts:[{id:'waiting_unlocked',subjectId:'waiting_latch',property:'unlocked',field:'unlocked',objectId:'latch',type:'boolean',max:1,
      label:'门闩状态',statements:['门闩尚未解锁','门闩已经解锁']}],translations:{en:{
      '计时等待间':'Waiting chamber','启动计时器，等两回合后解锁。':'Start the timer, wait two turns, then unlock the latch.',
      '计时结束后解锁门闩。':'Unlock the latch after the countdown.','计时器':'Timer','满水时启动，原地等两回合。':'Start with full water, then wait two turns.',
      '计时已启动。':'Timer started.','门闩':'Latch','计时归零后解锁。':'Unlock after the timer reaches zero.',
      '门闩状态':'Latch state','门闩尚未解锁':'The latch is locked.','门闩已经解锁':'The latch is unlocked.',
      '门闩已经解锁。':'The latch is unlocked.'}}};
}
