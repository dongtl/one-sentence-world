// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findSolution, replay, restoreFact } from '../app/game/engine.mjs';
import { checkDraft, generateRoom } from '../app/game/harness.mjs';
import { readLocalMemory } from '../app/game/memory.mjs';
import { buildDraft, greenhouse } from '../app/game/rooms.mjs';
import { validateRoom } from '../app/game/schema.mjs';

test('温室需要保存满水位并恢复耗尽的电量', () => {
  assert.equal(findSolution(greenhouse).status, 'unsolved');
  const result = findSolution(greenhouse, null, { withRestore: true });
  assert.equal(result.status, 'solved');
  const resetIndex = result.actions.findIndex(action => action.type === 'restore');
  const before = replay(greenhouse, result.actions.slice(0, resetIndex)).state;
  assert.equal(before.values.water, 3);
  assert.equal(before.values.power, 0);
  const saved = readLocalMemory('水箱是满的', before.values);
  const after = restoreFact(greenhouse, before, saved);
  assert.equal(after.values.water, 3);
  assert.equal(after.values.power, 3);
  assert.equal(replay(greenhouse, result.actions).state.won, true);
});

test('存档需要一条明确而真实的事实', () => {
  const before = { water: 3, power: 0 };
  assert.deepEqual(readLocalMemory('水位有三格', before), { field: 'water', value: 3 });
  assert.throws(() => readLocalMemory('电池满了', before), /不成立/);
  assert.throws(() => readLocalMemory('水箱有水，电池空了', before), /一条事实/);
  assert.throws(() => readLocalMemory('水箱空了有三格', before), /矛盾/);
  assert.throws(() => readLocalMemory('水箱有十五格', before));
});

test('三种机制能验证零电、空水箱和部分电量的继承', async () => {
  for (const index of [1, 2, 3]) {
    for (const remembered of [
      { field: 'power', value: 0 }, { field: 'water', value: 0 },
      { field: 'power', value: 1 }, { field: 'water', value: 3 }
    ]) {
      const result = await generateRoom({ index, seed: 162164, remembered });
      assert.equal(replay(result.room, result.solution, remembered).state.won, true);
      assert.equal(replay(result.room, result.solution).state.won, false);
      assert.ok(result.impact.difference.step >= 1);
      assert.ok(result.impact.difference.step <= result.solution.length);
      assert.notEqual(result.impact.difference.kept, result.impact.difference.removed);
    }
  }
});

test('记忆对照定位到实际动作及两种结果', async () => {
  const filled = await generateRoom({ index: 1, seed: 781045, remembered: { field: 'water', value: 3 } });
  assert.match(filled.impact.difference.action, /浮桥闸/);
  assert.match(filled.impact.difference.kept, /浮桥升起/);
  assert.match(filled.impact.difference.removed, /无法执行/);

  const empty = await generateRoom({ index: 1, seed: 781045, remembered: { field: 'power', value: 0 } });
  assert.match(empty.impact.difference.action, /充电器/);
  assert.match(empty.impact.difference.kept, /已校准/);
  assert.match(empty.impact.difference.removed, /已归零/);
});

test('规则错误、无解和无影响的草案会被拒绝', () => {
  const fact = { field: 'water', value: 3 };
  const bad = buildDraft({ index: 1, seed: 31005 });
  bad.objects[0].at = bad.start;
  assert.throws(() => validateRoom(bad), /重叠/);
  const unreachable = buildDraft({ index: 3, seed: 31005, iceDuration: 2 });
  assert.throws(() => checkDraft(unreachable, fact), /找不到通关路径/);
  const noImpact = buildDraft({ index: 1, seed: 31005 });
  noImpact.exit.when = [];
  assert.throws(() => checkDraft(noImpact, fact), /同一条解法/);
});

test('模型连续给坏草案时回退到内置生成器', async () => {
  const received = [];
  const result = await generateRoom({ index: 3, seed: 31005, remembered: { field: 'water', value: 3 } }, {
    provider: {
      draft(context) {
        received.push(context.feedback);
        return buildDraft({ index: 3, seed: 31005, iceDuration: 1 });
      }
    }
  });
  assert.match(received[1], /找不到通关路径/);
  assert.equal(result.source, 'offline');
  assert.deepEqual(result.attempts.map(attempt => attempt.accepted), [false, false, true]);
});
