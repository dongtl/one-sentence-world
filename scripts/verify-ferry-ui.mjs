// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Disposable headless profile and offline server only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {createGameServer} from '../server.mjs';
import {ferryRun} from '../app/web/offline-demo.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {captureFact,factSentence} from '../app/game/facts.mjs';
import {makeState,findPlayableSolution} from '../app/game/engine.mjs';
import {analyzePuzzle} from '../app/game/puzzle-quality.mjs';

const demo=ferryRun(),[water,power,signal,crane,tester,receipt]=demo.room.objects.slice(2);
const server=createGameServer({provider:{}}).listen(0,'127.0.0.1'),calls=[],output='work/fork-ui';
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
let page;
try{
  await mkdir(output,{recursive:true});
  page=await ownedBrowser();
  const {click,select,evaluate,command,capture}=page;
  const frame=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const ready=async()=>{await poll(()=>evaluate('!!document.querySelector("#room-title")?.textContent'),'Missing demo');await frame()};
  const read=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+')?.innerText');
  const saved=()=>evaluate('JSON.parse(localStorage.getItem('+JSON.stringify('demo/ferry/'+SAVE_KEY)+'))');
  const reload=async()=>{await command('Page.reload');await ready()};
  const resize=async(width,height)=>{
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=800});
    await frame();
  };
  const layouts=async phase=>{
    for(const theme of ['forest','graphite','paper']){
      await select('#theme',theme);
      for(const [w,h] of [[320,568],[390,844],[1024,576],[1366,768],[1910,915]]){
        await resize(w,h);
        assert(await evaluate(`(()=>{
          const bar=document.querySelector('#ferry-guide');
          return bar.checkVisibility()&&bar.scrollWidth<=bar.clientWidth+1&&
            [...bar.querySelectorAll('button:not([hidden])')].every(n=>n.scrollWidth<=n.clientWidth+1&&n.clientHeight>=28)&&
            document.querySelector('#map-viewport').clientHeight>=130&&document.documentElement.scrollWidth<=innerWidth+1&&
            (innerWidth<1000||document.documentElement.scrollHeight<=innerHeight+1);
        })()`),phase+' clipped at '+[theme,w,h].join(' '));
      }
    }
    await resize(1366,768);
  };
  const inspect=async device=>{
    const point=await evaluate(`(()=>{
      const button=document.querySelector('#ferry-guide button[data-object-id="'+${JSON.stringify(device.id)}+'"]');
      if(!button)return;
      const r=button.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(document.elementFromPoint(x,y)===button)return {x,y};
    })()`);
    assert(point,'No visible ferry button for '+device.label);
    for(const type of ['mousePressed','mouseReleased'])await command('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
    await frame();
    assert.equal(await read('#inspection-number'),String(demo.room.objects.indexOf(device)+1));
  };
  const use=async device=>{
    await inspect(device);
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click('#inspection-action');await frame();
      await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Unfinished walk');
    }
    const before=(await saved()).current.turn;
    await click('#inspection-action');await frame();
    assert.equal((await saved()).current.turn,before+1,device.label);
  };
  const preview=async id=>{
    await click('#open-memory');await frame();await click('#memory-choices [data-fact="'+id+'"]');
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Preview missing');
  };
  await resize(1366,768);
  await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?demo=ferry'});await ready();
  for(const k of [SAVE_KEY,BACKUP_KEY])await evaluate('localStorage.setItem('+JSON.stringify(k)+',"reserved")');
  // A model can let two water levels sail while leaving the cargo unchanged.
  // Keeping only 2 water then makes a full water delivery impossible.
  const custom=structuredClone(demo);
  const [first,second]=custom.room.objects.slice(2);
  for(const boat of [first,second])boat.actions[0].when[0]=['water','>=',2];
  delete first.actions[0].set.water;
  const proofAt=fact=>analyzePuzzle(custom.room,fact,findPlayableSolution(custom.room,fact).actions).ferry;
  assert.deepEqual(proofAt(custom.startFact),demo.verification.quality.ferry);
  custom.verification.source='model';
  const install=async run=>{
    await evaluate('localStorage.setItem('+JSON.stringify('demo/ferry/'+SAVE_KEY)+','+JSON.stringify(JSON.stringify(run))+')');
    await reload();
  };
  await install(custom);
  assert(await evaluate('document.querySelector("#ferry-guide").checkVisibility()'));
  const retained={...custom.startFact,value:2};
  assert(!proofAt(retained));
  custom.current=makeState(custom.room,retained);
  await install(custom);
  assert.equal((await saved()).current.values.water,2);
  assert(!await evaluate('document.querySelector("#ferry-guide").checkVisibility()'),'Stale model offer after reset');
  await install(demo);
  for(const [language,home,full] of [['zh-CN',true,false],['en',false,true],['zh-CN',false,false],['en',true,true]]){
    const en=language==='en';
    await select('#language',language);await click('#restart-room');await frame();
    const opening=await saved();assert.deepEqual(opening.current,demo.current);
    assert.match(await read('#ferry-guide'),/2–3/);
    if(home!==en)await layouts('choose');
    await select('#theme',en?'graphite':'paper');
    await inspect(home?power:water);
    assert.deepEqual((await saved()).current,opening.current);
    if(home!==en)await capture(output+'/'+language+'.png');
    await use(home?water:power);
    const booked=(await saved()).current;
    await click('#undo-turn');assert.deepEqual((await saved()).current.values,opening.current.values);
    await click('#undo-turn');assert.deepEqual((await saved()).current,opening.current);
    await use(home?water:power);
    await reload();assert.deepEqual((await saved()).current,booked);
    if(booked.values[signal.stateField]!==Number(!home))await use(signal);
    await use(home?crane:tester);
    assert.match(await read('#ferry-guide'),/−1/);
    if(home!==en){
      await layouts('handoff');await select('#theme',en?'forest':'paper');
      await capture(output+'/'+language+'-handoff.png');
    }
    if(full){await use(signal);assert.doesNotMatch(await read('#ferry-guide'),/−1/)}
    await use(home?tester:crane);
    await use(receipt);
    if(!(await saved()).current.won){
      await click('#map-markers [data-kind="exit"]');await click('#inspection-action');await frame();
      await poll(async()=>(await saved()).current.won,'Exit did not open');
    }
    const final=(await saved()).current,n=full?3:2;
    assert.deepEqual([final.values.water,final.values.power],home?[n,0]:[0,n]);
    const id=home?'resource_water':'resource_power';
    await preview(id);
    const fact=captureFact(demo.room,final,id);
    assert((await read('#preview-phrase')).includes(factSentence(fact,language,demo.room)));
    await click('#memory-dialog [value=edit]');await frame();await click('#memory-sheet-close');await frame();
    console.log('PASS',language,id,n,'in',final.turn,'turns');
  }
  await click('#restart-room');await frame();await use(power);
  await preview('resource_power');
  assert.match(await read('#preview-consequence'),/cannot win/i);
  await click('#preview-confirm');await poll(async()=>!!(await saved()).resetRecord,'Missing reset');
  await reload();
  assert.match(await read('#ferry-guide'),/restart/i);
  await click('#restart-room');await frame();assert.match(await read('#ferry-guide'),/2–3/);
  for(const k of [SAVE_KEY,BACKUP_KEY])assert.equal(await evaluate('localStorage.getItem('+JSON.stringify(k)+')'),'reserved');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS 60 layouts, four signed cargoes, undo, reload, fact preview, lost permit, save isolation, no API calls.');
}finally{try{await page?.close()}finally{server.close()}}
