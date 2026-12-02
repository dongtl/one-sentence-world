// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { advance, isBeside, makeState, replay, restoreFact, testConditions, terrainAt } from '../game/engine.mjs';
import { generateRoom } from '../game/harness.mjs';
import { readLocalMemory, verifyPhraseFact } from '../game/memory.mjs';
import { LANGUAGE_KEY, languageFor, memorySentence, missingEnglish, translate } from '../game/i18n.mjs';
import { draftPlan, greenhouse, openingBranch, ROOM_NAMES } from '../game/rooms.mjs';
import { factLabel, mergeAssetLibrary, validateAssetLibrary, validateCarriedFact, validateRoom } from '../game/schema.mjs';
import { EXIT_MARKER, inspectMarker, missionFor, previewChanges, readResetRecord, resetConsequence } from './presentation.mjs';
import { paintBoard } from './visuals.mjs';

const SAVE_KEY = 'one-sentence-world/run/1';
const element = id => document.getElementById(id);
const canvas = element('board');
const boardWrap = element('board-wrap');
const markerLayer = element('map-markers');
const playerMarker = element('player-marker');
const steps = element('tutorial-steps');
const missionButton = element('mission-action');
const inspectionButton = element('inspection-action');
const memoryPanel = element('memory-panel');
const phraseField = element('memory-phrase');
const previewDialog = element('memory-dialog');
const restartDialog = element('restart-dialog');
const branchDialog = element('branch-dialog');
const submit = element('memory-submit');
const memoryError = element('memory-error');
const generationProgress = element('generation-progress');
const languagePicker = element('language');
const facts = document.querySelectorAll('[data-fact]');
const stageNames = { design: '关卡设计', rules: 'Harness 验关', asset: '素材绘制',
  publish: '交付关卡', fallback: '内置接手' };
const stageStatuses = { running: '开始', accepted: '通过', rejected: '退回', reused: '复用' };
const arrows = {
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0]
};
const walkSteps = [arrows.arrowup, arrows.arrowdown, arrows.arrowleft, arrows.arrowright];

function freshRun() {
  return { index: 0, seed: crypto.getRandomValues(new Uint32Array(1))[0], room: greenhouse,
    current: makeState(greenhouse), startFact: null, entryPhrase: '', latestPhrase: '',
    recent: [], verification: null, assetLibrary: {}, greenhouseExit: null, resetRecord: null };
}

function readState(room, state) {
  if (!Number.isInteger(state?.x) || !Number.isInteger(state?.y) ||
      terrainAt(room, state.x, state.y) === '#' ||
      !Number.isInteger(state.turn) || state.turn < 0 || typeof state.won !== 'boolean') return null;
  const values = {};
  for (const [field, definition] of Object.entries(room.fields)) {
    const value = state.values?.[field];
    if (!Number.isInteger(value) || value < 0 || value > definition.max) return null;
    values[field] = value;
  }
  return { x: state.x, y: state.y, turn: state.turn, won: state.won, values };
}

function readCheckpoint(checkpoint) {
  const state = readState(greenhouse, checkpoint?.state);
  if (!state?.won || state.x !== greenhouse.exit.at[0] || state.y !== greenhouse.exit.at[1] ||
      !testConditions(greenhouse.exit.when, state.values)) return null;
  return { state, phrase: typeof checkpoint.phrase === 'string' ? checkpoint.phrase.slice(0, 120) : '',
    resetRecord: readResetRecord(greenhouse, checkpoint.resetRecord) };
}

function readLibrary(raw, room) {
  let previous = {};
  try { previous = validateAssetLibrary(raw ?? {}); } catch { /* Current room still has its own validated recipes. */ }
  return mergeAssetLibrary(previous, room.assets);
}

function loadRun() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (data == null || !Number.isInteger(data.seed) || data.seed < 0 || data.seed > 0xffffffff ||
      !Number.isInteger(data.index) || data.index < 0 || data.index > 1000000) return freshRun();
    const room = validateRoom(data.room);
    data.current = readState(room, data.current);
    if (!data.current) return freshRun();
    data.room = room;
    data.resetRecord = readResetRecord(room, data.resetRecord);
    data.assetLibrary = readLibrary(data.assetLibrary, room);
    data.greenhouseExit = data.index === 1 ? readCheckpoint(data.greenhouseExit) : null;
    data.startFact = data.startFact ? validateCarriedFact(data.startFact) : null;
    data.recent = Array.isArray(data.recent)
      ? data.recent.filter(item => typeof item === 'string' && item.length < 5200).slice(-6) : [];
    data.entryPhrase = typeof data.entryPhrase === 'string' ? data.entryPhrase.slice(0, 120) : '';
    data.latestPhrase = typeof data.latestPhrase === 'string' ? data.latestPhrase.slice(0, 120) : '';
    if (data.verification && (!Array.isArray(data.verification.attempts) ||
        !Number.isInteger(data.verification.impact?.moves))) data.verification = null;
    return data;
  } catch {
    return freshRun();
  }
}

