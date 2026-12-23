// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import { findSolution, findPlayableSolution, makeState, replay, terrainAt, testConditions,objectVisualActive } from './engine.mjs';
import { generateWithTeam } from './generation-team.mjs';
import { buildDraft, generationPlan } from './rooms.mjs';
import { buildGenericDraft, namespaceNewFacts } from './generic-rooms.mjs';
import { assetFingerprint, factLabel, validateAssetLibrary, validateCarriedFact, validateRoom, mergeAssetLibrary } from './schema.mjs';
import { assertInheritance, normalizeMemoryDefinitions } from './facts.mjs';
import { missingEnglish } from './i18n.mjs';
import { generatePuzzleRoom } from './puzzle-generator.mjs';

export function mechanicalSignature(room) {
  const aliases = new Map([['water', 'water'], ['power', 'power']]);
  const field = id => {
    if (!aliases.has(id)) aliases.set(id, 'f' + aliases.size);
    return aliases.get(id);
  };
  const conditions = list => list?.map(([id, operator, value]) => [field(id), operator, value]);
  const effects = values => Object.entries(values).map(([id, value]) => [field(id), value])
    .sort(([a], [b]) => a.localeCompare(b));
  const objects = [...room.objects].sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0])
    .map(object => [object.at, object.actions.map(({when, set, add}) => [conditions(when), effects(set), effects(add)])]);
  const goal = conditions(room.exit.when);
  const water = conditions(room.water);
  const timers = room.timers.map(field).sort();
  const fields = [...aliases].filter(([id]) => Object.hasOwn(room.fields, id))
    .map(([id, alias]) => [alias, room.fields[id].start, room.fields[id].max]);
  return JSON.stringify({
    grid: room.grid, start: room.start, exit: room.exit.at, goal, fields, water, timers, objects
  });
}

const movementLabels = { '0,-1': '向上移动', '1,0': '向右移动', '0,1': '向下移动', '-1,0': '向左移动' };

function actionLabel(room, action) {
  if (action.type === 'interact') {
    return '操作' + room.objects.find(object => object.id === action.id).label;
  }
  if (action.type === 'wait') return '等待一回合';
  if (action.type === 'restore') return '保留事实并重置';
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
  const effectiveDevices = new Set();
  const changedFields = new Map();
  let crossedWater = false;
  let before = makeState(room, fact);
  if (fact.version === 2 && fact.subject?.recipe) {
    const object = devices.get(fact.definition.objectId);
    const active = objectVisualActive(object, before.values);
    assetProof.set(object.kind, {kind: object.kind, label: object.label, step: 0, mode: 'carried',
      wasActive: active, active, opensCrossing: false});
  }
  replay(room, actions, fact, (result, action, step) => {
    outcomes.push(result);
    const { state } = result;
    if (action.type === 'move' && terrainAt(room, state.x, state.y) === '~') crossedWater = true;
    if (action.type === 'interact' && result.changed) {
      const object = devices.get(action.id);
      const operation = object.actions[result.interactionIndex];
      for (const field of [...Object.keys(operation.set), ...Object.keys(operation.add)]) {
        if (before.values[field] !== state.values[field]) {
          effectiveDevices.add(object.id);
          if (!changedFields.has(field)) changedFields.set(field, step);
        }
      }
      if (Object.hasOwn(room.assets, object.kind)) {
        const wasActive = objectVisualActive(object, before.values);
        const active = objectVisualActive(object, state.values);
        const opensCrossing = active && room.assets[object.kind].role === 'bridge' && room.water?.length > 0 &&
          !testConditions(room.water, before.values) && testConditions(room.water, state.values);
        const earlier = assetProof.get(object.kind);
        if (earlier?.mode !== 'carried' && wasActive !== active && (!earlier || (opensCrossing && !earlier.opensCrossing))) {
          const mode = Object.hasOwn(library, object.kind) ? 'reused' : 'new';
          assetProof.set(object.kind, { kind: object.kind, label: object.label, step, mode,
            wasActive, active, opensCrossing });
        }
      }
      const line = before.values.route;
      if (room.technique === 'switchyard' && (line === 0 || line === 1) && state.values.route === line &&
          !testConditions(operation.when, { ...before.values, route: 1 - line })) {
        powerDevices[line].add(object.id);
      }
    }
    before = state;
  });
  const usedBothLines = [...powerDevices[0]].some(first => [...powerDevices[1]].some(second => first !== second));
  return { outcomes, assetProof: [...assetProof.values()], usedBothLines, crossedWater, effectiveDevices, changedFields,
    finalState: before };
}

