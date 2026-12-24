// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { validateCarriedFact } from './schema.mjs';
import { captureFact, listMemoryFacts, sentenceKey, factSentence } from './facts.mjs';

const WATER = /水箱|蓄水|储水|水位|有水|没水|无水|灌满|灌到|water|tank|reservoir/i;
const POWER = /电池|电量|蓄电|有电|没电|无电|断电|battery|power|charge/i;
const EMPTY = /空的|空箱|空了|没有|没水|没电|无水|无电|断电|耗尽|用光|zero|empty|no (?:water|power|charge)/i;
const FULL = /满|灌到顶|充足|full/i;
const POSITIVE = /有水|有电|存水|还剩|还有|剩下|剩余|has (?:water|power|charge)|left|some|positive/i;
const CHINESE_NUMBER = { 零: 0, 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const ENGLISH_NUMBER = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };

function memoryError(code, message) { return Object.assign(new Error(message), {code}); }

export function verifyPhraseFact(candidate, values) {
  const fact = validateCarriedFact(candidate);
  const field = fact.version === 2 ? fact.definition.field : fact.field;
  if (values[field] !== fact.value) throw new Error('这句话还不成立，请核对眼前的真实状态');
  return fact;
}

export function readLocalMemory(phrase, values) {
  const text = typeof phrase === 'string' ? phrase.normalize('NFKC').trim() : '';
  if (!text || text.length > 120) throw new Error('请写一句 120 字以内的存档');
  const water = WATER.test(text);
  const power = POWER.test(text);
  if (water && power) throw new Error('每次只留一条事实，请选择水箱或电池');
  if (!water && !power) throw new Error('这轮可以记住水箱储量或电池电量');
  if (/没(?:有)?(?:灌|充|装)?满|不满|\bnot\b|\bisn['’]?t\b|或者|或是|\bor\b|连接|连着|接着/i.test(text)) {
    throw new Error('请说明一个具体水位或电量，比如「水箱是满的」');
  }
  const field = water ? 'water' : 'power';
  if (/\d[.,]\d/.test(text)) throw new Error('请用 0 到 3 格描述这个状态');
  const digit = text.match(/(?:^|[^\d])([+-]?\d{1,3})(?=\s*(?:格|\/3|单位|units?\b|charges?\b|%|$))/i);
  const character = text.match(/([零一两二三四五六七八九])\s*(?:格|单位)/);
  const word = text.match(/\b(zero|one|two|three|four|five|six|seven|eight|nine)\s+(?:units?|charges?)\b/i);
  if (digit && text.includes('%')) throw new Error('请用 0 到 3 格描述这个状态');
  if (digit || character || word) {
    const value = digit ? Number(digit[1]) : character ? CHINESE_NUMBER[character[1]] : ENGLISH_NUMBER[word[1].toLowerCase()];
    if ((EMPTY.test(text) && value !== 0) || (FULL.test(text) && value !== 3)) {
      throw new Error('句子里的状态与格数矛盾，请只写一个实际数值');
    }
    return verifyPhraseFact({ field, value }, values);
  }
  if (EMPTY.test(text)) return verifyPhraseFact({ field, value: 0 }, values);
  if (FULL.test(text)) return verifyPhraseFact({ field, value: 3 }, values);
  if (POSITIVE.test(text) && values[field] > 0) return { field, value: values[field] };
  if (POSITIVE.test(text)) throw new Error('目前是空的，这句话还不成立');
  throw new Error('请写出实际状态，比如「电池还有电」或「水箱有三格水」');
}

export function readRoomMemory(phrase, room, state) {
  const invalid=()=>memoryError('FACT_INVALID', '请写一句 120 字以内的事实');
  if (typeof phrase !== 'string' || !phrase.trim() || phrase.length > 240) throw invalid();
  const key = sentenceKey(phrase);
  const definitions = listMemoryFacts(room, state).map(token => token.definition);
  const matches = [];
  const statements = [];
  for (const definition of definitions) {
    for (let value = 0; value <= definition.max; value++) {
      const candidate = captureFact(room, state, definition.id);
      candidate.value = value;
      const english = factSentence(candidate, 'en', room);
      const keys = [factSentence(candidate), english].map(sentenceKey);
      statements.push(...keys);
      if (keys.includes(key)) {
        matches.push({ definition, value, literalDevice: definition.type==='boolean' && phrase===english });
      }
    }
  }
  // A compiled English device statement can be 240 characters. Only
  // an exact card can exceed the free-text limit. Never send it to AI.
  if (phrase.length > 120 && !matches.some(match=>match.literalDevice)) throw invalid();
  if (matches.length === 1) {
    const { definition, value } = matches[0];
    if (state.values[definition.field] !== value) throw memoryError('FACT_FALSE', '这句话还不成立，请选择真实状态');
    return captureFact(room, state, definition.id);
  }
  if (/不是|并非|如果|假如|要是|希望|曾经|以前|未满|不满|或者|或是|也许|可能|\b(?:if|unless|wish|used to|was|were|maybe|perhaps|not|isn['’]?t)\b/i.test(phrase)) {
    throw memoryError('FACT_AMBIGUOUS', '请说明一条明确的当前状态');
  }
  const deviceAndResource = /[,，;；]/.test(phrase) && (WATER.test(phrase) || POWER.test(phrase)) &&
    definitions.some(definition => {
      if (definition.type !== 'boolean') return false;
      const [a, b] = definition.statements.map(sentenceKey);
      let end = 0;
      while (end < a.length && a[end] === b[end]) end++;
      const prefix = a.slice(0, end).trim();
      const label = room.objects.find(object => object.id === definition.objectId)?.label;
      return (prefix.length > 1 && key.includes(prefix)) || (label && key.includes(sentenceKey(label)));
    });
  if (matches.length > 1 || deviceAndResource || /而且|并且|同时|\b(?:and|or)\b/i.test(phrase) ||
      statements.some(statement => key.includes(statement))) {
    throw memoryError('FACT_MULTIPLE', '每次只保留一条明确的事实');
  }
  const chineseAlias = /^(?:水箱(?:是满的|满了|灌满了|没有水|没水|是空的|空了|有水|还有水|(?:有|还有|剩余|剩下|还剩)[0-3零一两二三](?:格水|单位水))|电池(?:是满的|充满了|没有电|没电|是空的|空了|有电|还有电|(?:有|还有|剩余|剩下|还剩)[0-3零一两二三](?:格电|格电量|单位电量)))$/u;
  const englishAlias = /^(?:the\s+)?(?:water\s+tank|tank|battery)\s+(?:is\s+(?:full|empty)|has\s+(?:(?:[0-3]|zero|one|two|three)\s+(?:units?\s+of\s+(?:water|charge|power)|charges?)|(?:water|power|charge)))$/i;
  if (!chineseAlias.test(key.replace(/\s+/gu,'')) && !englishAlias.test(key)) {
    throw memoryError('FACT_UNSUPPORTED','请从候选中选择，或只描述一条当前状态');
  }
  try {
    const legacy = readLocalMemory(phrase, state.values);
    return captureFact(room, state, 'resource_' + legacy.field);
  } catch (error) {
    const code = /不成立|矛盾/.test(error.message) ? 'FACT_FALSE' :
      /每次只留/.test(error.message) ? 'FACT_MULTIPLE' : 'FACT_UNSUPPORTED';
    throw memoryError(code, error.message);
  }
}