let run = loadRun();
let language = savedLanguage();
let busy = false;
let stateOfModel = 'offline';
let selected = null;
let preview = null;
let note = '';
let storageWasBlocked = false;
let displayedVerification;
let displayedResetRecord;
let markerRoom;
let mapMarkers = [];
let missionAction;
let inspectionAction;
let errorMessage = '';
let translationTask;
let refreshGenerationProgress = () => {};

memoryPanel.open = run.index > 0 || run.current.won;
element('reset-result').open = Boolean(run.resetRecord);

function persist() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(run));
  } catch {
    storageWasBlocked = true;
  }
}

function setText(node, text) {
  const display = translated(text);
  if (node.textContent !== display) node.textContent = display;
}

function translated(text) {
  return translate(text, language, run.room);
}

function savedLanguage() {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    if (saved) return languageFor(saved);
  } catch { /* Language still works while storage is unavailable. */ }
  return languageFor(globalThis.navigator?.language);
}

function staticLanguage() {
  document.documentElement.lang = language;
  languagePicker.value = language;
  for (const node of document.querySelectorAll('[data-i18n]')) {
    setText(node, node.dataset.i18n);
  }
  for (const node of document.querySelectorAll('[data-i18n-aria]')) {
    node.setAttribute('aria-label', translated(node.dataset.i18nAria));
  }
  for (const node of document.querySelectorAll('[data-i18n-content]')) {
    node.setAttribute('content', translated(node.dataset.i18nContent));
  }
}

function invalidateLanguage() {
  markerRoom = null;
  displayedVerification = undefined;
  displayedResetRecord = undefined;
  for (const button of facts) delete button.dataset.label;
}

async function translateSavedRoom() {
  if (language !== 'en' || stateOfModel !== 'model' || translationTask || !missingEnglish(run.room).length) return;
  const original = run.room;
  const task = {};
  translationTask = task;
  const status = element('translation-status');
  const retry = element('translation-retry');
  retry.hidden = true;
  setText(status, '正在翻译当前关卡…');
  status.hidden = false;
  try {
    const { translations } = await post('/api/localize', { room: original });
    if (run.room !== original) return;
    const updated = validateRoom({ ...original, translations });
    if (missingEnglish(updated).length) throw new Error('翻译缺少房间文本');
    run.room = updated;
    invalidateLanguage();
    persist();
    render();
  } catch {
    if (run.room === original) {
      setText(status, '翻译不可用，请稍后重试');
      retry.hidden = language !== 'en';
    }
  } finally {
    if (translationTask === task) translationTask = null;
    if (run.room !== original) status.hidden = true;
  }
}

function awaitingInput() {
  return busy || previewDialog.open || restartDialog.open || branchDialog.open;
}

function meter(id, value) {
  const root = element(id);
  root.setAttribute('aria-valuenow', String(value));
  root.querySelector('strong').textContent = value + ' / 3';
  root.querySelectorAll('i').forEach((segment, index) => segment.classList.toggle('filled', index < value));
}

function draw() {
  paintBoard(canvas, run.room, run.current);
}

function placeMarker(node, room, x, y) {
  const columns = room.grid[0].length;
  const rows = room.grid.length;
  node.style.left = x * 100 / columns + '%';
  node.style.top = y * 100 / rows + '%';
  node.style.width = 100 / columns + '%';
  node.style.height = 100 / rows + '%';
}

function makeMarker(room, { id, at, label, kind }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'map-marker';
  button.dataset.kind = kind;
  button.title = translated(label);
  button.setAttribute('aria-label', translated(label));
  button.setAttribute('aria-controls', 'inspector');
  const caption = document.createElement('span');
  caption.className = 'map-caption';
  setText(caption, label);
  button.append(caption);
  if ([...label].length > 2 || translated(label).length > 7) {
    caption.className += ' caption-long';
    const compact = document.createElement('span');
    compact.className = 'map-caption caption-compact';
    const shortNames = { lamp: 'Light', crank: 'Crank', source: 'Refill', switch: 'Switch', relay: 'Relay',
      valve: 'Valve', frost: 'Freeze', lock: 'Latch', console: 'Panel' };
    compact.textContent = language === 'en'
      ? (room.assets[kind]?.role === 'bridge' ? 'Gate' : shortNames[kind] ?? translated(label).split(/\s+/)[0].slice(0, 8))
      : room.assets[kind]?.role === 'bridge' ? '桥闸' : [...label].slice(0, 2).join('');
    button.append(compact);
  }
  placeMarker(button, room, ...at);
  button.addEventListener('click', () => {
    if (awaitingInput()) return;
    selected = id;
    render();
    element('inspector').scrollIntoView({ block: 'nearest' });
  });
  return { id, button };
}

