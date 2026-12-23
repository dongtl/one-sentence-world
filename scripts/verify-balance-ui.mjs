// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Private profile and ephemeral offline server only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';

const out='work/tide-ui';
await mkdir(out,{recursive:true});
const calls=[],server=createGameServer({provider:{}}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const base='http://127.0.0.1:'+server.address().port;
let page;
try{
  page=await ownedBrowser();
  const {evaluate,command,select,click,capture}=page;
  const frames=()=>evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  const ready=()=>poll(()=>evaluate('Boolean(document.querySelector("#room-title")?.textContent)'),'No room title');
  const snapshot=()=>evaluate('JSON.parse(localStorage.getItem("demo/balance/'+SAVE_KEY+'"))');
  const sentinels=[SAVE_KEY,BACKUP_KEY,'demo/depot/'+SAVE_KEY];
  await command('Page.navigate',{url:base+'/?demo=depot'});await ready();
  await evaluate('for(const k of '+JSON.stringify(sentinels)+')localStorage.setItem(k,"reserved")');
  await command('Page.navigate',{url:base+'/?demo=balance'});await ready();
  await select('#language','zh-CN');
  assert.equal(await evaluate('document.querySelector("#room-title").textContent'),'潮汐天平');
  async function size(width,height){
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
    await frames();
    const data=await evaluate(`(()=>{
      const n=document.querySelector('#counter-meter'),r=n.getBoundingClientRect();
      return {visible:n.checkVisibility(),width:n.scrollWidth<=n.clientWidth+1,fit:r.left>=0&&r.right<=innerWidth+1,
        page:document.documentElement.scrollWidth<=innerWidth,desktop:innerWidth<800||document.documentElement.scrollHeight<=innerHeight+1};
    })()`);
    assert(Object.values(data).every(Boolean),width+' '+JSON.stringify(data));
  }
  const readDial=()=>evaluate(`[...document.querySelectorAll('#counter-meter [data-position]')].filter(e=>e.dataset.position!=='').map(e=>[e.dataset.position,Number(e.textContent)])`);
  const settle=()=>poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walk in progress');
  const marker=key=>'#map-markers [data-object-id="o_c29n8_1_'+key+'"]';
  async function approach(key){
    await click(marker(key));await frames();
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click('#inspection-action');await settle();
    }
  }
  async function operate(key){
    await approach(key);
    assert(await evaluate('document.querySelector("#inspection-action").checkVisibility()'),'No operation on '+key);
    await click('#inspection-action');await frames();
  }
  for(const lang of ['zh-CN','en']){
    const save=lang==='en';
    if(save){
      await click('#new-game');await click('#restart-dialog [value=confirm]');
      await poll(async()=> (await snapshot()).current.turn===0,'No demo restart');
    }
    await select('#language',lang);
    for(const theme of ['forest','paper','graphite']){
      await select('#theme',theme);
      for(const [w,h] of [[320,568],[390,844],[1024,576],[1366,768]])await size(w,h);
    }
    await select('#theme',save?'paper':'graphite');await size(1440,900);
    await operate(0);
    assert.deepEqual(await readDial(),[['now',0],['next',2]]);
    await operate(0);assert.deepEqual(await readDial(),[['now',2],['next',4]]);
    await operate(0);assert.deepEqual(await readDial(),[['now',4]]);
    assert.match(await evaluate('document.querySelector("#operation-forecast").textContent'),
      save?/Gear lever.*[−-]3/:/绞盘换向杆.*[−-]3/);
    await click('#undo-turn');await frames();assert.deepEqual(await readDial(),[['now',2],['next',4]]);
    await operate(0);await command('Page.reload');await ready();
    assert.deepEqual(await readDial(),[['now',4]]);
    await operate(1);await approach(0);
    assert.deepEqual(await readDial(),[['next',1],['now',4]]);
    await capture(out+'/scales-'+lang+'.png');
    await operate(0);assert.deepEqual(await readDial(),[['now',1]]);
    await operate(0);
    if(save){await operate(1);await operate(0);await operate(0);assert.deepEqual(await readDial(),[['now',5]])}
    await operate(2);
    await click('#map-markers [data-kind=exit]');await click('#inspection-action');await settle();
    const final=await snapshot();assert(final.current.won);
    assert.equal(final.current.values.power,save?3:1);
    console.log('PASS',lang,'battery',final.current.values.power,'turns',final.current.turn);
  }
  for(const k of sentinels)assert.equal(await evaluate('localStorage.getItem('+JSON.stringify(k)+')'),'reserved');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS separate saves, no API calls, both routes, undo and reload, 24 layout combinations');
}finally{await page?.close();server.close()}
