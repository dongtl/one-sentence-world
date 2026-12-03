// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { RESOURCE_FIELDS, normalizeMemoryDefinitions, normalizeFactToken, factSentence } from './facts.mjs';

export const CARRY_FIELDS = RESOURCE_FIELDS;

export const OBJECT_KINDS = ['pump', 'tank', 'battery', 'lamp', 'plant', 'source', 'crank',
  'switch', 'relay', 'valve', 'frost', 'console', 'lock'];
export const TECHNIQUES = ['greenhouse', 'circuit', 'pressure', 'frost', 'bridge', 'switchyard', 'generated'];
export const ASSET_SIZE = 60;
export const ASSET_PALETTE = Object.freeze({
  shadow: '#1e3230', steel: '#89a395', water: '#79cbd3', amber: '#f0c889',
  clay: '#b98061', lime: '#d5f8b5', ivory: '#edf0cd'
});
export const ASSET_ROLES = ['bridge', 'control', 'other'];
export const ASSET_LIBRARY_LIMIT = 12;
const ROOM_ASSET_LIMIT = 3;
const TERRAIN = /^[#.~]+$/;
const IDENTIFIER = /^[a-z][a-z0-9_]{0,23}$/;
const OPERATORS = ['=', '>=', '<='];

function requireRule(condition, message) {
  if (!condition) throw new Error(message);
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function integer(value, minimum, maximum) {
  return Number.isInteger(value) && value >= minimum && value <= maximum;
}

function key(value) {
  return typeof value === 'string' && IDENTIFIER.test(value) &&
    !['constructor', 'prototype'].includes(value);
}

function content(value, limit, label) {
  requireRule(typeof value === 'string' && value.trim().length > 0 && value.length <= limit,
    label + ' 必须是有效的短文本');
  return value.trim();
}

export function validateEnglish(room, translation) {
  requireRule(record(translation), '翻译缺少房间文本');
  const normalized = { en: {} };
  const needed = new Set(roomTexts(room));
  for (const [source, text] of Object.entries(translation)) {
    if (!needed.has(source)) continue;
    requireRule(typeof text === 'string' && text.trim().length > 0 && text.length <= 700 &&
      !/[\u3400-\u9fff]/u.test(text), '翻译缺少房间文本');
    normalized.en[source] = text.trim();
  }
  requireRule(missingEnglish({ ...room, translations: normalized }).length === 0, '翻译缺少房间文本');
  return normalized;
}

function assetParts(parts) {
  requireRule(Array.isArray(parts) && integer(parts.length, 1, 10), '每种装置状态需要 1 至 10 个图形');
  return parts.map(part => {
    requireRule(Array.isArray(part) && part.length === 6, '图形使用 [形状, x, y, 宽, 高, 颜色]');
    const [shape, x, y, width, height, color] = part;
    requireRule(['rect', 'ellipse'].includes(shape) && typeof color === 'string' && Object.hasOwn(ASSET_PALETTE, color),
      '图形只能使用矩形、椭圆和内置颜色');
    requireRule(integer(x, 0, ASSET_SIZE - 2) && integer(y, 0, ASSET_SIZE - 2) &&
      integer(width, 2, ASSET_SIZE - x) && integer(height, 2, ASSET_SIZE - y), '装置图形超出版面');
    return [shape, x, y, width, height, color];
  });
}

function sampleDrawing(parts) {
  const stride = ASSET_SIZE / 2;
  const palette = Object.keys(ASSET_PALETTE);
  const pixels = new Uint8Array(stride * stride);
  for (const [shape, left, top, width, height, color] of parts) {
    const ink = palette.indexOf(color) + 1;
    for (let y = Math.floor(top / 2); y < Math.ceil((top + height) / 2); y++) {
      for (let x = Math.floor(left / 2); x < Math.ceil((left + width) / 2); x++) {
        const u = (2 * x + 1 - left) / width;
        const v = (2 * y + 1 - top) / height;
        if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
        if (shape === 'ellipse' && (2 * u - 1) ** 2 + (2 * v - 1) ** 2 > 1) continue;
        pixels[y * stride + x] = ink;
      }
    }
  }
  return pixels;
}

export function assetFingerprint(asset) {
  return sampleDrawing(asset.idle).join('') + ':' + sampleDrawing(asset.active).join('');
}

export function validateAssetLibrary(input, limit = ASSET_LIBRARY_LIMIT) {
  requireRule(record(input) && Object.keys(input).length <= limit, '装置配方数量超出上限');
  return Object.fromEntries(Object.entries(input).map(([id, recipe]) => {
    requireRule(key(id) && !OBJECT_KINDS.includes(id) && record(recipe), '配方需要独立的设备类型标识');
    requireRule(ASSET_ROLES.includes(recipe.role), '配方的设备用途无效');
    const idle = assetParts(recipe.idle);
    const active = assetParts(recipe.active);
    const before = sampleDrawing(idle);
    const after = sampleDrawing(active);
    const different = before.reduce((sum, ink, index) => sum + Number(ink !== after[index]), 0);
    requireRule(different >= 12, '配方「' + id + '」的待机和启动画面变化太小');
    return [id, { role: recipe.role, idle, active }];
  }));
}

export function mergeAssetLibrary(previous, additions) {
  const recent = new Map(Object.entries(previous));
  for (const [id, recipe] of Object.entries(additions)) {
    recent.delete(id);
    recent.set(id, recipe);
  }
  return Object.fromEntries([...recent].slice(-ASSET_LIBRARY_LIMIT));
}

export function validateRoomPlan(input, library = {}) {
  requireRule(record(input) && record(input.room), '关卡设计需要提交 room 和 briefs');
  const entries = input.briefs ?? {};
  requireRule(record(entries) && Object.keys(entries).length <= ROOM_ASSET_LIMIT, '每关最多提交 3 个素材任务');
  const briefs = Object.fromEntries(Object.entries(entries).map(([id, brief]) => {
    requireRule(key(id) && !OBJECT_KINDS.includes(id) && !Object.hasOwn(library, id) && record(brief),
      '新素材需要未占用的标识。复用时直接引用素材库');
    requireRule(ASSET_ROLES.includes(brief.role), '素材任务的用途无效');
    return [id, { role: brief.role, description: content(brief.description, 180, '素材说明') }];
  }));
  requireRule(input.room.assets == null || (record(input.room.assets) && Object.keys(input.room.assets).length === 0),
    '请把素材需求交给 briefs，图层由素材工位提交');
  return { room: normalizeRoom(input.room, library, briefs), briefs };
}

export function validateRoom(input, { library = {} } = {}) {
  return normalizeRoom(input, library, {});
}

function normalizeRoom(input, library, briefs) {
  requireRule(record(input), '关卡必须是对象');
  requireRule(key(input.id), '关卡 id 格式错误');
  requireRule(TECHNIQUES.includes(input.technique), '未知关卡机制');
  const title = content(input.title, 45, '关卡名称');
  const intro = content(input.intro, 180, '房间提示');

  const grid = input.grid;
  requireRule(Array.isArray(grid) && integer(grid.length, 4, 11), '地图高度须在 4 到 11 之间');
  const width = typeof grid[0] === 'string' ? grid[0].length : 0;
  requireRule(integer(width, 5, 13) &&
    grid.every(row => typeof row === 'string' && row.length === width && TERRAIN.test(row)),
  '地图必须是等宽的 # . ~ 字符网格');

  function coordinate(value, label, allowWater = false) {
    requireRule(Array.isArray(value) && value.length === 2 &&
      integer(value[0], 0, width - 1) && integer(value[1], 0, grid.length - 1),
    label + ' 坐标不在地图内');
    const terrain = grid[value[1]][value[0]];
    requireRule(terrain === '.' || (allowWater && terrain === '~'),
      label + ' 必须在有效地块上。坐标 [' + value.join(',') + '] 当前是 ' + terrain);
    return [...value];
  }

  const fields = input.fields;
  requireRule(record(fields) && integer(Object.keys(fields).length, 2, 9), '状态字段数量无效');
  const normalizedFields = {};
  for (const [id, field] of Object.entries(fields)) {
    requireRule(key(id) && record(field) && integer(field.max, 1, 12) &&
      integer(field.start, 0, field.max), '状态字段无效 ' + id);
    normalizedFields[id] = { start: field.start, max: field.max,...(field.label!=null?{label:content(field.label,40,'状态名称')}:{}) };
  }
  for (const [id, definition] of Object.entries(CARRY_FIELDS)) {
    requireRule(normalizedFields[id]?.max === definition.max, '缺少可继承字段 ' + id);
  }

  function conditions(value, label) {
    requireRule(Array.isArray(value) && value.length <= 6, label + ' 条件数量无效');
    return value.map(condition => {
      requireRule(Array.isArray(condition) && condition.length === 3, label + ' 条件格式错误');
      const [field, operator, number] = condition;
      requireRule(Object.hasOwn(normalizedFields, field) && OPERATORS.includes(operator) &&
        integer(number, 0, normalizedFields[field].max), label + ' 引用了未知状态或非法数值');
      return [field, operator, number];
    });
  }

  function effects(value, label, relative) {
    requireRule(record(value), label + ' 状态变更格式错误');
    return Object.fromEntries(Object.entries(value).map(([field, amount]) => {
      requireRule(Object.hasOwn(normalizedFields, field) &&
        integer(amount, relative ? -normalizedFields[field].max : 0, normalizedFields[field].max),
      label + ' 状态变更超出范围');
      return [field, amount];
    }));
  }

  const start = coordinate(input.start, '入口');
  requireRule(record(input.exit), '关卡必须有出口');
  const exit = {
    at: coordinate(input.exit.at, '出口'),
    when: conditions(input.exit.when, '出口'),
    hint: content(input.exit.hint, 96, '出口提示')
  };
  requireRule(start.join(',') !== exit.at.join(','), '入口与出口必须分开');

  requireRule(Array.isArray(input.objects) && integer(input.objects.length, 1, 14), '设备数量无效');
  const declaredAssets = validateAssetLibrary(input.assets ?? {}, ROOM_ASSET_LIMIT);
  const assets = {};
  const objectIds = new Set();
  const objectPositions = new Set([start.join(','), exit.at.join(',')]);
  const objects = input.objects.map(object => {
    requireRule(record(object) && key(object.id) && !objectIds.has(object.id), '设备 id 无效或重复');
    requireRule(key(object.kind), '未知设备种类');
    const standard = OBJECT_KINDS.includes(object.kind);
    const declared = Object.hasOwn(declaredAssets, object.kind) ? declaredAssets[object.kind] : null;
    const known = Object.hasOwn(library, object.kind) ? library[object.kind] : null;
    const planned = Object.hasOwn(briefs, object.kind) ? { role: briefs[object.kind].role } : null;
    const recipe = known ?? declared ?? planned;
    requireRule(standard || recipe, '未知设备种类 ' + object.kind);
    if (known && declared) {
      requireRule(JSON.stringify(known) === JSON.stringify(declared), '配方「' + object.kind + '」已存在，请复用或另取标识');
    }
    const at = coordinate(object.at, object.id);
    requireRule(!objectPositions.has(at.join(',')), '设备位置重叠 ' + object.id);
    objectIds.add(object.id);
    objectPositions.add(at.join(','));
    const label = content(object.label, 28, '设备名称');
    const hint = content(object.hint, 120, '设备提示');
    requireRule(Array.isArray(object.actions) && integer(object.actions.length, 0, 4),
      '设备动作数量无效 ' + object.id);

    const actions = object.actions.map(action => {
      requireRule(record(action), '设备动作格式无效');
      const set = effects(action.set ?? {}, label, false);
      const add = effects(action.add ?? {}, label, true);
      requireRule(Object.keys(set).length + Object.keys(add).length > 0, '设备动作需要改变状态');
      requireRule(!Object.keys(set).some(field => Object.hasOwn(add, field)), '同一动作有冲突的状态变更');
      return {
        when: conditions(action.when, label),
        set,
        add,
        text: content(action.text, 90, '操作反馈')
      };
    });
    const normalized = { id: object.id, kind: object.kind, at, label, hint, actions };
    if (object.stateField != null) {
      requireRule(key(object.stateField) && normalizedFields[object.stateField]?.max === 1,
        '装置显示状态需要绑定二值字段');
      normalized.stateField = object.stateField;
    }
    if (recipe) {
      const visualWhen = conditions(object.visualWhen, '装置启动样式');
      requireRule(!normalized.stateField || JSON.stringify(visualWhen) === JSON.stringify([[normalized.stateField,'=',1]]),
        '自定义装置的显示条件必须与显式状态绑定一致');
      requireRule(visualWhen.length > 0 && (actions.length > 0 || normalized.stateField),
        '自定义装置需要操作或可查看的状态绑定，以及启动样式条件');
      assets[object.kind] = recipe;
      normalized.visualWhen = visualWhen;
    }
    return normalized;
  });
  requireRule(Object.keys(assets).length <= ROOM_ASSET_LIMIT, '一个房间最多使用 3 种自定义装置配方');
  const unusedAssets = [...Object.keys(declaredAssets), ...Object.keys(briefs)].filter(id => !Object.hasOwn(assets, id));
  requireRule(unusedAssets.length === 0, '房间定义了未使用的装置配方：' + unusedAssets.join(', '));

  const timers = input.timers ?? [];
  requireRule(Array.isArray(timers) && timers.length <= 2 && new Set(timers).size === timers.length &&
    timers.every(id => Object.hasOwn(normalizedFields, id) && !Object.hasOwn(CARRY_FIELDS, id)),
  '倒计时字段无效');
  const water = input.water == null ? null : conditions(input.water, '水面通行');
  requireRule(!grid.some(row => row.includes('~')) || water?.length > 0,
    '水面需要注明通行条件');

  const room = { id: input.id, technique: input.technique, title, intro, grid: [...grid], start, exit,
    fields: normalizedFields, objects, timers: [...timers], water, assets };
  if (input.schemaVersion != null || input.memoryFacts != null) {
    requireRule(input.schemaVersion === 2, '房间事实版本无效');
    room.schemaVersion = 2;
    room.memoryFacts = normalizeMemoryDefinitions({ ...room, memoryFacts: input.memoryFacts ?? [] });
  }
  if (input.translations != null) room.translations = validateEnglish(room, input.translations.en);
  return room;
}

export function validateCarriedFact(fact) {
  if (fact?.version === 2) {
    const token = normalizeFactToken(fact);
    if (token.subject) {
      const { kind, recipe } = token.subject;
      requireRule(OBJECT_KINDS.includes(kind) ? recipe == null : recipe != null, '继承对象需要原有画法');
      if (recipe) token.subject.recipe = validateAssetLibrary({ [kind]: recipe }, 1)[kind];
    }
    return token;
  }
  requireRule(fact?.version == null || fact.version === 1, '事实版本无效');
  requireRule(record(fact) && Object.hasOwn(CARRY_FIELDS, fact.field), '请提供一条水量或电量事实');
  requireRule(integer(fact.value, 0, CARRY_FIELDS[fact.field].max), '事实的数值无效');
  return { field: fact.field, value: fact.value };
}

export function factLabel(fact) {
  const safe = validateCarriedFact(fact);
  if (safe.version === 2) return factSentence(safe);
  return CARRY_FIELDS[safe.field].label + ' ' + safe.value + '/3';
}
import { missingEnglish, roomTexts } from './i18n.mjs';