function renderMarkers(room, current, target, inspectionId) {
  if (room !== markerRoom) {
    markerRoom = room;
    mapMarkers = [...room.objects, { id: EXIT_MARKER, at: room.exit.at, label: '出口', kind: 'exit' }]
      .map(marker => makeMarker(room, marker));
    markerLayer.replaceChildren(...mapMarkers.map(marker => marker.button));
    boardWrap.classList.toggle('dense-map', room.grid[0].length > 10);
    boardWrap.style.aspectRatio = room.grid[0].length + ' / ' + room.grid.length;
  }
  for (const { id, button } of mapMarkers) {
    const highlighted = id === target;
    button.classList.toggle('map-target', highlighted);
    button.setAttribute('aria-pressed', String(id === inspectionId));
  }
  placeMarker(playerMarker, room, current.x, current.y);
  playerMarker.classList.toggle('player-at-exit', current.x === room.exit.at[0] && current.y === room.exit.at[1]);
}

function actionButton(button, action) {
  button.hidden = !action;
  button.disabled = busy;
  if (action) setText(button, action.label);
}

function renderMission(mission) {
  steps.hidden = mission.step == null;
  if (!steps.hidden) {
    for (const [index, step] of Array.from(steps.children).entries()) {
      step.dataset.state = index === mission.step ? 'current' : index < mission.step ? 'done' : 'waiting';
      setText(step.firstElementChild, index < mission.step ? '✓' : String(index + 1));
      if (index === mission.step) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
    }
  }
  setText(element('mission-title'), mission.title);
  setText(element('mission-description'), mission.description);
  missionAction = mission.action;
  actionButton(missionButton, missionAction);
}

function renderInspector(inspection) {
  setText(element('inspection-name'), inspection.name);
  setText(element('inspection-description'), inspection.description);
  const status = element('inspection-status');
  status.hidden = !inspection.status;
  status.dataset.tone = inspection.tone ?? 'neutral';
  setText(status, inspection.status ?? '');
  inspectionAction = inspection.action;
  actionButton(inspectionButton, inspectionAction);
}

function renderStateChanges(container, changes, compact = false) {
  const rows = changes.map(change => {
    const row = document.createElement('li');
    row.className = (compact ? '' : 'preview-row ') + change.field;
    const label = document.createElement('span');
    setText(label, change.label);
    const values = document.createElement('strong');
    values.textContent = change.before + ' / ' + change.max + ' → ' + change.after + ' / ' + change.max;
    const status = document.createElement('span');
    status.className = 'preview-status';
    setText(status, compact ? (change.retained ? '已保留' : '已恢复') : (change.retained ? '保留' : '恢复'));
    row.append(label, values, status);
    return row;
  });
  container.replaceChildren(...rows);
}

function renderResetResult() {
  const root = element('reset-result');
  const record = run.resetRecord;
  root.hidden = !record;
  if (!record || displayedResetRecord === record) return;
  const starting = makeState(run.room);
  const before = { ...starting, values: { ...starting.values, ...record.before } };
  setText(element('reset-result-fact'), '你保留了「' + memorySentence(record.fact.field, record.fact.value) + '」');
  renderStateChanges(element('reset-result-states'), previewChanges(run.room, before, record.fact), true);
  setText(element('reset-result-message'), resetConsequence(run.room, before, record.fact, true));
  displayedResetRecord = record;
}

function validTeamEvent(event) {
  return event && Object.hasOwn(stageNames, event.stage) && Object.hasOwn(stageStatuses, event.status) &&
    typeof event.detail === 'string';
}

function stageLabel(event) {
  const label = language === 'en' && event.labelEn ? event.labelEn : event.label;
  return stageNames[event.stage] + (typeof label === 'string' ? ' · ' + label : '');
}

function renderCollaboration(container, events) {
  if (!Array.isArray(events)) return;
  const timeline = document.createElement('ol');
  timeline.className = 'team-timeline';
  for (const event of events.filter(validTeamEvent)) {
    const item = document.createElement('li');
    item.dataset.state = event.status;
    const heading = document.createElement('strong');
    setText(heading, translated(stageLabel(event)) + ' · ' + translated(stageStatuses[event.status]) +
      (Number.isInteger(event.attempt) ? ' · ' + translated('第 ' + event.attempt + ' 次') : ''));
    const meta = document.createElement('small');
    if (Number.isFinite(event.elapsedMs)) setText(meta, (event.elapsedMs / 1000).toFixed(1) + ' 秒');
    const detail = document.createElement('p');
    setText(detail, language === 'en' && event.detailEn ? event.detailEn : event.detail);
    item.append(heading, meta, detail);
    timeline.append(item);
  }
  if (!timeline.children.length) return;
  const group = document.createElement('details');
  group.className = 'memory-impact team-trace';
  const summary = document.createElement('summary');
  setText(summary, '查看本关的 Agent 协作');
  group.append(summary, timeline);
  container.append(group);
}

