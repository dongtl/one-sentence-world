// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Own ephemeral server, headless browser and isolated profile only.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createGameServer, loadOptionalEnvironment } from '../server.mjs';
import { modelFromEnvironment } from '../app/server/provider.mjs';
import { fixtureProvider, envelope, action } from './fixtures/swarm-provider.mjs';
import { WorldController } from '../app/swarm/controller.mjs';
import { serializeSwarmSave } from '../app/web/swarm-saves.mjs';

const live = process.argv.includes('--model');
const replayPath = process.argv.includes('--replay') ? process.argv[process.argv.indexOf('--replay') + 1] : null;
if (replayPath && live) throw new Error('Choose replay or a live check, not both.');
if (live) loadOptionalEnvironment(process.env.OSW_MODEL_ENV_FILE);
const fixture = fixtureProvider({ repair: true, delay: 55 });
const provider = live ? modelFromEnvironment(process.env) : { ...fixture, agentTurn(input, signal) {
  if (input.agent.id === 'coordinator' && input.agent.attempt === 1) return envelope([action('<span data-untrusted-tool>example</span>')]);
  return fixture.agentTurn(input, signal);
} };
if (live && !provider) throw new Error('Opt-in model check needs server-side model configuration.');
const executable = [process.env.BROWSER_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium', '/usr/bin/google-chrome'].filter(Boolean).find(path => existsSync(path));
if (!executable) throw new Error('Set BROWSER_PATH to a Chromium executable.');
const output = resolve('work/swarm-browser' + (replayPath ? '-replay' : live ? '-model' : ''));
await mkdir(output, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), 'osw-swarm-owned-'));
const server = createGameServer({ provider }).listen(0, '127.0.0.1');
const offline = createGameServer({ provider: null }).listen(0, '127.0.0.1');
await Promise.all([once(server, 'listening'), once(offline, 'listening')]);
const base = 'http://127.0.0.1:' + server.address().port;
const offlineBase = 'http://127.0.0.1:' + offline.address().port;
let browser, socket;
const evidence = { mode: live ? 'model' : 'fixture', checks: [], runs: [] };
async function poll(fn, message, timeout = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeout) { const result = await fn(); if (result) return result; await delay(100); }
  throw new Error(message);
}
try {
  browser = spawn(executable, ['--headless=new', '--disable-gpu', '--disable-background-networking', '--no-first-run', '--mute-audio',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, '--window-size=1440,1000', 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  const endpoint = await poll(async () => { try {
    const [port] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/);
    return (await fetch('http://127.0.0.1:' + port + '/json/list').then(r => r.json())).find(t => t.type === 'page')?.webSocketDebuggerUrl;
  } catch { return null; } }, 'Owned browser failed to start');
  socket = new WebSocket(endpoint); await once(socket, 'open');
  let seq = 0;
  const pending = new Map(), errors = [];
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
    const item = pending.get(message.id); if (!item) return;
    pending.delete(message.id); clearTimeout(item.timer);
    message.error ? item.reject(new Error(message.error.message)) : item.resolve(message.result);
  });
  const command = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq, timer = setTimeout(() => { pending.delete(id); reject(new Error('Timed out: ' + method)); }, 12000);
    pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const view = () => evaluate('globalThis.swarmGame?.inspect()');
  const ready = () => poll(() => evaluate('Boolean(globalThis.swarmGame && document.querySelector("#primary-action")?.textContent)'), 'Swarm page did not become interactive');
  const phase = expected => poll(async () => (await view()).phase === expected, 'Missing phase: ' + expected, live ? 105000 : 12000);
  const screenshot = async name => {
    const image = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(join(output, name + '.png'), Buffer.from(image.data, 'base64'));
  };
  const select = (selector, value) => evaluate(`document.querySelector(${JSON.stringify(selector)}).value=${JSON.stringify(value)};document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new Event('change'))`);
  const manual = async operations => {
    await click('#manual-open');
    for (const operation of operations) await click('[data-operation="' + operation + '"]');
    assert.equal(await evaluate('document.querySelector("#manual-confirm").disabled'), false);
    await click('#manual-confirm');
  };
  const memory = async field => {
    await click('#memory-open'); await click('[data-memory="' + field + '"]');
    assert.equal(await evaluate('document.querySelector("#memory-confirm").disabled'), false);
    await click('#memory-confirm');
  };
  await command('Runtime.enable'); await command('Page.enable');
  await command('Page.navigate', { url: base + '/swarm' }); await ready();
  if (replayPath) {
    const recorded = JSON.parse(await readFile(resolve(replayPath), 'utf8'));
    const run = recorded.runs.find(run => run.priority === 'backup-power');
    assert.equal(recorded.mode, 'model'); assert.equal(run.job.report.mode, 'model');
    const original = new WorldController({ world: run.world }).snapshot();
    const snapshot = { ...original, goalVersion: run.job.report.goalVersion, priority: run.priority, plans: run.job.report.proposals.map(candidate => [candidate.id, candidate]) };
    const raw = serializeSwarmSave(snapshot, run.job);
    await evaluate(`localStorage.setItem('one-sentence-world/swarm/1',${JSON.stringify(raw)})`);
    await command('Page.reload'); await ready(); await phase('review');
    for (const language of ['zh-CN', 'en']) {
      await select('#language', language); await screenshot('desktop-' + language);
      await click('#primary-action'); await screenshot('proposal-' + language); await click('#plan-close');
    }
    await click('#primary-action'); await click('#approve-plan');
    while ((await view()).phase === 'execute') await click('#primary-action');
    await phase('reset');
    for (const language of ['zh-CN', 'en']) {
      await select('#language', language); await click('#memory-open'); await click('[data-memory="water"]');
      await screenshot('memory-' + language); await click('#memory-close');
    }
    await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 1100, deviceScaleFactor: 1, mobile: true });
    for (const language of ['zh-CN', 'en']) {
      await select('#language', language); await evaluate('scrollTo(0,0)'); await screenshot('phone-' + language);
    }
    assert.equal(provider.calls.length, 0, 'Public evidence replay makes no model requests');
    evidence.mode = 'recorded-model-replay'; evidence.checks.push('Rendered actual retained model proposals and true memory preview, no API calls');
    console.log('PASS | public model evidence replay; screenshots: ' + output);
  } else {
  assert.equal((await view()).world.material, 3);
  assert.match(await evaluate('document.querySelector("#mission").innerText'), /温室/);
  assert.match(await evaluate('document.querySelector("[data-facility=bloom] strong").textContent'), /幼苗/, 'A facility name must not be a preference command');
  assert.equal(await evaluate('localStorage.getItem("one-sentence-world/swarm/1")'), null, 'Load must not write a save or call the model');
  if (!live) {
    assert.equal(provider.calls.length, 0);
    await click('#manual-open'); await click('[data-operation="repair_pump"]'); await click('[data-operation="repair_lamp"]');
    assert.equal(await evaluate('document.querySelector("#manual-confirm").disabled'), true, 'Total material cost must block a combined repair');
    assert.match(await evaluate('document.querySelector("#manual-preview").innerText'), /材料/);
    await click('#manual-close'); assert.equal((await view()).world.turn, 0);
    for (const kept of ['water', 'pump']) {
      if ((await view()).world.status === 'won') { await click('#primary-action'); await click('#rechallenge-confirm'); }
      await select('#priority', 'preserve-pump');
      await manual(['repair_pump']); if (kept === 'water') await manual(['fill']);
      await memory(kept);
      await command('Page.reload'); await ready();
      assert.equal((await view()).world[kept], kept === 'water' ? 3 : 1);
      await manual(kept === 'water' ? ['repair_lamp'] : ['repair_lamp', 'fill']); await manual(['grow']);
      assert.equal((await view()).world.status, 'won');
      assert.match(await evaluate('document.querySelector("#world-outcome").innerText'), kept === 'water' ? /未达成/ : /已达成/, 'Manual victory must check the chosen preference');
    }
    evidence.checks.push('Both manual routes, atomic total costs, truthful reset, refresh, victory');
    await click('#primary-action'); await click('#rechallenge-confirm');
    await click('#primary-action'); await phase('planning'); await click('#cancel-plan');
    const afterCancel = await evaluate('localStorage.getItem("one-sentence-world/swarm/1")');
    await delay(600); assert.equal((await view()).world.turn, 0);
    assert.equal(await evaluate('localStorage.getItem("one-sentence-world/swarm/1")'), afterCancel);
    evidence.checks.push('Cancelled result cannot mutate saved progress');
    await evaluate('globalThis.savedFetch=fetch;globalThis.fetch=(url,...args)=>String(url)==="/api/swarm"?Promise.reject(new Error("owned disconnect")):savedFetch(url,...args)');
    await click('#primary-action'); await poll(async () => (await view()).job.status === 'failed', 'Disconnected request did not stop');
    assert.equal((await view()).world.turn, 0); assert.match(await evaluate('document.querySelector("#phase-status").innerText'), /连接/);
    await evaluate('globalThis.fetch=savedFetch');
    evidence.checks.push('Visible connection failure preserves physical progress');
  }
  // Exactly two opt-in live requests: both meaningful priorities through the real page and HTTP route.
  for (const priority of ['backup-power', 'preserve-pump']) {
    if ((await view()).world.status === 'won') { await click('#primary-action'); await click('#rechallenge-confirm'); }
    await select('#priority', priority); await click('#primary-action');
    await poll(async () => (await view()).job.status !== 'running', 'Planning exceeded its bounded job', live ? 105000 : 12000);
    const planned = await view(); evidence.runs.push({ priority, world: planned.world, job: planned.job });
    await writeFile(join(output, 'evidence.json'), JSON.stringify(evidence, null, 2));
    assert.equal(planned.phase, 'review', 'No reviewed, engine-checked proposal: ' + planned.job.status + '/' + planned.job.error);
    assert.equal(planned.job.report.mode, live ? 'model' : 'fixture');
    assert.equal(planned.world.turn, 0, 'AI planning is never physical construction');
    if (!live) {
      const previous = await evaluate('localStorage.getItem("one-sentence-world/swarm/1")');
      await select('#priority', priority === 'backup-power' ? 'preserve-pump' : 'backup-power');
      assert.equal((await view()).priority, priority); assert.equal(await evaluate('localStorage.getItem("one-sentence-world/swarm/1")'), previous);
      assert.match(await evaluate('document.querySelector("#priority-state").innerText'), /未提交/);
      await select('#priority', priority);
    }
    await screenshot('plan-' + priority);
    await click('#primary-action');
    assert.equal(await evaluate('document.querySelector("#plan-dialog").open'), true);
    await click('#approve-plan'); await phase('execute');
    while ((await view()).phase === 'execute') await click('#primary-action');
    await phase('reset'); await command('Page.reload'); await ready(); await phase('reset');
    await screenshot('reset-' + priority);
    const field = priority === 'backup-power' ? 'water' : 'pump';
    await memory(field);
    while ((await view()).phase === 'execute') await click('#primary-action');
    const won = await view(); assert.equal(won.world.status, 'won');
    assert.equal(priority === 'backup-power' ? won.world.power >= 1 : won.world.pump === 1, true);
    evidence.runs.at(-1).final = won.world;
    await screenshot('won-' + priority);
  }
  evidence.checks.push('Two reviewed priorities, human approval, round execution, reload at reset, honest source, genuine objectives');
  if (!live) {
    const wonRaw = await evaluate('localStorage.getItem("one-sentence-world/swarm/1")');
    for (const width of [1440, 390, 320]) {
      await command('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width < 600 });
      for (const language of ['zh-CN', 'en']) {
        await select('#language', language);
        assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'Overflow: ' + width + '/' + language);
        if (width < 600) assert.equal(await evaluate('(()=>{scrollTo(0,0);const r=document.querySelector("#primary-action").getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight})()'), true, 'Phone primary action must stay in reach');
        if (language === 'en') assert.doesNotMatch(await evaluate('document.querySelector("main").innerText'), /[\u3400-\u9fff]/u);
        assert.equal(await evaluate('localStorage.getItem("one-sentence-world/swarm/1")'), wonRaw, 'Language must not rewrite game');
        await screenshot('won-' + width + '-' + language);
        await click('#rules-open'); assert.equal(await evaluate('document.querySelector("#rules-dialog").open'), true);
        assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true); await click('#rules-close');
      }
    }
    await click('#audio-start'); await click('#audio-music'); await click('#audio-effects'); await click('#audio-narration');
    await evaluate('document.querySelector("#audio-settings").open=true'); await click('#audio-mute-all');
    for (const channel of ['music', 'effects', 'narration']) assert.equal(await evaluate(`document.querySelector('#audio-${channel}').getAttribute('aria-pressed')`), 'false');
    await click('#log-open'); assert.equal(await evaluate('document.querySelector("#log-dialog").open'), true);
    assert.equal(await evaluate('document.querySelectorAll("#log-dialog [data-untrusted-tool]").length'), 0, 'Model tool labels must render as inert text');
    assert.match(await evaluate('document.querySelector("#log-dialog").innerText'), /4.*3/, 'A blocked simulation must explain actual needed and available material');
    assert.equal(await evaluate('document.querySelectorAll("#log-dialog [data-handoff]").length>0'), true, 'Handoff relationships and material versions must be visible');
    assert.doesNotMatch(await evaluate('document.querySelector("#log-dialog").innerText'), /PRIVATE_BUILDER/); await click('#log-close');
    const init = await command('Page.addScriptToEvaluateOnNewDocument', { source: 'const realFetch=fetch;let failStatus=true;globalThis.fetch=(url,...args)=>String(url)==="/api/swarm/status"&&failStatus?(failStatus=false,Promise.reject(new Error("owned restart"))):realFetch(url,...args);' });
    await command('Page.reload'); await ready();
    await poll(() => evaluate('document.querySelector("#source-mode").dataset.mode === "unavailable"'), 'A transient status error must not be reported as missing model configuration');
    await click('#model-retry'); await poll(() => evaluate('document.querySelector("#source-mode").dataset.mode === "fixture"'), 'Status retry must reconnect without reload');
    await command('Page.removeScriptToEvaluateOnNewDocument', { identifier: init.identifier });
    await evaluate('document.querySelector("#rules-open").focus()'); await click('#rules-open');
    await command('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await poll(() => evaluate('!document.querySelector("#rules-dialog").open'), 'Escape did not close the native dialog');
    assert.equal(await evaluate('document.querySelector("#rules-dialog").open'), false);
    assert.equal(await evaluate('document.activeElement.id'), 'rules-open', 'Dialog must return keyboard focus');
    evidence.checks.push('Bilingual 1440/390/320, dialogs, independent audio/mute, public logs');
    await evaluate('localStorage.setItem("one-sentence-world/swarm/1","BROKEN_SAVE_BYTES")');
    await command('Page.reload'); await ready();
    assert.equal((await view()).save.status, 'corrupt');
    assert.equal(await evaluate('localStorage.getItem("one-sentence-world/swarm/1")'), 'BROKEN_SAVE_BYTES');
    assert.equal(await evaluate('document.querySelector("#primary-action").disabled'), true);
    await click('[data-facility="pump"]');
    assert.equal(await evaluate('document.querySelector("#manual-dialog").open'), false, 'Facility shortcuts must respect damaged-save recovery');
    await click('#save-recover'); await click('#recovery-confirm');
    assert.equal((await view()).save.status, 'saved');
    await command('Page.navigate', { url: offlineBase + '/swarm' }); await ready();
    await poll(() => evaluate('document.querySelector("#source-mode").dataset.mode === "manual"'), 'Missing offline source label');
    assert.equal(await evaluate('document.querySelector("#primary-action").disabled'), false, 'No-model phone primary action must offer manual practice');
    await click('#primary-action'); await click('[data-operation="repair_pump"]'); await click('#manual-confirm'); assert.equal((await view()).world.pump, 1);
    for (let turn = 1; turn < 8; turn++) await manual(['wait']);
    assert.equal((await view()).phase, 'failed');
    assert.equal(await evaluate('document.querySelector("#rechallenge-open")?.hidden'), false, 'Failed cycles must offer a baseline rechallenge');
    await click('#primary-action'); await click('[data-memory="pump"]'); await click('#memory-confirm');
    assert.equal((await view()).world.cycle, 2); assert.equal((await view()).world.pump, 1); assert.equal((await view()).world.turn, 0);
    await click('#manual-open'); await click('[data-operation="wait"]');
    await evaluate('localStorage.setItem("one-sentence-world/swarm/1",localStorage.getItem("one-sentence-world/swarm/1")+" ")');
    await click('#manual-confirm');
    assert.equal((await view()).save.status, 'conflict'); assert.equal((await view()).world.turn, 0);
    assert.match(await evaluate('document.querySelector("#manual-preview").innerText'), /另一个|Another/i, 'Conflict must be visible inside an already-open confirmation');
    await click('#manual-close');
    await evaluate(`localStorage.setItem('one-sentence-world/swarm/1',${JSON.stringify(wonRaw)})`); await command('Page.reload'); await ready();
    await poll(() => evaluate('document.querySelector("#source-mode").dataset.mode === "manual"'), 'Current offline status must not be masked by historical report provenance');
    assert.match(await evaluate('document.querySelector("#last-source").innerText'), /fixture|样例/i);
    evidence.checks.push('Damaged bytes preserved, explicit backup recovery, no-model manual practice');
  }
  assert.deepEqual(errors, []);
  evidence.checks.push('No uncaught browser exceptions');
  console.log('PASS | swarm browser (' + evidence.mode + '): ' + evidence.checks.join('; '));
  }
} catch (error) {
  evidence.failure = error.message; throw error;
} finally {
  await writeFile(join(output, 'evidence.json'), JSON.stringify(evidence, null, 2));
  socket?.close(); if (browser) { browser.kill(); await Promise.race([once(browser, 'exit').catch(() => {}), delay(3000)]); }
  for (const service of [server, offline]) { service.closeAllConnections(); await new Promise(resolve => service.close(resolve)); }
  const checked = resolve(profile);
  if (checked.startsWith(resolve(tmpdir()) + sep) && checked.includes('osw-swarm-owned-')) await rm(checked, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
}
