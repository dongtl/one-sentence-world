// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { existsSync } from 'node:fs';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import { replay } from '../app/game/engine.mjs';
import { missingEnglish } from '../app/game/i18n.mjs';
import { modelFromEnvironment } from '../app/server/provider.mjs';
import { createGameServer } from '../server.mjs';

async function verifyBranch(base, field, technique) {
  const remembered = { field, value: 3 };
  const label = field === 'water' ? '满水路线' : '满电路线';
  const response = await fetch(base + '/api/next', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' },
    body: JSON.stringify({ index: 1, seed: 781045, remembered }),
    signal: AbortSignal.timeout(65000)
  });
  if (!response.ok) {
    const failure = await response.json();
    throw new Error(failure.error || '模型验收请求失败。');
  }
  let result;
  const lines = createInterface({ input: Readable.fromWeb(response.body), crlfDelay: Infinity });
  for await (const line of lines) {
    const message = JSON.parse(line);
    if (message.type === 'result') result = message.level;
    if (message.type === 'error') throw new Error(message.error);
    if (message.type === 'progress') {
      const { elapsedMs, detail } = message.event;
      console.log(label + ' · ' + (elapsedMs / 1000).toFixed(1) + ' 秒 · ' + detail);
    }
  }
  if (!result) throw new Error('模型验收没有收到关卡。');
  if (result.source !== 'model') {
    const reasons = result.attempts.filter(attempt => attempt.source === 'model').map(attempt => attempt.reason);
    throw new Error('本次使用了内置关卡。模型尝试记录为 ' + reasons.join(' / '));
  }
  const stages = result.collaboration ?? [];
  const completed = stage => stages.some(event => event.stage === stage && event.status === 'accepted');
  const asset = result.assetProof?.find(proof => proof.mode === 'new' && proof.opensCrossing);
  const needsNewAsset = technique === 'bridge';
  if (result.room.technique !== technique || !replay(result.room, result.solution, remembered).state.won ||
      !result.impact?.difference || !completed('design') || !completed('rules') || !completed('publish') ||
      missingEnglish(result.room).length || (needsNewAsset && (!asset || !completed('asset')))) {
    throw new Error('模型关卡没有通过协作、解法和记忆效果的复核。');
  }
  return { field, room: result.room.title, signature: result.signature, moves: result.impact.moves,
    baselineMoves: result.impact.baselineMoves, difference: result.impact.difference, asset, stages };
}

let server;
try {
  const envPath = fileURLToPath(new URL('../.env', import.meta.url));
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const provider = modelFromEnvironment(process.env);
  if (!provider) throw new Error('请先在项目的 .env 配置 OSW_MODEL_URL 和 OSW_MODEL_NAME。');

  server = createGameServer({ provider }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const health = await fetch(base + '/api/health').then(response => response.json());
  if (health.mode !== 'model') throw new Error('临时游戏服务没有启用模型。');

  const branches = await Promise.allSettled([verifyBranch(base, 'water', 'bridge'), verifyBranch(base, 'power', 'switchyard')]);
  for (const [index, branch] of branches.entries()) {
    if (branch.status === 'rejected') {
      console.error((index === 0 ? '满水路线' : '满电路线') + ' · ' + branch.reason.message);
      process.exitCode = 1;
    } else {
      const { signature, ...result } = branch.value;
      console.log('在线模型验收通过 · ' + result.room);
      console.log(JSON.stringify(result, null, 2));
    }
  }
  if (branches.every(branch => branch.status === 'fulfilled') && branches[0].value.signature === branches[1].value.signature) {
    throw new Error('两个分支提交了相同的地图和规则。');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (server) await new Promise(resolve => server.close(resolve));
}
