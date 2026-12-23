// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. The demo runs only in a disposable offline profile.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {loomRun} from '../app/web/offline-demo.mjs';

const run=loomRun(),out='work/loom-ui';
const [loom,ab,b,bc,gate]=run.room.objects.filter(o=>o.actions.length);
const other=['','demo/echo/','demo/depot/','demo/balance/'].flatMap(p=>[p+SAVE_KEY,p+BACKUP_KEY]);
const calls=[],server=createGameServer({provider:{}}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
let page;
try{
  await mkdir(out,{recursive:true});
  page=await ownedBrowser();
  const {click,select,capture,evaluate,command}=page;
  const frames=()=>evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  const state=()=>evaluate('JSON.parse(localStorage.getItem("demo/loom/'+SAVE_KEY+'")).current');
  const ready=()=>poll(()=>evaluate('Boolean(document.querySelector("#room-title")?.textContent)'),'No room');
  const lights=kind=>evaluate('document.querySelector(\'#loom-guide [data-pattern="'+kind+'"]\')?.dataset.bits??null');
  const choose=async o=>{await click('#map-markers [data-object-id="'+o.id+'"]');await frames()};
  const settle=async()=>{await frames();await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walking')};
  const apply=async()=>{
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click('#inspection-action');await settle();
    }
    await click('#inspection-action');await frames();
  };
  const use=async o=>{await choose(o);await apply()};
  async function size(width,height){
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
    await frames();
    const metrics=await evaluate(`(()=>{
      const strip=document.querySelector('#loom-guide'),doc=document.documentElement;
      return {shown:strip.checkVisibility(),fits:strip.scrollWidth<=strip.clientWidth+1,
        lights:[...strip.querySelectorAll('[data-pattern]')].every(g=>g.scrollWidth<=g.clientWidth+1),
        page:doc.scrollWidth<=innerWidth+1,desktop:innerWidth<800||doc.scrollHeight<=innerHeight+1};
    })()`);
    assert(Object.values(metrics).every(Boolean),width+' '+JSON.stringify(metrics));
  }
  await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?demo=loom'});await ready();
  assert.equal(await evaluate('document.querySelector("#room-title").textContent'),run.room.title);
  await evaluate('for(const key of '+JSON.stringify(other)+')localStorage.setItem(key,"reserved")');
  for(const lang of ['zh-CN','en']){
    const rich=lang==='en';
    if(rich){
      await click('#new-game');await click('#restart-dialog [value=confirm]');
      await poll(async()=> (await state()).turn===0,'No new demo');
    }
    await select('#language',lang);
    assert.equal(await lights('now'),'000');
    assert.equal(await lights('base'),'100');
    await choose(ab);
    assert.equal(await lights('next'),'110');
    await apply();
    assert.equal(await lights('now'),'110');
    await click('#undo-turn');await frames();
    assert.equal(await lights('now'),'000');
    await use(ab);await use(b);
    assert.equal(await lights('now'),'100');
    await use(loom);
    assert.equal(await lights('base'),null);
    assert.equal(await lights('water'),'010');
    assert.equal(await lights('power'),'101');
    const stamped=await state();
    await command('Page.reload');await ready();
    assert.deepEqual(await state(),stamped);
    await choose(rich?bc:ab);
    assert.equal(await lights('next'),rich?'111':'010');
    for(const theme of ['forest','paper','graphite']){
      await select('#theme',theme);
      for(const [w,h] of [[320,568],[390,844],[1024,576],[1366,768]])await size(w,h);
    }
    await select('#theme',rich?'graphite':'paper');await size(1440,900);
    await capture(out+'/'+lang+'.png');
    await apply();if(rich)await use(b);
    assert.equal(await lights('now'),rich?'101':'010');
    await use(gate);
    assert.equal(await lights('now'),null);
    await click('#map-markers [data-kind=exit]');await frames();await click('#inspection-action');await settle();
    const done=await state();assert(done.won);
    assert.deepEqual([done.values.water,done.values.power],rich?[1,3]:[3,1]);
    await click('#open-memory');
    const target=await evaluate('document.querySelector("#memory-choices [data-fact=resource_power]").textContent');
    assert.match(target,rich?/Timed challenge/:/双路换向/);
    await click('#memory-sheet-close');
    console.log('PASS',lang,'turns',done.turn,'charge',done.values.power);
  }
  for(const key of other)assert.equal(await evaluate('localStorage.getItem('+JSON.stringify(key)+')'),'reserved');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS 24 theme/locale/sizes, both finishes, undo, reload, next challenge, independent saves and no API calls');
}finally{await page?.close();server.close()}
