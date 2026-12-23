// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from '../game/engine.mjs';
import {createSoundscape} from './soundscape.mjs';

export const AUDIO_KEY = 'one-sentence-world/audio/1';
export const DEFAULT_AUDIO_SETTINGS = Object.freeze({music: true, effects: true, narration: true,
  musicVolume: 0.20, effectsVolume: 0.45, narrationVolume: 0.85});
const CHANNELS = ['music', 'effects', 'narration'];
const volume = (value, fallback) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;

export function readAudioSettings(storage) {
  const settings = {...DEFAULT_AUDIO_SETTINGS};
  try {
    const saved = JSON.parse(storage?.getItem(AUDIO_KEY) ?? 'null');
    for (const channel of CHANNELS) {
      if (typeof saved?.[channel] === 'boolean') settings[channel] = saved[channel];
      const key = channel + 'Volume';
      settings[key] = volume(saved?.[key], settings[key]);
    }
  } catch { /* Audio preferences cannot prevent a game from loading. */ }
  return settings;
}

export function selectLocalVoice(voices, language) {
  const prefix = language === 'en' ? 'en' : 'zh';
  const local = Array.from(voices ?? []).filter(voice => voice?.localService === true &&
    typeof voice.lang === 'string' && voice.lang.toLowerCase().split(/[-_]/)[0] === prefix);
  return local.find(voice => voice.lang.toLowerCase() === (prefix === 'zh' ? 'zh-cn' : 'en-us')) ?? local[0] ?? null;
}

export function sceneForRoom(room) {
  if (room?.technique === 'greenhouse') return 'greenhouse';
  if (['bridge', 'pressure', 'frost'].includes(room?.technique)) return 'water';
  if (['switchyard', 'circuit'].includes(room?.technique)) return 'power';
  return 'relay';
}

export function transitionCues(room, before, action, result) {
  if (!result?.changed) return action?.type === 'interact' ? ['blocked'] : [];
  const after = result.state;
  if (after.won && !before.won) return ['complete'];
  const unlocked = !testConditions(room.exit.when, before.values) && testConditions(room.exit.when, after.values);
  let cue = action.type === 'move' ? 'step' : null;
  if (action.type === 'interact') {
    cue = after.values.water > before.values.water ? 'pump' : after.values.power > before.values.power ? 'charge' :
      after.values.bloom > before.values.bloom ? 'bloom' : 'device';
    if(room.memoryFacts?.some(d=>d.property==='duet'&&d.objectId===room.objects[5]?.id)){
      if(action.id===room.objects[3]?.id)cue='bell-water';
      if(action.id===room.objects[4]?.id)cue='bell-power';
    }
  }
  return [...(cue ? [cue] : []), ...(unlocked ? ['unlock'] : [])];
}

const NARRATION = {
  swarmIntro: {en: 'Give the greenhouse a second chance. Review the swarm plan, build each round, and keep one true fact when you reset.',
    'zh-CN': '让温室重新开花。审查蜂群方案，逐回合施工；重置时，只留一句已经成立的事实。'},
  swarmComplete: {en: 'The greenhouse is blooming again. Your relay across cycles succeeded.', 'zh-CN': '温室重新开花了。你完成了两轮之间的接力。'},
  intro: {en: 'Keep one true fact when the world resets. Explore the room, and choose what remains.',
    'zh-CN': '世界重置时，只保留一条真实的事实。探索房间，决定留下什么。'},
  complete: {en: 'The way is open. Choose one true fact to carry into the next room.',
    'zh-CN': '出口已经打开。选择一条真实的事实，带到下一间房。'}
};

