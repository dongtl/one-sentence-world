// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Original note sequences and synthesis; no sampled recordings or external assets.

const SCENES = {
  greenhouse: {root: 130.8128, melody: [12, 19, 16, 24, 21, 19, 16, 14], chord: [0, 7, 16]},
  water: {root: 146.8324, melody: [19, 24, 21, 14, 19, 16, 12, 14], chord: [0, 7, 14]},
  power: {root: 110, melody: [12, 12, 19, 15, 22, 19, 15, 10], chord: [0, 7, 15]},
  relay: {root: 123.4708, melody: [12, 17, 19, 14, 21, 19, 17, 14], chord: [0, 7, 17]}
};
const bounded = (value, fallback = 0) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
const frequency = (root, semitones) => root * 2 ** (semitones / 12);

export function musicPhrase(scene, bar = 0) {
  const score = Object.hasOwn(SCENES, scene) ? SCENES[scene] : SCENES.relay;
  const cycle = Number.isInteger(bar) && bar >= 0 ? bar % 4 : 0;
  const transpose = [0, -5, -3, 0][cycle];
  const notes = score.chord.map(offset => ({frequency: frequency(score.root, offset + transpose),
    at: 0, duration: 7.8, gain: 0.048, wave: 'sine', attack: 1.1}));
  for (const [index, offset] of score.melody.entries()) {
    notes.push({frequency: frequency(score.root, offset + transpose), at: index + 0.15,
      duration: scene === 'power' ? 0.65 : 1.7, gain: 0.042, wave: 'sine', attack: 0.025});
  }
  notes.push({frequency: frequency(score.root, transpose - 12), at: 0, duration: 3.8, gain: 0.075, wave: 'triangle', attack: 0.4});
  return notes;
}

function tone(context, destination, {frequency: pitch, at, duration, gain, wave = 'sine', attack = 0.008}) {
  const source = context.createOscillator();
  const envelope = context.createGain();
  source.type = wave;
  source.frequency.setValueAtTime(pitch, at);
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.linearRampToValueAtTime(gain, at + Math.min(attack, duration / 3));
  envelope.gain.exponentialRampToValueAtTime(0.00001, at + duration);
  source.connect(envelope); envelope.connect(destination);
  source.onended = () => {source.disconnect(); envelope.disconnect();};
  source.start(at); source.stop(at + duration + 0.01);
  return source;
}

export function scheduleMusicPhrase(context, destination, scene, bar = 0, when = context.currentTime) {
  return musicPhrase(scene, bar).map(note => tone(context, destination, {...note, at: when + note.at}));
}

export function scheduleCue(context, destination, kind, {when = context.currentTime, volume = 0.45, fact} = {}) {
  const level = bounded(volume);
  if (!level) return [];
  let pitches, spacing = 0.07, duration = 0.18, gain = 0.18, wave = 'sine';
  switch (kind) {
    case 'step': pitches = [150]; duration = 0.045; gain = 0.07; break;
    case 'blocked': pitches = [155, 130]; duration = 0.07; gain = 0.10; break;
    case 'bell-water': pitches = [523.25, 1046.5]; spacing = 0.018; duration = 0.62; gain = 0.11; break;
    case 'bell-power': pitches = [783.99, 1567.98]; spacing = 0.018; duration = 0.52; gain = 0.10; break;
    case 'pump': pitches = [310, 415, 520, 620]; spacing = 0.10; duration = 0.20; gain = 0.14; break;
    case 'charge': pitches = [220, 330, 440, 660]; spacing = 0.09; duration = 0.25; break;
    case 'device': pitches = [330, 495]; duration = 0.12; wave = 'triangle'; gain = 0.12; break;
    case 'bloom': pitches = [392, 494, 587, 784]; spacing = 0.13; duration = 0.60; gain = 0.12; break;
    case 'unlock': pitches = [392, 523, 659]; spacing = 0.09; duration = 0.34; gain = 0.14; break;
    case 'complete': pitches = [392, 494, 587, 784, 988]; spacing = 0.14; duration = 0.65; gain = 0.14; break;
    case 'memory': {
      const text = typeof fact === 'string' ? fact : fact?.en ?? '';
      pitches = /water|水/i.test(text) ? [440, 659, 587] : /battery|power|电/i.test(text) ? [330, 494, 659] : [392, 587, 784];
      spacing = 0.18; duration = 0.7; gain = 0.13; break;
    }
    default: return [];
  }
  const start = Math.max(context.currentTime, Number.isFinite(when) ? when : context.currentTime);
  return pitches.map((pitch, index) => tone(context, destination,
    {frequency: pitch, at: start + index * spacing, duration, gain: gain * level, wave}));
}

