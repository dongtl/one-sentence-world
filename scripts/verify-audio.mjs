// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Own headless browser, profile and local server only; speakers are muted.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdir, mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join, resolve, sep} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createGameServer} from '../server.mjs';

const executable = [process.env.BROWSER_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium', '/usr/bin/google-chrome'].find(path => path && existsSync(path));
assert(executable, 'Set BROWSER_PATH to an installed Chromium executable.');
const profile = await mkdtemp(join(tmpdir(), 'osw-audio-owned-'));
const output = resolve('work/audio-checks'); await mkdir(output, {recursive: true});
const server = createGameServer().listen(0, '127.0.0.1'); await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
const errors = [], requests = [];
let browser, socket;
async function poll(check, message) {
  for (let i = 0; i < 140; i++) {const result = await check(); if (result) return result; await delay(100);}
  throw new Error(message);
}
try {
  browser = spawn(executable, ['--headless=new', '--mute-audio', '--disable-gpu', '--disable-background-networking',
    '--no-first-run', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--window-size=1440,1080', 'about:blank'],
  {windowsHide: true, stdio: 'ignore'});
  const endpoint = await poll(async () => {
    try {
      const [port] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/);
      return (await fetch('http://127.0.0.1:' + port + '/json/list').then(r => r.json())).find(t => t.type === 'page')?.webSocketDebuggerUrl;
    } catch {return null;}
  }, 'Owned browser did not start');
  socket = new WebSocket(endpoint); await once(socket, 'open');
  const pending = new Map(); let sequence = 0;
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === 'Network.requestWillBeSent') requests.push(message.params.request.url);
    const waiting = pending.get(message.id); if (!waiting) return;
    pending.delete(message.id); clearTimeout(waiting.timeout);
    if (message.error) waiting.reject(new Error(message.error.message)); else waiting.resolve(message.result);
  });
  const command = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timeout = setTimeout(() => {pending.delete(id); reject(new Error('Timed out: ' + method));}, 12000);
    pending.set(id, {resolve, reject, timeout}); socket.send(JSON.stringify({id, method, params}));
  });
  const evaluate = async expression => {
    const result = await command('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const click = async selector => {await evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walking did not finish')};
  const ready = () => poll(() => evaluate('Boolean(document.querySelector("#room-title")?.textContent)'), 'Game not ready');
  const enabled = channel => evaluate('document.querySelector("#audio-' + channel + '").getAttribute("aria-pressed")==="true"');
  const volume = (channel, value) => evaluate('document.querySelector("#audio-volume-' + channel + '").value=' + value +
    '; document.querySelector("#audio-volume-' + channel + '").dispatchEvent(new Event("input",{bubbles:true}))');
  const currentSave = () => evaluate('localStorage.getItem("one-sentence-world/run/1")');
  const trustedClick = async selector => {
    const point = await evaluate('(() => {const r=document.querySelector(' + JSON.stringify(selector) + ').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
    await command('Input.dispatchMouseEvent', {type: 'mousePressed', button: 'left', clickCount: 1, ...point});
    await command('Input.dispatchMouseEvent', {type: 'mouseReleased', button: 'left', clickCount: 1, ...point});
  };
  await command('Runtime.enable'); await command('Page.enable'); await command('Network.enable');
  await command('Page.addScriptToEvaluateOnNewDocument', {source: `
    globalThis.audioProbe={contexts:[],active:new Set(),speech:[],gains:[],saveWrites:[]};
    const nativeSet=Storage.prototype.setItem,nativeRemove=Storage.prototype.removeItem,nativeClear=Storage.prototype.clear;
    const gameKeys=new Set(['one-sentence-world/run/1','one-sentence-world/backup/0.6']);
    Storage.prototype.setItem=function(key,value){if(this===localStorage&&gameKeys.has(key))audioProbe.saveWrites.push({key,operation:'set'});return nativeSet.call(this,key,value)};
    Storage.prototype.removeItem=function(key){if(this===localStorage&&gameKeys.has(key))audioProbe.saveWrites.push({key,operation:'remove'});return nativeRemove.call(this,key)};
    Storage.prototype.clear=function(){if(this===localStorage)audioProbe.saveWrites.push({operation:'clear'});return nativeClear.call(this)};
    if(globalThis.AudioContext){const Native=AudioContext;globalThis.AudioContext=class extends Native{
      constructor(...args){super(...args);audioProbe.contexts.push(this)}
      createGain(){const node=super.createGain();audioProbe.gains.push({context:this,node});return node}
      createOscillator(){const node=super.createOscillator(),start=node.start.bind(node),stop=node.stop.bind(node),ctx=this;
        node.start=(...args)=>{audioProbe.active.add(node);return start(...args)};
        node.stop=(time=0)=>{if(time<=ctx.currentTime+.005)audioProbe.active.delete(node);return stop(time)};
        node.addEventListener('ended',()=>audioProbe.active.delete(node));return node}
    }}
    if(globalThis.speechSynthesis){const original=speechSynthesis.speak.bind(speechSynthesis);
      speechSynthesis.speak=utterance=>{audioProbe.speech.push({local:utterance.voice?.localService,lang:utterance.voice?.lang});return original(utterance)}}
  `});
  await command('Emulation.setDeviceMetricsOverride', {width: 1440, height: 1080, deviceScaleFactor: 1, mobile: false});
  await command('Page.navigate', {url: base}); await ready();
  assert.equal(await evaluate('Boolean(document.querySelector("#audio-controls"))'), true, 'Audio controls must exist');
  assert.equal(await evaluate('audioProbe.contexts.length'), 0, 'Loading must stay silent');
  assert.equal(await evaluate('audioProbe.speech.length'), 0);
  await click('#mission-action'); const preserved = await currentSave(); assert(preserved);
  await click('#audio-menu summary');
  const writesBeforeAudio = await evaluate('audioProbe.saveWrites.length');
  await click('#audio-narration'); await volume('music', 0); await volume('effects', 70);
  assert.equal(await currentSave(), preserved, 'Settings must not write gameplay state');
  assert.equal(await evaluate('audioProbe.saveWrites.length'), writesBeforeAudio);
  await evaluate(`(async()=>{
    globalThis.originalAudioConstructor=AudioContext;const context=new AudioContext();await context.suspend();
    const resume=context.resume.bind(context);let denied=false;
    context.resume=()=>{if(!denied){denied=true;return Promise.reject(new DOMException('Test playback policy interruption','NotAllowedError'))}return resume()};
    globalThis.AudioContext=class {constructor(){return context}};
  })()`);
  await trustedClick('#audio-start');
  await poll(() => evaluate('!document.querySelector("#audio-start").hidden&&/retry|重试/i.test(document.querySelector("#audio-start").textContent)'), 'A policy rejection must leave a retry button');
  assert.equal(await evaluate('document.querySelector("#audio-music").disabled'), false);
  await trustedClick('#audio-start');
  await poll(() => evaluate('audioProbe.contexts[0]?.state==="running"'), 'Audio did not unlock');
  await evaluate('globalThis.AudioContext=originalAudioConstructor;delete globalThis.originalAudioConstructor');
  assert.equal(await evaluate('audioProbe.active.size'), 0, 'Zero music volume must be silent');
  await volume('music', 25);
  await poll(() => evaluate('audioProbe.active.size>0'), 'No real music nodes started');
  await click('#audio-music'); assert.equal(await enabled('music'), false);
  assert.equal(await evaluate('audioProbe.active.size'), 0, 'Music off stops scheduled nodes immediately');
  await click('#audio-effects'); assert.equal(await enabled('effects'), false);
  await click('#audio-music');
  await poll(() => evaluate('audioProbe.active.size>0'), 'Music did not restart independently');
  assert.equal(await enabled('effects'), false);
  await click('#audio-mute-all'); assert.equal(await evaluate('audioProbe.active.size'), 0);
  assert.equal(await enabled('music'), false); assert.equal(await enabled('effects'), false); assert.equal(await enabled('narration'), false);
  assert.equal(await currentSave(), preserved);
  await volume('music', 0); await command('Page.reload'); await ready();
  await click('#audio-menu summary');
  assert.equal(await enabled('music'), false); assert.equal(await enabled('effects'), false); assert.equal(await enabled('narration'), false);
  assert.equal(await evaluate('document.querySelector("#audio-volume-music").value'), '0');
  assert.equal(await evaluate('document.querySelector("#audio-start").hidden'), true, 'A muted saved setup should offer channel switches, not an activation button that plays nothing');
  assert.match(await evaluate('document.querySelector("#audio-status").textContent'), /muted|静音/i);
  assert.equal(await evaluate('audioProbe.contexts.length'), 0);
  assert.equal(await currentSave(), preserved);
  await click('#audio-settings summary');
  await evaluate('document.querySelector("#audio-volume-effects").focus()');
  await command('Input.dispatchKeyEvent', {type: 'keyDown', key: 'ArrowRight'});
  await command('Input.dispatchKeyEvent', {type: 'keyUp', key: 'ArrowRight'});
  assert.equal(await currentSave(), preserved, 'A volume slider must not move the player');

  const waveforms = await evaluate(`(async()=>{
    const {scheduleCue,scheduleMusicPhrase}=await import('/app/web/soundscape.mjs');
    const results=[];
    for(const kind of ['pump','memory','complete','music','muted']){
      const ctx=new OfflineAudioContext(1,48000,24000),gain=ctx.createGain();gain.gain.value=.25;gain.connect(ctx.destination);
      if(kind==='music')scheduleMusicPhrase(ctx,gain,'greenhouse',0,0);
      else scheduleCue(ctx,gain,kind==='muted'?'complete':kind,{volume:kind==='muted'?0:.45});
      const data=(await ctx.startRendering()).getChannelData(0);let sum=0,peak=0;
      for(const value of data){sum+=value*value;peak=Math.max(peak,Math.abs(value))}
      results.push({kind,energy:sum/data.length,peak})
    }return results;
  })()`);
  for (const item of waveforms) {
    if (item.kind === 'muted') assert.equal(item.peak, 0);
    else assert(item.energy > 0.0000001 && item.peak < 0.8, JSON.stringify(item));
  }
  const lifecycle = await evaluate(`(async()=>{
    const {createAudioController}=await import('/app/web/audio.mjs');
    const {greenhouse}=await import('/app/game/rooms.mjs');
    const {findSolution,makeState,advance}=await import('/app/game/engine.mjs');
    const controller=createAudioController({host:globalThis});controller.setEnabled('narration',false);
    await controller.unlock();const context=audioProbe.contexts.at(-1),initialMusic=audioProbe.active.size>0;
    controller.setEnabled('effects',false);const musicUnaffected=audioProbe.active.size>0;
    controller.setEnabled('music',false);const musicStopped=audioProbe.active.size===0;
    let before=makeState(greenhouse),pumpAction,pumpResult;
    for(const action of findSolution(greenhouse,null,{withRestore:true}).actions){
      const result=advance(greenhouse,before,action);
      if(action.type==='interact'){pumpAction=action;pumpResult=result;break}before=result.state;
    }
    controller.setEnabled('effects',true);controller.feedback(greenhouse,before,pumpAction,pumpResult);
    const realEffect=audioProbe.active.size>0;controller.setEnabled('effects',false);
    const effectsStopped=audioProbe.active.size===0;
    controller.setEnabled('music',true);await controller.setVisible(false);
    const backgroundQuiet=context.state==='suspended'&&audioProbe.active.size===0;
    await controller.setVisible(true);const resumed=context.state==='running'&&audioProbe.active.size>0;
    const count=audioProbe.contexts.length;for(let i=0;i<30;i++)controller.setScene(greenhouse);
    const sameContext=count===audioProbe.contexts.length;
    await new Promise(resolve=>setTimeout(resolve,220));
    const musicGain=audioProbe.gains.find(entry=>entry.context===context).node.gain,beforeFade=musicGain.value;
    controller.remember({en:'The water tank is full','zh-CN':'水箱是满的'});
    const fadeStarted=musicGain.value>0&&audioProbe.active.size>0;
    await new Promise(resolve=>setTimeout(resolve,80));
    const fadeProgressed=musicGain.value>0&&musicGain.value<beforeFade;
    controller.setEnabled('music',false);
    const muteObserved={immediateGain:musicGain.value,nodes:audioProbe.active.size};
    await new Promise(resolve=>setTimeout(resolve,20));muteObserved.afterRenderGain=musicGain.value;
    const muteOverridesFade=muteObserved.nodes===0&&muteObserved.afterRenderGain===0;
    controller.muteAll();
    await new Promise(resolve=>setTimeout(resolve,700));
    const noLateMusic=audioProbe.active.size===0;
    controller.dispose();
    const disposedQuiet=audioProbe.active.size===0;
    return {initialMusic,musicUnaffected,musicStopped,realEffect,effectsStopped,backgroundQuiet,resumed,sameContext,fadeStarted,fadeProgressed,muteOverridesFade,noLateMusic,disposedQuiet,muteObserved};
  })()`);
  assert(Object.entries(lifecycle).filter(([key]) => key !== 'muteObserved').every(([,value]) => value === true), JSON.stringify(lifecycle));
  // The real controller/speech API is used, including text fallback on headless systems without voices.
  const speechCheck = await evaluate(`(async()=>{
    const {createAudioController}=await import('/app/web/audio.mjs');
    const controller=createAudioController({host:globalThis});controller.setLanguage('en');
    controller.setEnabled('music',false);controller.setEnabled('effects',false);
    await controller.unlock();controller.narrate('intro');
    const result=controller.snapshot();controller.dispose();return result;
  })()`);
  assert.match(speechCheck.caption, /one true fact/i);
  assert.equal(await evaluate('audioProbe.speech.every(item=>item.local===true&&item.lang.toLowerCase().startsWith("en"))'), true);
  const legacyRaw = await readFile(new URL('../test/fixtures/save-v060-greenhouse.json', import.meta.url), 'utf8');
  await evaluate('localStorage.setItem("one-sentence-world/run/1",'+JSON.stringify(legacyRaw)+');localStorage.removeItem("one-sentence-world/backup/0.6")');
  await command('Page.reload'); await ready();
  assert.equal(await currentSave(), legacyRaw);
  assert.deepEqual(await evaluate('audioProbe.saveWrites'), [], 'Loading a legacy save must not write either game key');
  await evaluate('localStorage.setItem("one-sentence-world/run/1",localStorage.getItem("one-sentence-world/run/1"))');
  assert.equal(await evaluate('audioProbe.saveWrites.length'), 1, 'The write detector must catch same-value writes');
  await evaluate('audioProbe.saveWrites=[]');
  await volume('effects', 33); await click('#audio-music'); await click('#audio-mute-all');
  assert.equal(await currentSave(), legacyRaw);
  assert.equal(await evaluate('localStorage.getItem("one-sentence-world/backup/0.6")'), null);
  assert.deepEqual(await evaluate('audioProbe.saveWrites'), [], 'Audio settings must not write primary or migration backup');
  await evaluate('localStorage.setItem("one-sentence-world/run/1",'+JSON.stringify(preserved)+')');
  await command('Page.reload'); await ready();
  for (const width of [1440, 390, 320]) {
    await command('Emulation.setDeviceMetricsOverride', {width, height: 1080, deviceScaleFactor: 1, mobile: width < 600});
    for (const locale of ['zh-CN', 'en']) {
      await evaluate('document.querySelector("#language").value=' + JSON.stringify(locale) + ';document.querySelector("#language").dispatchEvent(new Event("change"));document.querySelector("#audio-menu").open=true;document.querySelector("#audio-settings").open=true;scrollTo(0,0)');
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'), true, 'Overflow: ' + width + '/' + locale);
      const controls = await evaluate('document.querySelector("#audio-controls").innerText');
      assert.doesNotMatch(controls, /undefined/);
      if (locale === 'en') assert.doesNotMatch(controls, /[\u3400-\u9fff]/u);
      const screenshot = await command('Page.captureScreenshot', {format: 'png', captureBeyondViewport: false});
      await writeFile(join(output, 'audio-' + width + '-' + locale + '.png'), Buffer.from(screenshot.data, 'base64'));
    }
  }
  assert.deepEqual(requests.filter(url => !url.startsWith(base) && !url.startsWith('data:')), []);
  assert.deepEqual(errors, []);
  await writeFile(join(output, 'report.json'), JSON.stringify({passed: true, waveforms, lifecycle, voiceStatus: speechCheck.voiceStatus,
    legacyAudioSaveWrites: 0, sameValueWriteDetectorVerified: true, playbackPolicyRetryVerified: true, screenshots: 6}, null, 2));
  console.log('PASS | real Web Audio waveforms; explicit activation; independent mute/zero/persistence; local-only speech or caption; sliders preserve save; zh/en 1440/390/320; no external audio requests.');
  console.log('Evidence: ' + output);
} finally {
  socket?.close();
  if (browser) {browser.kill(); await Promise.race([once(browser, 'exit').catch(() => {}), delay(3000)]);}
  await new Promise(resolve => server.close(resolve));
  const checked = resolve(profile);
  if (checked.startsWith(resolve(tmpdir()) + sep) && checked.includes('osw-audio-owned-'))
    await rm(checked, {recursive: true, force: true, maxRetries: 5, retryDelay: 100}).catch(() => {});
}
