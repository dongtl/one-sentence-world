// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {advance, findSolution, makeState} from '../app/game/engine.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
const audioURL = new URL('../app/web/audio.mjs', import.meta.url);
const scoreURL = new URL('../app/web/soundscape.mjs', import.meta.url);
const audio = existsSync(audioURL) ? await import(audioURL) : {};
const score = existsSync(scoreURL) ? await import(scoreURL) : {};

function device({voices = [], resumeGate, contextError = false} = {}) {
  const values = new Map();
  const calls = {contexts: 0, music: [], effects: [], cancelled: 0, spoken: [], stops: 0, disposed: 0};
  const listeners = new Map();
  let availableVoices = voices;
  const host = {
    AudioContext: class {
      constructor() { if (contextError) throw new Error('Unavailable'); calls.contexts++; this.state = 'suspended'; }
      async resume() { if (resumeGate) await resumeGate; this.state = 'running'; }
      async suspend() { this.state = 'suspended'; }
      async close() { this.state = 'closed'; }
    },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    speechSynthesis: {
      getVoices: () => availableVoices,
      speak: utterance => calls.spoken.push(utterance),
      cancel: () => calls.cancelled++,
      addEventListener: (name, handler) => listeners.set(name, handler),
      removeEventListener: (name, handler) => { if (listeners.get(name) === handler) listeners.delete(name); }
    },
    setTimeout, clearTimeout
  };
  const storage = {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
  const backend = {
    setMusic: (scene, volume) => calls.music.push({scene, volume}),
    effect: (kind, volume) => calls.effects.push({kind, volume}),
    stop: () => calls.stops++, dispose: () => calls.disposed++
  };
  return {host, storage, calls, values, backend, listeners,
    voicesChanged(next) { availableVoices = next; listeners.get('voiceschanged')?.(); },
    controller(options = {}) { return audio.createAudioController({host, storage, makeSoundscape: () => backend, ...options}); }};
}
const english = {lang: 'en-US', localService: true, name: 'Local English'};
const chinese = {lang: 'zh-CN', localService: true, name: 'Local Chinese'};
const cloud = {lang: 'en-US', localService: false, name: 'Remote English'};

test('音频偏好保留关闭与零音量，只读设置不会访问关卡存档', () => {
  assert.equal(typeof audio.readAudioSettings, 'function');
  const requested = [];
  const settings = audio.readAudioSettings({getItem(key) {
    requested.push(key);
    return JSON.stringify({music: false, effects: true, narration: false, musicVolume: 0, effectsVolume: 0.7, narrationVolume: 1});
  }});
  assert.deepEqual(requested, ['one-sentence-world/audio/1']);
  assert.equal(settings.music, false); assert.equal(settings.narration, false);
  assert.equal(settings.musicVolume, 0); assert.equal(settings.effectsVolume, 0.7);
  assert.deepEqual(audio.readAudioSettings({getItem() {throw new Error('blocked');}}), audio.DEFAULT_AUDIO_SETTINGS);
  assert.deepEqual(audio.readAudioSettings({getItem() {return '{broken';}}), audio.DEFAULT_AUDIO_SETTINGS);
  const invalid = audio.readAudioSettings({getItem() {return '{"music":"false","effectsVolume":900,"narrationVolume":null}';}});
  assert.equal(invalid.music, true); assert.equal(invalid.effectsVolume, 1);
  assert.equal(invalid.narrationVolume, 0.85);
});

test('旁白只选择当前语言的本地语音，不能把云端或另一语言当作回退', () => {
  assert.equal(typeof audio.selectLocalVoice, 'function');
  assert.equal(audio.selectLocalVoice([cloud, chinese, english], 'en'), english);
  assert.equal(audio.selectLocalVoice([cloud, chinese], 'en'), null);
  assert.equal(audio.selectLocalVoice([english, chinese], 'zh-CN'), chinese);
  assert.equal(audio.selectLocalVoice([{...english, localService: undefined}], 'en'), null);
});

test('声音反馈读取真实引擎结果，拒绝的操作没有成功提示，出口变化能被听见', () => {
  assert.equal(typeof audio.transitionCues, 'function');
  let state = makeState(greenhouse);
  const rejected = advance(greenhouse, state, {type: 'interact', id: 'pump'});
  assert.deepEqual(audio.transitionCues(greenhouse, state, {type: 'interact', id: 'pump'}, rejected), ['blocked']);
  let heardPump = false, heardUnlock = false, heardVictory = false;
  for (const action of findSolution(greenhouse, null, {withRestore: true}).actions) {
    if (action.type === 'restore') { state = makeState(greenhouse, action.fact); continue; }
    const result = advance(greenhouse, state, action);
    const cues = audio.transitionCues(greenhouse, state, action, result);
    heardPump ||= cues.includes('pump'); heardUnlock ||= cues.includes('unlock'); heardVictory ||= cues.includes('complete');
    state = result.state;
  }
  assert(heardPump && heardUnlock && heardVictory);
});

test('原创乐句与场景选择有界，生成房间不需要新下载音乐', () => {
  assert.equal(typeof score.musicPhrase, 'function');
  assert.equal(audio.sceneForRoom(greenhouse), 'greenhouse');
  assert.equal(audio.sceneForRoom({technique: 'bridge'}), 'water');
  assert.equal(audio.sceneForRoom({technique: 'switchyard'}), 'power');
  assert.equal(audio.sceneForRoom({technique: 'untrusted model text'}), 'relay');
  const signatures = new Set();
  for (const scene of ['greenhouse', 'water', 'power', 'relay']) {
    const phrase = score.musicPhrase(scene, 0);
    assert(phrase.length >= 8 && phrase.length <= 48);
    for (const note of phrase) {
      assert(note.frequency >= 40 && note.frequency <= 2000);
      assert(note.at >= 0 && note.at < 8);
      assert(note.duration > 0 && note.duration <= 9);
      assert(note.gain > 0 && note.gain <= 0.12);
    }
    signatures.add(JSON.stringify(phrase));
  }
  assert.equal(signatures.size, 4);
});

test('首次启用前不创建设备，频道互不影响，偏好保存不写游戏存档', async () => {
  assert.equal(typeof audio.createAudioController, 'function');
  const d = device({voices: [english]}); const controller = d.controller();
  controller.setScene(greenhouse);
  assert.equal(d.calls.contexts, 0); assert.equal(d.calls.spoken.length, 0);
  controller.setLanguage('en'); controller.setEnabled('music', false); controller.setVolume('effects', 0);
  await controller.unlock();
  assert.equal(controller.snapshot().activated, true);
  assert.equal(d.calls.contexts, 1);
  assert.equal(d.calls.music.filter(call => call.volume > 0).length, 0);
  assert.equal(controller.snapshot().settings.effectsVolume, 0);
  assert.deepEqual([...d.values.keys()], ['one-sentence-world/audio/1']);
  controller.dispose();
});

test('慢速 resume 在全部静音之后完成也不能重新播放音乐或旁白', async () => {
  assert.equal(typeof audio.createAudioController, 'function');
  let finish;
  const d = device({voices: [english], resumeGate: new Promise(resolve => {finish = resolve;})});
  const controller = d.controller(); controller.setLanguage('en');
  const activation = controller.unlock(); controller.muteAll(); finish(); await activation;
  assert.equal(controller.snapshot().settings.music, false);
  assert.equal(d.calls.music.filter(call => call.volume > 0).length, 0);
  assert.equal(d.calls.spoken.length, 0);
  controller.dispose();
});

test('旁白立即取消，稍后发现语音不会把已关闭的朗读重新排队', async () => {
  assert.equal(typeof audio.createAudioController, 'function');
  const captions = []; const d = device(); const controller = d.controller({onCaption: text => captions.push(text)});
  controller.setLanguage('en'); await controller.unlock(); controller.narrate('intro');
  assert.match(captions.at(-1), /one true fact/i);
  assert.equal(controller.snapshot().voiceStatus, 'unavailable');
  controller.setEnabled('narration', false);
  d.voicesChanged([english]); assert.equal(d.calls.spoken.length, 0);
  controller.setEnabled('narration', true); controller.narrate('intro');
  assert.equal(d.calls.spoken.at(-1).voice, english);
  const before = d.calls.cancelled; controller.setEnabled('narration', false);
  assert(d.calls.cancelled > before);
  controller.dispose(); assert.equal(d.listeners.size, 0);
});

test('反复绘制不重建音乐，后台与退出停止播放，语言切换取消旧语音', async () => {
  assert.equal(typeof audio.createAudioController, 'function');
  const d = device({voices: [english, chinese]}); const controller = d.controller();
  await controller.unlock();
  const starts = d.calls.music.length;
  for (let i = 0; i < 30; i++) controller.setScene(greenhouse);
  assert.equal(d.calls.music.length, starts);
  controller.setLanguage('en'); controller.narrate('intro');
  const cancelled = d.calls.cancelled; controller.setLanguage('zh-CN'); assert(d.calls.cancelled > cancelled);
  await controller.setVisible(false); assert(d.calls.stops > 0);
  const before = d.calls.spoken.length; controller.narrate('complete'); assert.equal(d.calls.spoken.length, before);
  await controller.setVisible(true); assert.equal(d.calls.contexts, 1);
  controller.dispose(); controller.setScene({technique: 'bridge'}); await controller.unlock();
  assert.equal(d.calls.disposed, 1); assert.equal(d.calls.contexts, 1);
});

test('音频设备或设置存储失败时游戏仍能提供文字旁白', async () => {
  assert.equal(typeof audio.createAudioController, 'function');
  const captions = []; const d = device({contextError: true});
  const controller = d.controller({storage: {getItem() {throw new Error('blocked');}, setItem() {throw new Error('blocked');}}, onCaption: text => captions.push(text)});
  controller.setLanguage('en'); controller.setEnabled('effects', false);
  await assert.doesNotReject(controller.unlock()); controller.narrate('intro');
  assert.match(captions.at(-1), /one true fact/i);
  assert.equal(controller.snapshot().audioAvailable, false);
  controller.dispose();
});

test('重开或返回其他房间时清除旧事实旁白，晚到的语音发现不能读旧提示', async () => {
  const captions = []; const d = device(); const controller = d.controller({onCaption: text => captions.push(text)});
  controller.setLanguage('en'); await controller.unlock();
  controller.narrate('remember', {en: 'The tank is full', 'zh-CN': '水箱是满的'});
  controller.cancelNarration();
  assert.equal(controller.snapshot().caption, ''); assert.equal(captions.at(-1), '');
  d.voicesChanged([english]); assert.equal(d.calls.spoken.length, 0);
  controller.dispose();
});
