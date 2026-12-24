// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { findPlayableSolution, isBeside, makeState, restoreFact, testConditions } from '../game/engine.mjs';
import { CARRY_FIELDS, validateCarriedFact } from '../game/schema.mjs';
import {bindFact,assertInheritance} from '../game/facts.mjs';
import {translate} from '../game/i18n.mjs';
import {atBeaconChoice} from './beacon-guide.mjs';

export const EXIT_MARKER = ':exit';

const greenhouseVerbs = { pump: '启动灌水泵', lamp: '打开育苗灯' };

function objectAction(room, state, object) {
  if (!isBeside(state, object.at)) {
    return { type: 'walk', at: object.at, adjacent: true, label: '走到' + object.label + '旁' };
  }
  const ready = object.actions.some(action => testConditions(action.when, state.values));
  if (!ready) return null;
  const verb = room.technique === 'greenhouse' ? greenhouseVerbs[object.id] : null;
  return { type: 'operate', id: object.id, label: verb ?? ('操作' + object.label) };
}

function walkToExit(room) {
  return { type: 'walk', at: room.exit.at, adjacent: false, label: '走到出口' };
}

export function missionFor(room, state) {
  const greenhouse = room.technique === 'greenhouse';
  if (state.won) {
    return {
      step: greenhouse ? 4 : null, target: EXIT_MARKER, title: greenhouse ? '温室已通关' : '本关已通关',
      description: greenhouse ? '选一句真实的事实作为下一关的起点。水位、电量或幼苗开花状态，将影响下一关。' :
        '选一句真实的状态带到下一关。新的房间会从这条事实开始。',
      action: { type: 'focus-memory', label: '选择下一关的记忆' }
    };
  }
  const exitOpen = testConditions(room.exit.when, state.values);
  if (exitOpen) {
    return {
      step: greenhouse ? 3 : null, target: EXIT_MARKER,
      title: greenhouse ? '幼苗开花了' : '出口已经打开',
      description: room.technique === 'bridge' ? '走到对岸的出口。人在近岸、桥已落下时，可以再次升桥。' :
        '出口已经打开，走到出口即可过关。', action: walkToExit(room)
    };
  }
  if (room.technique === 'bridge') {
    const gate = room.objects.find(object => room.assets[object.kind]?.role === 'bridge');
    return { step: null, target: state.turn === 0 ? gate?.id ?? null : null,
      title: '走到水道对岸', description: room.intro, action: null };
  }
  if (!greenhouse) {
    return { step: null, target: null, title: '打开出口', description: room.exit.hint, action: null };
  }

  const { water, power } = state.values;
  if (power === 0) {
    const full = water === 3;
    return {
      step: full ? 1 : 0, target: full ? 'tank' : 'battery',
      title: full ? '水满了，灯却没电' : '先恢复电池',
      description: full ? '把满水位写成一句话。重置后水位会留下，电池会回到满电。' :
        '电池已经没电。记住当前水位再重置，电池就会恢复到满电。',
      action: { type: 'remember-water', label: full ? '记住「水箱是满的」' : '保留水位，恢复电池' }
    };
  }

  const full = water === 3;
  const id = full ? 'lamp' : 'pump';
  const object = room.objects.find(candidate => candidate.id === id);
  return {
    step: full ? 2 : 0, target: object?.id ?? null,
    title: full ? '点亮育苗灯' : '先灌满水箱',
    description: full ? '水留下了，电池也有电了。打开育苗灯，让幼苗开花。' :
      '灌水泵会灌满水箱，同时用光整块电池。',
    action: object ? objectAction(room, state, object) : null
  };
}

function greenhouseDevice(object, values) {
  const { water, power, bloom } = values;
  switch (object.id) {
    case 'pump':
      if (water === 3) return { status: '已经灌满', description: '水箱已经有 3 格水，可以把水位写成一句话。' };
      if (power === 0) return { status: '需要电量', description: '记住当前水位再重置，可以恢复电量。' };
      return { status: '可启动', description: '启动后，水量升到 3 / 3，电量降到 0 / 3。' };
    case 'lamp':
      if (bloom) return { status: '已点亮', description: '幼苗已经开花，出口已打开。' };
      if (water < 3) return { status: '需要满水', description: '点灯要同时满足满水和有电。先让水箱灌满。' };
      if (power === 0) return { status: '需要电量', description: '水已经够了。保留水位并重置，就能给灯恢复电力。' };
      return { status: '可点亮', description: '水和电都够了。打开灯，幼苗就会开花。' };
    case 'tank':
      return { status: water === 3 ? '已灌满' : '水量 ' + water + ' / 3',
        description: '现在水箱有 ' + water + ' 格水。水位可以跨过重置。' };
    case 'battery':
      return { status: power ? '电量 ' + power + ' / 3' : '已耗尽',
        description: '现在电池有 ' + power + ' 格电。保留水位时，重置会恢复 3 格电。' };
    case 'flower':
      return { status: bloom ? '已开花' : '未开花', description: '有充足的水和光时，幼苗会开花并打开出口。' };
    default:
      return null;
  }
}

