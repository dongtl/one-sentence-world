// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { findSolution, makeState, replay, terrainAt, testConditions } from './engine.mjs';
import { generateWithTeam } from './generation-team.mjs';
import { buildDraft, draftPlan } from './rooms.mjs';
import { assetFingerprint, factLabel, validateAssetLibrary, validateCarriedFact, validateRoom } from './schema.mjs';

function mechanicalSignature(room, includeObjectIds = true) {
  const objects = room.objects.map(object => [includeObjectIds ? object.id : null,
    Object.hasOwn(room.assets, object.kind) ? 'custom' : object.kind, object.at,
    object.actions.map(({ when, set, add }) => [when, set, add])]);
  if (!includeObjectIds) objects.sort((a, b) => a[2][1] - b[2][1] || a[2][0] - b[2][0]);
  return JSON.stringify({
    grid: room.grid, start: room.start, exit: room.exit.at, goal: room.exit.when, fields: room.fields,
    water: room.water, timers: room.timers, objects
  });
}

const movementLabels = { '0,-1': '向上移动', '1,0': '向右移动', '0,1': '向下移动', '-1,0': '向左移动' };

function actionLabel(room, action) {
  if (action.type === 'interact') {
    return '操作' + room.objects.find(object => object.id === action.id).label;
  }
  if (action.type === 'wait') return '等待一回合';
  return movementLabels[[action.dx, action.dy].join(',')];
}

function sameOutcome(a, b) {
  return a.changed === b.changed && a.interactionIndex === b.interactionIndex &&
    a.state.x === b.state.x && a.state.y === b.state.y && a.state.won === b.state.won;
}

function describeOutcome(result) {
  if (!result.changed) return '无法执行。' + result.note;
  if (result.state.won) return '抵达出口并满足通关条件。';
  if (result.note) return result.note;
  return '到达' + positionLabel(result.state) + '。';
}

function positionLabel({ x, y }) {
  return '第 ' + (y + 1) + ' 行第 ' + (x + 1) + ' 列';
}

function detailLabel(result) {
  if (result.interactionIndex !== undefined) return '设备分支 ' + (result.interactionIndex + 1);
  return positionLabel(result.state);
}

function compareRoute(room, actions, carriedOutcomes) {
  let difference;
  const counterfactual = replay(room, actions, undefined, (without, action, step) => {
    const withMemory = carriedOutcomes[step - 1];
    if (difference || sameOutcome(withMemory, without)) return;
    let kept = describeOutcome(withMemory);
    let removed = describeOutcome(without);
    if (kept === removed) {
      kept += '（' + detailLabel(withMemory) + '）';
      removed += '（' + detailLabel(without) + '）';
    }
    difference = { step, action: actionLabel(room, action), kept, removed };
  });
  return { counterfactual, difference };
}

function drawingChecker(library, reference) {
  const existing = new Set(Object.values(library).map(assetFingerprint));
  const examples = new Set(Object.values(reference).map(assetFingerprint));
  return (kind, recipe) => {
    if (Object.hasOwn(library, kind)) return;
    const stamp = assetFingerprint(recipe);
    if (existing.has(stamp)) throw new Error('装置图形重复，请换一份画法或复用已有配方');
    if (examples.has(stamp)) throw new Error('请为新装置绘制不同于示例的画法');
    existing.add(stamp);
  };
}

function inspectSolution(room, actions, fact, library) {
  const outcomes = [];
  const assetProof = new Map();
  const powerDevices = [new Set(), new Set()];
  const devices = new Map(room.objects.map(object => [object.id, object]));
  let crossedWater = false;
  let before = makeState(room, fact);
  replay(room, actions, fact, (result, action, step) => {
    outcomes.push(result);
    const { state } = result;
    if (action.type === 'move' && terrainAt(room, state.x, state.y) === '~') crossedWater = true;
    if (action.type === 'interact' && result.changed) {
      const object = devices.get(action.id);
      if (Object.hasOwn(room.assets, object.kind)) {
        const wasActive = testConditions(object.visualWhen, before.values);
        const active = testConditions(object.visualWhen, state.values);
        const opensCrossing = active && room.assets[object.kind].role === 'bridge' && room.water?.length > 0 &&
          !testConditions(room.water, before.values) && testConditions(room.water, state.values);
        const earlier = assetProof.get(object.kind);
        if (wasActive !== active && (!earlier || (opensCrossing && !earlier.opensCrossing))) {
          const mode = Object.hasOwn(library, object.kind) ? 'reused' : 'new';
          assetProof.set(object.kind, { kind: object.kind, label: object.label, step, mode,
            wasActive, active, opensCrossing });
        }
      }
      const line = before.values.route;
      const operation = object.actions[result.interactionIndex];
      if (room.technique === 'switchyard' && (line === 0 || line === 1) && state.values.route === line &&
          !testConditions(operation.when, { ...before.values, route: 1 - line })) {
        powerDevices[line].add(object.id);
      }
    }
    before = state;
  });
  const usedBothLines = [...powerDevices[0]].some(first => [...powerDevices[1]].some(second => first !== second));
  return { outcomes, assetProof: [...assetProof.values()], usedBothLines, crossedWater };
}

export function checkDraft(candidate, remembered, recent = [], { library = {}, plan = {}, reference = {} } = {}) {
  const fact = validateCarriedFact(remembered);
  const room = validateRoom(candidate, { library });
  const checked = checkRules(room, fact, recent, library, plan);
  const checkDrawing = drawingChecker(library, reference);
  for (const [kind, recipe] of Object.entries(room.assets)) checkDrawing(kind, recipe);
  return checked;
}

