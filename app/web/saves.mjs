// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { testConditions } from '../game/engine.mjs';
import { assertInheritance } from '../game/facts.mjs';
import { readState } from '../game/state.mjs';
import { mergeAssetLibrary, validateAssetLibrary, validateCarriedFact, validateRoom } from '../game/schema.mjs';
import { readResetRecord } from './presentation.mjs';
import {magnetChart} from '../game/puzzle-magnet.mjs';
import {plateChart} from '../game/puzzle-plate.mjs';
import {shiftChart} from '../game/puzzle-shift.mjs';
import {liftChart} from '../game/puzzle-lifts.mjs';
import {yardChart} from '../game/puzzle-yard.mjs';
import {skylineChart} from '../game/puzzle-skyline.mjs';
import {freightChart} from '../game/puzzle-freight.mjs';
import {plotterChart} from '../game/puzzle-plotter.mjs';
import {hourglassChart} from '../game/puzzle-hourglass.mjs';
import {cometChart} from '../game/puzzle-comet.mjs';
import {convoyChart} from '../game/puzzle-convoy.mjs';
import {skyChart} from '../game/puzzle-sky.mjs';
import {checkDeliverySnapshots,devicePairEntry,lighthouseEntry,readPuzzleHistory,refreshDeliveryProof} from '../game/puzzle-quality.mjs';
import {readUndo} from './undo.mjs';
import {prismOpening,readDirectorContract} from '../game/director.mjs';

export const SAVE_KEY = 'one-sentence-world/run/1';
export const BACKUP_KEY = 'one-sentence-world/backup/0.6';

const phrase = value => typeof value === 'string' ? value.slice(0, 120) : '';
const future = data => Number.isInteger(data?.formatVersion) && data.formatVersion > 2;

// Ignore presentation copy, but never infer an identity merely from a field named "bloom".
function greenhouseShape(room) {
  return JSON.stringify({id: room.id, technique: room.technique, grid: room.grid, start: room.start,
    exit: {at: room.exit.at, when: room.exit.when}, fields: room.fields,
    objects: room.objects.map(({id, kind, label, at, actions}) => ({id, kind, label, at, actions}))});
}

function readCheckpoint(greenhouse, candidate) {
  const state = readState(greenhouse, candidate?.state);
  if (!state?.won || state.x !== greenhouse.exit.at[0] || state.y !== greenhouse.exit.at[1] ||
      !testConditions(greenhouse.exit.when, state.values)) return null;
  return {state, phrase: phrase(candidate.phrase), resetRecord: readResetRecord(greenhouse, candidate.resetRecord)};
}

// Only called when the entire instrument program matches. Repair both the
// source text and the translation keyed by it, retaining saved art and IDs.
function restoreInstrumentText(room,source){
  room.title=source.title;
  room.intro=source.intro;
  room.exit.hint=source.exit.hint;
  for(const [id,field] of Object.entries(source.fields)){
    if(field.label)room.fields[id].label=field.label;
  }
  for(const [i,o] of room.objects.entries()){
    const canonical=source.objects[i];
    o.label=canonical.label;
    o.hint=canonical.hint;
    for(const [j,action] of o.actions.entries())action.text=canonical.actions[j].text;
  }
  const bill=source.memoryFacts.at(-1);
  Object.assign(room.memoryFacts.at(-1),{label:bill.label,statements:[...bill.statements]});
  room.translations={en:{...source.translations.en}};
}

