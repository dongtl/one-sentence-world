// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { validateAssetLibrary, validateRoom, validateRoomPlan } from './schema.mjs';
import { translate } from './i18n.mjs';

function withoutDrawings(room) {
  const { assets, ...layout } = room;
  return layout;
}

function examplePlan(example, library) {
  const briefs = Object.entries(example.assets ?? {}).filter(([id]) => !Object.hasOwn(library, id))
    .map(([id, recipe]) => {
      const object = example.objects.find(item => item.kind === id);
      return [id, { role: recipe.role, description: object.label + '。' + object.hint }];
    });
  return { room: withoutDrawings(example), briefs: Object.fromEntries(briefs) };
}

function requireTime(signal) {
  if (signal.aborted) throw new Error('本关模型生成时间已用完');
}

const reasonFor = error => String(error?.message || error).slice(0, 900);

async function approveRules(context, provider, signals, reviewRules) {
  let feedback = null;
  let previous = null;
  const { emit, signal } = signals;
  for (let attempt = 0; attempt < (signals.designAttempts??2); attempt++) {
    requireTime(signal);
    let stage = 'design';
    const record = (status, detail) => emit({ stage, status, attempt: attempt + 1, detail });
    record('running', '根据记忆设计地图、互动规则和素材需求');
    try {
      const output = await provider.design({ ...context, attempt, feedback, previous }, signal);
      requireTime(signal);
      if (signals.prepareRoom && output?.room) output.room = signals.prepareRoom(output.room);
      previous = output;
      const plan = validateRoomPlan(output, context.library);
      previous = { room: withoutDrawings(plan.room), briefs: plan.briefs };
      emit({ stage, status: 'accepted', attempt: attempt + 1,
        detail: '已提交「' + plan.room.title + '」和 ' + Object.keys(plan.briefs).length + ' 份绘制需求',
        detailEn: 'Submitted “' + translate(plan.room.title, 'en', plan.room) + '” with ' +
          Object.keys(plan.briefs).length + ' asset briefs.' });
      stage = 'rules';
      record('running', '求解并对照移除记忆后的同一条路线');
      const checked = reviewRules(plan.room);
      record('accepted', '通过。' + checked.impact.moves + ' 步可达出口，首个变化发生在第 ' +
        checked.impact.difference.step + ' 步');
      return { checked, briefs: plan.briefs, revision: attempt + 1 };
    } catch (error) {
      feedback = reasonFor(error);
      if(error.stage==='quality')stage='quality';
      record('rejected', feedback);
    }
  }
  throw new Error(feedback);
}

async function drawAsset(id, description, room, provider, signals, checkDrawing) {
  const objects = room.objects.filter(object => object.kind === id)
    .map(({ label, hint, visualWhen }) => ({ label, hint, visualWhen }));
  const { emit, signal } = signals;
  let feedback = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    requireTime(signal);
    const record = (status, detail) => emit({ stage: 'asset', subject: id, label: objects[0].label,
      labelEn: translate(objects[0].label, 'en', room),
      status, attempt: attempt + 1, detail });
    record('running', feedback ? '按验收反馈重画此装置' : '绘制待机和启动状态');
    try {
      const proposal = await provider.draw({ id, ...description, objects, attempt, feedback }, signal);
      requireTime(signal);
      const recipe = validateAssetLibrary({
        [id]: { role: description.role, idle: proposal?.idle, active: proposal?.active }
      }, 1)[id];
      checkDrawing(id, recipe);
      record('accepted', '两种状态已通过绘制与去重检查');
      return [id, recipe];
    } catch (error) {
      feedback = reasonFor(error);
      record('rejected', feedback);
    }
  }
  throw new Error('「' + objects[0].label + '」绘制失败。' + feedback);
}

export async function generateWithTeam(context, { provider, emit, signal, reviewRules, checkDrawing, prepareRoom,designAttempts=2 }) {
  const { example, ...input } = context;
  const signals = { emit, signal, prepareRoom,designAttempts };
  const { checked, briefs, revision } = await approveRules(
    { ...input, ...(example?{example:examplePlan(example, context.library)}:{}) }, provider, signals, reviewRules
  );
  for (const proof of checked.assetProof) {
    if (proof.mode !== 'reused') continue;
    emit({ stage: 'asset', subject: proof.kind, label: proof.label, labelEn: translate(proof.label, 'en', checked.room),
      status: 'reused', detail: '采用本局已验收的配方' });
  }
  const candidates = await Promise.allSettled(Object.entries(briefs).map(([id, brief]) =>
    drawAsset(id, brief, checked.room, provider, signals, checkDrawing)
  ));
  const failed = candidates.find(result => result.status === 'rejected');
  if (failed) throw failed.reason;
  requireTime(signal);
  const assets = Object.fromEntries(candidates.map(result => result.value));
  const room = validateRoom({ ...checked.room, assets }, { library: context.library });
  const finalChecked = reviewRules(room);
  requireTime(signal);
  emit({ stage: 'publish', status: 'accepted', attempt: revision, detail: '规则、图稿与通关证明已合并' });
  return { ...finalChecked, room };
}
