// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Temporary profile, demo save and loopback mock only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {createGameServer} from '../server.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {ferryRun} from '../app/web/offline-demo.mjs';
import {findSolution,replay} from '../app/game/engine.mjs';
import {planWalk} from '../app/game/navigation.mjs';

const server=createGameServer({provider:{}}).listen(0,'127.0.0.1'),calls=[],output='work/tradeoff-ui';
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
let page;
try{
  await mkdir(output,{recursive:true});page=await ownedBrowser();
  const {click,select,evaluate,command,capture}=page;
  const frame=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const ready=async()=>{await poll(()=>evaluate('!!document.querySelector("#room-title")?.textContent'),'Missing room');await frame()};
  const key=JSON.stringify('demo/ferry/'+SAVE_KEY);
  const saved=()=>evaluate('localStorage.getItem('+key+')');
  const reload=async()=>{await command('Page.reload');await ready()};
  const read=id=>evaluate('document.getElementById("'+id+'").innerText');
  const visible=()=>evaluate('!!document.getElementById("compare-ferry")?.checkVisibility()');
  const resize=async(width,height)=>{
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=800});
    await frame();
  };
  const tap=async id=>{
    const point=await evaluate(`(()=>{
      const b=document.getElementById('${id}'),r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(b.contains(document.elementFromPoint(x,y)))return {x,y};
    })()`);
    assert(point,'Unreachable '+id);
    for(const type of ['mousePressed','mouseReleased'])await command('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
    await frame();
  };
  const use=async number=>{
    const id=JSON.parse(await saved()).room.objects[number-1].id;
    await click('#ferry-guide [data-object-id="'+id+'"]');await frame();
    assert.equal(await read('inspection-number'),String(number));
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click('#inspection-action');await frame();
      await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walk incomplete');
    }
    await click('#inspection-action');await frame();
  };
  const open=async()=>{
    await tap('compare-ferry');
    await poll(()=>evaluate('!!document.querySelector("#ferry-comparison[open] tbody")'),'No table');await frame();
    return evaluate('[...document.querySelectorAll("#ferry-comparison td")].map(c=>Number(c.textContent))');
  };
  const press=async key=>{
    for(const type of ['keyDown','keyUp'])await command('Input.dispatchKeyEvent',{key,type,windowsVirtualKeyCode:key==='Escape'?27:0});
    await frame();
  };
  await resize(1366,768);
  await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?demo=ferry'});await ready();
  for(const k of [SAVE_KEY,BACKUP_KEY])await evaluate('localStorage.setItem('+JSON.stringify(k)+',"reserved")');
  assert(!await visible());
  for(const locale of ['zh-CN','en']){
    const en=locale==='en';
    await select('#language',locale);await click('#restart-room');await frame();
    await use(en?4:3);assert(!await visible());
    if(en)await use(5);
    await use(en?7:6);
    assert(await visible(),'Missing comparison at the second job');
    await reload();assert(await visible());
    const before=await saved();
    for(const theme of ['forest','graphite','paper']){
      await select('#theme',theme);await frame();
      const counts=await open();
      assert.deepEqual(counts,en?[15,35,50,28,17,45]:[10,35,45,23,17,40]);
      const copy=await read('ferry-comparison');
      assert.match(copy,en?/offline/i:/内置/);assert.match(copy,en?/charge/i:/水/);
      assert.match(copy,en?/5 turns/i:/5 回合/);
      assert.match(copy,en?/other actions or detours/i:/换操作或绕路/);
      if(en)assert.doesNotMatch(copy,/[\u3400-\u9fff]/u);
      for(const [w,h] of [[320,568],[390,844],[1024,576],[1366,768],[1910,915]]){
        await resize(w,h);
        const ok=await evaluate(`(()=>{
          const d=document.getElementById('ferry-comparison'),r=d.getBoundingClientRect();
          return d.open&&r.bottom<=innerHeight&&r.top>=0&&d.scrollWidth<=d.clientWidth+1&&
            d.scrollHeight<=d.clientHeight+1&&document.documentElement.scrollWidth<=innerWidth+1;
        })()`);
        assert(ok,'Clipped '+[theme,w,h,locale]);
        if(theme===(en?'graphite':'paper')&&[390,1366].includes(w))await capture(output+'/'+locale+(w===390?'-phone':'')+'.png');
      }
      await resize(320,568);
      for(const key of ['.','e','r','ArrowUp'])await press(key);
      assert.equal(await saved(),before);
      if(theme==='forest')await press('Escape');else await tap('close-ferry-comparison');
      assert(await evaluate('!document.getElementById("ferry-comparison").open&&document.activeElement.id==="compare-ferry"'));
      await resize(1366,768);
    }
    assert.equal(await saved(),before);
    // A late result from a closed window must not replace the next one.
    await evaluate(`(()=>{
      const Native=window.Worker;
      window.Worker=class extends EventTarget{
        constructor(){super();window.Worker=Native;window.stale=this}
        postMessage(){} terminate(){this.stopped=true}
      };
      document.getElementById('compare-ferry').click();
    })()`);
    await press('Escape');
    await poll(()=>evaluate('!!stale.stopped'),'Worker survived close');
    await open();
    await evaluate('stale.dispatchEvent(new MessageEvent("message",{data:null}))');
    assert(await evaluate('!!document.querySelector("#ferry-comparison tbody")'));
    await tap('close-ferry-comparison');
    await use(5);assert(!await visible());
    await click('#undo-turn');await frame();assert(await visible());
    assert.notDeepEqual(await open(),en?[15,35,50,28,17,45]:[10,35,45,23,17,40]);
    await tap('close-ferry-comparison');
  }
  const install=async run=>{
    await evaluate('localStorage.setItem('+key+','+JSON.stringify(JSON.stringify(run))+')');await reload();
  };
  const other=ferryRun(),{room,startFact}=other;
  const route=findSolution({...room,exit:{...room.exit,when:[...room.exit.when,['power','=',2]]}},startFact).actions;
  other.current=replay(room,route.slice(0,route.findIndex(a=>a.id===room.objects[6].id)+1),startFact).state;
  await install(other);
  assert.deepEqual(await open(),[11,35,46,32,17,49]);
  assert.match(await read('ferry-comparison'),/3 turns/);
  await tap('close-ferry-comparison');
  // Allow the real worker's local pair through, withhold its final reply
  // and advance only the comparison timer. Reload restores the test realm.
  const originalSave=await saved();
  await evaluate(`(()=>{
    const delay=window.setTimeout;
    window.setTimeout=(fn,ms,...args)=>{
      if(ms===10000){window.expire=fn;return 0}
      return delay(fn,ms,...args);
    };
    window.Worker=class extends Worker {
      constructor(...args){
        super(...args);
        this.addEventListener('message',event=>{
          if(event.data?.type==='local')return;
          event.stopImmediatePropagation();window.withheld=true;
        });
      }
    };
  })()`);
  await tap('compare-ferry');
  await poll(()=>evaluate('!!window.withheld'),'No continuation to withhold');
  await evaluate('window.expire()');await frame();
  assert.deepEqual(await evaluate('[...document.querySelectorAll("#ferry-comparison td")].map(c=>Number(c.textContent))'),[11,32]);
  assert.match(await read('ferry-estimate'),/only this room/i);
  assert.equal(await saved(),originalSave);
  await tap('close-ferry-comparison');
  const different=ferryRun();
  const waterRoute=findSolution({...room,exit:{...room.exit,when:[...room.exit.when,['water','=',2]]}},startFact).actions;
  const first=replay(room,waterRoute.slice(0,waterRoute.findIndex(a=>a.id===room.objects[5].id)+1),startFact).state;
  different.current=planWalk(room,first,[7,3]).arrival;
  await install(different);const original=await saved();
  for(const lang of ['en','zh-CN']){
    await select('#language',lang);await resize(320,568);
    await evaluate('document.getElementById("compare-ferry").scrollIntoView({block:"center"})');await frame();
    assert.deepEqual(await open(),[8,35,43,19,17,36]);
    await tap('ferry-walk-mode');
    assert.match(await read('ferry-estimate'),lang==='en'?/5 turns/:/5 回合/);
    assert(await evaluate('document.getElementById("ferry-comparison").scrollHeight<=document.getElementById("ferry-comparison").clientHeight+1'));
    await tap('ferry-walk-mode');
    assert.match(await read('ferry-estimate'),lang==='en'?/7 turns/:/7 回合/);
    await tap('close-ferry-comparison');
    assert.equal(await saved(),original);
  }
  await resize(1366,768);await select('#language','en');
  other.puzzleHistory=[];await install(other);
  assert.deepEqual(await open(),[11,32]);
  await tap('close-ferry-comparison');
  await evaluate('window.Worker=class {constructor(){throw Error("unavailable")}}');
  await tap('compare-ferry');
  assert.match(await read('ferry-comparison'),/unavailable/i);
  await tap('close-ferry-comparison');
  for(const k of [SAVE_KEY,BACKUP_KEY])assert.equal(await evaluate('localStorage.getItem('+JSON.stringify(k)+')'),'reserved');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS 30 layouts, 2 loads, changed approach, keyboard, reload, undo, close, stale worker, local only, unavailable worker, isolated saves, no API calls.');
}finally{try{await page?.close()}finally{server.close()}}
