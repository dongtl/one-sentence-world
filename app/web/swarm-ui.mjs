// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import { createSwarmSession } from './swarm-session.mjs';
import { renderSwarmScene } from './swarm-scene.mjs';
import { copyFor, factText, fieldValue, actionRequirement, errorText } from './swarm-copy.mjs';
import { ACTIONS, BASE_VALUES, applyRound, scoreWorld } from '../swarm/world.mjs';
import { attachAudioControls } from './audio-ui.mjs';

const $ = id => document.getElementById(id);
const esc = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const languageKey = 'one-sentence-world/language';
let storage; try { storage = localStorage; } catch {}
let locale = 'zh-CN'; try { if (storage?.getItem(languageKey) === 'en') locale = 'en'; } catch {}
let t = copyFor(locale), serverMode = 'checking', lastScene = '', selectedPlan = null, selectedMemory = null, recoveryMode = 'backup';
let operations = [];
const priorityLabel = priority => t(priority === 'bloom' ? 'priorityBloom' : priority);
const audio = attachAudioControls({ storage, language: locale, introCue: 'swarmIntro' });
audio.setScene({ technique: 'greenhouse' });
const session = createSwarmSession({ storage, onChange: render });
// Read-only inspection for local diagnostics and the owned-browser acceptance checks.
globalThis.swarmGame = Object.freeze({ inspect: () => session.inspect() });
function text(id, value) { if ($(id).textContent !== value) $(id).textContent = value; }
function costs(cost = {}) {
  return esc(['material', 'power'].filter(field => cost[field]).map(field => `${t(field)} −${cost[field]}`).join(' · ') || t('noCost'));
}
function worldTable(before, after, kept) {
  return `<table class="state-table"><thead><tr><th>${t('field')}</th><th>${t('before')}</th><th>${t('after')}</th></tr></thead><tbody>${['material', 'power', 'water', 'pump', 'lamp', 'bloom'].map(field => `<tr class="${kept === field ? 'kept' : ''}"><td>${t(field)}</td><td>${esc(fieldValue(field, before[field], locale))}</td><td data-kept="${kept === field ? t('kept') : ''}">${esc(fieldValue(field, after[field], locale))}</td></tr>`).join('')}</tbody></table>`;
}
function memberName(id, events) {
  if (id === 'coordinator') return t('coordinator');
  const ids = [...new Set(events.filter(event => event.type === 'member-created').map(event => event.agentId))];
  return t('member') + ' ' + Math.max(1, ids.indexOf(id));
}
function eventText(event, events) {
  if (event.type === 'handoff') return `${t('handoff')} · ${memberName(event.from, events)} → ${memberName(event.to, events)} · ${(event.materials ?? []).map(ref => ref.id + ' v' + ref.version).join(', ')}`;
  if (!event.agentId) return t('eventOther') + (event.status ? ' · ' + event.status : '');
  const name = memberName(event.agentId, events);
  if (event.tool) {
    const label = t('tool_' + event.tool);
    return `${name} · ${label === 'tool_' + event.tool ? t('unknownTool') + ' (' + event.tool + ')' : label} · ${t(event.ok ? 'success' : 'blocked')}${event.code ? ' (' + event.code + ')' : ''}`;
  }
  return name + ' · ' + t(event.type === 'member-created' ? 'eventAdded' : event.type === 'model-start' ? 'eventStarted' : event.type === 'model-queued' ? 'eventQueued' : 'eventOther');
}
function render(state = session.inspect()) {
  const { world, phase, job, save } = state;
  const sceneKey = [world.id, world.revision, locale].join(':');
  if (sceneKey !== lastScene) { renderSwarmScene($('greenhouse-scene'), world, locale); lastScene = sceneKey; }
  $('resources').innerHTML = ['material', 'power', 'water'].map(field => `<div class="resource ${field}"><span>${t(field)}</span><strong>${world[field]}</strong><small>/ 3</small></div>`).join('');
  text('round-state', `${t('cycle')} ${world.cycle} · ${t('rounds')} ${world.turn} / 8`);
  const source = serverMode;
  $('source-mode').dataset.mode = source === 'offline' ? 'manual' : source;
  text('source-mode', t(source === 'offline' ? 'offline' : source));
  $('model-notice').hidden = !['offline', 'unavailable'].includes(serverMode);
  text('model-notice', t(serverMode === 'unavailable' ? 'unavailableBody' : 'offlineBody'));
  $('model-retry').hidden = !['offline', 'unavailable'].includes(serverMode);
  $('last-source').hidden = !job.report;
  text('last-source', job.report ? t('lastRun') + ' · ' + t(job.report.mode) : '');
  const corrupt = save.status === 'corrupt';
  const conflict = save.status === 'conflict', blockedSave = corrupt || conflict;
  const unsaved = ['unavailable', 'quota', 'invalid'].includes(save.status);
  $('save-warning').hidden = !blockedSave && !unsaved;
  text('save-message', t(conflict ? 'saveConflict' : corrupt ? 'saveCorrupt' : 'saveUnsaved'));
  text('save-export', t(corrupt ? 'exportRaw' : 'export'));
  $('save-recover').hidden = !corrupt || !save.hasBackup;
  $('save-discard').hidden = !corrupt;
  $('save-shared-export').hidden = !conflict; $('save-reload').hidden = !conflict;
  const closed = world.status !== 'active';
  $('manual-open').disabled = closed || blockedSave;
  $('rechallenge-open').hidden = phase !== 'failed';
  $('memory-open').disabled = world.status === 'won' || blockedSave;
  $('priority').disabled = phase === 'planning' || world.status === 'won' || blockedSave;
  $('swarm-directive').disabled = phase === 'planning' || world.status === 'won' || blockedSave;
  const draft = ['review', 'execute', 'reset'].includes(phase) && $('priority').value !== state.priority;
  $('priority-state').hidden = !draft;
  text('priority-state', draft ? t('draftPriority') + ' ' + priorityLabel(state.priority) + '。 ' + t('draftPriorityHelp') : '');
  const label = { command: ['offline', 'unavailable'].includes(serverMode) ? 'manual' : 'plan', planning: 'planning', review: 'review', execute: 'execute', reset: 'resetAction', failed: 'resetAction', won: 'retry' }[phase];
  text('primary-action', t(label));
  $('primary-action').disabled = blockedSave || phase === 'planning' || (phase === 'command' && serverMode === 'checking');
  $('cancel-plan').hidden = phase !== 'planning';
  $('replan').hidden = !['review', 'execute', 'reset'].includes(phase) || ['offline', 'checking', 'unavailable'].includes(serverMode) || blockedSave;
  let status = t({ command: 'readyHint', planning: 'planningBody', review: 'planReady', execute: 'approved', reset: 'awaitingReset', failed: 'failedBody', won: 'winBody' }[phase]);
  if (job.status === 'interrupted') status = t('interrupted');
  if (job.status === 'cancelled' && phase === 'command') status = t('cancelled');
  if (job.status === 'failed') status = errorText(job.error, t);
  if (state.error) status = errorText(state.error, t);
  text('phase-status', status);
  $('phase-status').classList.toggle('warning', Boolean(state.error || job.status === 'failed'));
  const events = job.events;
  const members = [...new Set(events.filter(event => event.type === 'member-created').map(event => event.agentId))];
  $('swarm-members').innerHTML = members.length ? members.map(id => `<span class="member ${phase === 'planning' ? 'busy' : ''}">${esc(memberName(id, events))}</span>`).join('') : `<span class="muted small">${t('noMembers')}</span>`;
  const calls = events.filter(event => event.type === 'model-start').length;
  const sims = events.filter(event => event.tool === 'simulate').length;
  text('progress-summary', members.length ? `${t('teammate')} ${members.length} · ${t('simulations')} ${sims} · ${t('requests')} ${calls} · ${(job.elapsedMs / 1000).toFixed(1)}${t('seconds')}` : '');
  $('latest-event').textContent = events.length ? eventText(events.at(-1), events) : '';
  $('active-round').hidden = phase !== 'execute';
  if (phase === 'execute') {
    const candidate = state.plans.find(plan => plan.id === state.active.id);
    const steps = state.active.phase === 'after-reset' ? candidate.plan.afterReset : candidate.plan.steps;
    const next = steps[state.active.index];
    const proof = applyRound(world, next, { worldId: world.id, revision: world.revision });
    $('active-round').innerHTML = `${next.map(id => t(id)).join(' + ')}<small>${t('cost')} · ${costs(proof.cost)} · v${candidate.version}</small>`;
  }
  $('world-outcome').hidden = !closed;
  if (closed) {
    const score = scoreWorld(world);
    const bonus = state.priority === 'bloom' || (state.priority === 'backup-power' ? score.backupPower : score.preservedPump);
    $('world-outcome').innerHTML = `<h2>${t(world.status === 'won' ? 'winTitle' : 'failedTitle')}</h2><p>${t(world.status === 'won' ? 'winBody' : 'failedBody')}</p>${world.status === 'won' ? `<p class="small muted">${priorityLabel(state.priority)} · ${t(bonus ? 'bonusYes' : 'bonusNo')}</p>` : ''}`;
  }
  const step = ['reset', 'failed', 'won'].includes(phase) ? 3 : ['review', 'execute'].includes(phase) ? 2 : 1;
  for (const node of document.querySelectorAll('#tutorial li')) { node.classList.toggle('current', Number(node.dataset.step) === step); node.setAttribute('aria-current', Number(node.dataset.step) === step ? 'step' : 'false'); }
}
function translatePage() {
  t = copyFor(locale); document.documentElement.lang = locale;
  document.title = t('mode') + ' · ' + t('brand');
  for (const node of document.querySelectorAll('[data-copy]')) node.textContent = t(node.dataset.copy);
  $('language').value = locale; $('swarm-directive').placeholder = t('placeholder');
  $('swarm-progress').setAttribute('aria-label', t('modelEvents'));
  audio.setLanguage(locale); render();
  if ($('memory-dialog').open) renderMemory();
  if ($('manual-dialog').open) renderManual();
  if ($('plan-dialog').open) renderPlan();
  if ($('log-dialog').open) renderLogs();
  renderRules();
}
function show(id) { $(id).showModal(); }
function close(id) { $(id).close(); }
function on(id, handler) { $(id).addEventListener('click', handler); }
function download(raw, filename) {
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function runDirective() {
  if (['offline', 'checking', 'unavailable'].includes(serverMode) || ['corrupt', 'conflict'].includes(session.inspect().save.status)) return;
  const priority = $('priority').value;
  const text = $('swarm-directive').value.trim() || (locale === 'en' ? `Rebuild this greenhouse. Priority: ${priorityLabel(priority)}. Delegate, simulate, and obtain an independent review before proposing.` : `重建当前温室。偏好：${priorityLabel(priority)}。请分派任务，试运行并获得独立互审后提交方案。`);
  await session.runDirective({ text, priority });
}
on('primary-action', () => {
  const phase = session.inspect().phase;
  if (phase === 'command') { if (['offline', 'unavailable'].includes(serverMode)) openManual(); else void runDirective(); }
  else if (phase === 'review') openPlan();
  else if (phase === 'execute') audio.swarmFeedback(session.executeRound());
  else if (['reset', 'failed'].includes(phase)) openMemory();
  else if (phase === 'won') show('rechallenge-dialog');
});
on('replan', () => { void runDirective(); });
on('cancel-plan', () => session.cancelDirective());
on('rechallenge-open', () => show('rechallenge-dialog'));
function openPlan() {
  selectedPlan = session.inspect().availablePlans[0];
  if (!selectedPlan) return;
  renderPlan(); show('plan-dialog');
}
function renderPlan() {
  const state = session.inspect();
  const proof = selectedPlan && session.previewPlan(selectedPlan.id, selectedPlan.version);
  $('approve-plan').disabled = !proof?.ok;
  if (!proof?.ok) { $('plan-preview').textContent = t('stale'); return; }
  $('plan-error').hidden = true;
  $('plan-preview').innerHTML = `${state.availablePlans.length > 1 ? `<div class="plan-pick">${state.availablePlans.map((plan, index) => `<button type="button" data-plan="${index}" aria-pressed="${plan.id === selectedPlan.id}">${t('version')} ${index + 1} · v${plan.version}</button>`).join('')}</div>` : ''}
    <p class="small muted">v${selectedPlan.version} · ${t('peer')} · ${priorityLabel(state.priority)}</p>
    ${proof.trace.map(item => item.type === 'round' ? `<div class="plan-round"><strong>${t('cycle')} ${item.world.cycle} · ${t('rounds')} ${item.world.turn} — ${item.operations.map(id => t(id)).join(' + ')}</strong><p>${t('cost')} · ${costs(item.cost)}</p><small class="muted">${t('material')} ${item.world.material} · ${t('power')} ${item.world.power} · ${t('water')} ${item.world.water}</small></div>` : `<div class="plan-round plan-reset"><p>${t('futureFact')}</p><strong>${esc(factText(item.fact.field, item.fact.value, locale))}</strong><p class="small">${t('resetAction')}</p></div>`).join('')}
    <p class="small muted">${t('outcome')} · ${t('material')} ${proof.final.material} · ${t('power')} ${proof.final.power} · ${t('pump')} ${t(proof.final.pump ? 'working' : 'broken')} · ${t('flower')}</p>`;
}
$('plan-preview').addEventListener('click', event => { const button = event.target.closest('[data-plan]'); if (!button) return; selectedPlan = session.inspect().availablePlans[Number(button.dataset.plan)]; renderPlan(); });
on('approve-plan', () => {
  if (!selectedPlan) return;
  const result = session.approvePlan(selectedPlan.id, selectedPlan.version);
  if (result.ok) close('plan-dialog'); else { text('plan-error', errorText(result.code, t)); $('plan-error').hidden = false; }
});
function openMemory() {
  if (session.inspect().world.status === 'won') return;
  const state = session.inspect();
  const route = state.active && state.plans.find(plan => plan.id === state.active.id)?.plan.memory;
  selectedMemory = route ? session.previewMemory(route).fact : null;
  renderMemory(); show('memory-dialog');
}
function renderMemory() {
  const state = session.inspect(), world = state.world;
  const choices = session.memoryOptions().sort((a, b) => Number(b.fact.value !== BASE_VALUES[b.fact.field]) - Number(a.fact.value !== BASE_VALUES[a.fact.field]));
  $('memory-choices').innerHTML = choices.map(({ fact }) => `<button type="button" class="memory-choice" data-memory="${fact.field}" aria-pressed="${selectedMemory?.field === fact.field}">${esc(factText(fact.field, fact.value, locale))}${fact.value === BASE_VALUES[fact.field] ? `<small>${t('noAdvantage')}</small>` : ''}</button>`).join('');
  $('memory-confirm').disabled = !selectedMemory;
  if (!selectedMemory) { $('memory-preview').textContent = t('memoryDefault'); return; }
  const preview = session.previewMemory(selectedMemory.field);
  if (!preview.ok || preview.fact.worldId !== selectedMemory.worldId || preview.fact.revision !== selectedMemory.revision) {
    $('memory-preview').textContent = t('stale'); $('memory-confirm').disabled = true; return;
  }
  const approved = state.active && state.plans.find(plan => plan.id === state.active.id);
  $('memory-preview').innerHTML = `<p class="memory-sentence">${esc(factText(selectedMemory.field, selectedMemory.value, locale))}</p>${worldTable(world, preview.world, selectedMemory.field)}<p class="small muted">${t(selectedMemory.value === BASE_VALUES[selectedMemory.field] ? 'noAdvantage' : 'changedFact')}</p>${approved ? `<p class="small ${approved.plan.memory === selectedMemory.field && state.active.phase === 'reset' ? 'muted' : 'warning'}">${t(approved.plan.memory === selectedMemory.field && state.active.phase === 'reset' ? 'sameRoute' : 'differentRoute')}</p>` : ''}`;
}
$('memory-choices').addEventListener('click', event => { const button = event.target.closest('[data-memory]'); if (!button) return; selectedMemory = session.previewMemory(button.dataset.memory).fact; renderMemory(); });
on('memory-open', openMemory);
on('memory-confirm', () => {
  if (!selectedMemory) return;
  const result = session.reset(selectedMemory);
  if (result.ok) { audio.remember({ en: factText(selectedMemory.field, selectedMemory.value, 'en'), 'zh-CN': factText(selectedMemory.field, selectedMemory.value, 'zh-CN') }); close('memory-dialog'); }
  else { text('memory-preview', errorText(result.code, t)); $('memory-confirm').disabled = true; }
});
function actionCard(id, checkbox = false) {
  const rule = ACTIONS[id], world = session.inspect().world;
  const usable = applyRound(world, [id], { worldId: world.id, revision: world.revision });
  const content = `<h3>${t(id)}</h3><p>${t('cost')} · ${costs(rule.cost)}</p><p>${t('requirements')} · ${actionRequirement(id, t)}</p><p>${t('outcome')} · ${t('result_' + id)}</p>`;
  return `<div class="operation-card">${checkbox ? `<label><input type="checkbox" data-operation="${id}" ${operations.includes(id) ? 'checked' : ''}><div>${content}<p class="${usable.ok ? 'muted' : 'warning'}">${t(usable.ok ? 'available' : 'unavailable')}${usable.ok ? '' : ' · ' + esc(errorText(usable.code, t))}</p></div></label>` : content}</div>`;
}
function openManual(facility) {
  if (session.inspect().world.status !== 'active' || ['corrupt', 'conflict'].includes(session.inspect().save.status)) return;
  operations = [];
  renderManual(); show('manual-dialog');
  if (facility) {
    const operation = { pump: 'repair_pump', water: 'fill', lamp: 'repair_lamp', bloom: 'grow' }[facility];
    $('manual-choices').querySelector(`[data-operation="${operation}"]`)?.focus();
  }
}
function renderManual() {
  const state = session.inspect();
  $('manual-replaces').hidden = !state.active && state.phase !== 'planning' && !state.availablePlans.length;
  $('manual-choices').innerHTML = Object.keys(ACTIONS).map(id => actionCard(id, true)).join('');
  previewManual();
}
function previewManual() {
  const state = session.inspect(), world = state.world;
  if (['conflict', 'corrupt'].includes(state.save.status)) {
    $('manual-confirm').disabled = true;
    $('manual-preview').innerHTML = `<p class="warning">${esc(t(state.save.status === 'conflict' ? 'SAVE_CONFLICT' : 'saveCorrupt'))}</p>`;
    return;
  }
  const result = applyRound(world, operations, { worldId: world.id, revision: world.revision });
  $('manual-confirm').disabled = !result.ok;
  $('manual-preview').innerHTML = operations.length ? `<div class="preview-result"><p class="${result.ok ? '' : 'warning'}">${result.ok ? t('cost') + ' · ' + costs(result.cost) : esc(errorText(result.code, t))}</p>${result.ok ? `<p class="small muted">${t('material')} ${world.material} → ${result.world.material} · ${t('power')} ${world.power} → ${result.world.power} · ${t('rounds')} ${world.turn} → ${result.world.turn}</p>` : ''}<p class="small muted">${t('previewOnly')}</p></div>` : t('selectOperations');
}
$('manual-choices').addEventListener('change', () => { operations = [...$('manual-choices').querySelectorAll('input:checked')].map(node => node.dataset.operation); previewManual(); });
on('manual-open', () => openManual());
on('manual-confirm', () => { const result = session.manualRound(operations, { priority: $('priority').value }); audio.swarmFeedback(result); if (result.ok) close('manual-dialog'); else previewManual(); });
$('greenhouse-scene').addEventListener('click', event => { const button = event.target.closest('[data-facility]'); if (!button || ['corrupt', 'conflict'].includes(session.inspect().save.status)) return; if (session.inspect().world.status === 'active') openManual(button.dataset.facility); else { renderRules(); show('rules-dialog'); } });
function renderRules() { $('rules-actions').innerHTML = Object.keys(ACTIONS).map(id => actionCard(id)).join(''); }
on('rules-open', () => { renderRules(); show('rules-dialog'); });
function renderLogs() {
  const state = session.inspect(), events = state.job.events;
  const data = session.history();
  const receipts = data.receipts.slice(-256).map(([, receipt], index) => {
    const [type, args] = JSON.parse(receipt.key);
    let title = type === 'approve' ? t('approve') + ' v' + receipt.result.planVersion : type === 'reset' ? factText(args.field, args.value, locale)
      : type === 'rechallenge' ? t('retry') : (receipt.result.operations ?? []).map(id => t(id)).join(' + ');
    return `<li>${index + 1}. ${esc(title)}${receipt.result.cost ? `<br><small>${t('cost')} · ${costs(receipt.result.cost)}</small>` : ''}</li>`;
  });
  const experiments = state.job.report?.experiments ?? [];
  $('log-content').innerHTML = `<h3>${t('modelEvents')}</h3><p class="small muted">${esc($('last-source').textContent || $('source-mode').textContent)}</p><ol class="log-list">${events.length ? events.slice(-256).map(event => `<li ${event.type === 'handoff' ? 'data-handoff' : ''}>${event.sequence}. ${esc(eventText(event, events))}${event.ref ? `<br><small>v${event.ref.version} · ${esc(event.ref.id)}</small>` : ''}</li>`).join('') : `<li>${t('emptyLog')}</li>`}</ol>
    <h3>${t('experiments')}</h3><ol class="log-list">${experiments.map(experiment => {
      const result = experiment.result, blocker = result.blocker;
      const steps = result.phase === 'after-reset' ? experiment.plan?.afterReset : experiment.plan?.steps;
      const operations = Number.isInteger(result.index) ? steps?.[result.index] : null;
      return `<li><strong>${esc(memberName(experiment.owner, events))} · v${experiment.ref.version} · ${t(result.ok ? 'success' : 'blocked')}</strong><br>${esc(operations ? operations.map(id => t(id)).join(' + ') : (experiment.plan?.steps ?? []).map(batch => batch.map(id => t(id)).join(' + ')).join(' → '))}${Number.isInteger(result.index) ? `<br>${t('rounds')} ${result.index + 1}` : ''}${blocker ? `<p class="warning">${esc(errorText(blocker.code, t))}${blocker.need !== undefined ? ` · ${t('need')} ${esc(blocker.need)} · ${t('actual')} ${esc(blocker.actual)}` : ''}</p>` : ''}${result.cost ? `<br>${t('cost')} · ${costs(result.cost)}` : ''}<br><small>${esc(experiment.ref.id)}</small></li>`;
    }).join('') || `<li>${t('emptyLog')}</li>`}</ol><h3>${t('playerEvents')}</h3><p class="small muted">${t('logTail')}</p><ol class="log-list">${receipts.join('') || `<li>${t('emptyLog')}</li>`}</ol>`;
}
on('log-open', () => { renderLogs(); show('log-dialog'); });
on('export-save', () => download(session.exportSave(), 'one-sentence-world-swarm.json'));
on('save-export', () => download(session.inspect().save.status === 'corrupt' ? session.exportRawSave() : session.exportSave(), 'one-sentence-world-swarm-backup.json'));
on('save-shared-export', () => download(session.exportSharedSave(), 'one-sentence-world-swarm-shared.json'));
on('save-reload', () => location.reload());
on('save-recover', () => { recoveryMode = 'backup'; text('recovery-body', t('recoveryBody')); show('recovery-dialog'); });
on('save-discard', () => { recoveryMode = 'discard'; text('recovery-body', t('discardBody')); show('recovery-dialog'); });
on('recovery-confirm', () => { const result = recoveryMode === 'backup' ? session.recoverBackup({ confirmed: true }) : session.discardBrokenSave({ confirmed: true }); if (result.ok) { $('priority').value = session.inspect().priority; close('recovery-dialog'); } });
on('rechallenge-confirm', () => { session.rechallenge(); $('priority').value = 'bloom'; $('swarm-directive').value = ''; audio.cancelNarration(); close('rechallenge-dialog'); });
for (const id of ['plan', 'memory', 'manual', 'rules', 'log', 'rechallenge', 'recovery']) on(id + '-close', () => close(id + '-dialog'));
$('language').addEventListener('change', () => { locale = $('language').value === 'en' ? 'en' : 'zh-CN'; try { storage?.setItem(languageKey, locale); } catch {} translatePage(); });
$('priority').addEventListener('change', () => { if (['command', 'failed'].includes(session.inspect().phase)) session.setPriority($('priority').value); else render(); });
addEventListener('storage', event => { if (event.key === 'one-sentence-world/swarm/1' || event.key === null) session.checkStorage(); });
const timer = setInterval(() => { if (session.inspect().phase === 'planning') render(); }, 1000);
addEventListener('pagehide', event => { if (!event.persisted) { clearInterval(timer); session.dispose(); } });
$('priority').value = session.inspect().priority;
if (matchMedia('(max-width:600px)').matches) $('directive-editor').open = false;
translatePage();
async function refreshModelStatus() {
  serverMode = 'checking'; render();
  const abort = new AbortController(), timeout = setTimeout(() => abort.abort(), 6000);
  try {
    const response = await fetch('/api/swarm/status', { signal: abort.signal });
    if (!response.ok) throw new Error(); const status = await response.json();
    if (!['model', 'fixture', 'custom', 'offline'].includes(status.mode)) throw new Error();
    serverMode = status.mode;
  } catch { serverMode = 'unavailable'; }
  finally { clearTimeout(timeout); render(); }
}
on('model-retry', () => { void refreshModelStatus(); });
void refreshModelStatus();