function generationTrace() {
  const verification = run.verification;
  if (verification === displayedVerification) return;
  displayedVerification = verification;
  element('trace').hidden = !verification;
  const container = element('trace-content');
  if (!verification) {
    container.replaceChildren();
    return;
  }

  const detail = document.createElement('p');
  detail.className = 'muted';
  const impact = verification.impact;
  const comparison = impact.baselineMoves == null ? '取掉记忆时无解' :
    '取掉记忆后为 ' + impact.baselineMoves + ' 步';
  setText(detail, '已验证 ' + impact.moves + ' 步可通关。' + comparison + '。');
  const history = document.createElement('ol');
  history.className = 'trace-list';
  for (const attempt of verification.attempts) {
    if (!attempt || typeof attempt.reason !== 'string') continue;
    const entry = document.createElement('li');
    entry.className = attempt.accepted ? 'trace-ok' : 'trace-failed';
    entry.textContent = [translated(attempt.source === 'model' ? '模型' : '内置'),
      translated(attempt.accepted ? '通过' : '需修正'), translated(attempt.reason)].join(' · ');
    history.append(entry);
  }
  container.replaceChildren(detail, history);
  renderCollaboration(container, verification.collaboration);
  if (Array.isArray(verification.assetProof)) {
    for (const asset of verification.assetProof) {
      if (!asset || typeof asset.label !== 'string' || !Number.isInteger(asset.step)) continue;
      const showing = document.createElement('p');
      showing.className = 'asset-trace';
      setText(showing, (asset.mode === 'reused' ? '复用' : '新增') + '「' + asset.label + '」配方。第 ' +
        asset.step + ' 步操作后，外观切换到' + (asset.active ? '启动' : '待机') + '状态。');
      container.append(showing);
    }
  }
  const difference = impact.difference;
  if (!Number.isInteger(difference?.step)) return;

  const proof = document.createElement('details');
  proof.className = 'memory-impact';
  const summary = document.createElement('summary');
  setText(summary, '查看记忆怎样改变路线');
  const action = document.createElement('p');
  setText(action, '原路线第 ' + difference.step + ' 步 · ' + difference.action);
  const comparisonList = document.createElement('dl');
  for (const [label, description] of [['保留记忆', difference.kept], ['取掉记忆', difference.removed]]) {
    const term = document.createElement('dt');
    setText(term, label);
    const outcome = document.createElement('dd');
    setText(outcome, description);
    comparisonList.append(term, outcome);
  }
  proof.append(summary, action, comparisonList);
  container.append(proof);
}

function render() {
  const { room, current, index } = run;
  const type = ROOM_NAMES[room.technique];
  const open = testConditions(room.exit.when, current.values);
  const mission = missionFor(room, current);
  const inspectionId = selected ?? mission.target;
  setText(element('room-tag'), '第 ' + String(index + 1).padStart(2, '0') + ' 关 / ' + type);
  setText(element('room-title'), room.title);
  setText(element('room-intro'), room.technique === 'greenhouse' ? '幼苗需要满水和电力。让它开花，再从出口离开。' : room.intro);
  element('world-rule').hidden = room.technique !== 'greenhouse';
  setText(element('board-title'), type + '地图');
  setText(element('turn'), '回合 ' + String(current.turn).padStart(2, '0'));
  const exitStatus = element('exit-status');
  setText(exitStatus, current.won ? '房间完成' : open ? '出口已开启' : '出口锁定');
  exitStatus.classList.toggle('open', open);
  const carried = element('inherited');
  carried.hidden = !run.entryPhrase && !run.latestPhrase;
  setText(carried, run.latestPhrase ? '本轮保留「' + run.latestPhrase + '」' :
    '继承上一关「' + run.entryPhrase + '」');
  const carryExplanation = element('carry-explanation');
  carryExplanation.hidden = run.index !== 1 || !run.startFact;
  if (!carryExplanation.hidden) {
    setText(carryExplanation, '你带来的「' + memorySentence(run.startFact.field, run.startFact.value) +
      '」已经生效。查看设备条件，找出这条记忆能帮上哪一步。');
  }

  meter('water-meter', current.values.water);
  meter('power-meter', current.values.power);
  const indicators = [];
  if (Object.hasOwn(current.values, 'route')) {
    if (room.technique === 'switchyard') indicators.push(current.values.route ? '当前 B 线' : '当前 A 线');
    else indicators.push(current.values.route ? '送水模式' : '回流模式');
  }
  if (current.values.pressure) indicators.push('已增压');
  if (current.values.cooled) indicators.push('继电器已冷却');
  if (room.technique === 'switchyard' && current.values.released) indicators.push('门闩已抬起');
  const bridgeTimer = room.technique === 'bridge'
    ? room.water?.find(([field]) => room.timers.includes(field))?.[0] : null;
  for (const timer of room.timers) if (current.values[timer] > 0) {
    indicators.push((timer === bridgeTimer ? '浮桥还撑 ' : '还剩 ') + current.values[timer] + ' 回合');
  }
  const indicator = element('condition-summary');
  indicator.textContent = indicators.map(translated).join(' · ');
  indicator.hidden = indicators.length === 0;

  setText(element('game-note'), note || (storageWasBlocked ? '浏览器无法保存进度，保持此页开启即可继续。' : ''));
  setText(element('memory-title'), current.won ? '写给下一关' : '保留一句话');
  setText(element('memory-description'), current.won
    ? (index === 0 ? '把一句真实的事实带到下一关，它会成为新房间的初始条件。也可以自己写。' :
      '选择现在的水位或电量，也可以自己写一句。下一关从你选的状态开始。')
    : '写下一条已经成立的事实。重置后保留这一项，角色和其余状态回到本关起点。');
  setText(element('autosave-status'), storageWasBlocked ? '当前浏览器无法保存进度。' :
    '游玩进度会自动保存；这里选择重置时留下的状态。');
  phraseField.placeholder = translated('例如，') + (language === 'en' ? ' ' : '') + memoryText('water');
  renderMemoryChoices();
  setText(submit, busy ? (current.won ? '生成并验证中…' : '核对事实中…') :
    (current.won ? '预览下一关的记忆' : '预览保留后的世界'));
  submit.disabled = busy;
  element('restart-room').disabled = busy;
  element('new-game').disabled = busy;
  const rewind = element('greenhouse-replay');
  rewind.hidden = index !== 1 || !run.greenhouseExit;
  rewind.disabled = busy;
  element('branch-return-hint').hidden = rewind.hidden;
  renderMission(mission);
  renderResetResult();
  renderInspector(inspectMarker(room, current, inspectionId));
  renderMarkers(room, current, mission.target, inspectionId);
  setText(element('generation-mode'), stateOfModel === 'model' ? '模型可用' : '内置生成');
  if (errorMessage) setText(memoryError, errorMessage);
  generationTrace();
  draw();
}

