// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { validateRoom, validateCarriedFact } from './schema.mjs';
import { factSentence } from './facts.mjs';

const checkerPositions = [[3, 1], [3, 3], [2, 4], [3, 5], [5, 5], [6, 4], [5, 3], [5, 1]];
const latchPositions = [[6, 1], [6, 3], [7, 4], [6, 5]];

function allocate(base, reserved) {
  let id = base;
  let suffix = 2;
  while (reserved.has(id)) id = base + '_' + suffix++;
  reserved.add(id);
  return id;
}

function controlRecipe(variant) {
  const x = 4 + 2 * (variant % 8);
  const width = 16 + 4 * Math.floor(variant / 8);
  return { role: 'control',
    idle: [['rect', x, 18, width, 24, 'steel'], ['ellipse', 24, 8, 12, 12, 'amber']],
    active: [['rect', x, 18, width, 24, 'lime'], ['ellipse', 20, 4, 20, 20, 'ivory']] };
}

export function namespaceNewFacts(room, {index, seed, remembered}) {
  if (!room || !Array.isArray(room.memoryFacts) || room.memoryFacts.length > 4) return room;
  const incoming = remembered?.version === 2 && remembered.definition.type === 'boolean' ? remembered.definition : null;
  const reservedIds = new Set(incoming ? [incoming.id] : []);
  const reservedSubjects = new Set(incoming ? [incoming.subjectId] : []);
  let ordinal = 0;
  const namespace = seed.toString(36) + '_' + index.toString(36);
  return { ...room, memoryFacts: room.memoryFacts.map(definition => {
    if (!definition || definition.type !== 'boolean' || (incoming &&
        definition.field === incoming.field && definition.objectId === incoming.objectId)) return definition;
    const suffix = ordinal++;
    return { ...definition, id: allocate('f_' + namespace + '_' + suffix, reservedIds),
      subjectId: allocate('d_' + namespace + '_' + suffix, reservedSubjects) };
  }) };
}

