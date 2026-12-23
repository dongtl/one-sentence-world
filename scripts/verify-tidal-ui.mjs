// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {seedlingRun} from '../app/web/offline-demo.mjs';

const output='work/tidal-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=seedling';
const key='demo/seedling/'+SAVE_KEY;
let page;
try{
  await mkdir(output,{recursive:true});
  page=await ownedBrowser();
  const {command,evaluate,select,click,capture}=page;
  const frame=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const read=s=>evaluate('document.querySelector('+JSON.stringify(s)+').innerText');
  const readKey=k=>evaluate('localStorage.getItem('+JSON.stringify(k)+')');
  const writeKey=(k,v)=>evaluate('localStorage.setItem('+JSON.stringify(k)+','+JSON.stringify(v)+')');
  const saved=async()=>JSON.parse(await readKey(key));
  const ready=async()=>{await poll(()=>evaluate('!!document.querySelector("#room-title")?.textContent'),'No room');await frame()};
  const reload=async()=>{await command('Page.reload');await ready()};
  const dimensions=async(width,height)=>{
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});await frame();
  };
  const card=id=>'#memory-choices [data-fact="'+id+'"]';
  const water=card('resource_water'),battery=card('resource_power');
  const phase=()=>evaluate('document.querySelector("#beacon-guide").dataset.phase');
  const openSheet=async()=>{await poll(()=>evaluate('document.querySelector("#memory-sheet").open'),'No memory sheet');await frame()};
  const settled=async()=>{await frame();await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walking')};
  async function preview(selector){
    await click(selector);
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No preview');
    return read('#preview-consequence');
  }
  async function start(ferry=false){
    await openSheet();
    const pattern=ferry?/ferr|船运/i:/light|灯/i;
    await select('#director-mode','spatial');assert.doesNotMatch(await read(water),pattern);
    await select('#director-mode','auto');assert.match(await read(water),pattern);
    assert.match(await preview(water),pattern);
    await click('#preview-confirm');await poll(async()=> (await saved())?.index===1,'No next room');await frame();
    assert.equal(await evaluate('document.querySelector("#beacon-guide").hidden'),ferry);
    return saved();
  }
  async function operate(index,guide=true){
    const {room}=await saved();
    const sel=(guide?'#beacon-guide':'#map-markers')+' [data-object-id="'+room.objects[index-1].id+'"]';
    await click(sel);await frame();
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click('#inspection-action');await settled();
    }
    assert(!await evaluate('document.querySelector("#inspection-action").disabled'),'Blocked #'+index);
    await click('#inspection-action');await settled();
  }
  async function decide(id){
    await click('#beacon-memory');await openSheet();
    const text=await preview(card(id));
    await click('#preview-confirm');await poll(async()=>!!(await saved()).resetRecord,'No real reset');await frame();
    return text;
  }
  async function cross(){
    await operate(3);await operate(4);
    assert.equal(await phase(),'choice');
  }
  async function checkFailedRestore(){
    await click('#open-memory');await openSheet();
    const warning=await preview(water);
    assert.match(warning,/restart/i);
    assert.doesNotMatch(warning,/water or light/i);
    await click('#memory-dialog [value=edit]');await openSheet();
    await click('#memory-sheet-close');await frame();
  }
  async function finish(expected){
    await operate(7);
    if(!(await saved()).current.won){
      await click('#map-markers [data-kind=exit]');await frame();await click('#inspection-action');await settled();
    }
    const {current}=await saved();
    assert(current.won);
    assert.deepEqual([current.values.water,current.values.power],expected);
    assert(await evaluate('document.querySelector("#beacon-guide").hidden'));
    await click('#greenhouse-replay');await click('#branch-dialog [value=confirm]');await openSheet();
  }
  await command('Page.navigate',{url:root});await ready();
  await writeKey(SAVE_KEY,'campaign');await writeKey(BACKUP_KEY,'backup');
  await dimensions(375,667);
  const {verification}=await start();
  const {light}=verification.quality.beacon;
  await cross();
  const fork=(await saved()).current;
  await reload();assert.deepEqual((await saved()).current,fork);
  for(const lang of ['zh-CN','en'])for(const theme of ['forest','graphite','paper']){
    await select('#language',lang);await select('#theme',theme);
    assert.match(await evaluate('document.querySelector("#inspection-description").textContent'),
      lang==='en'?/empty battery/:/空电池/);
    for(const [w,h] of [[320,568],[375,667],[390,844],[1024,576],[1366,768],[1910,915]]){
      await dimensions(w,h);
      const visible=await evaluate(`(()=>{
        const a=document.querySelector('#beacon-memory'),r=a.getBoundingClientRect(),b=document.querySelector('#board').getBoundingClientRect();
        return r.top>=document.querySelector('.site-header').getBoundingClientRect().bottom&&
          a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&a.scrollWidth<=a.clientWidth+1&&
          document.documentElement.scrollWidth<=innerWidth+1&&b.width>200&&b.bottom<=document.querySelector('#play-feedback').getBoundingClientRect().top+1;
      })()`);
      assert(visible,[lang,theme,w,h].join('/'));
      if(w===1366&&theme===(lang==='en'?'graphite':'paper'))await capture(output+'/'+lang+'.png');
      await click('#beacon-memory');await openSheet();
      const sheet=await evaluate(`(()=>{
        const panel=document.querySelector('#memory-sheet'),r=panel.getBoundingClientRect();
        const cards=Array.from(document.querySelectorAll('#memory-choices button'));
        return {art:cards.filter(b=>!!b.querySelector('canvas')).length,visible:cards.filter(b=>{
          const c=b.getBoundingClientRect();
          return c.top>=r.top&&c.bottom<=r.bottom&&b.scrollWidth<=b.clientWidth+1&&b.scrollHeight<=b.clientHeight+1&&
            b.contains(document.elementFromPoint(c.x+c.width/2,c.y+c.height/2));
        }).length};
      })()`);
      assert.deepEqual(sheet,{art:3,visible:3},[lang,theme,w,h,JSON.stringify(sheet)].join('/'));
      assert.match(await read(water),lang==='en'?/full charge/i:/满电/);
      assert.match(await read(card(light)),lang==='en'?/full tank/i:/满水/);
      assert.match(await read(battery),lang==='en'?/stranded/i:/无法/);
      if(w===375&&theme==='forest')await capture(output+'/'+lang+'-choices.png');
      await click('#memory-sheet-close');await frame();
    }
  }
  await dimensions(375,667);
  assert.match(await decide('resource_power'),/restart/i);
  assert.equal(await phase(),'stuck');
  await checkFailedRestore();
  await click('#restart-room');await frame();
  await cross();assert.match(await decide('resource_water'),/wheel/i);
  await reload();assert.equal(await phase(),'wheel');
  await operate(5);await checkFailedRestore();
  await operate(4);await finish([0,3]);
  await start();await cross();assert.match(await decide(light),/fog/i);
  await reload();assert.equal(await phase(),'fog');
  await operate(6);await finish([3,0]);
  await start();await cross();
  await click('#new-game');await click('#restart-dialog [value=confirm]');await openSheet();
  assert(await evaluate('document.querySelector("#beacon-guide").hidden'));
  await writeKey(key,JSON.stringify(seedlingRun(20261204)));
  await reload();await dimensions(1280,720);
  await start(true);
  assert(await evaluate('!document.querySelector("#ferry-guide").hidden'));
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);
  assert.deepEqual(page.errors,[]);
  console.log('PASS 36 layouts, cards, both lighthouse returns, stranded reset, reload, new game and ferry. No model calls.');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
