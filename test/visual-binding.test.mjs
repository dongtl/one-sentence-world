// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as visuals from '../app/web/visuals.mjs';
import {factRoom, deviceRecipe} from './helpers/facts-fixtures.mjs';
import {makeState} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {generateRoom} from '../app/game/harness.mjs';

function strokes(room,object,values) {
  assert.equal(typeof visuals.paintDevice,'function');
  const commands=[];
  const ctx=new Proxy({}, {get(target,key){return (...args)=>commands.push([key,...args]);},
    set(target,key,value){commands.push([key,value]);return true;}});
  visuals.paintDevice(ctx,room,object,values); return commands;
}
test('两株幼苗分别绑定自己的字段，实际绘图命令独立显示开花状态',()=>{
  const room=factRoom(); const [first,second]=room.objects.filter(object=>object.kind==='plant');
  const a={...makeState(room).values,bloom:1,other_bloom:0};
  assert.notDeepEqual(strokes(room,first,a),strokes(room,second,a));
  assert.deepEqual(strokes(room,first,a),strokes(room,second,{...a,other_bloom:1}));
});
test('自定义装置沿用同一份配方，在跨关后的同一事实值下产生相同绘图',async()=>{
  const room=factRoom(); room.assets={own_gauge:deviceRecipe};
  room.objects[0]={...room.objects[0],kind:'own_gauge',visualWhen:[['bloom','=',1]]};
  const state={...makeState(room),values:{...makeState(room).values,bloom:1}};
  const fact=captureFact(room,state,'flower_bloom');
  const level=await generateRoom({protocolVersion:2,index:2,seed:781045,remembered:fact});
  const original=room.objects.find(object=>object.id===fact.definition.objectId);
  const inherited=level.room.objects.find(object=>object.id===original.id);
  assert.deepEqual(strokes(room,original,state.values),strokes(level.room,inherited,makeState(level.room,fact).values));
});

test('水箱和水源的二值显示各读自己的绑定，自定义显示条件不能与显式绑定矛盾',async()=>{
  const {validateRoom}=await import('../app/game/schema.mjs');
  for(const kind of ['tank','source']){
    const raw=factRoom();raw.objects[0].kind=kind;raw.objects[1].kind=kind;
    const room=validateRoom(raw);const values={...makeState(room).values,bloom:1,other_bloom:0};
    assert.notDeepEqual(strokes(room,room.objects[0],values),strokes(room,room.objects[1],values),kind);
  }
  const level=await generateRoom({protocolVersion:2,index:1,seed:781045,
    remembered:captureFact(factRoom(),{...makeState(factRoom()),values:{...makeState(factRoom()).values,bloom:1}},'flower_bloom')});
  const bad=structuredClone(level.room);bad.fields.unrelated={start:0,max:1};
  bad.objects.find(object=>bad.assets[object.kind]).stateField='unrelated';
  assert.throws(()=>validateRoom(bad),/显示|绑定/u);
});
