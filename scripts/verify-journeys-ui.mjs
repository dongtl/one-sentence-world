// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {findPlayableSolution,replay,makeState} from '../app/game/engine.mjs';
import {depotRun,winterRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {generateRoom} from '../app/game/harness.mjs';

const output='work/journey-ui',calls=[];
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
  const exit=finish(depotRun()),cold=await carry(finish(await winterRun())),later=await carry(exit);
  assert.equal(cold.current.values[cold.startFact.definition.field],0);
  await command('Page.navigate',{url:root});await ready();
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await writeKey(SAVE_KEY,'campaign');await writeKey(BACKUP_KEY,'backup');
  let checks=0;
  for(const run of [exit,cold,later]){
    await writeKey(key,JSON.stringify(run));await reload();
    const olderCard=card(run.startFact.definition.id),earned=card(run.verification.factProof.next.definitionId);
    for(const lang of ['zh-CN','en'])for(const theme of ['forest','paper','graphite']){
      await select('#language',lang);await select('#theme',theme);
      await openSheet();
      const expected=lang==='en'?['Store and reset','Open the canal','Switch workshop']:['蓄能重置','开辟水道','换向工坊'];
      await select('#director-mode','timed');
      const manual=await read('#memory-choices');
      assert(!expected.some(t=>manual.includes(t)));
      await select('#director-mode','auto');
      const offers=[await read(olderCard),await read(earned)];
      const jobs=offers.map(t=>expected.findIndex(name=>t.includes(name)));
      assert(jobs.every(j=>j>=0),offers.join('/'));
      assert.notEqual(jobs[0],jobs[1]);
      if(run===exit)assert.deepEqual(jobs,[0,1]);
      if(run===later)assert.deepEqual(jobs.sort(),[1,2]);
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
  for(const canal of [false,true]){
    await writeKey(key,JSON.stringify(exit));await reload();
    await dimensions(canal?1366:375,canal?768:667);
    await select('#language',canal?'en':'zh-CN');
    const id=canal?exit.verification.factProof.next.definitionId:exit.startFact.definition.id;
    await openSheet();
    await click(card(id));
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No preview');
    assert.match(await read('#preview-consequence'),canal?/cross/i:/重置/);
    await click('#preview-confirm');
    await poll(async()=> (await saved())?.index===2,'No follow-up');await frame();
    const next=await saved();
    assert.equal(next.startFact.definition.id,id);
    assert.equal(next.verification.quality.journey,canal?'spatial':'reset');
    await openSheet();
    await click(card('resource_water'));
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No reset preview');
    assert.match(await read('#preview-consequence'),canal?/restart.*device/i:/重开.*装置/);
    await click('#memory-dialog [value=edit]');await frame();
    await click('#memory-sheet-close');await frame();
    assert.deepEqual((await saved()).current,next.current);
    await operate(3);
    const started=(await saved()).current;
    assert.notDeepEqual(started.values,next.current.values);
    await reload();
    assert.deepEqual((await saved()).current,started);
    await capture(output+'/'+(canal?'canal':'store')+'.png');
    if(!canal){
      const stored=started.values.water?'water':'power';
      await openSheet();
      await click(card('resource_'+stored));
      await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Missing reserve preview');
      assert(!await evaluate('document.querySelector("#preview-consequence").classList.contains("unwinnable")'));
      await click('#preview-confirm');await frame();
      const after=await saved();
      assert.equal(after.current.values[stored],started.values[stored]);
      assert.equal(after.current.values[stored==='water'?'power':'water'],3);
      assert(after.resetRecord);
    }
  }
  const loom=await carry(await carry(later,true));
  assert.equal(loom.room.title,'星纹织机');
  loom.current=makeState(loom.room,loom.startFact);
  await writeKey(key,JSON.stringify(loom));await reload();
  await openSheet();
  await click(card('resource_water'));
  await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No loom reset preview');
  await click('#preview-confirm');await frame();
  assert.match(await read('#loom-guide'),/recover.*device/i);
  await select('#language','zh-CN');
  assert.match(await read('#loom-guide'),/恢复.*装置/);
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);
  assert.deepEqual(page.errors,[]);
  console.log('PASS '+checks+' exit layouts, manual override, old save, truthful reset and canal operation. No model calls.');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
