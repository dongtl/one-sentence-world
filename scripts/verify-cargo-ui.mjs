// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Disposable headless profile, offline fixtures only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {createGameServer} from '../server.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {ferryRun} from '../app/web/offline-demo.mjs';
import {findSolution,replay} from '../app/game/engine.mjs';

const server=createGameServer({provider:{}}).listen(0,'127.0.0.1'),calls=[],output='work/cargo-ui';
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
let page;
try{
  await mkdir(output,{recursive:true});
  page=await ownedBrowser();
  const {click,select,evaluate,command,capture}=page;
  const frame=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const ready=async()=>{await poll(()=>evaluate('!!document.querySelector("#room-title")?.textContent'),'Missing room');await frame()};
  const open=async name=>{
    await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?demo='+name});await ready();
  };
  const read=sel=>evaluate('document.querySelector('+JSON.stringify(sel)+')?.innerText');
  const key=name=>'demo/'+name+'/'+SAVE_KEY;
  const saved=(name='ferry')=>evaluate('JSON.parse(localStorage.getItem('+JSON.stringify(key(name))+'))');
  const install=async run=>{
    await evaluate('localStorage.setItem('+JSON.stringify(key('ferry'))+','+JSON.stringify(JSON.stringify(run))+')');
    await reload();
  };
  const reload=async()=>{await command('Page.reload');await ready()};
  const resize=async(w,h)=>{
    await command('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<800});await frame();
  };
  const layouts=async phase=>{
    for(const theme of ['forest','graphite','paper']){
      await select('#theme',theme);
      for(const [w,h] of [[320,568],[390,844],[1024,576],[1366,768],[1910,915]]){
        await resize(w,h);
        const ok=await evaluate(`(()=>{
          const bar=document.querySelector('#cargo-guide');
          return bar.checkVisibility()&&bar.scrollWidth<=bar.clientWidth+1&&
            [...bar.querySelectorAll('button:not([hidden])')].every(b=>b.scrollWidth<=b.clientWidth+1&&b.clientHeight>=28)&&
            document.querySelector('#map-viewport').clientHeight>=130&&document.documentElement.scrollWidth<=innerWidth+1&&
            (innerWidth<1000||document.documentElement.scrollHeight<=innerHeight+1);
        })()`);
        assert(ok,phase+' clipped at '+[theme,w,h]);
      }
    }
    await resize(1366,768);
  };
  const confirm=async id=>{
    await click('#open-memory');await frame();await click('#memory-choices [data-fact="'+id+'"]');
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No memory preview');
    return read('#preview-consequence');
  };
  const use=async n=>{
    const before=await saved(),id=before.room.objects[n-1].id;
    const point=await evaluate(`(()=>{
      const b=document.querySelector('#cargo-guide button[data-object-id="'+${JSON.stringify(id)}+'"]');
      if(!b)return;
      const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(document.elementFromPoint(x,y)===b)return {x,y};
    })()`);
    assert(point,'Hidden station #'+n+' '+await read('#cargo-guide'));
    for(const type of ['mousePressed','mouseReleased'])await command('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
    await frame();assert.equal(await read('#inspection-number'),String(n));
    assert.deepEqual((await saved()).current,before.current);
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click('#inspection-action');await frame();
      await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walk incomplete');
    }
    const turn=(await saved()).current.turn;
    await click('#inspection-action');await frame();
    assert.equal((await saved()).current.turn,turn+1,'Operation failed at #'+n);
  };
  await resize(1366,768);
  await open('ferry');
  for(const k of [SAVE_KEY,BACKUP_KEY])await evaluate('localStorage.setItem('+JSON.stringify(k)+',"reserved")');
  for(const [field,amount,locale] of [['water',3,'zh-CN'],['power',3,'en'],['power',2,'zh-CN'],['water',2,'en']]){
    const en=locale==='en',water=field==='water',unit='resource_'+field;
    const start=ferryRun(),{room,startFact}=start;
    const route=findSolution({...room,exit:{...room.exit,when:[...room.exit.when,[field,'=',amount]]}},startFact).actions;
    const ops=route.flatMap((a,i)=>a.type==='interact'?[i]:[]);
    start.current=replay(room,route.slice(0,ops.at(-3)+1),startFact).state;
    if(amount===3){
      // The last three operations are the return, second job and signature.
      start.current=replay(room,route.slice(0,ops.at(-3)),startFact).state;
    }
    await install(start);await select('#language',locale);await frame();
    assert.match(await read('#ferry-guide'),en?/shortcut/i:/捷径/);
    start.current=replay(room,route,startFact).state;assert(start.current.won);await install(start);
    const claim=amount===3?(en?/express/i:/直启/):(en?/manual/i:/手动/);
    await select('#director-mode','timed');
    assert.doesNotMatch(await read('#memory-choices [data-fact="'+unit+'"]'),claim);
    await select('#director-mode','auto');
    assert.match(await read('#memory-choices [data-fact="'+unit+'"]'),claim);
    assert.match(await confirm(unit),claim);
    await click('#preview-confirm');
    await poll(async()=> (await saved()).index===2,'Failed to advance from ferry');await frame();
    const arrived=await saved(),proof=arrived.verification.quality.cargo;
    assert.equal(proof.field,field);assert.equal(arrived.current.values[field],amount);
    assert.match(await read('#cargo-guide'),claim);
    if(amount===3){
      assert((await read('#cargo-guide')).includes(String(proof.manualTurns-proof.expressTurns)));
      await layouts('opening');
      await select('#theme',en?'graphite':'paper');
      await capture(output+'/'+locale+'-start.png');
      if(water){
        for(const n of [4,5,4])await use(n);
        assert.equal((await saved()).current.values.water,3);
      }else{
        for(const n of [3,7,6])await use(n);
        assert.match(await read('#cargo-guide'),/undo/i);
        await click('#undo-turn');await frame();
        assert.doesNotMatch(await read('#cargo-guide'),/undo/i);
      }
      await click('#restart-room');await frame();
      await use(3);
      assert.equal((await saved()).current.values[field],2);
      assert.doesNotMatch(await read('#cargo-guide'),claim);
      await click('#undo-turn');await frame();assert.match(await read('#cargo-guide'),claim);
      await use(3);
    }else{
      assert(!await evaluate('document.querySelector("#cargo-guide").innerText.includes("18")'));
      for(const n of [4,5,4])await use(n);
    }
    const begun=await saved();await reload();
    assert.deepEqual((await saved()).current,begun.current);
    await use(6);
    if(amount===3){
      await layouts('tuning');
      await select('#theme',en?'graphite':'paper');
      await capture(output+'/'+locale+'-tune.png');
      assert.match(await confirm(unit),en?/cannot win/i:/无法通关/);
      if(water){
        await click('#preview-confirm');
        await poll(async()=>!!(await saved()).resetRecord,'Reset failed');
        await reload();assert.match(await read('#cargo-guide'),/货物不足/);
        await click('#restart-room');await frame();
        await use(3);await use(6);
      }else{
        await click('#memory-dialog [value=edit]');await frame();await click('#memory-sheet-close');await frame();
      }
    }
    for(const n of water?[6,7,8]:[7,6,8])await use(n);
    await click('#map-markers [data-kind="exit"]');await click('#inspection-action');await frame();
    await poll(async()=>(await saved()).current.won,'Cargo exit closed');
    console.log('PASS',field,amount,locale,'turns',(await saved()).current.turn);
  }
  for(const [name,field] of [['rain','water'],['aurora','power']]){
    await open(name);
    assert.match(await read('#cargo-guide'),/18/);
    await click('#restart-room');await frame();
    assert.equal((await saved(name)).verification.quality.cargo.field,field);
  }
  assert((await saved()).current.won);
  for(const k of [SAVE_KEY,BACKUP_KEY])assert.equal(await evaluate('localStorage.getItem('+JSON.stringify(k)+')'),'reserved');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS 60 layouts, four automatic transitions and wins, previews, undo, reload, separate saves, no API calls.');
}finally{try{await page?.close()}finally{server.close()}}
