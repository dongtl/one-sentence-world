// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {generateRoom} from '../app/game/harness.mjs';
import {puzzleFact} from './helpers/puzzle-fixtures.mjs';
const url=new URL('../scripts/verify-puzzles.mjs',import.meta.url),api=existsSync(url)?await import(url):{};
test('连续验收用真实规则重算质量，不能信任旧关卡的夸大标签',async()=>{
  assert.equal(typeof api.inspectPuzzleLevel,'function');const request={protocolVersion:2,qualityVersion:1,index:1,seed:781045,remembered:puzzleFact(),history:[],recent:[],library:{}};
  const legacy=await generateRoom({...request,qualityVersion:undefined});
  assert.throws(()=>api.inspectPuzzleLevel({...legacy,qualityVersion:1,quality:{minInteractions:100}},request));
  const level=await generateRoom(request),result=api.inspectPuzzleLevel({...level,quality:{minInteractions:100}},request);
  assert(result.quality.minInteractions<100);assert(result.nextFact);assert(result.end.won);
});
test('连续报告把回退计为离线，完整二十关也不能伪称模型成功',()=>{
  assert.equal(typeof api.summarizePuzzleChecks,'function');
  const rows=Array.from({length:20},(_,i)=>({passed:true,source:'offline',quality:{mechanics:String(i),strategy:'s'+i,tags:[i%2?'timed':'resource'],minInteractions:4}}));
  const report=api.summarizePuzzleChecks(rows,{expected:20,model:true});
  assert.equal(report.complete,true);assert.equal(report.modelAccepted,0);assert.equal(report.offlineAccepted,20);assert.equal(report.allModel,false);
});
