// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { advance, isBeside, makeState, restoreFact, testConditions } from '../game/engine.mjs';
import { readRoomMemory } from '../game/memory.mjs';
import {resetOutcomes} from '../game/reset-outcomes.mjs';
import { assertInheritance, captureFact, factSentence, listMemoryFacts, normalizeMemoryDefinitions } from '../game/facts.mjs';
import { LANGUAGE_KEY, languageFor, memorySentence, missingEnglish, translate } from '../game/i18n.mjs';
import { greenhouse, ROOM_NAMES } from '../game/rooms.mjs';
import { factLabel, validateCarriedFact, validateRoom } from '../game/schema.mjs';
import { EXIT_MARKER, factImpactText, inspectMarker, missionFor, previewFactChange, readResetRecord, resetConsequence, resetWarning } from './presentation.mjs';
import { paintBoard, paintDevice } from './visuals.mjs';
import {cargoInstruments} from './cargo-guide.mjs';
import {attachFerryComparison} from './ferry-comparison-ui.mjs';
import {nextHarbor} from './ferry-tradeoff.mjs';
import {harborName} from '../game/harbors.mjs';
import { advanceInWorker } from './generation-client.mjs';
import { BACKUP_KEY, SAVE_KEY, loadSavedRun, persistSavedRun } from './saves.mjs';
import { attachAudioControls } from './audio-ui.mjs';
import {buildRunDiagnostic} from './diagnostics.mjs';
import {shiftChart} from '../game/puzzle-shift.mjs';
import {yardChart} from '../game/puzzle-yard.mjs';
import {plotterChart} from '../game/puzzle-plotter.mjs';
import {plotCommand,plotterFocus} from './plotter-guide.mjs';
import {freightChart} from '../game/puzzle-freight.mjs';
import {freightFocus} from './freight-guide.mjs';
import {skylineChart} from '../game/puzzle-skyline.mjs';
import {hourglassChart} from '../game/puzzle-hourglass.mjs';
import {glassOperation,hourglassFocus} from './hourglass-guide.mjs';
import {cometChart} from '../game/puzzle-comet.mjs';
import {activeLens,shotPreview} from './comet-guide.mjs';
import {liftChart} from '../game/puzzle-lifts.mjs';
import {liftGateStatus} from './lifts-guide.mjs';
import {convoyChart} from '../game/puzzle-convoy.mjs';
import {plateChart} from '../game/puzzle-plate.mjs';
import {skyChart} from '../game/puzzle-sky.mjs';
import {bellStatus} from './bells-guide.mjs';
import {renderAssistance,renderOperationNote,turnCost,kilnStatus,approachSide} from './assistance-ui.mjs';
import {deviceNumber,deviceReference,deviceRules,numberedName} from '../game/assistance.mjs';
import {exitName} from '../game/station-names.mjs';
import {deviceRoutes,planWalk} from '../game/navigation.mjs';
import {hintInWorker} from './hints.mjs';
import {normalizeDirector,directorLabel,resourcePlan,bloomRoute,pulseOpening,crossingOpening,prismOpening,deviceRoute,journeyRoute,reserveOffer,nextKiln,nextBells} from '../game/director.mjs';
import {choiceHistory,pairedExit} from './progression.mjs';
import {prismRay} from '../game/prism-proof.mjs';
import {prismGuide,prismStatus} from './prism-guide.mjs';
import {atBeaconChoice,beaconPreview} from './beacon-guide.mjs';
import {rememberCommand,undoCommand} from './undo.mjs';
import {createThemeController} from './themes.mjs';
import {attachViewportLayout,keepMarkerInView} from './viewport.mjs';
import {createWalkController} from './walking.mjs';
import {attachPlayPanels,attachFeedbackViewport} from './play-panels.mjs';
import {attachCatalogueViewport} from './catalogue.mjs';

const element = id => document.getElementById(id);
const canvas = element('board');
const boardWrap = element('board-wrap');
const markerLayer = element('map-markers');
const playerMarker = element('player-marker');
const steps = element('tutorial-steps');
const missionButton = element('mission-action');
const inspectionButton = element('inspection-action');
const sideButton = element('timed-reposition');
const inspectHint = element('inspect-hint');
const memoryPanel = element('memory-panel');
const phraseField = element('memory-phrase');
const previewDialog = element('memory-dialog');
const memorySheet=element('memory-sheet');
const audioMenu=element('audio-menu');
const roomDetails=element('room-details');
const restartDialog = element('restart-dialog');
const branchDialog = element('branch-dialog');
const submit = element('memory-submit');
const memoryError = element('memory-error');
const generationProgress = element('generation-progress');
const languagePicker = element('language');
let themeStorage;try{themeStorage=localStorage}catch{}
const themeController=createThemeController({storage:themeStorage,document,onChange:()=>{
  draw();
  if(illustratedChoices())renderMemoryChoices();
}});
element('theme').value=themeController.current();
element('theme').addEventListener('change',()=>themeController.set(element('theme').value));
let facts = [];
const stageNames = { design: '关卡设计', rules: 'Harness 验关', quality:'玩法验收',asset: '素材绘制',
  publish: '交付关卡', fallback: '内置接手' };
const stageStatuses = { running: '开始', accepted: '通过', rejected: '退回', reused: '复用' };
const arrows = {
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0]
};

const example = new URLSearchParams(location.search).get('demo');
const demo = ['seedling','prism','depot','balance','echo','loom','tram','shift','bells','sky','plate','lifts','switchback','resonance','hourglass','comet','yard','skyline','freight','plotter','banks','convoy','kiln','tide','garden','pollen','winter','ferry','harbor','rain','aurora'].includes(example)
  ? await (await import('./offline-demo.mjs'))[example+'Run']() : null;
if (demo) {
  const back = document.createElement('a');
  back.id = 'return-to-game';
  back.href = '/';
  back.dataset.i18n = '返回主游戏';
  document.querySelector('.brand [data-i18n]').replaceWith(back);
  element('new-game').dataset.i18n = '重玩示例';
  element('restart-title').dataset.i18n = '重玩示例？';
  restartDialog.querySelector('.preview-note').dataset.i18n = '仅重置试玩进度，主游戏存档不变。';
  restartDialog.querySelector('[value=confirm]').dataset.i18n = '重玩示例';
  element('restart-help').dataset.i18n = '重开本关可重新选择路线，重玩示例会回到示例起点。';
}

function freshRun() {
  if (demo) return structuredClone(demo);
  return { formatVersion: 2, index: 0, seed: crypto.getRandomValues(new Uint32Array(1))[0], room: greenhouse,
    current: makeState(greenhouse), startFact: null, entryPhrase: '', latestPhrase: '',
    recent: [], puzzleHistory:[],undoHistory:[],verification: null, assetLibrary: {}, greenhouseExit: null, resetRecord: null };
}

// Main saves, old backups and their exports use one boundary. Preferences
// (language, theme and audio) still follow the player between pages.
const storageKey = key => demo && (key === SAVE_KEY || key === BACKUP_KEY) ? 'demo/' + example + '/' + key : key;
const browserStorage = {getItem: key => localStorage.getItem(storageKey(key)),
  setItem: (key,value) => localStorage.setItem(storageKey(key),value)};
let saveContext = loadSavedRun(browserStorage, {freshRun,greenhouse});
let run = saveContext.run;
let language = savedLanguage();
const audio = attachAudioControls({storage: browserStorage, language});
let busy = false;
let stateOfModel = 'offline';
let selected = null;
let preview = null;
let note = '';
let storageWasBlocked = Boolean(saveContext.warning);
let displayedVerification;
let displayedResetRecord;
let resetPreview;
let markerRoom;
let lastPlayerLocation;
let mapMarkers = [];
let missionAction;
let inspectionAction;
let routeOverlay;
let previousInspection;
let previousInspectionRoom;
let errorMessage = '';
let translationTask;
let refreshGenerationProgress = () => {};
let generationController;
let hintLevel=0;
let hintController;
let hintTarget;
let generationChoiceTouched=false;
function cancelHint(){
  hintController?.abort();hintController=null;hintTarget=null;
  inspectHint.hidden=true;
  inspectHint.removeAttribute('aria-expanded');
  delete inspectHint.dataset.objectId;
}
function clearHint(){cancelHint();hintLevel=0;element('hint-text').hidden=true;setText(element('request-hint'),'给我一点提示');}
function refreshHint(){
  if(run.current.won){clearHint();return;}
  cancelHint();
  if(!hintLevel)return;
  const text=element('hint-text');text.hidden=false;text.dataset.state='pending';
  setText(text,'正在根据当前状态分析…');
  setText(element('request-hint'),hintLevel<3?'再具体一点':'查看这一步提示');
  if(walking.active())return;
  const controller=new AbortController();hintController=controller;
  const room=run.room,state=run.current,locale=language,level=hintLevel;
  hintInWorker(room,state,{locale,level,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])}).then(hint=>{
    if(hintController!==controller||run.room!==room||run.current!==state||language!==locale||hintLevel!==level)return;
    text.dataset.state='ready';text.textContent=hint.text;
    // A hint can highlight a different tile, but must never retarget Operate.
    const number=level>=2&&deviceNumber(room,hint.target);
    if(number){
      hintTarget=hint.target;
      inspectHint.dataset.objectId=hintTarget;
      inspectHint.textContent=locale==='en'?'Inspect #'+number:'查看 '+number+' 号';
      inspectHint.hidden=false;
    }
    render();
  }).catch(()=>{
    if(hintController===controller&&!controller.signal.aborted){text.dataset.state='failed';setText(text,'提示分析未能完成，可以稍后重试。');}
  });
}