function normalizeRun(data, greenhouse) {
  if (!data || ![undefined, 1, 2].includes(data.formatVersion) || !Number.isInteger(data.seed) ||
      data.seed < 0 || data.seed > 0xffffffff || !Number.isInteger(data.index) || data.index < 0 ||
      data.index > 1000000) throw new Error('Invalid save envelope');
  let room = validateRoom(data.room);
  const saved = readState(room, data.current);
  if (!saved || (saved.won && (saved.x !== room.exit.at[0] || saved.y !== room.exit.at[1] ||
      !testConditions(room.exit.when, saved.values)))) throw new Error('Invalid saved state');
  const startFact = data.startFact == null ? null : validateCarriedFact(data.startFact);
  if (startFact?.version === 2) assertInheritance(room, startFact);
  if (data.formatVersion !== 2 && greenhouseShape(room) === greenhouseShape(greenhouse)) {
    const identities = new Map(greenhouse.objects.map(object => [object.id, object.stateField]));
    room = validateRoom({...room, schemaVersion: 2, memoryFacts: greenhouse.memoryFacts,
      objects: room.objects.map(object => ({...object, ...(identities.get(object.id)
        ? {stateField: identities.get(object.id)} : {})}))});
  }
  let library = {};
  try { library = validateAssetLibrary(data.assetLibrary ?? {}); } catch { /* Retain the room's own valid art. */ }
  const verification = data.verification && Array.isArray(data.verification.attempts) &&
    Number.isInteger(data.verification.impact?.moves) ? data.verification : null;
  const puzzleHistory=readPuzzleHistory(data.puzzleHistory);
  const input={room,startFact,index:data.index,seed:data.seed};
  const instrument=magnetChart(input)??plotterChart(input)??freightChart(input)??skylineChart(input)??yardChart(input)??hourglassChart(input)??cometChart(input)??liftChart(input)??shiftChart(input)??convoyChart(input)??plateChart(input)??skyChart(input);
  const original=instrument?.magnetSource??instrument?.plotterSource??instrument?.freightSource??instrument?.skylineSource??instrument?.yardSource??instrument?.hourglassSource??instrument?.cometSource??instrument?.liftSource??instrument?.shiftSource??instrument?.convoySource;
  if(original)restoreInstrumentText(room,original);
  if(instrument?.english)room.translations={en:{...room.translations?.en,...instrument.english}};
  if(instrument&&verification)verification.brief=structuredClone(instrument.brief);
  const {current,undoHistory,recovered,graph}=checkDeliverySnapshots(room,startFact,saved,readUndo(room,data.undoHistory,saved),instrument);
  if(verification?.quality||verification?.factRoute==='exchange'||verification?.reserve==='sprint'){
    verification.quality=refreshDeliveryProof(room,startFact,verification.quality??{},[current,...undoHistory],verification.reserve,instrument?undefined:graph);
    if(verification.quality.prism&&!prismOpening(startFact,puzzleHistory.slice(0,-1),data.index))delete verification.quality.prism;
  }
  const latest=puzzleHistory.at(-1);
  if(latest&&!verification?.quality?.ferry)delete latest.ferryChoice;
  if(latest){
    delete latest.sprint;
    delete latest.bells;
    if(verification?.quality?.sprint)latest.sprint=true;
    if(verification?.quality?.bells)latest.bells=true;
    if(latest.kiln||verification?.factRoute==='exchange')delete latest.tradeChoice;
    delete latest.kiln;
    if(verification?.quality?.tradeFinishes)latest.tradeChoice=true;
    if(verification?.quality?.kiln)latest.kiln=true;
    delete latest.beaconLight;
    delete latest.devicePair;
    Object.assign(latest,lighthouseEntry(room,verification?.quality),devicePairEntry(room,verification?.quality,startFact));
  }
  const run={formatVersion: 2, seed: data.seed, index: data.index, room, current, startFact,
    entryPhrase: phrase(data.entryPhrase), latestPhrase: recovered?'':phrase(data.latestPhrase),
    recent: Array.isArray(data.recent) ? data.recent.filter(item => typeof item === 'string' && item.length < 5200).slice(-6) : [],
    puzzleHistory,undoHistory,
    verification:verification?{...verification,...(verification.director?{director:readDirectorContract(verification.director)}:{})}:null,
    assetLibrary: mergeAssetLibrary(library, room.assets),
    greenhouseExit: data.index === 1 ? readCheckpoint(greenhouse, data.greenhouseExit) : null,
    resetRecord: recovered?null:readResetRecord(room, data.resetRecord)};
  return {run,recovered};
}

export function loadSavedRun(storage, {freshRun, greenhouse}) {
  let originalRaw = null;
  const fresh = () => ({...freshRun(), formatVersion: 2});
  try {
    originalRaw = storage.getItem(SAVE_KEY);
    if (originalRaw === null) return {run: fresh(), originalRaw, needsBackup: false, warning: ''};
    const data = JSON.parse(originalRaw);
    if (future(data)) return {run: fresh(), originalRaw, needsBackup: false,
      warning: '此存档来自更新的版本。当前仅在内存中试玩，请使用新版打开原存档。'};
    const {run,recovered}=normalizeRun(data,greenhouse);
    return {run,originalRaw,needsBackup:recovered||data.formatVersion!==2,
      warning:recovered?'当前进度异常，已恢复到本关最近的有效状态。再次保存前会先备份原存档。':''};
  } catch {
    return {run: fresh(), originalRaw, needsBackup: originalRaw !== null,
      warning: '存档暂时无法读取，原文仍保留。当前在内存中试玩，保存前会先备份原文。'};
  }
}

export function persistSavedRun(storage, run, {originalRaw = null, needsBackup = false} = {}) {
  let backedUp = false;
  const fail = warning => ({saved: false, backedUp, originalRaw, warning});
  try {
    const currentRaw = storage.getItem(SAVE_KEY);
    if (currentRaw !== originalRaw) return fail('另一个页面已更新存档。请刷新后继续，当前进度尚未写入。');
    if (currentRaw !== null) {
      let data;
      try { data = JSON.parse(currentRaw); } catch { /* Malformed data must be backed up too. */ }
      if (future(data)) return fail('此存档来自更新的版本。当前仅在内存中试玩，请使用新版打开原存档。');
    }
    const raw = JSON.stringify({...run, formatVersion: 2});
    if (needsBackup && originalRaw !== null) {
      const backup = storage.getItem(BACKUP_KEY);
      if (backup !== null && backup !== originalRaw) {
        return fail('已有另一份旧存档备份。请先导出主存档与备份，再继续保存；两份原文均未覆盖。');
      }
      if (backup === null) storage.setItem(BACKUP_KEY, originalRaw);
      backedUp = true;
    }
    storage.setItem(SAVE_KEY, raw);
    return {saved: true, backedUp, originalRaw: raw, warning: ''};
  } catch {
    return fail('浏览器拒绝写入存档。原存档仍保留，当前进度仅在内存中；请检查存储空间与权限。');
  }
}