export function inspectMarker(room, state, id) {
  if (id === EXIT_MARKER) {
    const open = testConditions(room.exit.when, state.values);
    return {
      name: '出口', status: state.won ? '已抵达' : open ? '已开启' : '锁定',
      tone: open ? 'ready' : 'blocked',
      description: open ? '达到出口条件。走到这里即可离开房间。' : room.exit.hint,
      action: open && !state.won ? walkToExit(room) : null
    };
  }
  const object = room.objects.find(candidate => candidate.id === id);
  if (!object) return { name: '设备详情', description: '选择地图上的设备，查看它的用途和操作条件。' };
  const interactive = object.actions.length > 0;
  const ready = interactive && object.actions.some(action => testConditions(action.when, state.values));
  const detail = (room.technique === 'greenhouse' && greenhouseDevice(object, state.values)) || {
    status: object.stateField ? (state.values[object.stateField] === 1 ? '已启动' : '未启动') :
      object.visualWhen && testConditions(object.visualWhen, state.values) ? '已启动' :
      interactive ? (ready ? '可操作' : '条件未满足') : '可查看',
    description: object.hint
  };
  return {
    name: object.label, ...detail, tone: ready ? 'ready' : interactive ? 'blocked' : 'neutral',
    action: interactive && !state.won ? objectAction(room, state, object) : null
  };
}

export function previewChanges(room, state, fact) {
  const after = makeState(room, fact).values;
  return Object.entries(CARRY_FIELDS).map(([field, definition]) => ({
    field, label: definition.label, before: state.values[field], after: after[field],
    max: definition.max, retained: field === (fact.definition?.field ?? fact.field)
  }));
}

export function previewFactChange(room, state, fact) {
  const {field,value} = bindFact(room, fact);
  return {before: structuredClone(state),after: restoreFact(room,state,fact),kept: {field,value},
    restored: Object.keys(room.fields).filter(key=>key!==field)};
}

export function factImpactText(room, proof, locale = 'zh-CN') {
  if (!Number.isInteger(proof?.difference?.step)) return '';
  const t = value => translate(value,locale,room);
  const next = room.memoryFacts?.find(definition=>definition.id===proof.next?.definitionId);
  const sentence = next?.statements[proof.next.value];
  return locale === 'en' ? 'Step ' + proof.difference.step + ': ' + t(proof.difference.action) +
    '. Kept: ' + t(proof.difference.kept) + ' Without: ' + t(proof.difference.removed) +
    (next ? ' Step ' + proof.next.step + ' creates the next fact: ' + t(sentence) : '') :
    '第 ' + proof.difference.step + ' 步：' + proof.difference.action + '。保留：' + proof.difference.kept +
    ' 取掉：' + proof.difference.removed + (next ? ' 第 ' + proof.next.step + ' 步产生下一条事实：' + sentence : '');
}

function plateResetAdvice(v,plate){
  if(v?.water===3)return ['取消重置，或保留满水重置后再去 8 号装片。','Cancel or keep full water and load the plate at #8.'];
  if(v?.power===3)return ['取消重置，或保留满电重置后再去 8 号装片。','Cancel or keep full charge and load the plate at #8.'];
  if(v?.[plate.carrier])return ['返回，先去 3 号曝光，再保留满格的那项。','Go back. Expose at #3 and keep the full reserve.'];
  return ['底片已丢失，请重开本关。','The plate is lost. Restart this room.'];
}

function yardResetAdvice(room,v,{fields:f}){
  if(v[f.order])return v[f.sent]
    ? ['取消重置，直接走向出口。','Cancel and walk to the open exit.']
    : ['取消重置，继续调整车厢。','Cancel and keep arranging the cars.'];
  const ticket=room.objects[2].actions.findIndex(a=>testConditions(a.when,v));
  if(ticket===0)return ['取消重置，先到 3 号领单。','Cancel and get orders at #3 first.'];
  if(ticket>0)return ['取消重置，回 3 号装车。','Cancel and load your order at #3.'];
  if(!v[f.sent]&&v.water===3)return ['取消后，保留水量或电量领取货单。','Cancel and keep water or charge to pick an order.'];
  return ['货单已丢失，请重开本关。','Orders lost. Restart this room.'];
}

function hourglassResetAdvice(room,values,fields){
  if(values[fields.done])return ['取消重置，直接走向出口。','Cancel and walk to the exit.'];
  if(values[fields.home])return ['取消重置继续，或等任一倒计时结束后回原站免费重试。','Cancel to continue. After either clock runs out, retry at your station for free.'];
  const ready=n=>room.objects[n-1].actions.some(a=>testConditions(a.when,values));
  if(ready(3))return ['取消重置，先去 3 号分砂。','Cancel and split the sand at #3 first.'];
  for(const n of [5,6])if(ready(n))return ['取消重置，去 '+n+' 号出发。','Cancel and depart from #'+n+'.'];
  if(values.water===3&&!values[fields.flipped])return ['返回改选水量或电量。','Go back and keep water or charge.'];
  return ['重开本关可恢复分砂器。','Restart the room to recover the splitter.'];
}