memoryPanel.open = run.index > 0 || run.current.won;
element('reset-result').open = Boolean(run.resetRecord);

function persist() {
  const result = persistSavedRun(browserStorage, run, saveContext);
  storageWasBlocked = !result.saved;
  saveContext.warning = result.warning;
  if (result.saved) {
    saveContext.originalRaw = result.originalRaw;
    saveContext.needsBackup = false;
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
  if (language !== 'en' || stateOfModel !== 'model' || (generationChoiceTouched&&element('next-generation-mode').value==='offline') || translationTask || !missingEnglish(run.room).length) return;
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
    refreshHint();
    // Translation is a view update. The next explicit game command may save
    // it with the new state; opening a valid old save never rewrites its bytes.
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
  return busy || preview !== null || previewDialog.open || restartDialog.open || branchDialog.open || ferryComparison.open;
}

function meter(id, value) {
  const root = element(id);
  root.setAttribute('aria-valuenow', String(value));
  root.querySelector('strong').textContent = value + ' / 3';
  root.querySelectorAll('i').forEach((segment, index) => segment.classList.toggle('filled', index < value));
}

function draw() {
  const boats=run.verification?.source==='offline'?run.verification.quality?.ferry:null;
  paintBoard(canvas,run.room,run.current,themeController.current(),routeOverlay,boats,cargoInstruments(run.verification),
    prismRay(run.room,run.current,run.verification?.quality?.prism),run.verification?.quality?.kiln,run.verification?.quality?.bells,skyChart(run),plateChart(run),
    convoyChart(run),selected,shiftChart(run),liftChart(run),cometChart(run),yardChart(run),skylineChart(run),freightChart(run),plotterChart(run));
}

function placeMarker(node, room, x, y) {
  const columns = room.grid[0].length;
  const rows = room.grid.length;
  node.style.left = x * 100 / columns + '%';
  node.style.top = y * 100 / rows + '%';
  node.style.width = 100 / columns + '%';
  node.style.height = 100 / rows + '%';
}

function selectDevice(id,trigger){
  walking.cancel();
  if(awaitingInput())return;
  roomDetails.open=false;selected=id;render();playPanels.open(trigger);catalogueViewport.refresh(true);
}

function makeMarker(room, { id, at, label, kind },ordinal) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'map-marker';
  button.dataset.kind = kind;
  button.dataset.objectId = id;
  if (run.startFact?.definition?.objectId === id) button.classList.add('carried-object');
  const exit=id===EXIT_MARKER;
  const display=exit?exitName(room,language):translated(label);
  button.title=numberedName(ordinal+1,display,language);
  button.setAttribute('aria-label',button.title);
  button.setAttribute('aria-controls', 'inspector');
  const caption = document.createElement('span');
  caption.className = 'map-caption';
  caption.textContent=String(ordinal+1);
  button.append(caption);
  placeMarker(button, room, ...at);
  button.addEventListener('click',event=>selectDevice(id,event.currentTarget));
  const entry=document.createElement('button');entry.type='button';entry.className='device-entry';
  entry.dataset.objectId=id;entry.setAttribute('aria-controls','inspector');
  const number=document.createElement('span');number.className='device-number';number.textContent=String(ordinal+1);
  const copy=document.createElement('span'),name=document.createElement('span'),status=document.createElement('span');
  name.className='device-name';name.textContent=display;status.className='device-status';copy.append(name,status);entry.append(number,copy);
  entry.addEventListener('click',event=>selectDevice(id,event.currentTarget));
  return {id,button,entry,status};
}

function arrivalStatus(ready){
  return ready?(language==='en'?'Ready on arrival':'抵达可操作'):(language==='en'?'Blocked on arrival':'抵达不可操作');
}

// These converters have a single fixed rate. Do not imply a nominal
// exchange when the actual operation would set or clip a resource.
function tradeRate(object,route){
  if(!route||object?.actions.length!==1)return;
  const {when,set,add}=object.actions[0];
  if(Object.keys(set).length||!(add.water*add.power<0))return;
  const ready=testConditions(when,route.arrival.values);
  const en=language==='en',water=Math.abs(add.water)+(en?' water':' 水'),power=Math.abs(add.power)+(en?' charge':' 电');
  if(ready&&['water','power'].some(k=>route.arrival.values[k]+add[k]>3||route.arrival.values[k]+add[k]<0))return;
  return {ready,label:(ready?'✓ ':'× ')+(add.water<0?water+' → '+power:power+' → '+water)};
}

