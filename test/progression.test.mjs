// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {findSolution, makeState, replay} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {generateRoom} from '../app/game/harness.mjs';

const won = replay(greenhouse, findSolution(greenhouse, null, {withRestore: true}).actions).state;
const run = () => ({formatVersion: 2,seed: 781045,index: 0,room: greenhouse,current: structuredClone(won),
  startFact: null,entryPhrase: '',latestPhrase: '水箱是满的',recent: [],verification: null,
  assetLibrary: {},greenhouseExit: null,resetRecord: null});
const request = current => ({protocolVersion: 2,index: 1,seed: current.seed,
  remembered: captureFact(greenhouse, won, 'greenhouse_bloom'),phrase: '这株幼苗已经开花',recent: [],library: {}});
async function api() { let module; await assert.doesNotReject(async () => { module = await import('../app/web/progression.mjs'); }); return module; }

test('远端和内置生成均失败时，原关卡、事实和温室检查点保持原样', async () => {
  const {advanceRun} = await api();
  const current = run(); const before = structuredClone(current); let calls = 0;
  await assert.rejects(advanceRun(current, request(current), {
    generateRemote: async () => {calls++; throw new Error('disconnected');},
    generateOffline: async () => {calls++; throw new Error('unavailable');}
  }));
  assert.equal(calls, 2); assert.deepEqual(current, before);
});

test('断线后仅交付一次经过本地验关的内置结果，不修改输入或伪称模型来源', async () => {
  const {advanceRun} = await api(); const current = run(); const before = structuredClone(current);
  let fallback = 0;
  const {nextRun, level} = await advanceRun(current, request(current), {
    generateRemote: async () => {throw new Error('disconnected');},
    generateOffline: async body => {fallback++; return {...await generateRoom(body),source:'model'};}
  });
  assert.equal(fallback, 1); assert.deepEqual(current, before);
  assert.equal(nextRun.index, 1); assert.equal(nextRun.verification.source, 'offline');
  assert.equal(level.provenance.source, 'offline'); assert.equal(level.provenance.model, null);
  assert.deepEqual(nextRun.greenhouseExit.state, won);
  assert.equal(nextRun.current.values.bloom, 1);
  assert.ok(nextRun.verification.factProof.next);
  assert.ok(replay(nextRun.room, level.solution, nextRun.startFact).state.won);
});

test('伪造成功标签或无效解法不能提交进度，错误请求不会调用生成器', async () => {
  const {advanceRun} = await api(); const current = run(); const before = structuredClone(current);
  const level = await generateRoom(request(current));
  await assert.rejects(advanceRun(current, request(current), {
    generateRemote: async () => ({...level,solution: [],source:'model'}),
    generateOffline: async () => ({...level,room: greenhouse,source:'offline'})
  }));
  assert.deepEqual(current,before);
  let called = false;
  await assert.rejects(advanceRun(current, {...request(current),index: 7}, {
    generateRemote: async () => {called=true;return level}, generateOffline: async()=>level
  }));
  assert.equal(called,false);
});
