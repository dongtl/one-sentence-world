// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Own isolated offline demo and temporary profile.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {createGameServer} from '../server.mjs';
import {pollenRun} from '../app/web/offline-demo.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {hintFor} from '../app/game/assistance.mjs';

const output='work/identity-ui',calls=[];
const server=createGameServer({provider:{}}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
let page;
try{
  await mkdir(output,{recursive:true});
  page=await ownedBrowser();
  const {click,select,evaluate,command,capture}=page;
  const frame=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const read=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+')?.textContent');
  const ready=async()=>{await poll(()=>read('#room-title'),'Missing room');await frame()};
  const resolved=async()=>{await poll(()=>evaluate('document.querySelector("#hint-text").dataset.state==="ready"'),'Missing hint');await frame()};
  const key=JSON.stringify('demo/pollen/'+SAVE_KEY);
  const raw=()=>evaluate('localStorage.getItem('+key+')');
  const dims=async(width,height)=>{
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=800});await frame();
  };
  const inspect=async()=>{
    const {x,y,hit}=await evaluate(`(()=>{
      const b=document.querySelector('#inspect-hint'),r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      return {x,y,hit:document.elementFromPoint(x,y)===b&&r.top>=0&&r.bottom<=innerHeight};
    })()`);
    assert(hit,'Hint control clipped or covered');
    for(const type of ['mousePressed','mouseReleased'])await command('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
    await frame();
  };
  await dims(1366,768);
  await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?demo=pollen'});
  await ready();
  for(const k of [SAVE_KEY,BACKUP_KEY])await evaluate('localStorage.setItem('+JSON.stringify(k)+',"reserved")');
  const demo=await pollenRun();
  const marker=n=>'#map-markers .map-marker:nth-child('+n+')';
  const numbers=async()=>{
    const rows=await evaluate(`Array.from(document.querySelectorAll('#map-markers button'),(m,i)=>{
      const entry=document.querySelectorAll('#device-catalog button')[i];
      return {title:m.title,aria:m.getAttribute('aria-label'),key:m.dataset.objectId,id:entry.dataset.objectId,
        tile:m.textContent,num:entry.querySelector('.device-number').textContent,label:entry.querySelector('.device-name').textContent};
    })`);
    assert.equal(rows.length,demo.room.objects.length+1);
    for(const [i,r] of rows.entries()){
      assert.equal(r.key,r.id);assert.equal(r.num,String(i+1));assert.equal(r.tile,r.num);
      assert.equal(r.aria,r.title);assert(r.title.includes(r.label)&&r.title.includes(r.num),r.title);
    }
  };
  await numbers();
  for(const locale of ['zh-CN','en']){
    const en=locale==='en';
    await dims(1366,768);
    await select('#language',locale);
    await select('#theme',en?'graphite':'paper');
    await click('#restart-room');await frame();
    await numbers();
    await click(marker(8));assert.equal(await read('#inspection-number'),'8');
    assert.equal(await read('#inspection-name'),en?'Exit':'出口');
    await click(marker(4));await frame();
    const before=await raw();
    await click('#request-hint');await resolved();
    assert(await evaluate('document.querySelector("#inspect-hint").hidden'));
    await click('#request-hint');await resolved();
    assert.equal(await read('#inspection-number'),'4','A hint changed the selection');
    assert.equal(await read('#inspect-hint'),en?'Inspect #3':'查看 3 号');
    assert.match(await read('#hint-text'),en?/#3 /:/3 号/);
    await capture(output+'/'+locale+'.png');
    for(const theme of ['forest','graphite','paper']){
      await select('#theme',theme);
      for(const [width,height] of [[320,568],[390,844],[1024,576],[1366,768],[1910,915]]){
        await dims(width,height);
        await click(marker(4));await frame();await inspect();
        assert(await evaluate(`(()=>{
          const box=document.querySelector('#feedback-content').getBoundingClientRect();
          const hint=document.querySelector('#hint-text').getBoundingClientRect();
          return hint.top>=box.top-1&&hint.bottom<=box.bottom+1;
        })()`),'Hint clipped after resize at '+width+'x'+height+' '+locale);
        assert.equal(await read('#inspection-number'),'3');
        assert.equal(await read('#inspection-name'),await read('#device-catalog .device-entry:nth-child(3) .device-name'));
        assert.equal(await evaluate('document.querySelector(".map-marker[aria-pressed=true]")?.dataset.objectId'),demo.startFact.definition.objectId);
        assert(await evaluate(`(()=>{
          const badge=document.querySelector('#inspection-number'),r=badge.getBoundingClientRect();
          return badge.checkVisibility()&&r.top>=0&&r.bottom<=innerHeight&&r.width>=18&&
            document.documentElement.scrollWidth<=innerWidth+1&&(innerWidth<=800||document.documentElement.scrollHeight<=innerHeight+1);
        })()`),'Clipped inspector or page at '+width+'x'+height);
        if(width===390&&theme==='forest')await capture(output+'/'+locale+'-small.png');
      }
    }
    assert.equal(await raw(),before,'Inspecting spent a turn or rewrote the save');
    await dims(1366,768);
    await click('#open-memory');await frame();
    await click('#memory-choices [data-fact="'+demo.startFact.definition.id+'"]');
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Missing preview');
    assert.match(await read('#preview-source'),en?/#3 /:/3 号/);
    await click('#memory-dialog [value=edit]');await frame();await click('#memory-sheet-close');await frame();
    await click('#inspection-action');
    await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Still walking');await resolved();
    const cleared=await evaluate('document.querySelector("#inspection-action").click();document.querySelector("#inspect-hint").hidden');
    assert(cleared,'Stale link while computing next move');await resolved();
    const state=JSON.parse(await raw()).current;
    const next=hintFor(demo.room,state,{locale,level:2});
    assert(next.target&&next.target!==demo.startFact.definition.objectId);
    assert.equal(await read('#inspection-number'),'3');
    await inspect();
    assert.equal(await evaluate('document.querySelector(".map-marker[aria-pressed=true]")?.dataset.objectId'),next.target);
    assert.deepEqual(JSON.parse(await raw()).current,state);
    await click('#restart-room');
    assert(await evaluate('document.querySelector("#inspect-hint").hidden'));
    console.log('PASS',locale,'15 layouts, selection, preview, moving hint target and restart');
  }
  // Reproduce the old dictionary ambiguity without migrating or rewriting it.
  const old=structuredClone(demo);
  old.room.objects[3].label=old.room.objects[2].label;
  const stored=JSON.stringify(old);
  await evaluate('localStorage.setItem('+key+','+JSON.stringify(stored)+')');
  await command('Page.reload');await ready();
  await click(marker(4));await click('#request-hint');await click('#request-hint');await resolved();
  for(const lang of ['zh-CN','en']){
    await select('#language',lang);await resolved();await numbers();
    await click(marker(4));await frame();
    const original=await read('#inspection-name');assert.equal(await read('#inspection-number'),'4');
    await inspect();assert.equal(await read('#inspection-name'),original);
    assert.equal(await read('#inspection-number'),'3');
    assert.equal(await raw(),stored);
  }
  for(const k of [SAVE_KEY,BACKUP_KEY])assert.equal(await evaluate('localStorage.getItem('+JSON.stringify(k)+')'),'reserved');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS bilingual legacy duplicate, save isolation and no API calls.');
}finally{try{await page?.close()}finally{server.close()}}
