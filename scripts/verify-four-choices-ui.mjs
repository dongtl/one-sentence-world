// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';
import {depotRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {generateRoom} from '../app/game/harness.mjs';

const output='work/four-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=depot';
const key='demo/depot/'+SAVE_KEY;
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
  function finish(run,actions=findPlayableSolution(run.room,run.startFact).actions){
    run.current=replay(run.room,actions,run.startFact).state;
    assert(run.current.won);
    return run;
  }
  async function carry(run,earned=false){
    const remembered=captureFact(run.room,run.current,earned?run.verification.factProof.next.definitionId:run.startFact.definition.id);
    const {nextRun,level}=await advanceRun(run,{index:run.index+1,seed:run.seed,remembered,
      qualityVersion:1,protocolVersion:2,director:{version:1,mode:'auto'},generationMode:'offline'},
      {generateOffline:body=>generateRoom(body)});
    return finish(nextRun,level.solution);
  }
  const exit=finish(depotRun()),both=await carry(await carry(exit),true);
  assert.equal(both.room.technique,'generated');
  await command('Page.navigate',{url:root});await ready();
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await writeKey(SAVE_KEY,'campaign');await writeKey(BACKUP_KEY,'backup');
  let checks=0;
  for(const run of [exit,both]){
    await writeKey(key,JSON.stringify(run));await reload();
    for(const lang of ['zh-CN','en'])for(const theme of ['forest','paper','graphite']){
      await select('#language',lang);await select('#theme',theme);
      await openSheet();
      const mix=lang==='en'?'Two recipes':'雨电配方',race=lang==='en'?'Timed delivery':'限时送达';
      await select('#director-mode','spatial');
      const manual=await read('#memory-choices');
      assert(!manual.includes(mix)&&!manual.includes(race));
      await select('#director-mode','auto');
      const labels=await evaluate('Array.from(document.querySelectorAll("#memory-choices .challenge-name"),n=>n.textContent)');
      assert.equal(new Set(labels).size,4);
      assert(labels[0].includes(mix),labels.join(' / '));
      assert.equal(labels[1].includes(race),run===both);
      for(const [w,h] of [[320,568],[375,667],[1024,576],[1366,768]]){
        await dimensions(w,h);
        const visibleCards=async()=>evaluate(`(()=>{
          const d=document.querySelector('#memory-sheet'),r=d.getBoundingClientRect();
          return Array.from(d.querySelectorAll('#memory-choices button')).filter(button=>{
            const b=button.getBoundingClientRect();
            return b.top>=r.top&&b.bottom<=r.bottom&&b.left>=0&&b.right<=innerWidth&&button.scrollWidth<=button.clientWidth+1&&
              button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
          }).length;
        })()`);
        const shown=await visibleCards();
        if(shown!==4)await capture(output+'/failed.png');
        assert.equal(shown,4,[run.room.title,lang,theme,w,h].join('/'));
        checks++;
        if(run===both&&theme===(lang==='en'?'graphite':'paper')&&[320,1366].includes(w))
          await capture(output+'/'+lang+(w===320?'-phone':'')+'.png');
        if(w===320&&run===both&&theme==='forest'){
          // Layout stress only. Keep the real accessible sentences intact.
          await evaluate(`(()=>{
            for(const title of document.querySelectorAll('#memory-choices [data-type="boolean"] strong')){
              title.dataset.old=title.textContent;
              title.textContent=${JSON.stringify(lang==='en'?'Long apparatus name '.repeat(12):'长装置记忆'.repeat(24))};
            }
          })()`);
          await frame();
          assert.equal(await visibleCards(),4,'Long captions hide the fourth card');
          await evaluate(`document.querySelectorAll('#memory-choices strong[data-old]').forEach(t=>t.textContent=t.dataset.old)`);
        }
      }
      await click('#memory-sheet-close');await frame();
    }
  }
  for(const field of ['water','power']){
    const power=field==='power';
    await writeKey(key,JSON.stringify(both));await reload();await dimensions(1366,768);
    await select('#language',power?'zh-CN':'en');await select('#theme',power?'paper':'graphite');
    await openSheet();await click(card('resource_'+field));
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No preview');
    assert.match(await read('#preview-consequence'),power?/超时/:/water.*charge/i);
    await click('#preview-confirm');
    await poll(async()=> (await saved())?.index===both.index+1,'No resource follow-up');await frame();
    const next=await saved();
    assert.equal(next.verification.reserve,power?'sprint':'mix');
    assert.equal(next.startFact.value,both.current.values[field]);
    await operate(3);
    if(!power){
      assert(!await evaluate('document.querySelector("#trade-guide").hidden'));
      assert(next.verification.quality.tradeFinishes);
      continue;
    }
    const room=next.room,[timer]=room.timers;
    const dial=Object.keys(room.objects[3].actions[0].add)[0],target=room.fields[dial].max;
    assert.match(await read('#counter-meter'),/发车刻度/);
    await operate(5);
    await capture(output+'/tram.png');
    const remaining=target-(await saved()).current.values[dial];
    for(let n=0;n<remaining;n++)await operate(4);
    await operate(3);await frame();
    assert.match(await read('#counter-meter'),/验票余拍/);
    const running=(await saved()).current.values;
    for(let n=0;n<running[timer];n++)await click('#wait-turn');
    await frame();
    assert.equal((await saved()).current.values[timer],0);
    await reload();
    await operate(3);
    assert.deepEqual((await saved()).current.values,running);
    await click('#map-markers [data-object-id="'+room.objects[5].id+'"]');await frame();
    await click('#inspection-action');await settled();
    const beats=(await saved()).current.values[timer];
    assert(beats>=2);
    for(let n=1;n<beats;n++)await click('#wait-turn');
    await frame();await operate(6);
    assert.equal((await saved()).current.values.power,3);
    await click('#map-markers [data-kind=exit]');await frame();await click('#inspection-action');await settled();
    assert((await saved()).current.won);
  }
  const priorDemo=await readKey(key);
  await command('Page.navigate',{url:root.replace('demo=depot','demo=tram')});
  await ready();
  assert.match(await read('#room-title'),/末班电车/);
  assert.match(await read('#counter-meter'),/发车刻度/);
  await reload();
  assert.equal(await readKey(key),priorDemo);
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);
  assert.deepEqual(page.errors,[]);
  console.log('PASS '+checks+' four-card layouts, manual override, both resources and a last-beat tram win after timeout and reload. No model calls.');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
