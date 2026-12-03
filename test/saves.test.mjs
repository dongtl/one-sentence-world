// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { greenhouse } from '../app/game/rooms.mjs';
import { makeState } from '../app/game/engine.mjs';
import { listMemoryFacts,captureFact } from '../app/game/facts.mjs';
import {factRoom} from './helpers/facts-fixtures.mjs';
import {validateRoom} from '../app/game/schema.mjs';
import {readPuzzleHistory} from '../app/game/puzzle-quality.mjs';

const saveKey = 'one-sentence-world/run/1';
const backupKey = 'one-sentence-world/backup/0.6';
const options = {greenhouse, freshRun: () => ({formatVersion: 2, seed: 9876, index: 0, room: greenhouse,
  current: makeState(greenhouse), startFact: null, entryPhrase: '', latestPhrase: '', recent: [],
  verification: null, assetLibrary: {}, greenhouseExit: null, resetRecord: null})};
const fixture = name => readFileSync(new URL('./fixtures/save-v060-' + name + '.json', import.meta.url), 'utf8');

class Storage {
  constructor(values = {}) { this.values = new Map(Object.entries(values)); this.writes = []; this.failAt = null; }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) {
    if (key === this.failAt) throw new Error('QuotaExceededError');
    this.writes.push(key); this.values.set(key, value);
  }
  removeItem(key) { this.writes.push('remove:' + key); this.values.delete(key); }
}
async function api() {
  let module;
  await assert.doesNotReject(async () => { module = await import('../app/web/saves.mjs'); });
  return module;
}

test('可选玩法历史按二十条校验，旧存档和坏历史载入均不写盘',async()=>{
  const {loadSavedRun}=await api();
  const entry={v:1,mechanics:'1234567890abcdef',strategy:'fedcba0987654321',profile:'exchange+resource',interactions:4,decisions:2,tier:2,title:'Challenge'};
  for(const puzzleHistory of [undefined,[entry],Array(24).fill(entry),[{...entry,env:'secret',mechanics:'invalid'}]]){
    const data={...JSON.parse(fixture('greenhouse')),formatVersion:2,puzzleHistory};
    const raw=JSON.stringify(data),storage=new Storage({[saveKey]:raw});
    const result=loadSavedRun(storage,options);assert.equal(result.warning,'');
    assert.deepEqual(result.run.puzzleHistory,readPuzzleHistory(puzzleHistory));
    assert.deepEqual(storage.writes,[]);assert.equal(storage.getItem(saveKey),raw);
  }
});

test('旧存档载入不写入，关卡状态、语言、温室检查点和证明保持原数据', async () => {
  const {loadSavedRun} = await api();
  for (const name of ['greenhouse', 'won', 'branch', 'model']) {
    const originalRaw = fixture(name);
    const original = JSON.parse(originalRaw);
    const storage = new Storage({[saveKey]: originalRaw, 'one-sentence-world/language': 'en'});
    const result = loadSavedRun(storage, options);
    assert.equal(result.warning, '');
    assert.equal(result.needsBackup, true);
    assert.equal(result.originalRaw, originalRaw);
    assert.deepEqual(result.run.current, original.current);
    for (const key of ['seed', 'index', 'startFact', 'entryPhrase', 'latestPhrase', 'resetRecord', 'greenhouseExit', 'verification']) {
      assert.deepEqual(result.run[key], original[key]);
    }
    assert.deepEqual(result.run.assetLibrary, original.assetLibrary);
    assert.deepEqual(storage.writes, []);
    assert.equal(storage.getItem('one-sentence-world/language'), 'en');
    assert.equal(storage.getItem(saveKey), originalRaw);
  }
});

test('只为已知温室补充开花事实，模型房间的同名字段不会被猜成幼苗', async () => {
  const {loadSavedRun} = await api();
  const won = loadSavedRun(new Storage({[saveKey]: fixture('won')}), options).run;
  assert.equal(listMemoryFacts(won.room, won.current).length, 3);
  const model = loadSavedRun(new Storage({[saveKey]: fixture('model')}), options).run;
  assert.equal(model.current.values.bloom, 1);
  assert.equal(listMemoryFacts(model.room, model.current).length, 2);
  assert.equal(model.room.title, '旧模型存档测试间');
});

