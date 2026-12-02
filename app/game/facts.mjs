// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { memorySentence, translate } from './i18n.mjs';

export const RESOURCE_FIELDS = Object.freeze({
  water: Object.freeze({ label: '水箱储量', max: 3 }),
  power: Object.freeze({ label: '电池电量', max: 3 })
});
const identifier = /^[a-z][a-z0-9_]{0,23}$/;
const own = (object, key) => Object.hasOwn(object, key);
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));
const validKey = value => typeof value === 'string' && identifier.test(value) &&
  !['constructor', 'prototype'].includes(value);
function requireFact(value, message) { if (!value) throw new Error(message); }
function text(value, max, label) {
  requireFact(typeof value === 'string' && value.trim().length > 0 && value.length <= max,
    label + '格式或长度无效');
  return value.trim();
}
export const sentenceKey = value => String(value).normalize('NFKC').trim().replace(/[。.!！]+$/u, '').toLowerCase();

function resources() {
  return Object.entries(RESOURCE_FIELDS).map(([field, { label, max }]) => ({
    id: 'resource_' + field, subjectId: field === 'water' ? 'world_tank' : 'world_battery',
    property: field === 'water' ? 'amount' : 'charge', field, objectId: null, type: 'resource', max, label,
    statements: Array.from({ length: max + 1 }, (_, value) => memorySentence(field, value))
  }));
}

function definition(input) {
  requireFact(record(input), '事实定义必须是对象');
  for (const property of ['id', 'subjectId', 'property', 'field']) {
    requireFact(validKey(input[property]), '事实标识无效：' + property);
  }
  requireFact(['resource', 'boolean'].includes(input.type), '事实类型无效');
  const resource = input.type === 'resource';
  requireFact(input.max === (resource ? 3 : 1), '事实范围与类型不符');
  requireFact(resource ? own(RESOURCE_FIELDS, input.field) && input.objectId === null : validKey(input.objectId),
    '事实需要绑定可查看对象或既有资源');
  requireFact(!(!resource && own(RESOURCE_FIELDS, input.field)), '装置状态不能冒充资源');
  requireFact(Array.isArray(input.statements) && input.statements.length === input.max + 1,
    '事实需要为每个数值提供一句话');
  const statements = input.statements.map(value => text(value, 120, '事实句子'));
  requireFact(new Set(statements.map(sentenceKey)).size === statements.length, '事实句子必须能区分不同值');
  const result = { id: input.id, subjectId: input.subjectId, property: input.property, field: input.field,
    objectId: input.objectId, type: input.type, max: input.max, label: text(input.label, 28, '事实名称'), statements };
  if (resource) requireFact(equal(result, resources().find(item => item.field === input.field)), '资源事实定义不能被重新解释');
  return result;
}

export function normalizeMemoryDefinitions(room) {
  const defaults = resources();
  if (room.memoryFacts == null) return defaults;
  requireFact(room.schemaVersion === 2 && Array.isArray(room.memoryFacts) && room.memoryFacts.length <= 4,
    '事实定义版本或数量无效');
  const ids = new Set();
  const subjects = new Set();
  const fields = new Set();
  const objects = new Set();
  const declared = room.memoryFacts.map(definition);
  for (const item of declared) {
    requireFact(!ids.has(item.id) && !subjects.has(item.subjectId) && !fields.has(item.field), '事实标识、对象身份或字段重复');
    ids.add(item.id); subjects.add(item.subjectId); fields.add(item.field);
    requireFact(room.fields[item.field]?.max === item.max && !room.timers?.includes(item.field), '事实字段或范围无效，不能保留倒计时');
    if (item.type === 'boolean') {
      const object = room.objects.find(candidate => candidate.id === item.objectId);
      requireFact(object && object.stateField === item.field && !objects.has(item.objectId), '事实与对象显示状态不一致');
      objects.add(item.objectId);
      if (room.assets?.[object.kind]) {
        requireFact(equal(object.visualWhen, [[item.field, '=', 1]]), '装置事实与配方显示条件不一致');
      }
    }
  }
  const result = [...defaults, ...declared.filter(item => item.type === 'boolean')];
  requireFact(result.length <= 4, '每间房最多四条事实定义');
  const phrases = result.flatMap(item => item.statements.map(sentenceKey));
  requireFact(new Set(phrases).size === phrases.length, '不同事实的规范句有歧义');
  return result;
}