function checkRules(room, fact, recent, library, plan) {
  if (room.technique === 'greenhouse') throw new Error('生成关卡需要使用后续关卡的机制');
  if (plan.technique && room.technique !== plan.technique) {
    throw new Error('这一句对应 ' + plan.technique + ' 玩法，请依照分支要求生成');
  }
  if (room.fields[fact.field].start === fact.value) {
    throw new Error('默认值已经等于 ' + factLabel(fact) + '，请让继承值真正改变起点');
  }
  const signature = mechanicalSignature(room);
  if (recent.includes(signature)) throw new Error('最近已经进入过这个布置和规则，请修改关卡');
  const solution = findSolution(room, fact);
  if (solution.status !== 'solved') {
    throw new Error(solution.status === 'budget'
      ? '搜索超出预算，请减少器件、路径分支或状态数量'
      : '按当前倒计时、交互位置和出口条件找不到通关路径');
  }

  const observed = inspectSolution(room, solution.actions, fact, library);
  if (Object.keys(room.assets).length !== observed.assetProof.length) {
    throw new Error('每个自定义配方都要在通关时至少被操作一次，且操作要改变它的显示状态');
  }
  if (room.technique === 'bridge') {
    const timed = room.water?.some(([field, operator, value]) =>
      room.timers.includes(field) && operator !== '<=' && value > 0);
    if (!timed || !observed.crossedWater || !observed.assetProof.some(proof => proof.opensCrossing)) {
      throw new Error('浮桥通行要依赖倒计时，解法须操作升桥装置并走过水道');
    }
  }
  if (room.technique === 'switchyard' && !observed.usedBothLines) {
    throw new Error('配电室需要靠切换 A、B 线路，用两台不同设备完成目标');
  }
  if (plan.assetMode && !observed.assetProof.some(proof => proof.mode === plan.assetMode && proof.opensCrossing)) {
    throw new Error(plan.assetMode === 'reused' ? '请复用素材库中的浮桥配方来打开水道' :
      '请创建并实际使用一份新的浮桥装置配方来打开水道');
  }
  const baseline = findSolution(room);
  const { counterfactual, difference } = compareRoute(room, solution.actions, observed.outcomes);
  if (counterfactual.valid && counterfactual.state.won) {
    throw new Error('取掉继承事实后，同一条解法仍然有效，请让设备操作依赖这条事实');
  }
  if (baseline.status === 'budget') {
    throw new Error('无法在预算内核对没有记忆的版本，请简化关卡');
  }
  if (!difference) throw new Error('找不到继承事实改变路线的具体步骤');
  return {
    room,
    signature,
    solution: solution.actions,
    explored: solution.explored,
    assetProof: observed.assetProof,
    impact: {
      type: baseline.status === 'unsolved' ? 'required' : 'route',
      moves: solution.actions.length,
      baselineMoves: baseline.status === 'unsolved' ? null : baseline.actions.length,
      difference
    }
  };
}

export async function generateRoom({ index, seed, remembered, recent = [], library: entries = {} },
  { provider, onProgress, signal } = {}) {
  const fact = validateCarriedFact(remembered);
  const library = validateAssetLibrary(entries);
  const plan = draftPlan(index, fact, library);
  const attempts = [];
  const collaboration = [];
  const startedAt = performance.now();
  function emit(event) {
    const stamped = { ...event, seq: collaboration.length + 1, elapsedMs: Math.round(performance.now() - startedAt) };
    collaboration.push(stamped);
    onProgress?.(stamped);
  }
  const runAttempt = async (source, produce) => {
    try {
      const checked = await produce();
      const appearance = checked.assetProof.length ? '，装置画法随操作改变' : '';
      attempts.push({ source, accepted: true, reason: '通关解法与记忆对照通过' + appearance });
      return { ...checked, source, attempts, ...(collaboration.length && { collaboration }) };
    } catch (error) {
      attempts.push({ source, accepted: false, reason: String(error.message || error).slice(0, 190) });
      return null;
    }
  };

  if (provider) {
    const example = buildDraft({ index, seed, remembered: fact, library });
    const reference = plan.assetMode === 'new' ? example.assets : {};
    const budget = AbortSignal.timeout(52000);
    const deadline = signal ? AbortSignal.any([signal, budget]) : budget;
    if (typeof provider.design === 'function' && typeof provider.draw === 'function') {
      const exampleSignature = mechanicalSignature(validateRoom(example), false);
      const result = await runAttempt('model', () => generateWithTeam(
        { index, seed, remembered: fact, plan, recent, library, example }, {
          provider, emit, signal: deadline, checkDrawing: drawingChecker(library, reference),
          reviewRules(room) {
            if (mechanicalSignature(room, false) === exampleSignature) {
              throw new Error('地图和操作规则与内置示例相同，请改动布局或关键交互');
            }
            return checkRules(room, fact, recent, library, plan);
          }
        }
      ));
      if (result) return result;
      if (!signal?.aborted) {
        emit({ stage: 'fallback', status: 'running', detail: '模型协作未能交付，正在准备内置关卡' });
      }
    } else {
      for (let attempt = 0; attempt < 2 && !deadline.aborted; attempt++) {
        const result = await runAttempt('model', async () => {
          const candidate = await provider.draft({ index, seed, remembered: fact, attempt,
            feedback: attempts.at(-1)?.reason ?? null, plan, library, example }, deadline);
          return checkDraft(candidate, fact, recent, { library, plan, reference });
        });
        if (result) return result;
      }
    }
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    signal?.throwIfAborted();
    const result = await runAttempt('offline',
      () => checkDraft(buildDraft({ index, seed, attempt, remembered: fact, library }),
        fact, recent, { library, plan }));
    if (result) return result;
  }
  const lastFailure = attempts.at(-1)?.reason;
  throw new Error('没有通过验证的关卡。' + (lastFailure ? ' ' + lastFailure : ''));
}