test('第一次新保存先备份原始字节，之后不再用新版内容覆盖旧备份', async () => {
  const {loadSavedRun, persistSavedRun} = await api();
  const raw = fixture('branch');
  const storage = new Storage({[saveKey]: raw});
  const loaded = loadSavedRun(storage, options);
  loaded.run.current.turn++;
  const first = persistSavedRun(storage, loaded.run, loaded);
  assert.equal(first.saved, true);
  assert.equal(first.backedUp, true);
  assert.deepEqual(storage.writes, [backupKey, saveKey]);
  assert.equal(storage.getItem(backupKey), raw);
  assert.equal(JSON.parse(storage.getItem(saveKey)).formatVersion, 2);
  const reloaded = loadSavedRun(storage, options);
  assert.equal(reloaded.needsBackup, false);
  reloaded.run.current.turn++;
  assert.equal(persistSavedRun(storage, reloaded.run, reloaded).saved, true);
  assert.equal(storage.getItem(backupKey), raw);
  assert.equal(storage.writes.filter(key => key === backupKey).length, 1);
});

test('备份冲突、备份写入失败或主存档写入失败都保留原始进度', async () => {
  const {loadSavedRun, persistSavedRun} = await api();
  const raw = fixture('greenhouse');
  for (const condition of ['conflict', 'backup-quota', 'save-quota']) {
    const storage = new Storage({[saveKey]: raw, ...(condition === 'conflict' ? {[backupKey]: 'another original'} : {})});
    const loaded = loadSavedRun(storage, options);
    if (condition === 'backup-quota') storage.failAt = backupKey;
    if (condition === 'save-quota') storage.failAt = saveKey;
    const result = persistSavedRun(storage, loaded.run, loaded);
    assert.equal(result.saved, false);
    assert.ok(result.warning);
    assert.equal(storage.getItem(saveKey), raw);
    assert.equal(storage.getItem(backupKey), condition === 'conflict' ? 'another original' : condition === 'save-quota' ? raw : null);
  }
});

test('迁移期间另一个页面改了存档，本页面不能覆盖后来的内容', async () => {
  const {loadSavedRun, persistSavedRun} = await api();
  const storage = new Storage({[saveKey]: fixture('won')});
  const loaded = loadSavedRun(storage, options);
  storage.values.set(saveKey, 'other tab saved later');
  const result = persistSavedRun(storage, loaded.run, loaded);
  assert.equal(result.saved, false);
  assert.equal(storage.getItem(saveKey), 'other tab saved later');
  assert.equal(storage.getItem(backupKey), null);
});

test('损坏或未来版本只在内存恢复，不在载入时清除原文', async () => {
  const {loadSavedRun, persistSavedRun} = await api();
  for (const raw of ['{broken', JSON.stringify({...JSON.parse(fixture('won')), formatVersion: 99}),
    JSON.stringify({...JSON.parse(fixture('won')), startFact: {version: 2, definition: {id: 'bad'}}})]) {
    const storage = new Storage({[saveKey]: raw});
    const result = loadSavedRun(storage, options);
    assert.ok(result.warning);
    assert.equal(result.run.index, 0);
    assert.equal(result.originalRaw, raw);
    assert.deepEqual(storage.writes, []);
    if (raw.includes('"formatVersion":99')) {
      assert.equal(persistSavedRun(storage, result.run, result).saved, false);
      assert.equal(storage.getItem(saveKey), raw);
    }
  }
  const storage = new Storage();
  const result = loadSavedRun(storage, options);
  assert.equal(result.warning, '');
  assert.equal(result.needsBackup, false);
  assert.equal(result.run.formatVersion, 2);
});

test('可选重置历史身份损坏时只忽略历史，保持有效房间可继续加载',async()=>{
  const {loadSavedRun}=await api();const room=validateRoom(factRoom());const current=makeState(room);
  const fact=captureFact(room,current,'flower_bloom');fact.subject.kind='lamp';
  const data={...JSON.parse(fixture('greenhouse')),formatVersion:2,room,current,
    resetRecord:{roomId:room.id,fact,before:current.values}};
  const loaded=loadSavedRun(new Storage({[saveKey]:JSON.stringify(data)}),options);
  assert.equal(loaded.warning,'');assert.equal(loaded.run.room.id,room.id);
  assert.deepEqual(loaded.run.current,current);assert.equal(loaded.run.resetRecord,null);
});
