// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {createAudioController} from './audio.mjs';

const COPY = {
  'zh-CN': {
    label: '声音与音乐', start: '开启声音', retry: '重试播放', music: '音乐', effects: '音效', narration: '旁白',
    on: '开', off: '关', settings: '音量与静音', mute: '全部静音',
    idle: '点击「开启声音」播放。音乐、音效和旁白可分别关闭。', muted: '已全部静音，可用上方开关启用声音。',
    ready: '声音已启用。旁白仅使用本机语音。', unavailable: '本机暂无中文旁白语音，保留文字提示。',
    unsupported: '浏览器不支持本地旁白，保留文字提示。', audio: '浏览器无法播放音乐和音效，游戏仍可正常操作。',
    blocked: '播放暂未就绪，可点击「重试播放」。', storage: '当前无法保存声音设置。'
  },
  en: {
    label: 'Sound and music', start: 'Enable audio', retry: 'Retry audio', music: 'Music', effects: 'Effects', narration: 'Voice',
    on: 'On', off: 'Off', settings: 'Volume and mute', mute: 'Mute all',
    idle: 'Enable audio to listen. Music, effects and voice have separate switches.', muted: 'All audio is muted. Use the switches to enable a channel.',
    ready: 'Audio enabled. Narration uses local device voices only.', unavailable: 'No local English voice is available. Written cues remain.',
    unsupported: 'This browser has no local narration. Written cues remain.', audio: 'Music and effects are unavailable in this browser. You can still play.',
    blocked: 'Playback is not ready. Try Retry audio.', storage: 'Audio preferences cannot be saved right now.'
  }
};
const CHANNELS = ['music', 'effects', 'narration'];

export function attachAudioControls({host = globalThis, storage, language = 'zh-CN', introCue = 'intro'} = {}) {
  const document = host.document;
  const element = id => document.getElementById(id);
  const setText = (node, value) => {if (node.textContent !== value) node.textContent = value;};
  const listeners = [];
  const listen = (node, event, handler) => {node.addEventListener(event, handler); listeners.push(() => node.removeEventListener(event, handler));};
  let activating = false;
  function render(state) {
    const copy = COPY[state.language];
    element('audio-controls').setAttribute('aria-label', copy.label);
    setText(element('audio-settings-title'), copy.settings);
    setText(element('audio-mute-all'), copy.mute);
    const allMuted = CHANNELS.every(channel => !state.settings[channel] || state.settings[channel + 'Volume'] === 0);
    const needsRetry = state.activated && state.audioAvailable && !state.audioReady && state.visible;
    element('audio-start').hidden = allMuted || (state.activated && !needsRetry);
    element('audio-start').disabled = activating;
    setText(element('audio-start'), needsRetry ? copy.retry : copy.start);
    for (const channel of CHANNELS) {
      const active = state.settings[channel];
      const button = element('audio-' + channel);
      setText(button, copy[channel] + ': ' + (active ? copy.on : copy.off));
      button.setAttribute('aria-pressed', String(active));
      button.disabled = channel !== 'narration' && !state.audioAvailable;
      setText(element('audio-label-' + channel), copy[channel]);
      const slider = element('audio-volume-' + channel);
      const percent = Math.round(state.settings[channel + 'Volume'] * 100);
      slider.value = String(percent);
      slider.disabled = channel !== 'narration' && !state.audioAvailable;
      setText(element('audio-value-' + channel), percent + '%');
    }
    let status = allMuted ? copy.muted : !state.activated ? copy.idle :
      !state.audioAvailable ? copy.audio : needsRetry ? copy.blocked : copy.ready;
    if (state.activated && state.settings.narration && state.settings.narrationVolume > 0) {
      if (state.voiceStatus === 'unavailable') status += ' ' + copy.unavailable;
      else if (state.voiceStatus === 'unsupported') status += ' ' + copy.unsupported;
    }
    if (!state.storageAvailable) status += ' ' + copy.storage;
    setText(element('audio-status'), status);
  }
  const audio = createAudioController({host, storage, onChange: render, onCaption(text) {
    const caption = element('narration-caption'); caption.hidden = !text; setText(caption, text);
  }});
  async function activate(sampleVoice = false) {
    if (activating) return;
    const first = !audio.snapshot().activated;
    activating = true; render(audio.snapshot());
    try {await audio.unlock(); if (first || sampleVoice) audio.narrate(introCue);}
    finally {activating = false; render(audio.snapshot());}
  }
  listen(element('audio-start'), 'click', () => {void activate();});
  for (const channel of CHANNELS) {
    listen(element('audio-' + channel), 'click', () => {
      const enabled = !audio.snapshot().settings[channel];
      audio.setEnabled(channel, enabled);
      if (enabled) void activate(channel === 'narration');
    });
    listen(element('audio-volume-' + channel), 'input', event => audio.setVolume(channel, Number(event.target.value) / 100));
  }
  listen(element('audio-mute-all'), 'click', () => audio.muteAll());
  listen(document, 'visibilitychange', () => {void audio.setVisible(!document.hidden);});
  listen(host, 'pagehide', event => {if (event.persisted) void audio.setVisible(false); else dispose();});
  listen(host, 'pageshow', () => {void audio.setVisible(!document.hidden);});
  const originalDispose = audio.dispose;
  function dispose() {for (const remove of listeners.splice(0)) remove(); originalDispose();}
  audio.dispose = dispose;
  audio.setLanguage(language); render(audio.snapshot());
  if (document.hidden) void audio.setVisible(false);
  return audio;
}
