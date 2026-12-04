// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { generateRoom } from './app/game/harness.mjs';
import { readLocalMemory, verifyPhraseFact, readRoomMemory } from './app/game/memory.mjs';
import { listMemoryFacts, captureFact } from './app/game/facts.mjs';
import { readState } from './app/game/state.mjs';
import { validateCarriedFact, validateRoom } from './app/game/schema.mjs';
import { missingEnglish } from './app/game/i18n.mjs';
import { modelFromEnvironment } from './app/server/provider.mjs';
import {normalizeDirector} from './app/game/director.mjs';
import { readPuzzleHistory } from './app/game/puzzle-quality.mjs';
import { createGenerationLogger } from './app/server/generation-log.mjs';
import { createSwarmService, validateSwarmBody } from './app/server/swarm-service.mjs';

const LIMIT = 64000;

function reply(response, status, body) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store', 'x-content-type-options': 'nosniff'
  });
  response.end(JSON.stringify(body));
}

async function jsonFrom(request) {
  if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) {
    throw new Error('请使用 application/json');
  }
  if (Number(request.headers['content-length']) > LIMIT) throw new Error('请求数据过大');
  let byteCount = 0;
  const chunks = [];
  for await (const chunk of request) {
    byteCount += chunk.length;
    if (byteCount > LIMIT) throw new Error('请求数据过大');
    chunks.push(chunk);
  }
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (input === null || Array.isArray(input) || typeof input !== 'object') throw new Error('请求格式错误');
  const pending = [input];
  while (pending.length) {
    const value = pending.pop();
    if (value && typeof value === 'object') for (const [key,child] of Object.entries(value)) {
      if (['__proto__','prototype','constructor'].includes(key)) throw new Error('请求包含不支持的原型键');
      if (child && typeof child === 'object') pending.push(child);
    }
  }
  return input;
}

function boundedInteger(value, low, high) {
  return Number.isInteger(value) && value >= low && value <= high;
}

function protocolFor(input) {
  const version = input.protocolVersion ?? 1;
  if (version !== 1 && version !== 2) throw new Error('不支持这个协议版本');
  return version;
}

function levelRequest(input) {
  const protocolVersion = protocolFor(input);
  if (!boundedInteger(input.index, 1, 1000000) || !boundedInteger(input.seed, 0, 0xffffffff)) {
    throw new Error('关卡序号或运行种子无效');
  }
  const recent = input.recent ?? [];
  if (!Array.isArray(recent) || recent.length > 6 ||
      recent.some(signature => typeof signature !== 'string' || signature.length > 5200)) {
    throw new Error('最近关卡记录超出范围');
  }
  const remembered = validateCarriedFact(input.remembered);
  if ((protocolVersion === 2) !== (remembered.version === 2)) throw new Error('事实格式与协议版本不符');
  let quality={};
  if(input.qualityVersion!=null){
    if(input.qualityVersion!==1||protocolVersion!==2)throw new Error('不支持这个玩法验收版本');
    const raw=input.history??[];
    if(!Array.isArray(raw)||raw.length>20)throw new Error('玩法历史超出范围');
    const history=readPuzzleHistory(raw);
    if(history.length!==raw.length)throw new Error('玩法历史格式无效');
    quality={qualityVersion:1,history,...(input.director!=null?{director:normalizeDirector(input.director)}:{})};
  }
  if(input.generationMode!=null&&!['ai','offline'].includes(input.generationMode))throw new Error('生成方式无效');
  return { protocolVersion, index: input.index, seed: input.seed, remembered, recent,
    ...(input.generationMode!=null?{generationMode:input.generationMode}:{}),
    library: input.library ?? {},...quality };
}

function memoryRequest(input) {
  const protocolVersion = protocolFor(input);
  if (protocolVersion === 2) {
    if (typeof input.phrase !== 'string' || !input.phrase.trim() || input.phrase.length > 120) {
      throw new Error('需要一句 120 字以内的事实');
    }
    const room = validateRoom(input.room);
    const current = readState(room, input.current);
    if (!current) throw new Error('当前房间状态无效');
    return {protocolVersion, phrase: input.phrase, room, current};
  }
  if (typeof input.phrase !== 'string' || !input.phrase.trim() || input.phrase.length > 120 ||
      !boundedInteger(input.observed?.water, 0, 3) || !boundedInteger(input.observed?.power, 0, 3)) {
    throw new Error('需要一段≤120字的存档和当前水量、电量');
  }
  return { phrase: input.phrase, observed: { water: input.observed.water, power: input.observed.power } };
}