function memoryText(field) {
  return memorySentence(field, run.current.values[field], language);
}

function offeredBranch(field) {
  return run.current.won ? openingBranch(run.index + 1, { field, value: run.current.values[field] }) : null;
}

function renderMemoryChoices() {
  let hasBranches = false;
  for (const button of facts) {
    const field = button.dataset.fact;
    const branch = offeredBranch(field);
    hasBranches ||= Boolean(branch);
    button.disabled = busy;
    const name = branch ? memoryText(field) : (field === 'water' ? '水位' : '电量') +
      ' ' + run.current.values[field] + ' / 3';
    if (button.dataset.label === name) continue;
    button.dataset.label = name;
    if (branch) {
      const title = document.createElement('strong');
      setText(title, name);
      const detail = document.createElement('span');
      detail.textContent = translated(branch.label) + ' · ' + translated(branch.description);
      button.replaceChildren(title, detail);
    } else {
      setText(button, name);
    }
  }
  element('memory-choices').classList.toggle('branch-choices', hasBranches);
}

function clearError() {
  errorMessage = '';
  memoryError.hidden = true;
  memoryError.textContent = '';
}

function showError(message) {
  errorMessage = message;
  setText(memoryError, message);
  memoryError.hidden = false;
}

function act(action) {
  if (awaitingInput() || run.current.won) return;
  const result = advance(run.room, run.current, action);
  run.current = result.state;
  note = result.note;
  if (result.changed) persist();
  render();
  if (run.current.won) missionButton.focus();
}

function operateNearby() {
  if (run.current.won) return;
  const nearby = run.room.objects.filter(item => isBeside(run.current, item.at) && item.actions.length);
  const current = nearby.find(item => item.id === selected) ?? nearby.find(item =>
    item.actions.some(action => testConditions(action.when, run.current.values))) ?? nearby[0];
  if (!current) {
    note = '先走到设备旁，再按 E 操作。';
    render();
    return;
  }
  selected = current.id;
  act({ type: 'interact', id: current.id });
}

function shortestWalk(target, adjacent) {
  const { room, current } = run;
  const finish = state => adjacent ? isBeside(state, target) : (state.x === target[0] && state.y === target[1]);
  if (finish(current)) return [];
  const queue = [{ state: current, actions: [] }];
  const visited = new Set();
  const positionKey = state => [state.x, state.y, ...room.timers.map(id => state.values[id])].join(',');
  visited.add(positionKey(current));
  for (let index = 0; index < queue.length && index < 1500; index++) {
    const item = queue[index];
    for (const [dx, dy] of walkSteps) {
      const action = { type: 'move', dx, dy };
      const next = advance(room, item.state, action);
      if (!next.changed) continue;
      const key = positionKey(next.state);
      if (visited.has(key)) continue;
      const actions = [...item.actions, action];
      if (finish(next.state)) return actions;
      visited.add(key);
      if (!next.state.won) queue.push({ state: next.state, actions });
    }
  }
  return null;
}

