// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';
import {prismRun,pollenRun,winterRun} from '../app/web/offline-demo.mjs';
import {walkDevices,walkToExit} from '../app/game/navigation.mjs';

const output='work/choice-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=prism';
const key='demo/prism/'+SAVE_KEY;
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
  const openSheet=async()=>{
    await click('#open-memory');
    await poll(()=>evaluate('document.querySelector("#memory-sheet").open'),'No sheet');await frame();
  };
  const settled=async()=>{await frame();await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walk stuck')};
  async function operate(index){
    const room=(await saved()).room;
    const selector='#map-markers [data-object-id="'+room.objects[index-1].id+'"]';
    await click(selector);await frame();
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click('#inspection-action');await settled();
    }
    assert(!await evaluate('document.querySelector("#inspection-action").disabled'),'Blocked #'+index);
    await click('#inspection-action');await settled();
  }
  const exit=await prismRun();
  const [tower,selector,top,left,glass]=exit.room.objects.slice(2);
  const first=exit.current.values[selector.stateField]?selector:top;
  exit.current=walkToExit(exit.room,walkDevices(exit.room,exit.current,[tower,first,glass,selector,left,glass]));
  assert(exit.current.won);
  // Exercise a v0.35 save. No pair marker was stored then.
  delete exit.puzzleHistory.at(-1).devicePair;
  await command('Page.navigate',{url:root});await ready();
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await writeKey(SAVE_KEY,'campaign');await writeKey(BACKUP_KEY,'backup');
  let checks=0;
  for(const run of [exit,await pollenRun(),await winterRun()]){
    if(!run.current.won)run.current=replay(run.room,findPlayableSolution(run.room,run.startFact).actions,run.startFact).state;
    await writeKey(key,JSON.stringify(run));await reload();
    const older=card(run.startFact.definition.id),earned=card(run.verification.factProof.next.definitionId);
    for(const lang of ['zh-CN','en'])for(const theme of ['forest','paper','graphite']){
      await select('#language',lang);await select('#theme',theme);
      await openSheet();
      await select('#director-mode','spatial');
      assert.doesNotMatch(await read(older),/调校|calibrat/i);
      assert.doesNotMatch(await read(earned),/回声|echo/i);
      await select('#director-mode','auto');
      assert.match(await read(older),lang==='en'?/calibrat/i:/调校/);
      assert.match(await read(earned),lang==='en'?/echo/i:/回声/);
      for(const [w,h] of [[320,568],[375,667],[1024,576],[1366,768]]){
        await dimensions(w,h);
        const shown=await evaluate(`(()=>{
          const d=document.querySelector('#memory-sheet'),r=d.getBoundingClientRect();
          return Array.from(d.querySelectorAll('#memory-choices button')).filter(button=>{
            const b=button.getBoundingClientRect();
            return b.top>=r.top&&b.bottom<=r.bottom&&b.left>=0&&b.right<=innerWidth&&button.scrollWidth<=button.clientWidth+1&&
              button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
          }).length;
        })()`);
        if(shown!==4)await capture(output+'/failed.png');
        assert.equal(shown,4,[run.room.title,lang,theme,w,h].join('/'));
        checks++;
        if(run===exit&&theme===(lang==='en'?'graphite':'paper')&&[320,1366].includes(w))
          await capture(output+'/'+lang+(w===320?'-phone':'')+'.png');
      }
      await click('#memory-sheet-close');await frame();
    }
  }
  for(const timed of [false,true]){
    await writeKey(key,JSON.stringify(exit));await reload();
    await dimensions(timed?1366:375,timed?768:667);
    await select('#language',timed?'en':'zh-CN');
    const id=timed?exit.verification.factProof.next.definitionId:exit.startFact.definition.id;
    await openSheet();
    await click(card(id));
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No preview');
    assert.match(await read('#preview-consequence'),timed?/return/i:/换向/);
    await click('#preview-confirm');
    await poll(async()=> (await saved())?.index===3,'No device follow-up');await frame();
    const next=await saved();
    assert.equal(next.startFact.definition.id,id);
    assert.equal(next.verification.quality.deviceRoute,timed?'echo':'tune');
    await openSheet();
    await click(card('resource_water'));
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No reset preview');
    assert.match(await read('#preview-consequence'),timed?/restart.*device/i:/重开.*装置/);
    await click('#memory-dialog [value=edit]');await frame();
    await click('#memory-sheet-close');await frame();
    assert.deepEqual((await saved()).current,next.current);
    await operate(3);
    const started=(await saved()).current;
    assert.notDeepEqual(started.values,next.current.values);
    await reload();
    assert.deepEqual((await saved()).current,started);
    if(!timed){await operate(3);await operate(3)}
    await operate(4);
    assert(!await evaluate('document.querySelector("#counter-meter").hidden'));
    await capture(output+'/'+(timed?'echo':'tune')+'.png');
    await operate(3);
    if(!timed)await operate(3);
    await operate(5);
    await click('#map-markers [data-kind=exit]');await frame();await click('#inspection-action');await settled();
    assert((await saved()).current.won);
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);
  assert.deepEqual(page.errors,[]);
  console.log('PASS '+checks+' exit layouts, manual override, old save and two completed routes. No model calls.');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