const contentType = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'], ['LICENSE', 'text/plain; charset=utf-8'],
  ['.svg', 'image/svg+xml']
]);

function publicFile(path) {
  if (path === '/') return './index.html';
  if (path === '/swarm' || path === '/swarm/') return './swarm.html';
  if (path === '/swarm.css') return './swarm.css';
  if (path === '/app/web/swarm-art/greenhouse.svg') return '.' + path;
  if (/^\/app\/swarm\/(?:world|plans|controller|public)\.mjs$/.test(path)) return '.' + path;
  if (path === '/style.css') return './style.css';
  if (path === '/LICENSE') return './LICENSE';
  if (/^\/app\/(?:web|game)\/[a-z][a-z0-9-]*\.mjs$/.test(path)) return '.' + path;
  return null;
}

function errorMessage(error) {
  return String(error?.message || '请求失败').slice(0, 250);
}

async function streamLevel(response, generate) {
  response.writeHead(200, {
    'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff', 'x-accel-buffering': 'no'
  });
  response.flushHeaders();
  function send(message) {
    if (!response.destroyed) response.write(JSON.stringify(message) + '\n');
  }
  try {
    const level = await generate(event => send({ type: 'progress', event }));
    send({ type: 'result', level });
  } catch (error) {
    send({ type: 'error', error: errorMessage(error) });
  } finally {
    if (!response.destroyed) response.end();
  }
}