export function createAudioController({host = globalThis, storage, onChange = () => {}, onCaption = () => {},
  makeSoundscape = createSoundscape} = {}) {
  let settings = readAudioSettings(storage), language = 'zh-CN', visible = true, activated = false, disposed = false;
  let context = null, soundscape = null, scene = 'greenhouse', musicKey = '';
  let playbackQueue = Promise.resolve();
  let audioAvailable = typeof (host.AudioContext ?? host.webkitAudioContext) === 'function';
  let audioReady = false, storageAvailable = true, pendingSpeech = null, memoryTimer = null, memoryPause = false;
  let caption = '', captionCue = null, captionFact = null;
  const speech = host.speechSynthesis;
  const speechSupported = Boolean(speech && host.SpeechSynthesisUtterance);
  function voices() { try {return speech?.getVoices() ?? [];} catch {return [];} }
  function snapshot() {
    return {settings: {...settings}, language, activated, visible, audioAvailable, audioReady, storageAvailable, caption,
      voiceStatus: !settings.narration ? 'off' : !speechSupported ? 'unsupported' :
        selectLocalVoice(voices(), language) ? 'available' : 'unavailable'};
  }
  const notify = () => { if (!disposed) onChange(snapshot()); };
  function persist() { try {storage?.setItem(AUDIO_KEY, JSON.stringify(settings));} catch {storageAvailable = false;} }
  function cancelSpeech() {
    pendingSpeech = null;
    try {speech?.cancel();} catch { /* Speech support can be partial. */ }
  }
  function clearMemory() {
    if (memoryTimer !== null) (host.clearTimeout ?? clearTimeout)(memoryTimer);
    memoryTimer = null; memoryPause = false;
  }
  function syncMusic(fade = 0) {
    if (!soundscape || disposed) return;
    const level = activated && visible && audioReady && settings.music && !memoryPause ? settings.musicVolume : 0;
    const key = scene + '/' + level;
    if (key === musicKey) return;
    musicKey = key; soundscape.setMusic(scene, level, {fade});
  }
  function textFor(cue, fact) {
    if (cue === 'remember' || cue === 'carry') {
      const sentence = typeof fact?.[language] === 'string' ? fact[language].slice(0, 240) : '';
      return language === 'en' ? 'The world remembers: ' + sentence : '世界记住了：' + sentence;
    }
    return NARRATION[cue]?.[language] ?? '';
  }
  function speakCurrent(request) {
    if (disposed || !activated || !visible || !settings.narration || settings.narrationVolume <= 0 || !speechSupported) return;
    const voice = selectLocalVoice(voices(), language);
    if (!voice) {pendingSpeech = request; return;}
    pendingSpeech = null;
    try {
      speech.cancel();
      const utterance = new host.SpeechSynthesisUtterance(request.text);
      utterance.voice = voice; utterance.lang = voice.lang;
      utterance.volume = settings.narrationVolume; utterance.rate = language === 'en' ? 0.91 : 0.90;
      utterance.pitch = 0.98;
      speech.speak(utterance);
    } catch { /* The caption remains usable if the installed voice fails. */ }
  }
  function narrate(cue, fact) {
    if (disposed) return;
    const text = textFor(cue, fact);
    if (!text) return;
    captionCue = cue; captionFact = fact; caption = text;
    onCaption(text); notify();
    if (!activated || !visible) return;
    speakCurrent({text, at: Date.now()});
  }
  function voiceChange() {
    if (disposed) return;
    const waiting = pendingSpeech;
    if (waiting && Date.now() - waiting.at < 10000) speakCurrent(waiting);
    else pendingSpeech = null;
    notify();
  }
  speech?.addEventListener?.('voiceschanged', voiceChange);
  function reconcilePlayback() {
    // Native suspend/resume promises can settle in a different order from visibility events.
    // Serialize them, and decide from current intent when each operation actually begins.
    const operation = playbackQueue.then(async () => {
      if (disposed) return false;
      try {
        if (context && visible && activated && context.state !== 'running' && context.state !== 'closed') await context.resume();
        else if (context && (!visible || !activated) && context.state === 'running') await context.suspend();
        audioReady = Boolean(visible && activated && context?.state === 'running');
      } catch {
        // A policy/device interruption can reject resume without removing Web Audio support.
        audioReady = false;
      }
      if (disposed) return false;
      syncMusic(); notify();
      return audioReady;
    });
    playbackQueue = operation.then(() => {}, () => {});
    return operation;
  }
  async function unlock() {
    if (disposed || !visible) return false;
    activated = true;
    if (!context && audioAvailable) {
      try {
        const Constructor = host.AudioContext ?? host.webkitAudioContext;
        context = new Constructor(); soundscape = makeSoundscape(context);
      } catch {
        audioAvailable = false; audioReady = false;
        try {context?.close()?.catch?.(() => {});} catch { /* A failed device is already unavailable. */ }
        context = null; soundscape = null;
      }
    }
    return reconcilePlayback();
  }
  return {
    snapshot, unlock,
    setEnabled(channel, enabled) {
      if (disposed || !CHANNELS.includes(channel) || typeof enabled !== 'boolean') return;
      settings[channel] = enabled;
      if (channel === 'narration' && !enabled) cancelSpeech();
      if (channel === 'effects' && !enabled) soundscape?.stop('effects');
      if (channel === 'music' && !enabled) {clearMemory(); musicKey = '';}
      syncMusic(); persist(); notify();
    },
    setVolume(channel, value) {
      if (disposed || !CHANNELS.includes(channel) || !Number.isFinite(value)) return;
      settings[channel + 'Volume'] = volume(value, settings[channel + 'Volume']);
      if (channel === 'narration' && value <= 0) cancelSpeech();
      if (channel === 'effects' && value <= 0) soundscape?.stop('effects');
      if (channel === 'music' && value <= 0) musicKey = '';
      syncMusic(); persist(); notify();
    },
    setScene(room) {if (disposed) return; scene = sceneForRoom(room); syncMusic();},
    setLanguage(locale) {
      const next = locale === 'en' ? 'en' : 'zh-CN';
      if (disposed || next === language) return;
      cancelSpeech(); language = next;
      if (captionCue) {caption = textFor(captionCue, captionFact); onCaption(caption);}
      notify();
    },
    async setVisible(value) {
      if (disposed) return;
      visible = Boolean(value);
      if (!visible) {
        clearMemory(); cancelSpeech(); soundscape?.stop(); musicKey = ''; audioReady = false;
        await reconcilePlayback();
      } else if (activated) await unlock();
    },
    feedback(room, before, action, result) {
      if (disposed || !activated || !visible) return;
      const cues = transitionCues(room, before, action, result);
      if (audioReady && settings.effects && settings.effectsVolume > 0) {
        for (const cue of cues) soundscape?.effect(cue, settings.effectsVolume);
      }
      if (cues.includes('complete')) narrate('complete');
    },
    swarmFeedback(result) {
      if (disposed || !activated || !visible || !result?.ok || !Array.isArray(result.operations)) return;
      if (audioReady && settings.effects && settings.effectsVolume > 0) {
        for (const operation of result.operations) soundscape?.effect(operation === 'fill' ? 'pump' : operation === 'grow' ? 'bloom' : 'device', settings.effectsVolume);
      }
      if (result.world?.status === 'won') narrate('swarmComplete');
    },
    remember(fact) {
      if (disposed) return;
      if (activated && visible && audioReady) {
        clearMemory(); memoryPause = true; syncMusic(0.16);
        if (settings.effects) soundscape?.effect('memory', settings.effectsVolume, fact);
        memoryTimer = (host.setTimeout ?? setTimeout)(() => {memoryTimer = null; memoryPause = false; syncMusic();}, 650);
      }
      narrate('remember', fact);
    },
    narrate,
    cancelNarration() {
      if (disposed) return;
      cancelSpeech(); caption = ''; captionCue = null; captionFact = null;
      onCaption(''); notify();
    },
    muteAll() {
      if (disposed) return;
      settings.music = settings.effects = settings.narration = false;
      clearMemory(); cancelSpeech(); soundscape?.stop(); musicKey = '';
      persist(); notify();
    },
    dispose() {
      if (disposed) return;
      clearMemory(); cancelSpeech(); disposed = true; soundscape?.dispose();
      speech?.removeEventListener?.('voiceschanged', voiceChange);
      try {context?.close()?.catch?.(() => {});} catch { /* Already closed. */ }
    }
  };
}
