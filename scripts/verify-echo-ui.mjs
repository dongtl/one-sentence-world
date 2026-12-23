// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Only the throwaway profile and an offline server.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {echoRun} from '../app/web/offline-demo.mjs';

const out='work/echo-ui',run=echoRun(),[pulse]=run.room.timers;
const keys=['','demo/depot/','demo/balance/'].flatMap(prefix=>[prefix+SAVE_KEY,prefix+BACKUP_KEY]);
const [beacon,antenna,light]=run.room.objects.filter(o=>o.actions.length);
const calls=[],server=createGameServer({provider:{}}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const base='http://127.0.0.1:'+server.address().port;
let page;
try{
  await mkdir(out,{recursive:true});
  page=await ownedBrowser();
  const {command,evaluate,click,select,capture}=page;
  const frames=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const ready=()=>poll(()=>evaluate('Boolean(document.querySelector("#room-title")?.textContent)'),'No room');
  const state=()=>evaluate('JSON.parse(localStorage.getItem("demo/echo/'+SAVE_KEY+'")).current');
  const clickAndWait=async selector=>{await click(selector);await frames()};
  const settle=()=>poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walking');
  const choose=o=>clickAndWait('#map-markers [data-object-id="'+o.id+'"]');
  const approach=async()=>{
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await clickAndWait('#inspection-action');await settle();
    }
  };
  const use=async o=>{await choose(o);await approach();await clickAndWait('#inspection-action')};
  const dial=()=>evaluate(`Object.fromEntries([...document.querySelectorAll('#counter-meter:not([hidden]) [data-position]')]
    .filter(x=>x.dataset.position).map(x=>[x.dataset.position,Number(x.textContent)]))`);
  async function size(width,height){
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
    await frames();
    const issues=await evaluate(`(()=>{
      const m=document.querySelector('#counter-meter'),r=m.getBoundingClientRect(),doc=document.documentElement;
      return {visible:m.checkVisibility(),fits:m.scrollWidth<=m.clientWidth+1&&r.right<=innerWidth+1,
        ticks:[...m.querySelectorAll('.counter-tick')].every(t=>t.scrollWidth<=t.clientWidth+1),
        page:doc.scrollWidth<=innerWidth+1,desktop:innerWidth<800||doc.scrollHeight<=innerHeight+1};
    })()`);
    assert(Object.values(issues).every(Boolean),width+' '+JSON.stringify(issues));
  }
  await command('Page.navigate',{url:base+'/?demo=echo'});await ready();
  await evaluate('for(const k of '+JSON.stringify(keys)+')localStorage.setItem(k,"reserved")');
  for(const lang of ['zh-CN','en']){
    const late=lang==='en';
    if(late){
      await click('#new-game');await click('#restart-dialog [value=confirm]');
      await poll(async()=> (await state()).turn===0,'No demo restart');
    }
    await select('#language',lang);
    assert.equal(await evaluate('document.querySelector("#room-title").textContent'),late?'Echo lighthouse':'回声灯塔');
    await use(beacon);
    const full=run.room.fields[pulse].max;
    assert.deepEqual(await dial(),{now:full});
    await choose(antenna);
    const planned=await dial();
    assert(planned.next>2&&planned.next<full);
    for(const theme of ['forest','paper','graphite']){
      await select('#theme',theme);
      for(const [w,h] of [[320,568],[390,844],[1024,576],[1366,768]])await size(w,h);
    }
    await select('#theme',late?'graphite':'paper');await size(1440,900);
    await approach();assert.equal((await state()).values[pulse],planned.next);
    await use(antenna);await choose(beacon);
    const back=await dial();assert.equal(back.next,2);
    await capture(out+'/echo-'+lang+'.png');
    await approach();
    assert.equal((await state()).values[pulse],2);
    await clickAndWait('#wait-turn');
    assert.deepEqual(await dial(),{now:1});
    if(late){
      await clickAndWait('#wait-turn');
      assert.equal((await state()).values[pulse],0);
      await use(antenna);await use(beacon);
      const retry=await state();
      assert.deepEqual([retry.values.water,retry.values.power,retry.values[pulse]],[1,3,full]);
      await use(antenna);await choose(beacon);await approach();
      while((await state()).values[pulse]>1)await clickAndWait('#wait-turn');
      await command('Page.reload');await ready();assert.deepEqual(await dial(),{now:1});
    }else{
      await clickAndWait('#undo-turn');assert.deepEqual(await dial(),{now:2});
    }
    await use(beacon);
    const caught=await state();assert.equal(caught.values[pulse],0);
    assert.equal(caught.values.power,late?3:1);
    await use(light);
    await clickAndWait('#map-markers [data-kind=exit]');await click('#inspection-action');await settle();
    const done=await state();assert(done.won);
    console.log('PASS',lang,'power',done.values.power,'turns',done.turn);
  }
  for(const k of keys)assert.equal(await evaluate('localStorage.getItem('+JSON.stringify(k)+')'),'reserved');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS 24 sizes/themes/locales, both prices, expiry, retry, undo, reload, isolated saves and no API calls');
}finally{await page?.close();server.close()}
