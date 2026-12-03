import test from 'node:test';
import assert from 'node:assert/strict';
import {paintDevice} from '../app/web/visuals.mjs';
import {ASSET_PALETTE} from '../app/game/schema.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {makeState} from '../app/game/engine.mjs';
import {factRoom,deviceRecipe} from './helpers/facts-fixtures.mjs';
const themes=await import('../app/web/themes.mjs').catch(()=>({}));
test('whole-scene themes validate saved preferences and read without writing game state',()=>{
  assert.deepEqual(themes.THEME_IDS,['forest','graphite','paper']);
  const reads=[];const storage={getItem:key=>{reads.push(key);return 'paper'},setItem(){throw new Error('read only')}};
  assert.equal(themes.readTheme(storage),'paper');assert.deepEqual(reads,[themes.THEME_KEY]);
  assert.equal(themes.readTheme({getItem:()=>'<unknown>'}),'graphite');
  assert.equal(themes.readTheme({getItem(){throw Error('blocked')}}),'graphite');
});
test('theme controller changes only its preference, still applies when storage fails',()=>{
  const writes=[],root={dataset:{}},changes=[];
  const controller=themes.createThemeController({storage:{getItem:()=>null,setItem:(...args)=>writes.push(args)},document:{documentElement:root},onChange:id=>changes.push(id)});
  assert.equal(controller.current(),'graphite');assert.equal(writes.length,0);
  controller.set('paper');assert.equal(root.dataset.theme,'paper');assert.deepEqual(writes,[[themes.THEME_KEY,'paper']]);assert.deepEqual(changes,['paper']);
  controller.set('not-a-theme');assert.equal(controller.current(),'paper');
  const blocked=themes.createThemeController({storage:{getItem(){throw Error()},setItem(){throw Error()}},document:{documentElement:root}});
  blocked.set('forest');assert.equal(blocked.current(),'forest');assert.equal(blocked.saved(),false);
});
test('scene themes keep alpha and distinct generated palette roles without mutating recipes',()=>{
  for(const theme of ['forest','graphite','paper']){
    assert.equal(themes.resolveSceneColor('#283e3422',theme).slice(-2),'22');
    const palette=Object.values(ASSET_PALETTE).map(color=>themes.resolveSceneColor(color,theme));
    assert.equal(new Set(palette).size,palette.length);
  }
  assert.equal(themes.resolveSceneColor('#283e34','forest'),'#283e34');
  assert.notEqual(themes.resolveSceneColor('#283e34','paper'),'#283e34');
  assert.equal(themes.resolveSceneColor('transparent','paper'),'transparent');
});
function strokes(room,object,values,theme){const rows=[];const ctx=new Proxy({},{get:(_,key)=>(...args)=>rows.push([key,...args]),set:(_,key,value)=>{rows.push([key,value]);return true}});paintDevice(ctx,room,object,values,theme);return rows;}
for(const generated of [false,true])test('theme recolors '+(generated?'generated':'built-in')+' devices without changing geometry or actual states',()=>{
  const room=generated?factRoom():structuredClone(greenhouse),values=makeState(room).values;
  if(generated){room.assets={own_gauge:structuredClone(deviceRecipe)};room.objects[0]={...room.objects[0],kind:'own_gauge',visualWhen:[['bloom','=',1]]};}
  const object=room.objects[0],before=JSON.stringify({room,values});
  const forest=strokes(room,object,values,'forest'),paper=strokes(room,object,values,'paper');
  assert.notDeepEqual(forest,paper);
  const geometry=rows=>rows.filter(([key])=>!['fillStyle','strokeStyle','shadowColor'].includes(key));
  assert.deepEqual(geometry(forest),geometry(paper));
  const active=strokes(room,object,{...values,bloom:1,water:3,power:3},'paper');
  if(generated)assert.notDeepEqual(paper,active);
  assert.equal(JSON.stringify({room,values}),before);
});
