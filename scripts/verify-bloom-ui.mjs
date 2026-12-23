// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Temporary profile, isolated saves and loopback only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {createGameServer} from '../server.mjs';
import {gardenRun,pollenRun,winterRun} from '../app/web/offline-demo.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';

const output='work/bloom-ui',calls=[];
const server=createGameServer({provider:{}}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
let page;
try{
  await mkdir(output,{recursive:true});
  page=await ownedBrowser();
  const {click,select,evaluate,command,capture}=page;
  const ready=()=>poll(()=>evaluate('!!document.querySelector("#room-title")?.textContent'),'Room did not render');
  const frame=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const read=id=>evaluate('document.querySelector('+JSON.stringify(id)+')?.innerText');
  const open=async name=>{
    await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?demo='+name});
    await ready();await frame();
  };
  const key=name=>'demo/'+name+'/'+SAVE_KEY;
  const saved=name=>evaluate('JSON.parse(localStorage.getItem('+JSON.stringify(key(name))+'))');
  const reload=async()=>{await command('Page.reload');await ready();await frame()};
  const settle=async()=>{await frame();await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Still walking')};
  const preview=async id=>{
    await click('#memory-choices [data-fact="'+id+'"]');
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Missing fact preview');
    return read('#preview-consequence');
  };
  const dims=async(width,height)=>{
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});await frame();
    const fits=await evaluate(`(()=>{
      const bar=document.querySelector('#bloom-guide');
      return bar?.checkVisibility()&&bar.scrollWidth<=bar.clientWidth+1&&bar.children.length===3&&
        [...bar.children].every(n=>n.scrollWidth<=n.clientWidth+1)&&document.querySelector('.map-viewport').clientHeight>=130&&
        document.documentElement.scrollWidth<=innerWidth+1&&(innerWidth<1000||document.documentElement.scrollHeight<=innerHeight+1);
    })()`);
    assert(fits,'Clipped map or flower status at '+width+'x'+height);
  };
  await open('garden');
  for(const k of [SAVE_KEY,BACKUP_KEY])await evaluate('localStorage.setItem('+JSON.stringify(k)+',"reserved")');
  for(const [name,seed,make] of [['pollen',20261204,pollenRun],['winter',29011,winterRun]]){
    const timed=name==='pollen',example=await make(),garden=gardenRun(seed);
    garden.current=replay(garden.room,findPlayableSolution(garden.room,garden.startFact).actions,garden.startFact).state;
    const flower=garden.verification.factProof.next.definitionId;
    await open('garden');
    await evaluate('localStorage.setItem('+JSON.stringify(key('garden'))+','+JSON.stringify(JSON.stringify(garden))+')');
    await reload();
    for(const lang of ['zh-CN','en']){
      const en=lang==='en',promise=timed?(en?/pollen/i:/采粉/):(en?/seed/i:/留种|种子/);
      await select('#language',lang);await click('#open-memory');await frame();
      assert.match(await read('#memory-choices [data-fact="'+flower+'"]'),promise);
      assert.match(await preview(flower),promise);
      if(!en){await click('#memory-dialog [value=edit]');await frame();await click('#memory-sheet-close');await frame()}
      else{
        await click('#preview-confirm');
        await poll(async()=> (await saved('garden'))?.index===2,'Failed to advance from garden');
        assert.equal((await saved('garden')).verification.quality.bloomRoute,timed?'timed':'reset');
      }
    }
    await open(name);
    const devices=example.room.objects.filter(o=>o.actions.length);
    const use=async i=>{
      await click('#map-markers [data-object-id="'+devices[i].id+'"]');await frame();
      if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
        await click('#inspection-action');await settle();
      }
      assert(!await evaluate('document.querySelector("#inspection-action").disabled'),'Cannot use '+devices[i].label);
      await click('#inspection-action');await settle();
    };
    for(const lang of ['zh-CN','en']){
      const en=lang==='en';
      if(en){await click('#new-game');await click('#restart-dialog [value=confirm]');await frame()}
      await select('#language',lang);
      await use(0);
      const initial=(await saved(name)).current;
      await reload();assert.deepEqual((await saved(name)).current,initial);
      for(const theme of ['forest','graphite','paper']){
        await select('#theme',theme);
        for(const size of [[320,568],[390,844],[1024,576],[1366,768],[1910,915]])await dims(...size);
      }
      await select('#theme',en?'graphite':'paper');await dims(1366,768);
      if(timed){
        const timer=example.room.timers[0];
        for(let i=0;i<initial.values[timer];i++)await click('#wait-turn');
        await frame();assert.match(await read('#bloom-guide'),en?/gather/i:/采粉/);
        await use(0);await use(en?2:1);
        await capture(output+'/'+lang+'.png');
        if(en)await use(0);
        await use(en?1:2);await use(3);await use(4);
      }else{
        await use(1);await click('#open-memory');await frame();
        for(const id of ['resource_power','resource_water']){
          assert.match(await preview(id),en?/cannot win/i:/无法通关/);
          await click('#memory-dialog [value=edit]');await frame();
        }
        const stored=example.verification.factProof.next.definitionId;
        const good=await preview(stored);
        assert.doesNotMatch(good,/cannot win|无法通关/i);
        assert.match(good,en?/spring/i:/开春/);
        await click('#preview-confirm');await poll(async()=>!!(await saved(name)).resetRecord,'Reset failed');
        await reload();assert.match(await read('#bloom-guide'),en?/spring/i:/开春/);
        await capture(output+'/'+lang+'-winter.png');
        if(en)await use(2);
        await use(3);await use(4);
      }
      if(!(await saved(name)).current.won){
        await click('#map-markers [data-kind=exit]');await frame();await click('#inspection-action');await settle();
      }
      const end=(await saved(name)).current;
      assert(end.won);assert.deepEqual([end.values.water,end.values.power],timed?(en?[0,2]:[2,0]):(en?[1,0]:[0,example.room.fields.power.start]));
      console.log('PASS',lang,name,end.values.water,end.values.power);
    }
  }
  for(const k of [SAVE_KEY,BACKUP_KEY])assert.equal(await evaluate('localStorage.getItem('+JSON.stringify(k)+')'),'reserved');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS both garden previews and real transitions, 60 layouts, expiry, winter reset, reload, four victories.');
}finally{try{await page?.close()}finally{server.close()}}