export function createGameServer({ provider = null, generationLogger = null } = {}) {
  const swarmService = createSwarmService({ provider });
  let pendingModelRequests = 0;

  async function modelSlot(operation) {
    const permitted = provider && pendingModelRequests < 2;
    if (permitted) pendingModelRequests++;
    try {
      return await operation(permitted ? provider : null);
    } finally {
      if (permitted) pendingModelRequests--;
    }
  }

  const server = createServer(async (request, response) => {
    const path = (request.url ?? '').split('?')[0];
    if (['GET', 'HEAD'].includes(request.method) && path === '/api/swarm/status') return reply(response, 200, swarmService.status());
    if (request.method === 'POST' && path === '/api/swarm') {
      let streaming = false;
      const connection = new AbortController();
      response.once('close', () => { if (!response.writableEnded) connection.abort(); });
      const send = message => {
        if (response.destroyed) return;
        if (!streaming) { response.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-accel-buffering': 'no' }); response.flushHeaders(); streaming = true; }
        response.write(JSON.stringify(message) + '\n');
      };
      try {
        const input = validateSwarmBody(await jsonFrom(request));
        const result = await swarmService.plan({ ...input, signal: connection.signal, onEvent: event => send({ type: 'progress', event }) });
        send({ type: 'result', ...result });
      } catch (error) {
        const code = ['INVALID_INPUT', 'INVALID_SNAPSHOT', 'MODEL_UNAVAILABLE', 'SWARM_BUSY', 'WORLD_CLOSED', 'CANCELLED'].includes(error.code) ? error.code : 'INVALID_INPUT';
        if (!response.destroyed) {
          if (streaming) send({ type: 'error', code });
          else return reply(response, error.status ?? 400, { code, error: code });
        }
      } finally { if (streaming && !response.destroyed) response.end(); }
      return;
    }
    if ((request.method === 'GET' || request.method === 'HEAD') && path === '/api/health') {
      return reply(response, 200, { ok: true, mode: provider ? 'model' : 'offline', qualityVersion: 1 });
    }

    if (request.method === 'POST' && ['/api/memory', '/api/next', '/api/localize'].includes(path)) {
      try {
        const input = await jsonFrom(request);
        if (path === '/api/localize') {
          const room = validateRoom(input.room);
          if (!missingEnglish(room).length) return reply(response, 200, { translations: room.translations ?? { en: {} } });
          const translations = await modelSlot(async active => {
            if (typeof active?.translate !== 'function') throw new Error('翻译不可用，请稍后重试');
            return active.translate(room);
          });
          return reply(response, 200, { translations });
        }
        if (path === '/api/memory') {
          if (protocolFor(input) === 2) {
            const {phrase, room, current} = memoryRequest(input);
            try {
              return reply(response, 200, {fact: readRoomMemory(phrase, room, current), source: 'local'});
            } catch (localFailure) {
              if (localFailure.code !== 'FACT_UNSUPPORTED') throw localFailure;
              const candidates = listMemoryFacts(room, current);
              const fact = await modelSlot(async active => {
                if (typeof active?.parseFact !== 'function') throw localFailure;
                const guessed = await active.parseFact({phrase, definitions: candidates.map(item => item.definition), observed: current.values});
                if (!guessed || typeof guessed !== 'object' || Array.isArray(guessed) || guessed.unsupported ||
                    Object.keys(guessed).length !== 2 || !Object.hasOwn(guessed, 'id') || !Object.hasOwn(guessed, 'value') ||
                    !candidates.some(item => item.definition.id === guessed.id)) throw new Error('未能识别一条明确的当前事实');
                const actual = captureFact(room, current, guessed.id);
                if (guessed.value !== actual.value) throw new Error('这句话还不成立，请选择真实状态');
                return actual;
              });
              return reply(response, 200, {fact, source: 'model'});
            }
          }
          const { phrase, observed } = memoryRequest(input);
          try {
            return reply(response, 200, { fact: readLocalMemory(phrase, observed), source: 'local' });
          } catch (localFailure) {
            const result = await modelSlot(async active => {
              if (!active) throw localFailure;
              const guessed = await active.parse(phrase, observed);
              if (guessed?.unsupported) throw localFailure;
              return verifyPhraseFact(guessed, observed);
            });
            return reply(response, 200, { fact: result, source: 'model' });
          }
        }
        const draft = levelRequest(input);
        const connection = new AbortController();
        response.once('close', () => {
          if (!response.writableEnded) connection.abort();
        });
        const diagnosticId=randomUUID();
        const generate = onProgress => modelSlot(async active => {
          const level=await generateRoom(draft, {
            provider: active, onProgress, signal: connection.signal, diagnosticId,
            onDiagnostic:typeof generationLogger==='function'?record=>generationLogger(record):undefined
          });
          if(draft.qualityVersion!==1&&typeof generationLogger==='function'){
            try{level.diagnosticSaved=(await generationLogger({id:diagnosticId,index:draft.index,seed:draft.seed,source:level.source,
              qualityVersion:0,remembered:draft.remembered,room:level.room,attempts:level.attempts,stages:level.collaboration??[]}))!==false;}
            catch{level.diagnosticSaved=false;}
          }
          return {...level,diagnosticId};
        });
        if (request.headers.accept?.toLowerCase().includes('application/x-ndjson')) {
          return await streamLevel(response, generate);
        }
        const level = await generate();
        if (!response.destroyed) return reply(response, 200, level);
      } catch (error) {
        if (!response.destroyed) return reply(response, 400, { error: errorMessage(error) });
      }
      return;
    }

    if (!['GET', 'HEAD'].includes(request.method)) return reply(response, 405, { error: '不支持这个方法' });
    const filename = publicFile(path);
    if (!filename) return reply(response, 404, { error: '找不到页面' });
    try {
      const bytes = await readFile(new URL(filename, import.meta.url));
      response.writeHead(200, {
        'content-type': filename === './LICENSE' ? contentType.get('LICENSE') : contentType.get(filename.slice(filename.lastIndexOf('.'))),
        'content-length': bytes.length,
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff'
      });
      response.end(request.method === 'HEAD' ? undefined : bytes);
    } catch {
      reply(response, 404, { error: '找不到页面' });
    }
  });

  server.requestTimeout = 45000;
  server.headersTimeout = 10000;
  return server;
}

export function loadOptionalEnvironment(path=fileURLToPath(new URL('./.env',import.meta.url))) {
  try{loadEnvFile(path);return true;}catch(error){if(error.code==='ENOENT')return false;throw error;}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  loadOptionalEnvironment();
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 4173);
  if (!boundedInteger(port, 1, 65535)) throw new Error('PORT 需要是 1 至 65535 之间的整数');
  const provider = modelFromEnvironment(process.env);
  const generationLogger=createGenerationLogger({directory:fileURLToPath(new URL('./work/generation-runs/',import.meta.url)),
    secrets:[process.env.OSW_MODEL_API_KEY].filter(Boolean)});
  createGameServer({ provider, generationLogger }).listen(port, host, () => {
    console.log('世界只存一句话 · http://' + host + ':' + port + ' · ' +
      (provider ? '模型生成' : '内置生成'));
  });
}
