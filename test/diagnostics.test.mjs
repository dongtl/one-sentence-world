// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {generateRoom} from '../app/game/harness.mjs';
import {puzzleFact} from './helpers/puzzle-fixtures.mjs';
import {makeState} from '../app/game/engine.mjs';
const url=new URL('../app/web/diagnostics.mjs',import.meta.url);
const api=existsSync(url)?await import(url):{};
test('当前关卡诊断可复核规则和质量，白名单排除原句、设置和凭据',async()=>{
  assert.equal(typeof api.buildRunDiagnostic,'function');const fact=puzzleFact();
  const level=await generateRoom({protocolVersion:2,qualityVersion:1,index:1,seed:781045,remembered:fact});
  const result=api.buildRunDiagnostic({index:1,seed:781045,room:level.room,startFact:fact,current:makeState(level.room,fact),
    entryPhrase:'PRIVATE_PHRASE',latestPhrase:'PRIVATE_PHRASE',settings:{key:'PRIVATE_KEY'},env:{key:'PRIVATE_KEY'},
    verification:{...level,credentials:'PRIVATE_KEY',design:{...level.design,extra:{playerPhrase:'NONGAME_PRIVATE',accessToken:'NONGAME_PRIVATE'}},
      provenance:{...level.provenance,extra:{accessToken:'NONGAME_PRIVATE'}},collaboration:[{stage:'design',status:'accepted',detail:'OK',extra:{accessToken:'NONGAME_PRIVATE'}}]},puzzleHistory:[]});
  assert.equal(result.qualityVersion,1);assert.equal(result.room.id,level.room.id);assert(result.verification.quality.exhaustive);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE_KEY|PRIVATE_PHRASE|credentials|settings|entryPhrase|latestPhrase|NONGAME_PRIVATE/);
  assert(result.verification.brief.challenge.en);
});