export function resetWarning(room,fact,verification,language,maxStates=2400,current,flight,plate,comet,yard,hourglass) {
  const {status}=findPlayableSolution(room,fact,{maxStates});
  if(status==='solved')return null;
  if(status==='budget')return language==='en'
    ?'The preview could not verify a win after this reset. Go back if you want to keep playing from here.'
    :'预览暂时无法确认重置后能否通关。可以返回继续当前进度。';
  const advice=hourglass&&current
    ? hourglassResetAdvice(room,current.values,hourglass.fields)
    : yard&&current
    ? yardResetAdvice(room,current.values,yard)
    : comet&&current?.values[comet.fields.track]
    ? current.values[comet.fields.shots]<2
      ? ['取消重置继续观测，或去 4 号免费重拍。','Cancel to keep observing or retry for free at #4.']
      : ['取消重置，保留两张照片。','Cancel the reset to keep both photos.']
    : plate
    ? plateResetAdvice(current?.values,plate)
    : flight
    ? current?.values[flight.launcher]===1
      ? ['请取消这次重置，或改为保留 3 号起飞装置的状态。重开本关也能找回它。','Cancel this reset or keep the state of the launcher at #3. Restarting the room also brings it back.']
      : ['起飞装置已失效。请重开本关，恢复 3 号起飞装置。','The launcher is inactive. Restart this room to restore the launcher at #3.']
    : verification?.quality?.cargo
    ? ['可以返回继续当前路线，或重开本关恢复带来的货物。','Go back to continue your route or restart this room to restore the original cargo.']
    : verification?.quality?.ferry
    ? ['返回继续交货，或重开本关恢复通航条件。','Go back to deliver the cargo or restart this room to restore departure access.']
    : verification?.quality?.prism
    ? ['返回取消重置，或重开本关找回灯光。','Cancel this reset or restart the room to recover the light.']
    : verification?.quality?.beacon
    ? current&&atBeaconChoice({room,current,verification})
      ? ['返回改选水量或灯光，也可以重开本关恢复满水。','Go back to choose water or light, or restart the room to restore a full tank.']
      : ['可以返回取消这次重置，或重开本关恢复满水。','Go back to cancel this reset, or restart the room to restore a full tank.']
    : verification?.quality?.pulse
    ? ['返回继续送报，或重开本关恢复满电。','Go back to continue, or restart this room to recover full charge.']
    : verification?.quality?.deviceRoute||verification?.quality?.journey
    ? ['取消重置继续操作，或重开本关找回带来的装置状态。','Cancel the reset or restart the room to recover the original device state.']
    : verification?.quality?.bloomRoute
    ? ['返回继续操作，或重开本关找回带来的花。','Go back to continue, or restart the room to recover the flower.']
    : verification?.reserve==='sprint'
    ? ['取消重置继续送达，或重开本关恢复带来的电量。','Cancel to continue the delivery or restart this room to restore the original charge.']
    : verification?.factRoute==='exchange'
      ? ['返回继续兑换，或重开本关恢复起点。','Go back to keep trading, or restart this room to recover.']
      : ['可以返回改选水量或电量。','Go back and keep water or charge instead.'];
  return language==='en'?'This fact is true, but you cannot win after this reset. '+advice[1]
    :'这句话是真的，但这样重置后无法通关。'+advice[0];
}

export function resetConsequence(room, state, fact, completed = false) {
  if (room.technique !== 'greenhouse') return '角色回到入口，其他设备回到本关起始状态。';
  const { water, power } = restoreFact(room, state, fact).values;
  if (water === 3 && power > 0) {
    return completed ? '水留下了，重置恢复了电。现在两个条件同时成立，可以点灯了。' :
      '确认后，水位会保留，电量会恢复到满电。两项条件同时成立，就可以点灯。';
  }
  if ((fact.definition?.field ?? fact.field) === 'power' && power === 0) {
    return '这句话成立，但保留的是空电量。重置后仍然没电，还要先恢复电池。';
  }
  return '重置后水箱还没满，需要先灌水。每次只能保留一项，其余状态恢复到本关起点。';
}

export function readResetRecord(room, candidate) {
  if (candidate?.roomId !== room.id) return null;
  try {
    const fact = validateCarriedFact(candidate.fact);
    if (fact.version !== 2 && room.technique !== 'greenhouse') return null;
    const field = fact.version === 2 ? assertInheritance(room,fact).field : fact.field;
    const before = {};
    for (const [key, definition] of Object.entries(fact.version === 2 ? room.fields : CARRY_FIELDS)) {
      const value = candidate.before?.[key];
      if (!Number.isInteger(value) || value < 0 || value > definition.max) return null;
      before[key] = value;
    }
    if (before[field] !== fact.value) return null;
    return { roomId: room.id, fact, before };
  } catch {
    return null;
  }
}
