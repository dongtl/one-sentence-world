// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Isolated profile, offline fixture and loopback only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {createGameServer} from '../server.mjs';
import {tideRun} from '../app/web/offline-demo.mjs';
import {SAVE_KEY} from '../app/web/saves.mjs';

const sample=tideRun();
const [splitter,wheel,gate]=sample.room.objects.filter(o=>o.actions.length);
const key='demo/tide/'+SAVE_KEY,out='work/branch-ui';
const others=[SAVE_KEY,...['depot','balance','echo','loom'].map(id=>'demo/'+id+'/'+SAVE_KEY)];
const calls=[],server=createGameServer({provider:{}}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
let page;
try{
  await mkdir(out,{recursive:true});
  page=await ownedBrowser();
  const {click,select,command,evaluate,capture}=page;
  const ready=()=>poll(()=>evaluate('Boolean(document.querySelector("#room-title")?.textContent)'),'Room not ready');
  const frames=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const state=()=>evaluate('JSON.parse(localStorage.getItem("'+key+'")).current');
  const text=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').textContent');
  const card=field=>'#memory-choices [data-fact=resource_'+field+']';
  const settle=async()=>{await frames();await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walking')};
  const use=async device=>{
    await click('#map-markers [data-object-id="'+device.id+'"]');await frames();
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click('#inspection-action');await settle();
    }
    await click('#inspection-action');await frames();
  };
  const size=async(width,height)=>{
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
    await frames();
    const fits=await evaluate(`(()=>{
      const sheet=document.querySelector('#memory-sheet');
      return sheet.open&&sheet.scrollWidth<=sheet.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1&&
        [...sheet.querySelectorAll('button[data-fact]')].every(b=>b.checkVisibility()&&
          b.scrollWidth<=b.clientWidth+1&&b.scrollHeight<=b.clientHeight+1);
    })()`);
    assert(fits,'Clipped reset choices at '+width+' x '+height);
  };
  await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?demo=tide'});await ready();
  await evaluate('for(const k of '+JSON.stringify(others)+')localStorage.setItem(k,"reserved")');
  for(const lang of ['zh-CN','en']){
    const electric=lang==='en',field=electric?'power':'water';
    if(electric){
      await click('#new-game');await click('#restart-dialog [value=confirm]');
      await poll(async()=> (await state()).turn===0,'No new demo');
    }
    await select('#language',lang);
    const launch=electric?/water or charge/i:/留水或留电/;
    assert.doesNotMatch(await text('#open-memory'),launch);
    await use(splitter);
    assert.match(await text('#open-memory'),launch);
    await click('#undo-turn');await frames();
    assert.doesNotMatch(await text('#open-memory'),launch);
    await use(splitter);
    const prepared=await state();
    await command('Page.reload');await ready();
    assert.deepEqual(await state(),prepared);
    await click('#open-memory');await frames();
    const left=await text(card('water')),right=await text(card('power'));
    assert.match(left,electric?/3 operations.*2 water.*0 charge/i:/3 次操作.*水 2.*电 0/);
    assert.match(right,electric?/4 operations.*0 water.*2 charge/i:/4 次操作.*水 0.*电 2/);
    const meters=await evaluate(`[...document.querySelectorAll('#memory-choices .finish-meters .segments')].map(m=>{
      if(m.children.length!==3||!m.checkVisibility())throw Error('Missing reserve meter');
      return m.querySelectorAll('.filled').length;
    })`);
    assert.deepEqual(meters,[2,0,0,2]);
    assert.match(await text('#memory-choices [data-type=boolean]'),electric?/both resources/i:/水电/);
    assert(!left.includes('分潮机')&&!right.includes('Reversible wheel'));
    for(const theme of ['forest','graphite','paper']){
      await select('#theme',theme);
      for(const [width,height] of [[320,568],[390,844],[1024,576],[1366,768]])await size(width,height);
    }
    await select('#theme',electric?'graphite':'paper');
    await size(390,844);await capture(out+'/'+lang+'-phone.png');
    await size(1366,768);await capture(out+'/'+lang+'.png');
    await click('#memory-choices [data-type=boolean]');
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No device confirmation');
    assert.match(await text('#preview-consequence'),electric?/cannot win/i:/无法通关/);
    await click('#memory-dialog [value=edit]');
    await poll(()=>evaluate('!document.querySelector("#memory-dialog").open&&document.activeElement.id==="memory-phrase"'),'Edit failed');
    assert.deepEqual(await state(),prepared);
    await click(card(field));
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No confirmation');
    assert.match(await text('#preview-consequence'),electric?/4 operations.*2 charge/i:/3 次操作.*水 2/);
    assert.doesNotMatch(await text('#preview-consequence'),/cannot win|无法通关/i);
    await click('#preview-confirm');
    await poll(async()=> (await state()).turn===0,'Reset did not apply');
    const reset=await state();
    assert.equal(reset.values[field],prepared.values[field]);
    assert.doesNotMatch(await text('#open-memory'),launch);
    await command('Page.reload');await ready();
    assert.deepEqual(await state(),reset);
    for(const device of electric?[wheel,splitter,wheel,gate]:[splitter,wheel,gate])await use(device);
    await click('#map-markers [data-kind=exit]');await frames();await click('#inspection-action');await settle();
    const done=await state();
    assert(done.won);
    assert.deepEqual([done.values.water,done.values.power],electric?[0,2]:[2,0]);
    await click('#open-memory');
    assert.doesNotMatch(await text(card(field)),electric?/4 operations/i:/3 次操作/);
    assert.equal(await evaluate('document.querySelectorAll("#memory-choices .finish-meters").length'),0);
    await click('#memory-sheet-close');
    console.log('PASS',lang,field,'finished',done.values.water,done.values.power);
  }
  for(const k of others)assert.equal(await evaluate('localStorage.getItem('+JSON.stringify(k)+')'),'reserved');
  assert.deepEqual(page.errors,[]);assert.deepEqual(calls,[]);
  console.log('PASS 24 combinations, both exits, undo, two reloads, independent saves and no API calls');
}finally{await page?.close();server.close()}
