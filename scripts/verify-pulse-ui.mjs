// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Only an ephemeral server and an isolated test profile.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';

const output='work/pulse-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port;
const demoKey='demo/seedling/'+SAVE_KEY;
let page;
try{
  await mkdir(output,{recursive:true});
  page=await ownedBrowser();
  const {command,evaluate,select,click,capture}=page;
  const frame=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const read=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').innerText');
  const ready=async()=>{await poll(()=>evaluate('!!document.querySelector("#room-title")?.textContent'),'No room');await frame()};
  const storage=k=>evaluate('localStorage.getItem('+JSON.stringify(k)+')');
  const saved=async()=>JSON.parse(await storage(demoKey));
  const wait=async count=>{for(let i=0;i<count;i++)await click('#wait-turn');await frame()};
  const dimensions=async(width,height)=>{
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});await frame();
  };
  const phase=()=>evaluate('document.querySelector("#pulse-guide").dataset.phase');
  const power='#memory-choices [data-fact=resource_power]';
  const settle=async()=>{await frame();await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walking')};
  async function openRoom(){
    await poll(()=>evaluate('document.querySelector("#memory-sheet").open'),'No choice');
    await select('#director-mode','timed');assert.doesNotMatch(await read(power),/relay|中继/i);
    await select('#director-mode','auto');assert.match(await read(power),/relay|中继/i);
    await click(power);await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No preview');
    assert.match(await read('#preview-consequence'),/relay|中继/i);
    await click('#preview-confirm');await poll(async()=> (await saved())?.index===1,'Failed transition');await frame();
    assert.equal(await phase(),'start');
    return saved();
  }
  async function use(room,index,bar=true){
    const selector=(bar?'#pulse-guide':'#map-markers')+' [data-object-id="'+room.objects[index-1].id+'"]';
    await click(selector);await frame();
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click('#inspection-action');await settle();
    }
    assert(!await evaluate('document.querySelector("#inspection-action").disabled'),'Blocked station '+index);
    await click('#inspection-action');await settle();
  }
  await command('Page.navigate',{url:root+'/?demo=seedling'});await ready();
  await evaluate('localStorage.setItem('+JSON.stringify(SAVE_KEY)+',"campaign");localStorage.setItem('+JSON.stringify(BACKUP_KEY)+',"backup")');
  await dimensions(320,568);
  const {room,verification}=await openRoom();
  const {turns,direct,relay}=verification.quality.pulse,clock=room.timers[0];
  assert(await evaluate('!!document.querySelector("#pulse-guide button[data-object-id]")'));
  await use(room,3);
  assert.equal(await phase(),'live');
  for(const locale of ['zh-CN','en'])for(const theme of ['paper','forest','graphite']){
    await select('#theme',theme);await select('#language',locale);
    for(const [w,h] of [[320,568],[375,667],[390,844],[1024,576],[1366,768],[1910,915]]){
      await dimensions(w,h);
      const result=await evaluate(`(()=>{
        const bar=document.querySelector('#pulse-guide'),items=[...bar.querySelectorAll('button:not([hidden])')];
        const rect=bar.getBoundingClientRect(),canvas=document.querySelector('#board').getBoundingClientRect();
        return {visible:items.filter(b=>{
          const r=b.getBoundingClientRect();
          return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&b.scrollWidth<=b.clientWidth+1&&
            b.scrollHeight<=b.clientHeight+1&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }).length,fits:bar.scrollWidth<=bar.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,
          board:canvas.top>=rect.bottom-1&&canvas.bottom<=document.querySelector('#play-feedback').getBoundingClientRect().top+1&&canvas.width>200};
      })()`);
      assert.deepEqual(result,{visible:2,fits:true,board:true},[locale,theme,w,h,JSON.stringify(result)].join(' '));
      const guide=await read('#pulse-guide');
      assert.match(guide,locale==='en'?/walk \+ act/i:/含操作/);
      for(const n of [turns,direct.cost,relay.cost])assert(guide.includes(String(n)));
      if(w===1366&&theme===(locale==='en'?'graphite':'paper'))await capture(output+'/'+locale+'.png');
      if(w===375&&locale==='en'&&theme==='forest')await capture(output+'/phone.png');
    }
  }
  await dimensions(375,667);
  await wait(2);
  assert.match(await read('#pulse-guide'),/late/i);
  await wait(1);assert.equal(await phase(),'late');
  await click('#undo-turn');await frame();assert.equal(await phase(),'live');
  await wait(turns-2);assert.equal(await phase(),'retry');
  await use(room,3);await use(room,5);
  assert.equal(await phase(),'relay');
  const mid=(await saved()).current;
  assert.match(await read('#pulse-guide'),new RegExp('#6 · '+(mid.values[clock]-1)+' turns'));
  await command('Page.reload');await ready();
  assert.deepEqual((await saved()).current,mid);
  assert.equal(await phase(),'relay');
  assert(await evaluate('document.querySelector("#pulse-guide").getBoundingClientRect().bottom<innerHeight-96'));
  assert.equal(await evaluate('document.querySelector("#pulse-guide button:not([hidden])").dataset.objectId'),room.objects[5].id);
  await wait(mid.values[clock]);assert.equal(await phase(),'retry');
  await use(room,3);assert.equal(await phase(),'live');
  await dimensions(1280,720);
  assert.equal((await saved()).current.values.power,2);
  await click('#open-memory');await frame();await click(power);await frame();
  assert.match(await read('#preview-consequence'),/restart.*charge/i);
  await click('#preview-confirm');await poll(async()=>!!(await saved()).resetRecord,'No reset');
  assert.equal(await phase(),'stuck');
  await click('#restart-room');await frame();
  assert.equal(await phase(),'start');
  for(const [path,reward] of [[[4],direct],[[5,6],relay]]){
    await use(room,3);
    await wait(turns-reward.cost);
    for(const index of path)await use(room,index);
    assert.equal(await phase(),'received');
    await use(room,7);
    if(!(await saved()).current.won){
      await click('#map-markers [data-kind=exit]');await frame();await click('#inspection-action');await settle();
    }
    const {current}=await saved();
    assert(current.won);
    assert.deepEqual([current.values.water,current.values.power],[reward.water,reward.power]);
    assert(await evaluate('document.querySelector("#pulse-guide").hidden'));
    await click('#greenhouse-replay');await click('#branch-dialog [value=confirm]');
    await poll(async()=> (await saved()).index===0,'Missing checkpoint');await frame();
    assert(await evaluate('document.querySelector("#pulse-guide").hidden'));
    if(reward===direct)await openRoom();
  }
  assert.equal(await storage(SAVE_KEY),'campaign');
  assert.equal(await storage(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);
  assert.deepEqual(page.errors,[]);
  console.log('PASS 36 layouts, both last-turn deliveries, timeout on each leg, undo, save, reset, restart and return. No model calls.');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