export function checkDraft(candidate, remembered, recent = [], { library = {}, plan = {}, reference = {}, protocolVersion = 1 } = {}) {
  const fact = validateCarriedFact(remembered);
  const room = validateRoom(candidate, { library });
  const checked = checkRules(room, fact, recent, library, plan, protocolVersion);
  const checkDrawing = drawingChecker(library, reference);
  for (const [kind, recipe] of Object.entries(room.assets)) checkDrawing(kind, recipe);
  if (protocolVersion === 2 && missingEnglish(room).length) throw new Error('翻译缺少房间文本');
  return checked;
}

function checkRules(room, fact, recent, library, plan, protocolVersion = 1) {
  if (protocolVersion === 1 && (fact.version === 2 || room.schemaVersion === 2 || room.technique === 'generated')) {
    throw new Error('旧协议不能接收装置事实或通用关卡');
  }
  const binding = assertInheritance(room, fact);
  if (room.technique === 'greenhouse') throw new Error('生成关卡需要使用后续关卡的机制');
  if (plan.technique && room.technique !== plan.technique) {
    throw new Error('这一句对应 ' + plan.technique + ' 玩法，请依照分支要求生成');
  }
  if (room.fields[binding.field].start === binding.value) {
    throw new Error('默认值已经等于 ' + factLabel(fact) + '，请让继承值真正改变起点');
  }
  const signature = mechanicalSignature(room);
  if (recent.includes(signature)) throw new Error('最近已经进入过这个布置和规则，请修改关卡');
  const solution = protocolVersion===2?findPlayableSolution(room,fact):findSolution(room,fact);
  if (solution.status !== 'solved') {
    throw new Error(solution.status === 'budget'
      ? '搜索超出预算，请减少器件、路径分支或状态数量'
      : '按当前倒计时、交互位置和出口条件找不到通关路径');
  }

  const observed = inspectSolution(room, solution.actions, fact, library);
  let nextFact = null;
  if (room.technique === 'generated') {
    if (observed.effectiveDevices.size < 2) throw new Error('通用关卡需要实际操作两台不同装置');
    const next = normalizeMemoryDefinitions(room).find(definition => definition.type === 'boolean' &&
      definition.id !== binding.definition.id && definition.subjectId !== binding.definition.subjectId &&
      definition.field !== binding.field && observed.changedFields.has(definition.field) &&
      observed.finalState.values[definition.field] !== room.fields[definition.field].start);
    if (!next) throw new Error('通关解法没有产生下一条不同的装置事实');
    nextFact = {definitionId: next.id, subjectId: next.subjectId, objectId: next.objectId, field: next.field,
      value: observed.finalState.values[next.field], step: observed.changedFields.get(next.field)};
    if (plan.requireNewAsset && !observed.assetProof.some(proof => proof.mode === 'new')) {
      throw new Error('这一关需要新绘并实际使用一件装置');
    }
  }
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
  const baseline = protocolVersion===2?findPlayableSolution(room):findSolution(room);
  const { counterfactual, difference } = compareRoute(room, solution.actions, observed.outcomes);
  if (counterfactual.valid && counterfactual.state.won) {
    const error = new Error('取掉继承事实后，同一条解法仍然有效，请让设备操作依赖这条事实');
    error.evidence = {kind:'rules',reason:'memory-not-causal'};
    throw error;
  }
  if (baseline.status === 'budget') {
    throw new Error('无法在预算内核对没有记忆的版本，请简化关卡');
  }
  if (plan.requireMemory && baseline.status === 'solved') {
    // Reuse the independently solved counterexample, including legal resets.
    // Keep only the first few operations, never phrases or complete states.
    const route = [];
    replay(room, baseline.actions, undefined, (result, action, step) => {
      if (route.length >= 12) return;
      if (action.type === 'interact') route.push({step,device:action.id,operation:result.interactionIndex});
      if (action.type === 'restore') route.push({step,reset:true});
    });
    const error = new Error('取掉保留的水量或电量后，仍有其他解法。请先使用继承状态，再开放能重新获得该数值的操作。');
    error.evidence = {kind:'rules',reason:'memory-bypass',withoutMemory:{moves:baseline.actions.length,route}};
    throw error;
  }
  if (!difference) throw new Error('找不到继承事实改变路线的具体步骤');
  return {
    room,
    signature,
    solution: solution.actions,
    explored: solution.explored,
    assetProof: observed.assetProof,
    ...(protocolVersion === 2 ? {factProof: {
      carried: {definitionId: binding.definition.id, subjectId: binding.definition.subjectId,
        objectId: binding.definition.objectId, field: binding.field, value: binding.value},
      next: nextFact, difference
    }} : {}),
    impact: {
      type: baseline.status === 'unsolved' ? 'required' : 'route',
      moves: solution.actions.length,
      baselineMoves: baseline.status === 'unsolved' ? null : baseline.actions.length,
      difference
    }
  };
}