export function buildGenericDraft({ index, seed, remembered, attempt = 0, library = {} }) {
  if (!Number.isInteger(index) || index < 1 || index > 1000000 || !Number.isInteger(seed) || seed < 0 ||
      seed > 0xffffffff || !Number.isInteger(attempt) || attempt < 0 || attempt > 7) throw new Error('通用关卡参数无效');
  const token = validateCarriedFact(remembered);
  if (token.version !== 2) throw new Error('通用关卡需要完整事实');
  const incoming = token.definition;
  const binary = incoming.type === 'boolean';
  const pollen = binary && incoming.property === 'blooming' && token.value === 1;
  const variant = ((seed % 32) + index * 7 + attempt * 3) % 32;
  const suffix = index.toString(36);
  const namespace = seed.toString(36) + '_' + suffix;
  const fields = { water: {start: 0, max: 3}, power: {start: 3, max: 3} };
  fields[incoming.field] = { start: token.value === 0 ? 1 : 0, max: incoming.max };
  const usedFields = new Set(Object.keys(fields));
  const signal = allocate('signal_' + suffix, usedFields);
  const unlocked = allocate('state_' + suffix, usedFields);
  fields[signal] = {start: 0, max: 1};
  fields[unlocked] = {start: 0, max: 1};
  const reserved = new Set(binary ? [incoming.objectId] : []);
  const checkerId = allocate('check_' + suffix, reserved);
  const latchId = allocate('latch_' + suffix, reserved);
  const waterId = allocate('tank_' + suffix, reserved);
  const powerId = allocate('battery_' + suffix, reserved);
  const nextId = allocate('f_' + namespace, new Set([incoming.id]));
  const subjectId = allocate('d_' + namespace, new Set([incoming.subjectId]));
  let latchLabel = '门闩 ' + index;
  if (token.subject?.label === latchLabel) latchLabel += '（新）';
  const latchLabelEn = 'Latch ' + index + (latchLabel.endsWith('（新）') ? ' (new)' : '');
  const next = { id: nextId, subjectId, property: 'unlocked', field: unlocked,
    objectId: latchId, type: 'boolean', max: 1, label: latchLabel + '的锁定状态',
    statements: [latchLabel + '尚未解锁', latchLabel + '已经解锁'] };
  const checkerLabel = pollen ? '传粉风机' : '状态检测器';
  const checkerLabelEn = pollen ? 'Pollen fan' : 'State verifier';
  const selected = factSentence(token);
  const selectedEn = factSentence(token, 'en');
  const fullHint = '需要「' + selected + '」，操作后发出信号。';
  const fullHintEn = 'Requires “' + selectedEn + '”. Operate it to send a signal.';
  const shortHint = fullHint.length > 120 || fullHintEn.length > 240;
  const checkerHint = shortHint ? '需要保留的事实成立，操作后发出信号。' : fullHint;
  const latchHint = '先操作' + checkerLabel + '，再操作这枚门闩。';
  const title = pollen ? '风媒花廊' : '状态接力间 ' + index;
  const intro = pollen ? '让风机把花粉送到感应器，再解锁出口。' : '验证你保留的状态，再解锁下一枚门闩。';
  const en = { ...token.translations.en,
    [title]: pollen ? 'Pollen corridor' : 'State relay room ' + index,
    [intro]: pollen ? 'Send pollen to the sensor with the fan, then unlock the exit.' :
      'Verify the state you kept, then unlock the next latch.',
    [checkerLabel]: checkerLabelEn, [checkerHint]: shortHint ? 'Requires the inherited fact. Operate to send a signal.' : fullHintEn,
    [latchLabel]: latchLabelEn, [latchHint]: 'Use the ' + checkerLabelEn.toLowerCase() + ', then operate this latch.',
    [next.label]: latchLabelEn + ' lock state',
    [next.statements[0]]: latchLabelEn + ' is locked.', [next.statements[1]]: latchLabelEn + ' is unlocked.',
    '水箱': 'Water tank', '电池': 'Battery', '查看当前水量。': 'Inspect the current water level.',
    '查看当前电量。': 'Inspect the current battery charge.',
    '这件对象随你保留的事实来到这里。': 'This object arrived with the fact you kept.',
    '信号已经发出。': 'The signal has been sent.', '解锁门闩后走到出口。': 'Unlock the latch, then reach the exit.'
  };
  const assets = {};
  const reused = index > 1 && index % 3 !== 0 ? Object.entries(library).find(([kind, recipe]) =>
    kind !== token.subject?.kind && recipe.role === 'control') : null;
  const kind = reused?.[0] ?? 'device_' + suffix + '_' + seed.toString(36) + '_' + attempt;
  assets[kind] = reused?.[1] ?? controlRecipe(variant);
  const objects = [];
  if (binary) {
    if (token.subject.recipe) assets[token.subject.kind] = structuredClone(token.subject.recipe);
    objects.push({id: incoming.objectId, kind: token.subject.kind, at: [1, 1], label: token.subject.label,
      hint: '这件对象随你保留的事实来到这里。', actions: [], stateField: incoming.field,
      ...(token.subject.recipe ? {visualWhen: [[incoming.field, '=', 1]]} : {})});
  }
  objects.push(
    {id: waterId, kind: 'tank', at: [1, 2], label: '水箱', hint: '查看当前水量。', actions: []},
    {id: powerId, kind: 'battery', at: [2, 5], label: '电池', hint: '查看当前电量。', actions: []},
    {id: checkerId, kind, at: checkerPositions[variant % 8], label: checkerLabel, hint: checkerHint,
      visualWhen: [[signal, '=', 1]], stateField: signal,
      actions: [{when: [[incoming.field, '=', token.value], [signal, '=', 0]], set: {[signal]: 1},
        text: '信号已经发出。'}]},
    {id: latchId, kind: 'lock', at: latchPositions[Math.floor(variant / 8)], label: latchLabel, hint: latchHint,
      stateField: unlocked, actions: [{when: [[signal, '=', 1], [unlocked, '=', 0]], set: {[unlocked]: 1},
        text: next.statements[1]}]}
  );
  return validateRoom({schemaVersion: 2, id: 'gen_' + namespace, technique: 'generated', title, intro,
    grid: ['#########', '#.......#', '#...#...#', '#.......#', '#...#...#', '#.......#', '#########'],
    start: [1, 5], exit: {at: [7, 1], when: [[unlocked, '=', 1]], hint: '解锁门闩后走到出口。'},
    fields, objects, assets, memoryFacts: [...(binary ? [incoming] : []), next], translations: {en}});
}