function walkTo(at, adjacent = false) {
  if (awaitingInput() || run.current.won) return;
  const path = shortestWalk(at, adjacent);
  if (!path) {
    note = '现在没有可通行的路线。';
    render();
    return;
  }
  note = adjacent ? '已到设备旁。' : '';
  for (const action of path) {
    const result = advance(run.room, run.current, action);
    run.current = result.state;
    if (result.note) note = result.note;
  }
  if (path.length) persist();
  render();
  if (run.current.won) missionButton.focus();
}

function routeClick(event) {
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width === 0 || bounds.height === 0) return;
  const x = Math.floor((event.clientX - bounds.left) / bounds.width * run.room.grid[0].length);
  const y = Math.floor((event.clientY - bounds.top) / bounds.height * run.room.grid.length);
  walkTo([x, y]);
}

function focusMemory() {
  memoryPanel.open = true;
  if (run.current.won && !phraseField.value) facts[0].focus();
  else phraseField.focus();
}

function performAction(action) {
  if (!action || awaitingInput()) return;
  switch (action.type) {
    case 'walk':
      walkTo(action.at, action.adjacent);
      break;
    case 'operate':
      act({ type: 'interact', id: action.id });
      break;
    case 'remember-water':
      void prepareMemory(memoryText('water'));
      break;
    case 'focus-memory':
      focusMemory();
      break;
  }
}

async function post(path, body, onProgress) {
  const response = await fetch(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json',
      Accept: onProgress ? 'application/x-ndjson' : 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(66000)
  });
  if (response.ok && onProgress && response.headers.get('content-type')?.includes('application/x-ndjson')) {
    return readLevelStream(response.body, onProgress);
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '请求失败');
  return data;
}

async function readLevelStream(body, onProgress) {
  let buffer = '';
  let result;
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    let end = buffer.indexOf('\n');
    while (end !== -1) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (message.type === 'progress') onProgress(message.event);
      if (message.type === 'result') result = message.level;
      if (message.type === 'error') throw new Error(message.error);
      end = buffer.indexOf('\n');
    }
  }
  if (!result) throw new Error('出关连接结束，未收到可玩的关卡');
  return result;
}

async function readPhrase(phrase) {
  try {
    return readLocalMemory(phrase, run.current.values);
  } catch (localError) {
    if (stateOfModel !== 'model' || /还不成立|只留一条事实/.test(localError.message)) throw localError;
    const observed = { water: run.current.values.water, power: run.current.values.power };
    const result = await post('/api/memory', { phrase, observed });
    return verifyPhraseFact(result.fact, run.current.values);
  }
}

function revealPreview(record) {
  const { phrase, fact } = record;
  const won = run.current.won;
  const branch = won ? openingBranch(run.index + 1, fact) : null;
  preview = record;
  setText(element('preview-title'), branch ? '前往' + branch.label : won ? '预览下一关的记忆' : '预览保留后的世界');
  element('preview-phrase').textContent = '「' + phrase + '」';
  const compare = !won && run.room.technique === 'greenhouse';
  element('preview-comparison').hidden = !compare;
  if (compare) {
    for (const field of ['water', 'power']) {
      const option = element('preview-' + field);
      const after = makeState(run.room, { field, value: run.current.values[field] }).values;
      option.setAttribute('aria-pressed', String(field === fact.field));
      const title = document.createElement('span');
      setText(title, field === 'water' ? '保留水位' : '保留电量');
      const caption = document.createElement('span');
      caption.className = 'muted';
      setText(caption, '重置后');
      const water = document.createElement('span');
      water.className = 'water';
      setText(water, '水量 ' + after.water + ' / 3');
      const power = document.createElement('span');
      power.className = 'power';
      setText(power, '电量 ' + after.power + ' / 3');
      option.replaceChildren(title, caption, water, power);
    }
  }
  setText(element('preview-fact'), factLabel(fact));
  element('preview-carry').hidden = !won;
  element('preview-reset').hidden = won;
  setText(element('preview-confirm'), branch ? '带这句去' + branch.label : won ? '确认并进入下一关' :
    '保留' + (fact.field === 'water' ? '水位' : '电量') + '并重置');
  setText(element('preview-consequence'), branch ? branch.description : won ? '新的房间会从这句记录的状态开始。' :
    resetConsequence(run.room, run.current, fact));
  if (!won) {
    renderStateChanges(element('preview-states'), previewChanges(run.room, run.current, fact));
  }
  if (!previewDialog.open) {
    previewDialog.returnValue = 'cancel';
    previewDialog.showModal();
  }
}