export async function generateRoom({ protocolVersion = 1, qualityVersion, history = [], director, generationMode, index, seed, remembered, recent = [], library: entries = {} },
  { provider, onProgress, signal, onDiagnostic, diagnosticId, initialProgram, designAttempts=4 } = {}) {
  if(generationMode!=null&&!['ai','offline'].includes(generationMode))throw new Error('生成方式无效');
  if(generationMode==='offline')provider=undefined;
  const fact = validateCarriedFact(remembered);
  let library = validateAssetLibrary(entries);
  if (fact.version === 2 && fact.subject?.recipe) {
    const {kind, recipe} = fact.subject;
    if (Object.hasOwn(library, kind) && JSON.stringify(library[kind]) !== JSON.stringify(recipe)) {
      throw new Error('继承配方与素材库发生冲突');
    }
    library = mergeAssetLibrary(library, {[kind]: recipe});
  }
  if(qualityVersion!=null&&qualityVersion!==1)throw new Error('不支持这个玩法验收版本');
  if(qualityVersion===1){
    if(protocolVersion!==2||fact.version!==2)throw new Error('新玩法需要协议二和完整事实');
    return generatePuzzleRoom({protocolVersion,qualityVersion,index,seed,remembered:fact,recent,library,history,director},
      {provider,onProgress,signal,onDiagnostic,diagnosticId,initialProgram,designAttempts},{
        reviewRules:(room,requireMemory)=>checkRules(room,fact,recent,library,{technique:'generated',requireMemory},2),checkDrawing:drawingChecker(library,{}),
        newDrawingCheck:()=>drawingChecker(library,{})});
  }
  const plan = generationPlan({protocolVersion, index, remembered: fact, library});
  const legacyFact = fact.version === 2 ? {field: fact.definition.field, value: fact.value} : fact;
  const build = attempt => plan.generic ? buildGenericDraft({index, seed, attempt, remembered: fact, library}) :
    buildDraft({index, seed, attempt, remembered: legacyFact, library});
  const prepareRoom = candidate => protocolVersion === 2 && plan.generic ?
    namespaceNewFacts(candidate, {index, seed, remembered: fact}) : candidate;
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
      return { ...checked, source, attempts, ...(collaboration.length && { collaboration }),
        ...(protocolVersion === 2 ? {protocolVersion, provenance: {
          model: source === 'model' ? String(provider?.modelName ?? 'custom-provider') : null,
          promptVersion: 'memory-facts-v8', source
        }} : {}) };
    } catch (error) {
      attempts.push({ source, accepted: false, reason: String(error.message || error).slice(0, 190) });
      return null;
    }
  };

  if (provider) {
    const example = build(0);
    const reference = plan.requireNewAsset ? Object.fromEntries(Object.entries(example.assets)
      .filter(([kind]) => kind !== fact.subject?.kind)) : {};
    const budget = AbortSignal.timeout(52000);
    const deadline = signal ? AbortSignal.any([signal, budget]) : budget;
    if (typeof provider.design === 'function' && typeof provider.draw === 'function') {
      const exampleSignature = mechanicalSignature(validateRoom(example), false);
      const result = await runAttempt('model', () => generateWithTeam(
        { protocolVersion, index, seed, remembered: fact, plan, recent, library, example }, {
          provider, emit, signal: deadline, checkDrawing: drawingChecker(library, reference),
          prepareRoom,
          reviewRules(room) {
            if (mechanicalSignature(room, false) === exampleSignature) {
              throw new Error('地图和操作规则与内置示例相同，请改动布局或关键交互');
            }
            return checkRules(room, fact, recent, library, plan, protocolVersion);
          }
        }
      ));
      if (result) return result;
      if (!signal?.aborted) {
        emit({ stage: 'fallback', status: 'running', detail: '模型协作未能交付，正在准备内置关卡' });
      }
    } else if (protocolVersion === 1 && typeof provider.draft === 'function') {
      for (let attempt = 0; attempt < 2 && !deadline.aborted; attempt++) {
        const result = await runAttempt('model', async () => {
          const candidate = await provider.draft({ index, seed, remembered: fact, attempt,
            feedback: attempts.at(-1)?.reason ?? null, plan, library, example }, deadline);
          return checkDraft(candidate, fact, recent, { library, plan, reference, protocolVersion });
        });
        if (result) return result;
      }
    }
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    signal?.throwIfAborted();
    const result = await runAttempt('offline',
      () => checkDraft(build(attempt), fact, recent, { library, plan, protocolVersion }));
    if (result) return result;
  }
  const lastFailure = attempts.at(-1)?.reason;
  throw new Error('没有通过验证的关卡。' + (lastFailure ? ' ' + lastFailure : ''));
}
