// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeState, replay, testConditions } from '../app/game/engine.mjs';
import { checkDraft, generateRoom } from '../app/game/harness.mjs';
import { buildDraft } from '../app/game/rooms.mjs';
import { ASSET_PALETTE, assetFingerprint, mergeAssetLibrary, validateRoom } from '../app/game/schema.mjs';
import { paintBoard } from '../app/web/visuals.mjs';

const seed = 781045;
const fullWater = { field: 'water', value: 3 };
const fullPower = { field: 'power', value: 3 };

test('同一起点的两条路线分别需要升桥和切换供电', async () => {
  const bridge = await generateRoom({ index: 1, seed, remembered: fullWater });
  const power = await generateRoom({ index: 1, seed, remembered: fullPower });
  assert.equal(bridge.room.technique, 'bridge');
  assert.equal(power.room.technique, 'switchyard');
  assert.notDeepEqual(bridge.room.grid, power.room.grid);
  assert.equal(bridge.assetProof[0].opensCrossing, true);
  assert.match(bridge.impact.difference.action, /浮桥闸/);
  const operations = power.solution.filter(action => action.type === 'interact').map(action => action.id);
  assert.deepEqual(operations, ['selector', 'latch', 'selector', 'exit_relay']);
  assert.equal(replay(power.room, power.solution, fullPower).state.values.power, 0);
  assert.equal(replay(power.room, power.solution).state.won, false);
  const alternative = structuredClone(power.room);
  for (const object of alternative.objects) {
    if (object.id === 'selector') continue;
    for (const action of object.actions) {
      for (const condition of action.when) {
        if (condition[0] === 'route') condition[1] = condition[2] === 0 ? '<=' : '>=';
      }
    }
  }
  assert.equal(checkDraft(alternative, fullPower).room.technique, 'switchyard');
});

test('已验证的装置进入素材库，后续关卡复用它并继续扩展', async () => {
  const first = await generateRoom({ index: 1, seed, remembered: fullWater });
  const library = mergeAssetLibrary({}, first.room.assets);
  const reused = await generateRoom({ index: 2, seed, remembered: fullWater, library, recent: [first.signature] });
  assert.equal(reused.assetProof[0].mode, 'reused');
  assert.deepEqual(reused.room.assets, library);
  assert.equal(reused.solution.some(action => action.id === 'latch'), true);
  const expanded = await generateRoom({ index: 4, seed, remembered: fullWater, library,
    recent: [first.signature, reused.signature] });
  assert.equal(expanded.assetProof[0].mode, 'new');
  assert.notEqual(assetFingerprint(Object.values(expanded.room.assets)[0]), assetFingerprint(Object.values(library)[0]));
  assert.equal(Object.keys(mergeAssetLibrary(library, expanded.room.assets)).length, 2);
});

test('配方的两种状态要可见，还须在解法中真正切换', () => {
  const original = buildDraft({ index: 1, seed, remembered: fullWater });
  const invalid = structuredClone(original);
  const kind = Object.keys(invalid.assets)[0];
  invalid.assets[kind].active = invalid.assets[kind].idle;
  assert.throws(() => validateRoom(invalid), /变化太小/);
  const outside = structuredClone(original);
  outside.assets[kind].idle[0][1] = 59;
  assert.throws(() => validateRoom(outside), /超出/);
  const unused = structuredClone(original);
  unused.objects.find(object => object.kind === kind).visualWhen = [['deck', '>=', 0]];
  assert.throws(() => checkDraft(unused, fullWater), /改变它的显示状态/);
});

test('浏览器的画法使用装置数据和同一个浮桥状态', async context => {
  const { room, solution, assetProof } = await generateRoom({ index: 1, seed, remembered: fullWater });
  const after = replay(room, solution.slice(0, assetProof[0].step), fullWater).state;
  const before = makeState(room, fullWater);
  assert.equal(testConditions(room.water, before.values), false);
  assert.equal(testConditions(room.water, after.values), true);
  const recipe = room.assets[assetProof[0].kind];
  const capture = (state, layers) => {
    const used = [];
    const ctx = new Proxy({}, {
      get(target, name) {
        if (name === 'fillRect') return (...geometry) => used.push([geometry, target.fillStyle]);
        if (name === 'fillText') return (...text) => used.push(text);
        return target[name] ?? (() => {});
      }
    });
    paintBoard({ getContext: () => ctx, getBoundingClientRect: () => ({ width: 528, height: 336 }) }, room, state);
    for (const [shape, ...layer] of layers) {
      if (shape !== 'rect') continue;
      const color = ASSET_PALETTE[layer.pop()];
      assert.ok(used.some(command => JSON.stringify(command) === JSON.stringify([layer, color])));
    }
    return used;
  };
  Object.defineProperty(globalThis, 'window', { value: { devicePixelRatio: 1 }, configurable: true });
  context.after(() => { delete globalThis.window; });
  const idle = capture(before, recipe.idle);
  const active = capture(after, recipe.active);
  assert.notDeepEqual(idle, active);
  assert.ok(active.some(command => command[0] === String(after.values.deck)));
});