export function createSoundscape(context) {
  const musicBus = context.createGain(), effectsBus = context.createGain();
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 2400;
  musicBus.gain.value = 0; effectsBus.gain.value = 1;
  filter.connect(musicBus); musicBus.connect(context.destination); effectsBus.connect(context.destination);
  const musicNodes = new Set(), effectsNodes = new Set();
  let timer = null, scene = null, bar = 0, next = 0, dead = false;
  function track(node, group) {
    group.add(node);
    const cleanup = node.onended;
    node.onended = () => {group.delete(node); cleanup?.();};
  }
  function stopNodes(group, when = context.currentTime) {
    for (const node of group) {try {node.stop(when);} catch { /* Already ended. */ }}
    // Keep fading sources addressable so a subsequent explicit mute can stop them now.
    if (when <= context.currentTime) group.clear();
  }
  function schedule() {
    if (dead || scene === null || context.state !== 'running') return;
    if (next < context.currentTime) next = context.currentTime + 0.03;
    if (next - context.currentTime > 1) return;
    for (const node of scheduleMusicPhrase(context, filter, scene, bar++, next)) track(node, musicNodes);
    next += 8;
  }
  function stopMusic(fade = 0) {
    if (timer !== null) clearInterval(timer);
    timer = null; scene = null;
    const now = context.currentTime;
    const seconds = Number.isFinite(fade) ? Math.max(0, Math.min(0.3, fade)) : 0;
    const current = musicBus.gain.value;
    musicBus.gain.cancelScheduledValues(now);
    if (seconds > 0 && current > 0) {
      musicBus.gain.setValueAtTime(current, now);
      musicBus.gain.linearRampToValueAtTime(0, now + seconds);
      stopNodes(musicNodes, now + seconds);
    } else {
      musicBus.gain.setValueAtTime(0, now); stopNodes(musicNodes);
    }
  }
  return {
    setMusic(nextScene, volume, {fade = 0} = {}) {
      if (dead) return;
      const level = bounded(volume);
      if (!level) {stopMusic(fade); return;}
      const normalized = Object.hasOwn(SCENES, nextScene) ? nextScene : 'relay';
      if (scene !== normalized || timer === null) {
        stopMusic(); scene = normalized; bar = 0; next = context.currentTime + 0.03;
        schedule(); timer = setInterval(schedule, 500);
      }
      musicBus.gain.cancelScheduledValues(context.currentTime);
      musicBus.gain.setTargetAtTime(level, context.currentTime, 0.045);
    },
    effect(kind, volume, fact) {
      if (dead || context.state !== 'running') return;
      for (const node of scheduleCue(context, effectsBus, kind, {volume, fact})) track(node, effectsNodes);
    },
    stop(channel = 'all') {
      if (channel !== 'effects') stopMusic();
      if (channel !== 'music') stopNodes(effectsNodes);
    },
    dispose() {
      if (dead) return;
      stopMusic(); stopNodes(effectsNodes); dead = true;
      filter.disconnect(); musicBus.disconnect(); effectsBus.disconnect();
    }
  };
}