// Appearance structure is validated by schema.validateCarriedFact using the
// existing recipe validator; this module deliberately has no schema import.
export function normalizeFactToken(input) {
  requireFact(record(input) && input.version === 2, '事实版本无效');
  const item = definition(input.definition);
  requireFact(Number.isInteger(input.value) && input.value >= 0 && input.value <= item.max, '事实的数值无效');
  requireFact(validKey(input.sourceRoomId), '事实来源房间无效');
  let subject = null;
  if (item.type === 'boolean') {
    requireFact(record(input.subject) && validKey(input.subject.kind), '继承对象描述无效');
    subject = { kind: input.subject.kind, label: text(input.subject.label, 28, '对象名称') };
    if (input.subject.recipe != null) {
      requireFact(record(input.subject.recipe), '继承配方无效');
      subject.recipe = structuredClone(input.subject.recipe);
    }
  } else requireFact(input.subject == null, '资源事实不能替换装置身份');
  const needed = new Set([item.label, ...item.statements, ...(subject ? [subject.label] : [])]);
  const en = {};
  requireFact(input.translations == null || (record(input.translations) && record(input.translations.en)), '事实翻译无效');
  for (const [source, value] of Object.entries(input.translations?.en ?? {})) {
    requireFact(needed.has(source), '事实翻译包含无关内容');
    const translated = text(value, 240, '事实英文');
    requireFact(!/[\u3400-\u9fff]/u.test(translated), '事实英文尚未补齐');
    en[source] = translated;
  }
  return { version: 2, definition: item, value: input.value, sourceRoomId: input.sourceRoomId,
    subject, translations: { en } };
}

export function captureFact(room, state, id) {
  const item = normalizeMemoryDefinitions(room).find(candidate => candidate.id === id);
  requireFact(item, '没有这条可保留的事实');
  requireFact(!(room.technique === 'greenhouse' && !state.won && item.type === 'boolean'), '通关温室后再保留装置状态');
  const value = state.values[item.field];
  requireFact(Number.isInteger(value) && value >= 0 && value <= item.max, '当前事实状态无效');
  const object = item.objectId ? room.objects.find(candidate => candidate.id === item.objectId) : null;
  const subject = object ? { kind: object.kind, label: object.label,
    ...(room.assets?.[object.kind] ? { recipe: structuredClone(room.assets[object.kind]) } : {}) } : null;
  const en = {};
  for (const source of [item.label, ...item.statements, ...(object ? [object.label] : [])]) {
    const translated = translate(source, 'en', room);
    if (!/[\u3400-\u9fff]/u.test(translated) && translated.length <= 240) en[source] = translated;
  }
  return normalizeFactToken({ version: 2, definition: item, value, sourceRoomId: room.id, subject, translations: { en } });
}

export function listMemoryFacts(room, state) {
  return normalizeMemoryDefinitions(room).filter(item =>
    room.technique !== 'greenhouse' || state.won || item.type === 'resource'
  ).map(item => captureFact(room, state, item.id));
}

export function bindFact(room, fact) {
  if (fact.version !== 2) {
    const item = resources().find(candidate => candidate.field === fact.field);
    requireFact(item && room.fields[item.field]?.max === 3 && Number.isInteger(fact.value) &&
      fact.value >= 0 && fact.value <= 3, '资源事实无法绑定当前房间');
    return { field: item.field, value: fact.value, definition: item };
  }
  const token = normalizeFactToken(fact);
  const item = normalizeMemoryDefinitions(room).find(candidate => candidate.id === token.definition.id);
  requireFact(item && equal(item, token.definition), '继承事实的对象、属性或字段被替换');
  return { field: item.field, value: token.value, definition: item };
}

export function assertInheritance(room, fact) {
  const binding = bindFact(room, fact);
  if (fact.version !== 2 || binding.definition.type === 'resource') return binding;
  const token = normalizeFactToken(fact);
  const object = room.objects.find(candidate => candidate.id === binding.definition.objectId);
  requireFact(object && object.kind === token.subject.kind && object.label === token.subject.label &&
    object.stateField === binding.field, '继承对象身份或显示状态被替换');
  requireFact(equal(room.assets?.[object.kind] ?? null, token.subject.recipe ?? null), '继承对象的画法被替换');
  return binding;
}

export function factSentence(fact, locale = 'zh-CN', room) {
  if (fact.version !== 2) return memorySentence(fact.field, fact.value, locale);
  const token = normalizeFactToken(fact);
  const source = token.definition.statements[token.value];
  return translate(source, locale, { translations: { en: { ...room?.translations?.en, ...token.translations.en } } });
}