function renderMarkers(room, current, target, inspectionId, routes) {
  const shift=shiftChart(run);
  boardWrap.toggleAttribute('data-shift',Boolean(shift));
  boardWrap.toggleAttribute('data-hourglass',Boolean(hourglassChart(run)));
  boardWrap.toggleAttribute('data-comet',Boolean(cometChart(run)));
  boardWrap.toggleAttribute('data-lifts',Boolean(liftChart(run)));
  boardWrap.toggleAttribute('data-prism',Boolean(run.verification?.quality?.prism));
  boardWrap.toggleAttribute('data-sky',Boolean(skyChart(run)));
  boardWrap.toggleAttribute('data-convoy',Boolean(convoyChart(run)));
  boardWrap.toggleAttribute('data-plate',Boolean(plateChart(run)));
  boardWrap.toggleAttribute('data-bells',Boolean(run.verification?.quality?.bells));
  boardWrap.toggleAttribute('data-kiln',Boolean(run.verification?.quality?.kiln));
  if (room !== markerRoom) {
    markerRoom = room;
    mapMarkers = [...room.objects, { id: EXIT_MARKER, at: room.exit.at, label: '出口', kind: 'exit' }]
      .map((marker,index) => makeMarker(room, marker,index));
    markerLayer.replaceChildren(...mapMarkers.map(marker => marker.button));
    element('device-catalog').replaceChildren(...mapMarkers.map(marker=>marker.entry));
    boardWrap.classList.toggle('dense-map', room.grid[0].length > 10);
    boardWrap.style.aspectRatio = room.grid[0].length + ' / ' + room.grid.length;
  }
  for (const { id, button,entry,status } of mapMarkers) {
    const highlighted = id === target;
    button.classList.toggle('map-target', highlighted);
    button.setAttribute('aria-pressed', String(id === inspectionId));
    entry.setAttribute('aria-pressed',String(id===inspectionId));entry.disabled=busy;
    const object=room.objects.find(o=>o.id===id),field=object?.stateField;
    const route=routes.get(id);
    const rate=run.verification?.quality?.tradeFinishes&&!current.won&&tradeRate(object,route);
    if(!rate)delete status.dataset.trade;
    const shot=shotPreview(run,id,route,language==='en');
    const specific=glassOperation(run,id,route,language==='en')?.status??liftGateStatus(run,id,language==='en')??bellStatus(run,id,language==='en',route)??kilnStatus(run,id,language==='en')??prismStatus(run,id,language==='en');
    const coil=shift?.coils[shift.numbers.indexOf(room.objects.indexOf(object)+1)];
    if(coil&&current.values[coil])status.textContent=(language==='en'?'Latched +':'已接入 +')+current.values[coil];
    else if(shot)status.textContent=shot.early>0?(language==='en'?'Wait ':'等 ')+turnCost(shot.early,language==='en'):
      shot.early<0?(language==='en'?'Missed · Retry':'已错过 · 重拍'):
        route.actions.length?arrivalStatus(true):(language==='en'?'Shoot now':'现在拍摄');
    else if(route?.reposition)status.textContent=language==='en'?'Switch sides':'建议换边';
    else if(route?.timedApproach){
      const side=approachSide(route.timedApproach,language==='en');
      status.textContent=language==='en'?side+' · In time':'从'+side+'靠近';
    }
    else if(specific)status.textContent=specific;
    else if(rate){
      status.textContent=rate.label;
      status.dataset.trade=rate.ready?'ready':'blocked';
    }else if(!current.won&&object?.actions.length&&!route){
      status.textContent=language==='en'?'Out of reach':'暂时无法靠近';
    }else if(route?.actions.length&&room.timers.some(t=>current.values[t]>0)){
      status.textContent=arrivalStatus(object.actions.some(a=>testConditions(a.when,route.arrival.values)));
    }else setText(status,field&&room.fields[field]?.max>1?current.values[field]+' / '+room.fields[field].max:inspectMarker(room,current,id).status??'可查看');
  }
  placeMarker(playerMarker, room, current.x, current.y);
  playerMarker.classList.toggle('on-berth',current.x===4&&Boolean(convoyChart(run)));
  const location=room.id+'/'+current.x+'/'+current.y;
  if(location!==lastPlayerLocation){lastPlayerLocation=location;requestAnimationFrame(()=>keepMarkerInView(element('map-viewport'),playerMarker));}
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

function renderInspector(inspection,rules,id) {
  const exit=id===EXIT_MARKER;
  const number=exit?run.room.objects.length+1:deviceNumber(run.room,id);
  const badge=element('inspection-number');
  badge.hidden=!number;badge.textContent=number?String(number):'';
  if(!id&&atBeaconChoice(run)){
    const en=language==='en';
    element('inspection-name').textContent=en?'Before you return':'回到岸边之前';
    element('inspection-description').textContent=en?
      'Only one fact survives. Keep the water or the light. An empty battery leaves the boat stranded.':
      '只能带回一句话。水量或灯光都能帮你再次渡河。留下空电池，船就会搁浅。';
  }else{
    element('inspection-name').textContent=exit?exitName(run.room,language):translated(inspection.name);
    setText(element('inspection-description'), inspection.description);
  }
  const status = element('inspection-status');
  status.hidden = !inspection.status;
  status.dataset.tone = inspection.tone ?? 'neutral';
  setText(status, inspection.status ?? '');
  inspectionAction = rules.route===null ? null : inspection.action;
  const shot=shotPreview(run,id,rules.route,language==='en');
  if(shot?.early>0&&!rules.route.actions.length)
    inspectionAction={type:'wait',label:language==='en'?'Wait 1 turn':'等待 1 回合'};
  actionButton(inspectionButton, inspectionAction);
  if(rules.route?.actions.length){
    const ready=rules.branches.length?rules.branches.some(b=>b.selected):rules.route.arrival.won;
    status.dataset.tone=ready?'ready':'blocked';
    if(rules.branches.length&&run.room.technique!=='greenhouse'){
      status.textContent=arrivalStatus(ready);
    }
  }else if(rules.route===null){
    status.dataset.tone='blocked';
    status.textContent=language==='en'?'Out of reach':'暂时无法靠近';
  }
  const glass=glassOperation(run,id,rules.route,language==='en');
  const specific=glass?.status??liftGateStatus(run,id,language==='en')??bellStatus(run,id,language==='en',rules.route)??kilnStatus(run,id,language==='en')??prismStatus(run,id,language==='en');
  if(specific){status.hidden=false;status.textContent=specific;}
  if(glass)status.dataset.tone='ready';
  if(shot){status.hidden=false;status.textContent=shot.tip;status.dataset.tone=shot.early<0?'blocked':'ready';}
  const reposition=rules.route?.reposition;
  sideButton.hidden=!reposition||walking.active();
  sideButton.disabled=busy;
  if(reposition){
    status.textContent=language==='en'?'Too slow here':'这侧会超时';
    status.dataset.tone='blocked';
    sideButton.dataset.objectId=id;
    sideButton.textContent=(language==='en'?'Too late from here. Switch sides · ':'这侧会超时，换边 · ')+
      turnCost(reposition.actions.length,language==='en');
  }
  if(!sideButton.hidden)inspectionButton.setAttribute('aria-describedby',sideButton.id);
  else if(inspectionAction?.type==='walk')inspectionButton.setAttribute('aria-describedby','operation-forecast');
  else inspectionButton.removeAttribute('aria-describedby');
  if(inspectionAction){
    if(run.room.technique!=='greenhouse'){
      if(inspectionAction.type==='walk')setText(inspectionButton,inspectionAction.adjacent?'走到设备旁':'走到出口');
      else if(inspectionAction.type==='operate'){
        const chart=cometChart(run),retry=chart&&id===run.room.objects[3].id&&run.current.values[chart.fields.track]&&run.current.values[chart.fields.shots]<2;
        const freight=freightChart(run);
        const relaunch=freight&&id===run.room.objects[2].id&&run.current.values[freight.fields.line];
        const plot=plotterChart(run);
        const center=plot&&id===run.room.objects[2].id&&run.current.values[plot.fields.online];
        inspectionButton.textContent=glass?.button??(center?(language==='en'?'Recenter':'归中重试'):relaunch?(language==='en'?'Clear and retry':'清空重发'):shot?(language==='en'?'Shoot':'拍摄'):
          retry?(language==='en'?'Retry photos':'重新拍摄'):translated('操作设备'));
      }
    }
    if(inspectionAction.type==='walk')inspectionButton.textContent+=' · '+turnCost(rules.route.actions.length,language==='en');
    const visible=inspectionButton.textContent.trim(),detail=translated(inspectionAction.label);
    inspectionButton.setAttribute('aria-label',visible===detail?visible:visible+' · '+detail);
  }else inspectionButton.removeAttribute('aria-label');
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
  setText(element('reset-result-fact'), '你保留了「' + factSentence(record.fact, language, run.room) + '」');
  renderStateChanges(element('reset-result-states'), factChangeRows(before, record.fact), true);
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

function generationText(text,fallback){
  const display=translated(text);
  return language==='en'&&/[\u3400-\u9fff]/u.test(display)?fallback:display;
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
    detail.textContent=language==='en'?(event.detailEn??generationText(event.detail,
      event.status==='rejected'?'Candidate rejected by validation. Export diagnostics for the original report.':'Processing the candidate.')):event.detail;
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
      translated(attempt.accepted ? '通过' : '需修正'), language==='en'?(attempt.reasonEn??generationText(attempt.reason,
        attempt.accepted?'Rule and gameplay checks passed.':'Candidate did not pass. Export diagnostics for the original report.')):attempt.reason].join(' · ');
    history.append(entry);
  }
  container.replaceChildren(detail, history);
  if(verification.qualityVersion===1&&verification.quality?.exhaustive&&verification.brief?.challenge){
    const design=document.createElement('details');design.id='puzzle-design';design.className='memory-impact puzzle-design';
    const summary=document.createElement('summary');setText(summary,'关卡设计与玩法证据 · 含剧透');
    const challenge=document.createElement('p');challenge.textContent=verification.brief.challenge[language==='en'?'en':'zh'];
    const quality=document.createElement('p'),q=verification.quality;
    quality.textContent=language==='en'?'Engine verified: at least '+q.minInteractions+' interactions · '+q.decisions+
      ' consequential choice states · '+q.states+' reachable states.':'引擎验证：至少 '+q.minInteractions+' 次必要操作 · '+q.decisions+' 处有后果的选择状态 · '+q.states+' 个可达状态。';
    const profiles={resource:['资源分配','Resource allocation'],exchange:['资源兑换','Conversion'],routing:['换向','Routing'],ordering:['操作顺序','Ordering'],timed:['计时','Timing'],reset:['保留与重启','Memory reset'],spatial:['地形通路','Terrain crossing']};
    const tags=document.createElement('p');tags.textContent=(q.tags??[]).map(tag=>profiles[tag]?.[language==='en'?1:0]??tag).join(' · ');
    design.append(summary,challenge,quality,tags);
    if(q.choiceWitness?.options){
      const choices=document.createElement('ul');
      for(const option of q.choiceWitness.options){const row=document.createElement('li');
        const object=run.room.objects.find(item=>item.id===option.objectId);
        row.textContent=translated(object?.label??option.objectId)+' · '+(language==='en'?
          (option.canWin?'Can still win; '+option.remainingInteractions+' further interactions.':'Cannot win from this branch.'):
          (option.canWin?'仍可通关，后续至少 '+option.remainingInteractions+' 次操作':'此分支无法通关'));
        choices.append(row);
      }design.append(choices);
    }
    const log=document.createElement('p');log.className='muted';
    log.textContent=verification.diagnosticId?(language==='en'?'Run ID: ':'运行编号：')+verification.diagnosticId+
      (verification.diagnosticSaved===false?(language==='en'?' · Server log unavailable; export this room.':' · 服务端日志写入失败，可导出本关'):'' ):
      (language==='en'?'Generated in this browser. Use Export room diagnostics to keep the evidence.':'本关在浏览器生成，可导出诊断保存证据。');
    design.append(log);container.append(design);
  }
  renderCollaboration(container, verification.collaboration);
  if (verification.provenance) {
    const origin = document.createElement('p');
    origin.textContent = language === 'en' ? 'Source: ' + verification.source +
      (verification.provenance.model ? ' · ' + verification.provenance.model : '') :
      '来源：' + (verification.source === 'model' ? '模型' : '内置') +
      (verification.provenance.model ? ' · ' + verification.provenance.model : '');
    container.append(origin);
  }
  if (Array.isArray(verification.assetProof)) {
    for (const asset of verification.assetProof) {
      if (!asset || typeof asset.label !== 'string' || !Number.isInteger(asset.step)) continue;
      const showing = document.createElement('p');
      showing.className = 'asset-trace';
      if (asset.mode === 'carried') {
        showing.textContent = language === 'en' ? 'Carried original appearance: ' + translated(asset.label) :
          '沿用原对象外观：' + asset.label;
        container.append(showing);
        continue;
      }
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
  setText(summary, '这句事实改变了什么？· 含剧透');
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
  const factProof = document.createElement('p');
  factProof.textContent = factImpactText(run.room, verification.factProof, language);
  proof.append(summary, action, comparisonList, factProof);
  container.append(proof);
}

function render() {
  const { room, current, index } = run;
  audio.setScene(room);
  element('memory-sheet-close').disabled=busy;
  element('open-memory').disabled=busy;
  const type = ROOM_NAMES[room.technique];
  const open = testConditions(room.exit.when, current.values);
  const mission = missionFor(room, current);
  const quay=convoyChart(run)&&room.objects[7];
  const receiver=quay?.actions.some(a=>testConditions(a.when,current.values))?
    quay.id:prismGuide(run,language==='en')?.items[0]?.device.id;
  const routes=deviceRoutes(room,current);
  const freight=!open&&freightChart(run);
  const inspectionId = selected ?? (!open&&plotterChart(run)?plotterFocus(run):freight ? freightFocus(run,freight,routes) :
    hourglassFocus(run) ?? activeLens(run,routes)?.id ?? receiver ?? mission.target ?? room.objects.find(o=>o.actions.some(a=>testConditions(a.when,current.values)))?.id);
  const inspection=inspectMarker(room,current,inspectionId);
  const rules=deviceRules(room,current,inspectionId,language,routes);
  if(mission.action?.type==='walk'&&!mission.action.adjacent){
    const exitRoute=planWalk(room,current,room.exit.at);
    if(inspectionId===EXIT_MARKER)rules.route=exitRoute;
    if(!exitRoute?.arrival.won){
      mission.action=null;
      mission.description=exitRoute?'抵达时出口已锁定，请检查倒计时。':'现在没有可通行的路线。';
      if(inspectionId===EXIT_MARKER)inspection.description=mission.description;
    }
  }
  const brief=run.verification?.brief;
  const challenge=brief?.challenge?.[language==='en'?'en':'zh'];
  element('mission-brief').hidden=!challenge||current.won;
  element('mission-brief').textContent=challenge??'';
  element('room-intro').hidden=Boolean(challenge);
  setText(element('room-tag'), demo ? '离线试玩' : '第 ' + String(index + 1).padStart(2, '0') + ' 关 / ' + type);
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
  const carriedFact=run.latestPhrase?run.resetRecord?.fact:run.startFact;
  const carriedText=carriedFact?factSentence(carriedFact,language,room):run.latestPhrase||run.entryPhrase;
  setText(carried, run.latestPhrase ? '本轮保留「' + carriedText + '」' :
    '继承上一关「' + carriedText + '」');
  const carryExplanation = element('carry-explanation');
  carryExplanation.hidden = !run.startFact||Boolean(challenge);
  if (!carryExplanation.hidden) {
    setText(carryExplanation, '你带来的「' + factSentence(run.startFact, language, room) +
      '」已经生效。查看设备条件，找出这条记忆能帮上哪一步。');
  }
  element('generation-source').textContent = index === 0 ? (language === 'en' ? 'Authored tutorial' : '固定教学关卡') :
    (language === 'en' ? 'This room: ' : '本关来源：') +
    (run.verification?.source === 'model' ? (language === 'en' ? 'Model' : '模型生成') : (language === 'en' ? 'Offline' : '内置生成'));

  meter('water-meter', current.values.water);
  meter('power-meter', current.values.power);
  element('resource-summary').textContent=language==='en'?'Water '+current.values.water+'/3 · Battery '+current.values.power+'/3':
    '水 '+current.values.water+'/3 · 电 '+current.values.power+'/3';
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

  if(typeof note==='object')renderOperationNote(element('game-note'),room,note.before,current.values,translated(note.text),language,convoyChart(run));
  else setText(element('game-note'), note || (storageWasBlocked ? '浏览器无法保存进度，保持此页开启即可继续。' : ''));
  setText(element('memory-title'), current.won ? '写给下一关' : '保留一句话');
  setText(element('open-memory'), current.won ? '写给下一关' : '保留一句话');
  setText(element('memory-sheet-title'), current.won ? '写给下一关' : '保留一句话');
  setText(element('memory-launch-note'), current.won ? '带一条真实事实进入下一关。' : '只保留当前真实的一项，其余恢复起点。');
  setText(element('memory-description'), current.won
    ? (index === 0 ? '把一句真实的事实带到下一关，它会成为新房间的初始条件。也可以自己写。' :
      '选择一条真实的资源或装置状态。下一关从这条事实开始，其余记忆被替换。')
    : '写下一条已经成立的事实。重置后保留这一项，角色和其余状态回到本关起点。');
  if(atBeaconChoice(run)){
    const en=language==='en';
    element('memory-sheet-title').textContent=en?'What survives the tide?':'潮水过后留下什么？';
    element('memory-description').textContent=en?'Return to shore with one true fact. Your choice changes the second crossing.':'只能带一句话回到岸边。这次选择决定第二次怎么渡河。';
  }else if(atDeviceExit()){
    element('memory-sheet-title').textContent=language==='en'?'Keep one fact':'保留一句话';
    element('memory-description').textContent=language==='en'?
      'Choose one fact to shape the next puzzle.':'只选一句，决定下一关的玩法。';
  }else if(currentResetChoices()){
    element('open-memory').textContent=language==='en'?'Reset with water or charge':'留水或留电重置';
    element('memory-sheet-title').textContent=language==='en'?'Choose a route':'选择重置后的路线';
    element('memory-description').textContent=language==='en'
      ?'Both choices can win. Each shows one possible finish after the reset. Walking does not count as an operation.'
      :'留水和留电都能通关。下方分别展示重置后的一种结局，操作次数不含走路。';
  }
  element('autosave-status').hidden=current.won&&!storageWasBlocked;
  setText(element('autosave-status'), storageWasBlocked ? '当前浏览器无法保存进度。' :
    '游玩进度会自动保存；这里选择重置时留下的状态。');
  element('save-warning').hidden = !saveContext.warning;
  setText(element('save-warning-message'), saveContext.warning ?? '');
  phraseField.placeholder = translated('例如，') + (language === 'en' ? ' ' : '') + memoryText('water');
  renderMemoryChoices();
  setText(submit, busy ? (current.won ? '生成并验证中…' : '核对事实中…') :
    (current.won ? '预览下一关的记忆' : '预览保留后的世界'));
  submit.disabled = busy;
  element('restart-room').disabled = busy;
  const wait = element('wait-turn');
  wait.hidden = room.timers.length === 0;
  wait.disabled = busy || current.won || !room.timers.some(id => current.values[id] > 0);
  wait.title = wait.disabled && !current.won && !busy ? translated('附近没有正在计时的设备') : '';
  element('stop-walk').hidden=!walking.active();
  boardWrap.dataset.walking=String(walking.active());
  element('new-game').disabled = busy;
  const rewind = element('greenhouse-replay');
  rewind.hidden = index !== 1 || !run.greenhouseExit;
  rewind.disabled = busy;
  element('branch-return-hint').hidden = rewind.hidden;
  renderMission(mission);
  renderResetResult();
  inspectHint.disabled=busy;
  renderInspector(inspection,rules,inspectionId);
  renderAssistance({run,locale:language,selected:inspectionId,busy,rules,routes,moving:walking.active()});
  element('compare-ferry').disabled=busy||walking.active();
  if(previousInspection!==inspectionId||previousInspectionRoom!==room){
    document.querySelector('.inspector-body').scrollTop=0;
    document.querySelector('.inspection-heading').scrollTop=0;
    previousInspection=inspectionId;
    previousInspectionRoom=room;
  }
  routeOverlay=walking.active()?{tiles:walkCommand.tiles.slice(walkCommand.cursor),blocked:walkCommand.blocked}
    :rules.route&&{tiles:rules.route.reposition?.tiles??rules.route.tiles,blocked:rules.branches.length?!rules.branches.some(b=>b.selected):!rules.route.arrival.won};
  if(room.technique==='generated'&&!open&&!current.won){
    setText(element('mission-title'),'完成这项挑战');
    if(brief?.goal?.[language==='en'?'en':'zh'])element('mission-description').textContent=brief.goal[language==='en'?'en':'zh'];
    else setText(element('mission-description'),'下方是出口真正需要的状态。查看设备的条件和后果，再决定操作顺序。');
  }
  renderMarkers(room, current, hintTarget??receiver??mission.target, inspectionId,routes);
  setText(element('generation-mode'), demo ? '离线试玩' : stateOfModel === 'model' ? 'AI 已配置' : '内置生成');
  const chooser=element('next-generation-mode');
  chooser.querySelector('[value=ai]').disabled=stateOfModel!=='model';chooser.disabled=busy;
  if(stateOfModel!=='model')chooser.value='offline';
  const withModel=chooser.value==='ai';
  if(atGreenhouseExit()){
    const en=language==='en';
    element('memory-sheet-title').textContent=en?'Which fact goes to the next room?':'下一关留哪一句？';
    element('memory-description').textContent=withModel
      ?(en?'Cards preview locally. AI may charge for interpreting typed text during preview and for generation on confirmation.':'卡片在本地预览。自写内容如需 AI 识别，预览时就可能计费。确认生成另计。')
      :(en?'Offline generation. Pick a fact to preview. You can come back and try another.':'离线生成。点一句预览，下一关还能回来换一句。');
  }
  setText(element('next-generation-note'),withModel?'AI 将设计规则和素材，需要等待，并使用你配置的模型账户计费。未通过验关时会明确切换为内置生成。':'按内置规则生成关卡，无需调用模型。');
  for(const node of [element('director-inspiration'),element('director-note'),document.querySelector('label[for="director-inspiration"]')])
    node.hidden=!withModel;
  if (errorMessage) setText(memoryError, errorMessage);
  generationTrace();
  draw();
}

function memoryText(field) {
  return memorySentence(field, run.current.values[field], language);
}

// All moves and device flags are dropped on reset. Cache only the two
// resource amounts in this room so walking does not rerun the searches.
function currentResetChoices(){
  const {room,current,verification,resetRecord}=run;
  if(current.won||resetRecord||!verification?.quality?.resetRequired||verification.quality.beacon)return null;
  const {water,power}=current.values;
  if(resetPreview?.room!==room||resetPreview.water!==water||resetPreview.power!==power){
    resetPreview={room,water,power,choices:resetOutcomes(room,current)};
  }
  return resetPreview.choices;
}

function challengePreview(fact,mode='auto') {
  if (!run.current.won){
    if(atBeaconChoice(run))return beaconPreview(run,fact,language==='en');
    const choice=fact.definition?.type==='resource'&&currentResetChoices()?.[fact.definition.field];
    if(!choice)return null;
    const {interactions,water,power}=choice;
    return language==='en'?
      {label:interactions+(interactions===1?' operation':' operations'),description:'One finish · '+water+' water · '+power+' charge'}:
      {label:interactions+' 次操作',description:'一种结局 · 水 '+water+' · 电 '+power};
  }
  const crossing=mode==='auto'&&crossingOpening(fact,run.puzzleHistory,run.seed,run.index+1);
  if(crossing){
    const en=language==='en';
    return {label:directorLabel('spatial',language),description:crossing==='beacon'?
      (en?'Light the beacon. Keep water or light.':'过河点灯，留水量或灯光再渡河。'):
      (en?'Pick a ferry. Return to shore to save cargo.':'选船运水或运电，返岸能省一格。')};
  }
  if(mode==='auto'&&pulseOpening(fact,run.puzzleHistory,run.index+1)){
    return {label:directorLabel('timed',language),description:language==='en'?
      'Go direct or relay for full water or charge.':'直送或中继，选满水或满电。'};
  }
  if(mode==='auto'&&prismOpening(fact,run.puzzleHistory,run.index+1)){
    return {prism:true,label:language==='en'?'Twin prism':'双面棱镜',description:language==='en'?
      'Aim this lighthouse with linked mirrors. Choose which face lights first.':'用联动镜引导灯光，选择棱镜先从哪一面收光。'};
  }
  const flower=mode==='auto'&&bloomRoute(fact,run.puzzleHistory,run.seed,run.index+1);
  if(flower){
    const timed=flower==='timed',en=language==='en';
    return {flower:true,label:en?(timed?'Pollination':'Overwintering'):(timed?'限时授粉':'霜夜留种'),
      description:timed?(en?'Gather pollen from this flower and deliver it before it fades.':'从这株花采粉，趁新鲜完成授粉。'):
        (en?'Harvest seeds from this flower. Keep one fact through winter.':'收下种子，靠一句话越冬。')};
  }
  const device=mode==='auto'&&deviceRoute(fact,run.puzzleHistory,run.index+1);
  if(device){
    const en=language==='en';
    return device==='tune'?
      {label:en?'Gear calibration':'换向调校',description:en?'Switch gears and return. No timer.':'换向后回来调节装置，不限时。'}:
      {label:en?'Timed echo':'限时回声',description:en?'Send, switch and return in time.':'发信，换档，赶回来收信。'};
  }
  if(mode==='auto'&&fact.definition.type==='boolean'){
    const job=journeyRoute(fact,choiceHistory(run,fact,mode),run.seed,run.index+1);
    if(job){
      const en=language==='en';
      if(job==='reset')return {label:en?'Store and reset':'蓄能重置',
        description:en?'Use it to store a reserve. Keep one fact to reset.':'用它蓄能，再留一句重置。'};
      if(job==='spatial')return {label:en?'Open the canal':'开辟水道',
        description:en?'Use it to cross and work on the far bank.':'用它开路，到对岸完成任务。'};
      return {label:en?'Switch workshop':'换向工坊',
        description:en?'Operate it and switch routes to finish.':'用上它，再来回换向完成任务。'};
    }
  }
  if(mode==='auto'&&fact.definition.type==='resource'&&pairedExit(run)){
    const offer=reserveOffer(fact,choiceHistory(run,fact,mode),run.index+1);
    const en=language==='en';
    if(offer==='mix'&&nextKiln(run.puzzleHistory))return {label:en?'Glaze wheel':'转盘烧瓷',
      description:en?'Trade to turn the wheel. Match one recipe and its mark.':'兑换水电转动窑盘，对准配方和刻度。'};
    if(offer==='mix')return {label:en?'Two recipes':'雨电配方',
      description:en?'Trade to finish with more water or more charge.':'调配水电，选择多留水还是电。'};
    if(offer==='sprint'&&nextBells(run.puzzleHistory))return {label:en?'Twin bells':'双钟合奏',
      description:en?'Ring both bells on complementary beats. Either can go first.':'两趟敲两口钟，余拍凑成一组。先敲哪口都行。'};
    if(offer==='sprint')return {label:en?'Timed delivery':'限时送达',
      description:en?'Race the clock. Retry for free if late.':'倒计时内送达，超时可免费重发。'};
  }
  const {factRoute:route,noTimers}=mode==='auto'?resourcePlan(fact,run.puzzleHistory):{factRoute:mode};
  if(noTimers)return language==='en'?
    {label:'Untimed routes',description:'No countdown. Try both directions and plan the order.'}:
    {label:'不限时换向',description:'没有倒计时。试试两个方向，再安排操作顺序。'};
  if (!route) return null;
  if(route==='cargo'){
    const en=language==='en',full=fact.value===3;
    const harbor=nextHarbor(run,fact.definition.field);
    const place=harbor?harborName(harbor.port,en)+' · ':'';
    return {label:en?(full?'Express or manual':'Manual start'):(full?'直启或手动':'手动启动'),
      description:place+(full?(en?'Spend 1 unit for an express start or start manually to keep it.':'下一关可以花 1 格直启，也可手动启动，省下这一格。'):
        (en?'Start manually with 2 units. Express needs 3.':'带 2 格可以手动启动。满载 3 格才能直启。'))};
  }
  const consequences={
    reset:['必须在关内保留一句再重置。','Keep one fact through a required reset.'],
    spatial:['打通水道，到对岸完成任务。','Open a crossing and work on the far bank.'],
    routing:['来回换向，让不同线路协作。','Switch between routes to make them work together.'],
    timed:['算好路程，在倒计时内完成操作。','Plan your walk and act before the timer runs out.'],
    exchange:mode==='auto'?
      ['水多还是电多？用不同的兑换方式决定通关余量。','More water or charge? Trade to choose which reserve to keep at the exit.']:
      ['用一种资源换另一种，留够出口所需。','Trade one resource for the other and budget for the exit.']
  };
  return {label:directorLabel(route,language),description:consequences[route][language==='en'?1:0]};
}

function finishMeters(detail,choice){
  detail.className='finish-meters';
  for(const field of ['water','power']){
    const resource=document.createElement('span');
    resource.className=field;
    resource.textContent=language==='en'?choice[field]+(field==='water'?' water':' charge'):
      (field==='water'?'水 ':'电 ')+choice[field];
    const meter=document.createElement('span');
    meter.className='segments';
    meter.setAttribute('aria-hidden','true');
    for(let i=0;i<3;i++){
      const segment=document.createElement('i');
      if(i<choice[field])segment.className='filled';
      meter.append(segment);
    }
    resource.append(meter);
    detail.append(resource);
  }
}

function factSource(fact){
  return deviceReference(run.room,fact.definition.objectId,language)||translated(fact.subject?.label??fact.definition.label);
}

function atGreenhouseExit(){
  return run.index===0&&run.room.technique==='greenhouse'&&run.current.won;
}

function atDeviceExit(){
  return run.current.won&&Boolean(pairedExit(run)||run.verification?.quality?.prism||
    (run.index<=2&&run.puzzleHistory.at(-1)?.devicePair));
}
function illustratedChoices(){
  return atGreenhouseExit()||atBeaconChoice(run)||atDeviceExit();
}

function choiceArt(fact){
  const id=fact.definition.objectId;
  const kind=fact.definition.field==='water'?'tank':'battery';
  const obj=run.room.objects.find(o=>id?o.id===id:o.kind===kind);
  if(!obj)return null;
  const art=document.createElement('canvas');
  art.width=art.height=120;
  art.setAttribute('aria-hidden','true');
  const ctx=art.getContext('2d');
  ctx.scale(2,2);
  paintDevice(ctx,run.room,obj,run.current.values,themeController.current());
  return art;
}

function renderMemoryChoices() {
  const opening=illustratedChoices(),list=element('memory-choices');
  memorySheet.classList.toggle('opening',opening);
  memorySheet.classList.toggle('device-exit',atDeviceExit());
  // Match reading and tab order. In regular rooms keep the original form.
  if(opening&&list.parentElement!==memoryPanel)element('director-panel').before(list);
  if(!opening&&list.parentElement!==element('memory-form'))element('memory-form').prepend(list);
  const focused=list.contains(document.activeElement)?document.activeElement:null;
  const candidates = listMemoryFacts(run.room, run.current);
  const choices=currentResetChoices();
  const old = new Map(facts.map(button => [button.dataset.fact,button]));
  facts = candidates.map(fact => {
    const id = fact.definition.id;
    let button = old.get(id);
    if (!button) {
      button = document.createElement('button');
      button.type = 'button'; button.dataset.fact = id;
      button.addEventListener('click', () => {
        if (awaitingInput()) return;
        const current = captureFact(run.room,run.current,id);
        phraseField.value = factSentence(current,language,run.room);
        void prepareMemory(phraseField.value,current);
      });
    }
    button.disabled = busy;
    const title = document.createElement('strong');
    title.textContent = factSentence(fact,language,run.room);
    const detail = document.createElement('span');
    const branch=challengePreview(fact,element('director-mode').value);
    if (branch && (fact.definition.type==='resource'||branch.flower||branch.prism||opening)) {
      const label=document.createElement('span');
      label.className='challenge-name';
      if(choices){
        label.textContent=language==='en'?'After '+branch.label:branch.label+'后可剩';
        finishMeters(detail,choices[fact.definition.field]);
      }else{
        label.textContent='→ '+branch.label;
        detail.textContent=branch.description;
      }
      button.replaceChildren(title,label,detail);
    } else {
      detail.textContent=choices&&fact.definition.type==='boolean'
        ?(language==='en'?'This resets both resources to their defaults.':'保留装置状态会让水电都回到默认值。')
        :(language==='en'?'Source · ':'来源 · ')+factSource(fact);
      button.replaceChildren(title,detail);
    }
    if(opening){
      const art=choiceArt(fact);
      if(art)button.prepend(art);
    }
    button.dataset.type = fact.definition.type;
    return button;
  });
  list.replaceChildren(...facts);
  list.classList.add('branch-choices');
  list.classList.toggle('reset-choices',Boolean(choices));
  if(focused?.isConnected)focused.focus({preventScroll:true});
}

function factChangeRows(state, fact) {
  const result = previewFactChange(run.room,state,fact);
  return normalizeMemoryDefinitions(run.room).map(definition => ({field:definition.field,label:definition.label,
    before:state.values[definition.field],after:result.after.values[definition.field],max:definition.max,
    retained:definition.field===result.kept.field}));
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

// Return to the current decision on a phone after a successful operation.
// Never interrupt an unfinished walk or an unrelated room.
const narrowLayout=()=>document.documentElement.dataset.playLayout==='narrow';
function guidedRoom(){
  const quality=run.verification?.quality;
  if(plotterChart(run))return 'plotter-tools';
  if(freightChart(run))return 'freight-tools';
  if(skylineChart(run))return 'skyline-tools';
  if(yardChart(run))return 'yard-tools';
  if(hourglassChart(run))return 'hourglass-tools';
  if(cometChart(run))return 'comet-tools';
  if(liftChart(run))return 'lift-tools';
  if(shiftChart(run))return 'shift-tools';
  if(convoyChart(run))return 'convoy-tools';
  if(plateChart(run))return 'plate-tools';
  if(skyChart(run))return 'sky-tools';
  return quality?.bells?'bell-tools':quality?.kiln?'kiln-tools':quality?.prism?'prism-guide':quality?.beacon?'beacon-guide':quality?.pulse?'pulse-guide':null;
}
function revealGuide(focus=true){
  if(!guidedRoom()||run.current.won||!narrowLayout()||document.querySelector('dialog[open]'))return;
  if(focus||!selected)playPanels.close({restoreFocus:false});
  const guide=element(guidedRoom());
  const fired=['bell-tools','kiln-tools','sky-tools','plate-tools','convoy-tools','shift-tools','lift-tools','hourglass-tools','comet-tools','yard-tools','skyline-tools','freight-tools','plotter-tools'].includes(guide.id)&&testConditions(run.room.exit.when,run.current.values);
  const target=guide.hidden||fired?boardWrap:guide;
  target.scrollIntoView({block:'start'});
  const next=guide.hidden||fired?boardWrap.querySelector('[data-kind="exit"]'):
    guide.querySelector('button[data-ready="true"]:not([hidden]):enabled')??guide.querySelector('button:not([hidden]):enabled');
  if(focus)(next??element('board')).focus({preventScroll:true});
}

function act(action) {
  walking.cancel();
  if (awaitingInput() || run.current.won) return;
  const before = run.current;
  const result = advance(run.room, run.current, action);
  run.current = result.state;
  note = result.changed&&action.type==='interact'?{text:result.note,before:before.values}:result.note;
  if (result.changed){rememberCommand(run,before);persist();refreshHint();}
  audio.feedback(run.room, before, action, result);
  const operated=result.changed&&action.type==='interact';
  if(operated)flashBoard(currentFeedback(result));
  if(operated&&guidedRoom())selected=null;
  render();
  if(operated)revealGuide();
  if (run.current.won) missionButton.focus();
}

function operateNearby() {
  if (run.current.won) return;
  const nearby = run.room.objects.filter(item => isBeside(run.current, item.at) && item.actions.length);
  const lens=cometChart(run)&&activeLens(run,deviceRoutes(run.room,run.current));
  const current = nearby.find(item => item.id === selected) ?? (lens
    ? nearby.find(item=>item.id===lens.id)
    : nearby.find(item=>item.actions.some(action=>testConditions(action.when,run.current.values))) ?? nearby[0]);
  if (!current) {
    note = '先走到设备旁，再按 E 操作。';
    render();
    return;
  }
  selected = current.id;
  act({ type: 'interact', id: current.id });
}

let walkCommand;
const walking=createWalkController({
  delay:()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:110,
  onState:()=>{refreshHint();render()},onError:()=>{note='行走已停止。';render()},
  step(action){
    const before=run.current,result=advance(run.room,before,action);
    if(!result.changed)return false;
    run.current=result.state;
    if(walkCommand.cursor++===0)rememberCommand(run,walkCommand.before);
    note=result.note||'';persist();audio.feedback(run.room,before,action,result);render();
    if(run.current.won){flashBoard('won');missionButton.focus();return false;}
    return true;
  }
});
function currentFeedback(result){return result.state.won?'won':'operated'}
function flashBoard(kind){
  boardWrap.dataset.feedback=kind;boardWrap.classList.remove('state-feedback');
  void boardWrap.offsetWidth;boardWrap.classList.add('state-feedback');
}
function walkTo(at, adjacent = false) {
  walking.cancel();
  if (awaitingInput() || run.current.won) return;
  const path = planWalk(run.room,run.current,at,adjacent);
  if (!path) {
    note = '现在没有可通行的路线。';
    render();
    return;
  }
  if(!path.actions.length){note=adjacent?'已到设备旁。':'';render();return;}
  const device=adjacent&&run.room.objects.find(o=>o.at[0]===at[0]&&o.at[1]===at[1]);
  const [exitX,exitY]=run.room.exit.at;
  const blocked=device?!device.actions.some(a=>testConditions(a.when,path.arrival.values))
    :at[0]===exitX&&at[1]===exitY&&!path.arrival.won;
  walkCommand={before:run.current,cursor:0,tiles:path.tiles,blocked};
  walking.play(path.actions);
}

function routeClick(event) {
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width === 0 || bounds.height === 0) return;
  const x = Math.floor((event.clientX - bounds.left) / bounds.width * run.room.grid[0].length);
  const y = Math.floor((event.clientY - bounds.top) / bounds.height * run.room.grid.length);
  walkTo([x, y]);
}

function focusMemory({editing=false}={}) {
  roomDetails.open=false;
  playPanels.close({restoreFocus:false});
  walking.cancel();
  if(busy)return;
  audioMenu.open=false;
  memoryPanel.open = true;
  if(!memorySheet.open)memorySheet.showModal();
  if(illustratedChoices()&&!editing){
    memorySheet.scrollTop=0;
    facts[0].focus({preventScroll:true});
  }else if (run.current.won && !phraseField.value) facts[0].focus();
  else phraseField.focus();
}

function performAction(action) {
  if (!action || awaitingInput()) return;
  switch (action.type) {
    case 'wait':
      act({type:'wait'});
      break;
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

async function post(path, body, onProgress, signal) {
  const response = await fetch(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json',
      Accept: onProgress ? 'application/x-ndjson' : 'application/json' },
    body: JSON.stringify(body), signal: signal?AbortSignal.any([signal,AbortSignal.timeout(66000)]):AbortSignal.timeout(66000)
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
    return readRoomMemory(phrase, run.room, run.current);
  } catch (localError) {
    if (stateOfModel !== 'model' || localError.code !== 'FACT_UNSUPPORTED') throw localError;
    if(element('next-generation-mode').value==='offline')throw new Error('离线模式无法识别这句话，请选择已列出的真实事实。');
    const result = await post('/api/memory', {protocolVersion:2,phrase,room:run.room,current:run.current});
    const fact = validateCarriedFact(result.fact);
    const bound = assertInheritance(run.room,fact);
    if (fact.version !== 2 || run.current.values[bound.field] !== fact.value) throw localError;
    return captureFact(run.room,run.current,fact.definition.id);
  }
}

function revealPreview(record) {
  const { phrase, fact } = record;
  const won = run.current.won;
  const branch = challengePreview(fact,record.director?.mode);
  preview = {...record,fromSheet:memorySheet.open};
  setText(element('preview-title'), won ? '预览下一关的记忆' : '预览保留后的世界');
  element('preview-phrase').textContent = '「' + phrase + '」';
  const compare = !won && run.room.technique === 'greenhouse';
  element('preview-comparison').hidden = !compare;
  if (compare) {
    for (const field of ['water', 'power']) {
      const option = element('preview-' + field);
      const after = makeState(run.room, { field, value: run.current.values[field] }).values;
      option.setAttribute('aria-pressed', String(field === (fact.definition?.field ?? fact.field)));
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
  element('preview-phrase').textContent = '「' + factSentence(fact,language,run.room) + '」';
  element('preview-source').textContent = (language === 'en' ? 'Source object · ' : '来源对象 · ') +
    factSource(fact);
  setText(element('preview-identity'), fact.subject ? '同一个对象及其外观进入下一关，只继承所选状态。' :
    '只继承这一个资源值，其他状态由新房间设定。');
  element('preview-identity').hidden = !won;
  element('director-preview').hidden=!won;
  if(won)element('director-preview').textContent=(language==='en'?'Next challenge: ':'下一关挑战：')+
    (branch?.label??directorLabel('auto',language))+' · '+translated(record.generationMode==='offline'?'快速内置生成':'AI 设计')+
    (record.generationMode==='ai'?(language==='en'?' · Model charges may apply':' · 确认后使用模型账户计费'):'')+
    (record.director?.inspiration&&record.generationMode!=='offline'?(language==='en'?' · Creative inspiration attached.':' · 已附上你的灵感。'):'');
  element('preview-carry').hidden = !won;
  element('preview-reset').hidden = won;
  setText(element('preview-confirm'), won ? '确认并进入下一关' :
    '重置并保留这一句');
  const trade=run.verification?.factRoute==='exchange';
  const flower=run.verification?.quality?.bloomRoute;
  const quality=run.verification?.quality;
  const warning=!won&&(!branch||branch.stranded)&&(flower||trade||run.verification?.reserve||guidedRoom()||quality?.deviceRoute||quality?.journey||quality?.ferry||quality?.cargo||currentResetChoices()!==null)&&
    resetWarning(run.room,fact,run.verification,language,undefined,run.current,skyChart(run),plateChart(run),cometChart(run),yardChart(run),hourglassChart(run));
  element('preview-consequence').classList.toggle('unwinnable',Boolean(warning));
  if(warning){
    element('preview-consequence').textContent=warning;
    element('preview-confirm').textContent=language==='en'?'Reset anyway':'仍然重置';
  }else if(!won&&flower==='reset'&&run.verification.source==='offline'&&fact.value===1&&
      fact.definition.id===run.verification.factProof?.next?.definitionId){
    element('preview-consequence').textContent=language==='en'
      ?'The seeds survive winter. In spring the tank will be full, and the original flower will lose its bloom.'
      :'种子留在匣里。开春后水箱会满，原来的花会回到未开花的状态。';
  }else if(branch)element('preview-consequence').textContent=won?branch.description:branch.label+' · '+branch.description;
  else setText(element('preview-consequence'), won ? '新的房间会从这句记录的状态开始。' :
    resetConsequence(run.room, run.current, fact));
  if (!won) {
    renderStateChanges(element('preview-states'), factChangeRows(run.current, fact));
  }
  if (!previewDialog.open) {
    previewDialog.returnValue = 'cancel';
    previewDialog.showModal();
  }
}

async function nextStage(record) {
  const request = {protocolVersion:2,qualityVersion:1,index: run.index + 1, seed: run.seed, remembered: record.fact,phrase:record.phrase,
    director:normalizeDirector(record.director),generationMode:record.generationMode??'ai'};
  const controller=new AbortController();generationController=controller;
  const started=performance.now();element('generation-banner').hidden=false;
  element('generation-banner').scrollIntoView({block:'nearest'});
  const elapsed=()=>{element('generation-elapsed').textContent=(language==='en'?'Elapsed ':'已等待 ')+Math.floor((performance.now()-started)/1000)+(language==='en'?'s · Your current room is preserved.':' 秒 · 本关进度仍保留。')};
  elapsed();const timer=setInterval(elapsed,1000);
  let verified;
  const active = new Map();
  let lastEvent;
  generationProgress.hidden = false;
  setText(generationProgress, '正在准备下一关…');
  refreshGenerationProgress = () => {
    const running = [...active.values()].map(event => translated(stageLabel(event))).join(language === 'en' ? ', ' : '、');
    const detail = language==='en'&&lastEvent?(lastEvent.detailEn??generationText(lastEvent.detail,'Preparing the next challenge.')):lastEvent?.detail;
    setText(generationProgress, active.size ? '正在进行 ' + running + '…' : detail ?? '正在准备下一关…');
    element('generation-live').textContent=generationProgress.textContent;
  };
  function report(event) {
    if (!validTeamEvent(event)) return;
    lastEvent = event;
    const key = event.stage + '/' + (event.subject ?? '');
    // The rejected attempt has ended. Its running stages must not hide the reason.
    if (event.stage === 'fallback' && event.status === 'running') active.clear();
    else if (event.status === 'running') active.set(key, event);
    else active.delete(key);
    refreshGenerationProgress();
  }
  try {
    const result = await advanceInWorker(run,request,{
      generateRemote: (body,onProgress) => post('/api/next',body,onProgress,controller.signal),
      onProgress:report,signal:controller.signal
    });
    run = result.nextRun;
    verified = result.level;
  } finally {
    clearInterval(timer);generationController=null;element('generation-banner').hidden=true;
    refreshGenerationProgress = () => {};
    generationProgress.hidden = true;
  }

  element('translation-status').hidden = true;
  element('translation-retry').hidden = true;
  note = verified.source === 'offline' && stateOfModel === 'model'
    ? '本次使用了内置关卡。可在生成记录中查看。' : '下一关已经验证。观察设备，找到你自己的走法。';
  selected = null;
  phraseField.value = '';
  element('director-inspiration').value='';clearHint();
  memoryPanel.open = true;
  persist();
  audio.setScene(run.room);
  audio.remember({en: factSentence(record.fact, 'en', run.room), 'zh-CN': factSentence(record.fact, 'zh-CN', run.room)});
}

async function prepareMemory(phrase, captured) {
  walking.cancel();
  if (awaitingInput()) return;
  clearError();
  busy = true;
  render();
  let record;
  try {
    const generationMode=element('next-generation-mode').value;
    record = { phrase, fact: captured ?? await readPhrase(phrase),...(run.current.won?{director:normalizeDirector({version:1,
      mode:element('director-mode').value,inspiration:generationMode==='ai'?element('director-inspiration').value:''}),generationMode}:{}) };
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
    // The sheet can be dismissed before this queued close event. A direct
    // tutorial preview, in contrast, still needs to open it for editing.
    if(saved.fromSheet&&!memorySheet.open)return;
    phraseField.value = saved.phrase;
    focusMemory({editing:true});
    return;
  }
  if (previewDialog.returnValue !== 'confirm') return;
  if(memorySheet.open)memorySheet.close();
  clearError();
  if (run.current.won) {
    busy = true;
    render();
    try {
      await nextStage(saved);
      element('room-title').scrollIntoView({ block: 'nearest' });
      requestAnimationFrame(()=>revealGuide());
    } catch (error) {
      if(error.name==='AbortError'){note='已取消生成，本关进度未改变。';clearError();}
      else {memoryPanel.open=true;showError(error.message || '暂时无法生成下一关');if(!memorySheet.open)memorySheet.showModal();}
    } finally {
      busy = false;
      render();
    }
  } else {
    const before = {...run.current.values};
    run.current = restoreFact(run.room, run.current, saved.fact);
    run.undoHistory=[];clearHint();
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
    audio.remember({en: factSentence(saved.fact, 'en', run.room), 'zh-CN': factSentence(saved.fact, 'zh-CN', run.room)});
    if (run.room.technique === 'greenhouse' && missionAction) {
      missionButton.focus({ preventScroll: true });
      element('reset-result').scrollIntoView({ block: 'nearest' });
    }
    else if(guidedRoom()&&narrowLayout())requestAnimationFrame(()=>revealGuide());
    else canvas.focus();
  }
});

phraseField.addEventListener('input', clearError);

for (const button of document.querySelectorAll('[data-preview-fact]')) {
  button.addEventListener('click', () => {
    if (!previewDialog.open || !preview || busy || run.current.won || run.room.technique !== 'greenhouse') return;
    const field = button.dataset.previewFact;
    const fact = captureFact(run.room,run.current,'resource_'+field);
    const phrase = memoryText(field);
    phraseField.value = phrase;
    revealPreview({ phrase, fact });
  });
}

canvas.addEventListener('click', routeClick);
element('plate-keep').addEventListener('click',()=>{
  const chart=plateChart(run),v=run.current.values;
  if(!chart||!v[chart.carrier]||run.current.won||awaitingInput())return;
  const fact=listMemoryFacts(run.room,run.current).find(f=>f.definition.type==='resource'&&f.value===3);
  if(fact)void prepareMemory(factSentence(fact,language,run.room),fact);
});
element('sky-wait').addEventListener('click',()=>act({type:'wait'}));
element('bell-wait').addEventListener('click',()=>act({type:'wait'}));
element('plotter-keys').addEventListener('click',event=>{
  const button=event.target.closest('button[data-plot]');
  if(!button||button.disabled||awaitingInput()||walking.active()||run.current.won)return;
  const result=plotCommand(run,button.dataset.plot);
  selected=null;
  if(result){
    const before=run.current;
    run.current=result.state;
    rememberCommand(run,before);
    note={text:'已执行预演指令。',before:before.values};
    persist();refreshHint();flashBoard('operated');
  }
  render();
  if(result)revealGuide();
  if(button.disabled&&document.activeElement===document.body){
    const next=element('plotter-tools').querySelector('button[data-ready="true"]:enabled, #plotter-back:enabled')??
      element('plotter-tools').querySelector('button:enabled');
    next?.focus({preventScroll:true});
  }
});
element('wait-turn').addEventListener('click',()=>act({type:'wait'}));
element('hourglass-wait').addEventListener('click',()=>act({type:'wait'}));
for(const id of ['hourglass-target','comet-target','yard-action','skyline-action','freight-action','plotter-action'])element(id).addEventListener('click',event=>{
  const command=event.currentTarget.dataset.command;
  if(command==='memory')focusMemory();
  if(command==='restart')element('restart-room').click();
});
element('undo-turn').addEventListener('click',()=>{
  walking.cancel();
  if(awaitingInput()||!undoCommand(run))return;
  audio.cancelNarration();refreshHint();note='已撤销上一步，可以换一种尝试。';clearError();persist();render();
});
element('request-hint').addEventListener('click',()=>{
  walking.cancel();
  if(awaitingInput()||run.current.won)return;
  hintLevel=Math.min(3,hintLevel+1);refreshHint();
});
inspectHint.addEventListener('click',()=>{
  if(hintTarget&&!walking.active()&&!awaitingInput())selectDevice(hintTarget,inspectHint);
});
const ferryComparison=attachFerryComparison(()=>{
  if(awaitingInput()||walking.active())return null;
  return {run,language};
});
for(const id of ['ferry-guide','cargo-guide','pulse-guide','beacon-guide','prism-guide','kiln-tools','bell-tools','sky-tools','plate-tools','convoy-tools','shift-tools','lift-tools','hourglass-tools','comet-tools','yard-tools','skyline-tools','freight-tools','plotter-tools'])element(id).addEventListener('click',event=>{
  const button=event.target.closest('button[data-object-id]');
  if(button&&!button.hidden)selectDevice(button.dataset.objectId,button);
});
element('generation-cancel').addEventListener('click',()=>generationController?.abort());
missionButton.addEventListener('click', () => {
  selected = null;
  performAction(missionAction);
});
sideButton.addEventListener('click',()=>{
  if(sideButton.hidden||walking.active()||awaitingInput())return;
  const at=run.room.objects.find(o=>o.id===sideButton.dataset.objectId)?.at;
  const destination=at&&planWalk(run.room,run.current,at,true)?.reposition?.arrival;
  if(!destination)return;
  inspectionButton.focus({preventScroll:true});
  walkTo([destination.x,destination.y]);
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
  playPanels.close({restoreFocus:false});
  walking.cancel();
  audio.cancelNarration();
  run.current = makeState(run.room, run.startFact);
  run.undoHistory=[];clearHint();
  run.latestPhrase = '';
  run.resetRecord = null;
  note = '房间已重新开始。';
  selected = null;
  phraseField.value = '';
  clearError();
  persist();
  render();
  revealGuide();
});
element('new-game').addEventListener('click', () => {
  playPanels.close({restoreFocus:false});
  walking.cancel();
  restartDialog.returnValue = 'cancel';
  restartDialog.showModal();
});
restartDialog.addEventListener('close', () => {
  if (restartDialog.returnValue !== 'confirm') return;
  audio.cancelNarration();
  run = freshRun();
  clearHint();element('director-inspiration').value='';element('director-mode').value='auto';
  note = '';
  selected = null;
  phraseField.value = '';
  memoryPanel.open = false;
  clearError();
  persist();
  render();
  if(example==='seedling')focusMemory();
});

element('greenhouse-replay').addEventListener('click', () => {
  walking.cancel();
  if (awaitingInput() || !run.greenhouseExit) return;
  branchDialog.returnValue = 'cancel';
  branchDialog.showModal();
});
branchDialog.addEventListener('close', () => {
  const checkpoint = run.greenhouseExit;
  if (branchDialog.returnValue !== 'confirm' || !checkpoint) return;
  audio.cancelNarration();
  run = { ...run, room: greenhouse, index: 0, current: checkpoint.state,
    startFact: null, entryPhrase: '', latestPhrase: checkpoint.phrase, greenhouseExit: null,
    resetRecord: checkpoint.resetRecord ?? null,
    recent: [], puzzleHistory:[],undoHistory:[],assetLibrary: {}, verification: null };
  clearHint();element('director-inspiration').value='';
  note = '已回到温室出口，可以换一句走另一条路线。';
  selected = null;
  phraseField.value = '';
  clearError();
  persist();
  render();
  focusMemory();
});

window.addEventListener('keydown', event => {
  if(ferryComparison.open)return;
  if(event.key==='Escape'&&walking.active()){event.preventDefault();walking.cancel();return;}
  if(audioMenu.open&&event.key==='Escape'){audioMenu.open=false;return;}
  if(memorySheet.open||audioMenu.open)return;
  if(event.key==='Escape'&&roomDetails.open){roomDetails.open=false;roomDetails.querySelector('summary').focus({preventScroll:true});event.preventDefault();return;}
  if(event.key==='Escape'&&!awaitingInput()&&playPanels.escape()){event.preventDefault();return;}
  if (awaitingInput() ||
      event.altKey || event.ctrlKey || event.metaKey ||
      (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], .mission-scroll, .inspector-body, #feedback-content, .catalogue-panel, .sidebar>details, .room-intro'))) return;
  const key = event.key.toLowerCase();
  if (arrows[key]) {
    event.preventDefault();
    const [dx, dy] = arrows[key];
    act({ type: 'move', dx, dy });
  } else if (key === '.') {
    event.preventDefault();
    act({type:'wait'});
  } else if (key === 'e') {
    event.preventDefault();
    operateNearby();
  } else if (key === 'r') {
    event.preventDefault();
    focusMemory();
  }
});

new ResizeObserver(draw).observe(boardWrap);
const viewportLayout=attachViewportLayout({getRoom:()=>run.room,boardWrap,panel:document.querySelector('.board-panel'),mapViewport:element('map-viewport'),header:document.querySelector('.site-header')});
const playPanels=attachPlayPanels({inspector:element('inspector'),catalogue:element('catalogue-panel')});
let wasNarrow=narrowLayout(),lastPlayWidth=window.innerWidth;
window.addEventListener('resize',()=>{
  const narrow=narrowLayout();
  // Reflow between two phone widths can anchor the choice under the
  // sticky toolbar. Ignore height-only resizes from the soft keyboard.
  const reshaped=(atBeaconChoice(run)||run.verification?.quality?.prism||run.verification?.quality?.kiln||run.verification?.quality?.bells||skyChart(run)||plateChart(run)||convoyChart(run)||shiftChart(run)||liftChart(run)||hourglassChart(run)||cometChart(run)||yardChart(run)||skylineChart(run)||freightChart(run)||plotterChart(run))&&window.innerWidth!==lastPlayWidth;
  if(narrow&&(!wasNarrow||reshaped)&&!walking.active())requestAnimationFrame(()=>revealGuide(false));
  lastPlayWidth=window.innerWidth;
  wasNarrow=narrow;
});
const feedbackViewport=attachFeedbackViewport(element('feedback-content'));
const catalogueViewport=attachCatalogueViewport({catalogue:element('catalogue-panel'),list:element('device-catalog'),body:element('catalogue-body'),nav:element('catalogue-navigation'),previous:element('catalogue-previous'),next:element('catalogue-next'),range:element('catalogue-range'),count:element('catalogue-count')});
element('inspection-close').addEventListener('click',()=>playPanels.close());
element('room-details-close').addEventListener('click',()=>{roomDetails.open=false;roomDetails.querySelector('summary').focus({preventScroll:true});});
element('open-memory').addEventListener('click',focusMemory);
element('beacon-memory').addEventListener('click',focusMemory);
element('memory-sheet-close').addEventListener('click',()=>memorySheet.close());
memorySheet.addEventListener('cancel',event=>{if(busy)event.preventDefault()});
document.addEventListener('click',event=>{if(!audioMenu.contains(event.target))audioMenu.open=false;if(!roomDetails.contains(event.target))roomDetails.open=false});
window.addEventListener('pagehide',event=>{walking.cancel();hintController?.abort();hintController=null;if(!event.persisted){walking.dispose();viewportLayout.dispose();playPanels.dispose();feedbackViewport.dispose();catalogueViewport.dispose()}});
window.addEventListener('pageshow',event=>{if(event.persisted)refreshHint()});
element('stop-walk').addEventListener('click',()=>walking.cancel());
element('next-generation-mode').addEventListener('change',()=>{generationChoiceTouched=true;render()});
element('director-mode').addEventListener('change',renderMemoryChoices);
audioMenu.addEventListener('toggle',()=>{if(audioMenu.open){roomDetails.open=false;walking.cancel();playPanels.close({restoreFocus:false});}});
roomDetails.addEventListener('toggle',()=>{if(roomDetails.open){audioMenu.open=false;walking.cancel();playPanels.close({restoreFocus:false});}});
languagePicker.addEventListener('change', () => {
  language = languageFor(languagePicker.value);
  try { localStorage.setItem(LANGUAGE_KEY, language); } catch { /* Language remains active for this page. */ }
  invalidateLanguage();
  staticLanguage();
  audio.setLanguage(language);
  refreshHint();
  element('translation-status').hidden = true;
  element('translation-retry').hidden = true;
  render();
  refreshGenerationProgress();
  if (previewDialog.open && preview) revealPreview(preview);
  void translateSavedRoom();
});
element('translation-retry').addEventListener('click', () => { void translateSavedRoom(); });
function exportStored(key, name) {
  try {
    const raw = browserStorage.getItem(key);
    if (raw === null) { note = '没有可导出的存档。'; render(); return; }
    const url = URL.createObjectURL(new Blob([raw],{type:'application/json;charset=utf-8'}));
    const anchor = document.createElement('a'); anchor.href=url; anchor.download=name; anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  } catch { note = '浏览器拒绝读取存档，请检查权限。'; render(); }
}
element('export-save').addEventListener('click',()=>exportStored(SAVE_KEY,'one-sentence-world-run.json'));
element('export-backup').addEventListener('click',()=>exportStored(BACKUP_KEY,'one-sentence-world-backup-v060.json'));
element('export-diagnostics').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(buildRunDiagnostic(run),null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='one-sentence-world-room-'+run.index+'-diagnostics.json';
  link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
staticLanguage();
render();
if(guidedRoom())requestAnimationFrame(()=>revealGuide(false));
if(example==='seedling'&&atGreenhouseExit())focusMemory();
if (!demo) fetch('/api/health').then(response => response.json()).then(data => {
  stateOfModel = data.mode;
  if(!generationChoiceTouched)element('next-generation-mode').value=data.mode==='model'?'ai':'offline';
  render();
  void translateSavedRoom();
}).catch(() => {});
