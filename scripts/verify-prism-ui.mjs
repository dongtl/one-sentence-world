// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';

const output='work/prism-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=seedling';
let key='demo/seedling/'+SAVE_KEY;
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
  const water=card('resource_water');
  const phase=()=>evaluate('document.querySelector("#beacon-guide").dataset.phase');
  const openSheet=async()=>{await poll(()=>evaluate('document.querySelector("#memory-sheet").open'),'No memory sheet');await frame()};
  const settled=async()=>{await frame();await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walking')};
  async function preview(selector){
    await click(selector);
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No preview');
    return read('#preview-consequence');
  }
  async function start(){
    await openSheet();
    const pattern=/light|灯/i;
    await select('#director-mode','spatial');assert.doesNotMatch(await read(water),pattern);
    await select('#director-mode','auto');assert.match(await read(water),pattern);
    assert.match(await preview(water),pattern);
    await click('#preview-confirm');await poll(async()=> (await saved())?.index===1,'No next room');await frame();
    assert.equal(await evaluate('document.querySelector("#beacon-guide").hidden'),false);
    return saved();
  }
  async function operate(index,guide=true){
    const room=(await saved())?.room;
    const sel=guide==='prism'?'#prism-guide button:not([hidden])':
      (guide?'#beacon-guide':'#map-markers')+' [data-object-id="'+room.objects[index-1].id+'"]';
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

  const pphase=()=>evaluate('document.querySelector("#prism-guide")?.dataset.phase');
  const fresh=async()=>{await click('#restart-room');await frame();assert.equal(await pphase(),'start')};
  async function hit(n){await operate(n,false)}
  async function aim(first){
    await operate(3,'prism');
    const {room,current}=await saved();
    assert.equal(await pphase(),'miss');
    const turn=room.objects[3].stateField;
    await hit(first===current.values[turn]?5:4);
    assert.equal(await pphase(),first?'left':'top');
  }
  async function leave(expected){
    await operate(7,'prism');
    await hit(4);
    assert.equal(await pphase(),'miss');
    await hit(6);
    assert.equal(await pphase(),expected[0]===3?'top':'left');
    await operate(7,'prism');
    assert(await evaluate('document.querySelector("#prism-guide").hidden'));
    await click('#map-markers [data-kind=exit]');await frame();await click('#inspection-action');await settled();
    const {current}=await saved();
    assert(current.won);
    assert.deepEqual([current.values.water,current.values.power],expected);
    await click('#open-memory');await openSheet();
    for(const [w,h] of [[320,568],[375,667],[1024,576],[1366,768]]){
      await dimensions(w,h);
      const shown=await evaluate(`(()=>{
        const sheet=document.querySelector('#memory-sheet'),bounds=sheet.getBoundingClientRect();
        return Array.from(sheet.querySelectorAll('#memory-choices button')).filter(b=>{
          const r=b.getBoundingClientRect();
          return r.top>=bounds.top&&r.bottom<=bounds.bottom&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }).length;
      })()`);
      assert.equal(shown,4,'Exit choices '+w+'×'+h);
    }
    assert.doesNotMatch(await read(card(light)),/twin prism|双面棱镜/i);
    await click('#memory-sheet-close');await frame();
    await dimensions(375,667);
  }
  await command('Page.navigate',{url:root});await ready();
  await writeKey(SAVE_KEY,'campaign');await writeKey(BACKUP_KEY,'backup');
  await dimensions(375,667);
  const {verification}=await start();
  const {light}=verification.quality.beacon;
  await cross();await decide(light);await operate(6);await operate(7);
  if(!(await saved()).current.won){
    await click('#map-markers [data-kind=exit]');await frame();await click('#inspection-action');await settled();
  }
  await click('#open-memory');await openSheet();
  await select('#director-mode','routing');assert.doesNotMatch(await read(card(light)),/prism|棱镜/i);
  await select('#director-mode','auto');assert.match(await read(card(light)),/prism|棱镜/i);
  assert.match(await preview(card(light)),/mirror|镜/i);
  await click('#preview-confirm');await poll(async()=> (await saved())?.index===2,'No prism');await frame();
  assert.equal(await pphase(),'start');
  await aim(0);
  const aligned=(await saved()).current;
  await click('#undo-turn');await frame();assert.equal(await pphase(),'miss');
  const restored=await saved();
  const differ=i=>restored.current.values[restored.room.objects[i].stateField]!==aligned.values[restored.room.objects[i].stateField];
  await hit(differ(3)?4:5);
  await reload();assert.equal(await pphase(),'top');
  for(const lang of ['zh-CN','en'])for(const theme of ['forest','graphite','paper']){
    await select('#language',lang);await select('#theme',theme);
    assert.match(await read('#device-catalog'),lang==='en'?/down/i:/向下/);
    assert.equal(await read('#inspection-number'),'7');
    assert.match(await read('#inspection-status'),lang==='en'?/top/i:/上面/);
    for(const [w,h] of [[320,568],[375,667],[390,844],[1024,576],[1366,768],[1910,915]]){
      await dimensions(w,h);
      const visibility=await evaluate(`(()=>{
        const bar=document.querySelector('#prism-guide'),action=bar.querySelector('button:not([hidden])');
        const b=document.querySelector('#board').getBoundingClientRect(),r=action.getBoundingClientRect();
        const clear=Array.from(document.querySelectorAll('#map-markers .map-marker')).every(tile=>{
          const m=tile.getBoundingClientRect(),badge=tile.querySelector('.map-caption').getBoundingClientRect();
          return badge.right<=m.x+m.width*.45||badge.top>=m.y+m.height*.6;
        });
        return {visible:clear&&r.top>=document.querySelector('.site-header').getBoundingClientRect().bottom&&
          action.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
          fits:bar.scrollWidth<=bar.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1&&b.width>200&&
          b.bottom<=innerHeight+1&&b.bottom<=document.querySelector('#play-feedback').getBoundingClientRect().top+1};
      })()`);
      if(!visibility.visible||!visibility.fits)await capture(output+'/debug-'+lang+'-'+w+'.png');
      assert.deepEqual(visibility,{visible:true,fits:true},[lang,theme,w,h,JSON.stringify(visibility)].join('/'));
      assert.match(await read('#prism-guide'),lang==='en'?/2 water/i:/2 水/);
      if(w===1366&&theme===(lang==='en'?'graphite':'paper'))await capture(output+'/'+lang+'.png');
      if(w===375&&theme==='forest')await capture(output+'/'+lang+'-phone.png');
    }
  }
  await dimensions(375,667);
  await leave([1,3]);
  await command('Page.navigate',{url:root.replace('seedling','prism')});
  key='demo/prism/'+SAVE_KEY;
  await poll(async()=>await pphase()==='start','No direct prism demo');await frame();
  await aim(1);
  assert.match(await read('#prism-guide'),/2 charge/i);
  await select('#language','zh-CN');
  await leave([3,1]);
  await select('#language','en');
  await fresh();
  await click('#open-memory');await openSheet();
  assert.match(await preview(water),/restart/i);
  await click('#preview-confirm');await frame();assert.equal(await pphase(),'stuck');
  await fresh();
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);
  assert.deepEqual(page.errors,[]);
  console.log('PASS 36 layouts, lighthouse preview, two real face orders, reversible aim, reload, dark reset and direct demo. No model calls.');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