function verifyNextRoom(verified, request) {
  const room = validateRoom(verified.room, { library: request.library });
  const plan = draftPlan(request.index, request.remembered, request.library);
  const correctBranch = !plan.technique || room.technique === plan.technique;
  const correctAsset = !plan.assetMode || verified.assetProof?.some(asset =>
    asset.mode === plan.assetMode && asset.opensCrossing && Object.hasOwn(room.assets, asset.kind));
  const witnessed = replay(room, verified.solution, request.remembered);
  if (!correctBranch || !correctAsset || !witnessed.valid || !witnessed.state.won) {
    throw new Error('生成结果未通过本地复核，请重试');
  }
  return room;
}

async function nextStage(record) {
  const request = { index: run.index + 1, seed: run.seed, remembered: record.fact,
    recent: run.recent, library: run.assetLibrary };
  let verified;
  let room;
  const liveEvents = [];
  const active = new Map();
  let lastEvent;
  generationProgress.hidden = false;
  setText(generationProgress, '正在准备下一关…');
  refreshGenerationProgress = () => {
    const running = [...active.values()].map(event => translated(stageLabel(event))).join(language === 'en' ? ', ' : '、');
    const detail = language === 'en' && lastEvent?.detailEn ? lastEvent.detailEn : lastEvent?.detail;
    setText(generationProgress, active.size ? '正在进行 ' + running + '…' : detail ?? '正在准备下一关…');
  };
  function report(event) {
    if (!validTeamEvent(event)) return;
    liveEvents.push(event);
    lastEvent = event;
    const key = event.stage + '/' + (event.subject ?? '');
    if (event.status === 'running') active.set(key, event);
    else active.delete(key);
    refreshGenerationProgress();
  }
  try {
    verified = await post('/api/next', request, report);
    room = verifyNextRoom(verified, request);
  } catch {
    active.clear();
    if (liveEvents.length) report({ stage: 'fallback', status: 'running', detail: '连接中断，正在准备内置关卡' });
    verified = await generateRoom(request);
    room = verifyNextRoom(verified, request);
  } finally {
    refreshGenerationProgress = () => {};
    generationProgress.hidden = true;
  }

  run = { ...run, room, index: request.index, current: makeState(room, record.fact),
    startFact: record.fact, entryPhrase: record.phrase, latestPhrase: '',
    greenhouseExit: run.index === 0 ? { state: run.current, phrase: run.latestPhrase, resetRecord: run.resetRecord } : null,
    resetRecord: null,
    assetLibrary: mergeAssetLibrary(run.assetLibrary, room.assets),
    recent: [...run.recent, verified.signature].filter(signature => typeof signature === 'string' && signature.length < 5200).slice(-6),
    verification: { attempts: verified.attempts, impact: verified.impact, assetProof: verified.assetProof,
      collaboration: verified.collaboration ?? liveEvents, source: verified.source } };
  element('translation-status').hidden = true;
  element('translation-retry').hidden = true;
  note = verified.source === 'offline' && stateOfModel === 'model'
    ? '本次使用了内置关卡。可在生成记录中查看。' : '下一关已经验证。观察设备，找到你自己的走法。';
  selected = null;
  phraseField.value = '';
  memoryPanel.open = true;
  persist();
}

async function prepareMemory(phrase) {
  if (awaitingInput()) return;
  clearError();
  busy = true;
  render();
  let record;
  try {
    record = { phrase, fact: await readPhrase(phrase) };
  } catch (error) {
    memoryPanel.open = true;
    showError(error.message || '这句话还没有核对通过');
  } finally {
    busy = false;
    render();
  }
  if (record) revealPreview(record);
}

element('memory-form').addEventListener('submit', event => {
  event.preventDefault();
  void prepareMemory(phraseField.value.trim());
});

previewDialog.addEventListener('close', async () => {
  const saved = preview;
  preview = null;
  if (!saved) return;
  if (previewDialog.returnValue === 'edit') {
    phraseField.value = saved.phrase;
    focusMemory();
    return;
  }
  if (previewDialog.returnValue !== 'confirm') return;
  clearError();
  if (run.current.won) {
    busy = true;
    render();
    try {
      await nextStage(saved);
      element('room-title').scrollIntoView({ block: 'nearest' });
    } catch (error) {
      showError(error.message || '暂时无法生成下一关');
    } finally {
      busy = false;
      render();
    }
  } else {
    const before = { water: run.current.values.water, power: run.current.values.power };
    run.current = restoreFact(run.room, run.current, saved.fact);
    run.resetRecord = readResetRecord(run.room, { roomId: run.room.id, fact: saved.fact, before });
    element('reset-result').open = Boolean(run.resetRecord);
    run.latestPhrase = saved.phrase;
    note = '已保留 ' + factLabel(saved.fact) + '。角色回到了入口。';
    selected = null;
    phraseField.value = '';
    boardWrap.classList.remove('restoring');
    window.requestAnimationFrame(() => boardWrap.classList.add('restoring'));
    persist();
    render();
    if (run.room.technique === 'greenhouse' && missionAction) {
      missionButton.focus({ preventScroll: true });
      element('reset-result').scrollIntoView({ block: 'nearest' });
    }
    else canvas.focus();
  }
});

