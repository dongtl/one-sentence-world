// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {findSolution, makeState, replay} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {puzzleHistoryEntry} from '../app/game/puzzle-quality.mjs';

const won = replay(greenhouse, findSolution(greenhouse, null, {withRestore: true}).actions).state;
const run = () => ({formatVersion: 2,seed: 781045,index: 0,room: greenhouse,current: structuredClone(won),
  startFact: null,entryPhrase: '',latestPhrase: '水箱是满的',recent: [],verification: null,
  assetLibrary: {},greenhouseExit: null,resetRecord: null});
const request = current => ({protocolVersion: 2,index: 1,seed: current.seed,
  remembered: captureFact(greenhouse, won, 'greenhouse_bloom'),phrase: '这株幼苗已经开花',recent: [],library: {}});
async function api() { let module; await assert.doesNotReject(async () => { module = await import('../app/web/progression.mjs'); }); return module; }

test('aborting during local recovery preserves AbortError instead of wrapping cancellation as generation failure',async()=>{
  const {advanceRun}=await api(),current=run(),before=structuredClone(current),controller=new AbortController();
  await assert.rejects(advanceRun(current,request(current),{signal:controller.signal,
    generateRemote:async()=>{throw Error('disconnected')},
    generateOffline:async()=>{controller.abort();controller.signal.throwIfAborted()}}),{name:'AbortError'});
  assert.deepEqual(current,before);
});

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

test('新浏览器协议复核玩法并追加有界历史，满水也进入自由程序关卡',async()=>{
  const {advanceRun}=await api();const current=run(),before=structuredClone(current);
  const req={...request(current),qualityVersion:1,remembered:captureFact(greenhouse,won,'resource_water')};
  let sent;
  const {nextRun,level}=await advanceRun(current,req,{generateRemote:async body=>{sent=body;return generateRoom(body);}});
  assert.equal(sent.qualityVersion,1);assert.deepEqual(sent.history,[]);
  assert.equal(level.room.technique,'generated');assert(level.quality.minInteractions>=3);
  assert.deepEqual(nextRun.puzzleHistory,[puzzleHistoryEntry(level.quality,level.brief)]);
  assert.equal(nextRun.verification.qualityVersion,1);assert(nextRun.verification.brief.challenge.en);
  assert.deepEqual(current,before);
});

test('旧服务器贴上伪造质量标签仍被拒绝，本地回退也必须通过新门槛',async()=>{
  const {advanceRun}=await api(),current=run();const before=structuredClone(current);
  const req={...request(current),qualityVersion:1};
  const forged={...await generateRoom(request(current)),qualityVersion:1,quality:{minInteractions:99,decisions:99}};
  let fallback=0;
  const result=await advanceRun(current,req,{generateRemote:async()=>forged,generateOffline:async body=>{fallback++;return generateRoom(body);}});
  assert.equal(fallback,1);assert.equal(result.level.source,'offline');assert(result.level.quality.minInteractions<99);
  await assert.rejects(advanceRun(current,req,{generateRemote:async()=>forged,generateOffline:async()=>forged}));
  assert.deepEqual(current,before);
});

test('取消新关卡生成不进入回退，也不提交存档或历史',async()=>{
  const {advanceRun}=await api(),current=run(),before=structuredClone(current),controller=new AbortController();let fallback=0;
  await assert.rejects(advanceRun(current,{...request(current),qualityVersion:1},{signal:controller.signal,
    generateRemote:async body=>{const level=await generateRoom(body);controller.abort();return level;},
    generateOffline:async()=>{fallback++;throw new Error('unexpected');}}),{name:'AbortError'});
  assert.equal(fallback,0);assert.deepEqual(current,before);
});

test('来源矛盾及与实际房间无关的设计不能通过新版浏览器验收',async()=>{
  const {advanceRun}=await api(),current=run(),req={...request(current),qualityVersion:1};
  const level=await generateRoom(req);const before=structuredClone(current);
  for(const forged of [{...level,source:'model',provenance:{source:'offline',model:null}},
    {...level,design:{programVersion:1,devices:[]},provenance:{...level.provenance,source:'offline'}}]){
    await assert.rejects(advanceRun(current,req,{generateRemote:async()=>forged,generateOffline:async()=>forged}));
  }assert.deepEqual(current,before);
});