for (const button of facts) {
  button.addEventListener('click', () => {
    if (awaitingInput()) return;
    const field = button.dataset.fact;
    phraseField.value = memoryText(field);
    clearError();
    if (offeredBranch(field)) void prepareMemory(phraseField.value);
    else phraseField.focus();
  });
}
phraseField.addEventListener('input', clearError);

for (const button of document.querySelectorAll('[data-preview-fact]')) {
  button.addEventListener('click', () => {
    if (!previewDialog.open || !preview || busy || run.current.won || run.room.technique !== 'greenhouse') return;
    const field = button.dataset.previewFact;
    const fact = verifyPhraseFact({ field, value: run.current.values[field] }, run.current.values);
    const phrase = memoryText(field);
    phraseField.value = phrase;
    revealPreview({ phrase, fact });
  });
}

canvas.addEventListener('click', routeClick);
missionButton.addEventListener('click', () => {
  selected = null;
  performAction(missionAction);
});
inspectionButton.addEventListener('click', () => {
  const advancingTutorial = inspectionAction?.type === 'operate' && run.room.technique === 'greenhouse';
  const before = advancingTutorial ? missionFor(run.room, run.current).step : null;
  performAction(inspectionAction);
  if (advancingTutorial && before !== missionFor(run.room, run.current).step) missionButton.focus();
});
for (const button of document.querySelectorAll('[data-dx]')) {
  button.addEventListener('click', () => act({
    type: 'move', dx: Number(button.dataset.dx), dy: Number(button.dataset.dy)
  }));
}
element('restart-room').addEventListener('click', () => {
  run.current = makeState(run.room, run.startFact);
  run.latestPhrase = '';
  run.resetRecord = null;
  note = '房间已重新开始。';
  selected = null;
  phraseField.value = '';
  clearError();
  persist();
  render();
});
element('new-game').addEventListener('click', () => {
  restartDialog.returnValue = 'cancel';
  restartDialog.showModal();
});
restartDialog.addEventListener('close', () => {
  if (restartDialog.returnValue !== 'confirm') return;
  run = freshRun();
  note = '';
  selected = null;
  phraseField.value = '';
  memoryPanel.open = false;
  clearError();
  persist();
  render();
});

element('greenhouse-replay').addEventListener('click', () => {
  if (awaitingInput() || !run.greenhouseExit) return;
  branchDialog.returnValue = 'cancel';
  branchDialog.showModal();
});
branchDialog.addEventListener('close', () => {
  const checkpoint = run.greenhouseExit;
  if (branchDialog.returnValue !== 'confirm' || !checkpoint) return;
  run = { ...run, room: greenhouse, index: 0, current: checkpoint.state,
    startFact: null, entryPhrase: '', latestPhrase: checkpoint.phrase, greenhouseExit: null,
    resetRecord: checkpoint.resetRecord ?? null,
    recent: [], assetLibrary: {}, verification: null };
  note = '已回到温室出口，可以换一句走另一条路线。';
  selected = null;
  phraseField.value = '';
  clearError();
  persist();
  render();
  focusMemory();
});

window.addEventListener('keydown', event => {
  if (awaitingInput() ||
      event.altKey || event.ctrlKey || event.metaKey ||
      (event.target instanceof Element && event.target.matches('input, textarea, select, [contenteditable]'))) return;
  const key = event.key.toLowerCase();
  if (arrows[key]) {
    event.preventDefault();
    const [dx, dy] = arrows[key];
    act({ type: 'move', dx, dy });
  } else if (key === 'e') {
    event.preventDefault();
    operateNearby();
  } else if (key === 'r') {
    event.preventDefault();
    focusMemory();
  }
});

new ResizeObserver(draw).observe(boardWrap);
languagePicker.addEventListener('change', () => {
  language = languageFor(languagePicker.value);
  try { localStorage.setItem(LANGUAGE_KEY, language); } catch { /* Language remains active for this page. */ }
  invalidateLanguage();
  staticLanguage();
  element('translation-status').hidden = true;
  element('translation-retry').hidden = true;
  render();
  refreshGenerationProgress();
  if (previewDialog.open && preview) revealPreview(preview);
  void translateSavedRoom();
});
element('translation-retry').addEventListener('click', () => { void translateSavedRoom(); });
staticLanguage();
render();
fetch('/api/health').then(response => response.json()).then(data => {
  stateOfModel = data.mode;
  setText(element('generation-mode'), data.mode === 'model' ? '模型可用' : '内置生成');
  void translateSavedRoom();
}).catch(() => {});
