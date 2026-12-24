// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Isolated profile and temporary offline server.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {createGameServer} from '../server.mjs';
import {gardenRun,echoRun} from '../app/web/offline-demo.mjs';
import {advanceRun,choiceHistory} from '../app/web/progression.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {findSolution,findPlayableSolution,replay} from '../app/game/engine.mjs';

const run=gardenRun(),{room,startFact,verification}=run;
const ends=verification.quality.tradeFinishes;
const output='work/garden-ui',key='demo/garden/'+SAVE_KEY;
const other=['','demo/tide/','demo/loom/','demo/echo/','demo/balance/','demo/depot/'].flatMap(prefix=>[prefix+SAVE_KEY,prefix+BACKUP_KEY]);
const calls=[],server=createGameServer({provider:{}}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
let page;
try{
  await mkdir(output,{recursive:true});
  page=await ownedBrowser();
  const {click,select,evaluate,command,capture}=page;
  const ready=()=>poll(()=>evaluate('!!document.querySelector("#room-title")?.textContent'),'Room not ready');
  const frame=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const current=()=>evaluate('JSON.parse(localStorage.getItem("'+key+'"))?.current');
  const guide=()=>evaluate('document.querySelector("#trade-guide")?.innerText');
  const readings=()=>evaluate('[...document.querySelectorAll("#trade-guide [data-pair]")].map(x=>({...x.dataset}))');
  const marker=id=>'#map-markers [data-object-id="'+id+'"]';
  const settle=async()=>{await frame();await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walk pending')};
  const dimensions=async(width,height)=>{
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
    await frame();
    const fits=await evaluate(`(()=>{
      const bar=document.querySelector('#trade-guide'),area=document.querySelector('.map-viewport');
      return bar.checkVisibility()&&bar.scrollWidth<=bar.clientWidth+1&&area.clientHeight>=130&&
        [...bar.querySelectorAll('[data-pair]')].every(n=>n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1)&&
        document.documentElement.scrollWidth<=innerWidth+1&&(innerWidth<1000||document.documentElement.scrollHeight<=innerHeight+1);
    })()`);
    assert(fits,'Guide or board clipped '+width+'x'+height);
  };
  const play=async(id,after)=>{
    await click(marker(id));await frame();
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click('#inspection-action');await settle();
    }
    const forecast=(await readings())[0];
    assert.equal(forecast.next,after.water+','+after.power,'Selected operation preview');
    await click('#inspection-action');await settle();
    const state=await current();
    assert.deepEqual([state.values.water,state.values.power],[after.water,after.power]);
    assert.equal((await readings())[0].amount,after.water+','+after.power);
  };
  await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?demo=garden'});await ready();
  await evaluate('for(const k of '+JSON.stringify(other)+')localStorage.setItem(k,"reserved")');
  for(const lang of ['zh-CN','en']){
    const english=lang==='en',field=english?'power':'water';
    if(english){
      await click('#new-game');await click('#restart-dialog [value=confirm]');
      await poll(async()=> (await current()).turn===0,'New demo did not start');
    }
    await select('#language',lang);
    assert.match((await guide())??'',english?/Rain.*Light/s:/雨花.*光花/s);
    assert.deepEqual((await readings()).slice(1).map(x=>x.amount),[ends.water,ends.power].map(e=>e.water+','+e.power));
    const goal=ends[field],exit={...room.exit,when:[...room.exit.when,['water','=',goal.water],['power','=',goal.power]]};
    const solution=findSolution({...room,exit},startFact);
    const uses=[];
    const done=replay(room,solution.actions,startFact,({state},a)=>{if(a.type==='interact')uses.push([a.id,state.values])});
    assert(done.valid&&done.state.won);
    await play(...uses[0]);await click('#undo-turn');await frame();
    assert.equal((await readings())[0].amount,'3,0');
    await play(...uses[0]);
    const prepared=await current();
    await command('Page.reload');await ready();assert.deepEqual(await current(),prepared);
    await click('#open-memory');await frame();
    const choices=await evaluate('[...document.querySelectorAll("#memory-choices [data-fact]")].map(n=>n.dataset.fact)');
    assert.equal(choices.length,3);
    for(const fact of choices){
      await click('#memory-choices [data-fact="'+fact+'"]');
      await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Missing reset preview');
      assert.match(await evaluate('document.querySelector("#preview-consequence").textContent'),english?/cannot win/i:/无法通关/);
      await click('#memory-dialog [value=edit]');await frame();
    }
    await click('#memory-sheet-close');await frame();
    assert.deepEqual(await current(),prepared);
    const rates=await evaluate('[...document.querySelectorAll(".device-status")].map(n=>n.textContent).filter(t=>t.includes("→"))');
    assert.equal(rates.length,3);
    await click(marker(uses[1][0]));await frame();
    for(const theme of ['forest','graphite','paper']){
      await select('#theme',theme);
      for(const [w,h] of [[320,568],[390,844],[1024,576],[1366,768],[1910,915]])await dimensions(w,h);
    }
    await select('#theme',english?'graphite':'paper');
    await dimensions(1366,768);await capture(output+'/'+lang+'.png');
    for(const step of uses.slice(1,-1))await play(...step);
    if(goal.water===startFact.value){
      await click('#open-memory');await frame();await click('#memory-choices [data-fact=resource_water]');
      await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Missing recoverable preview');
      assert.doesNotMatch(await evaluate('document.querySelector("#preview-consequence").textContent'),/cannot win|无法通关/i);
      await click('#memory-dialog [value=edit]');await frame();await click('#memory-sheet-close');await frame();
    }
    await click(marker(uses.at(-1)[0]));await frame();
    assert.equal((await readings()).find(n=>n.pair===field).matched,'true');
    await capture(output+'/'+lang+'-ready.png');
    await play(...uses.at(-1));
    await capture(output+'/'+lang+'-bloom.png');
    if(!(await current()).won){
      await click('#map-markers [data-kind=exit]');await frame();await click('#inspection-action');await settle();
    }
    const finish=await current();assert(finish.won);
    assert.deepEqual([finish.values.water,finish.values.power],[goal.water,goal.power]);
    await command('Page.reload');await ready();assert.deepEqual(await current(),finish);
    await click('#open-memory');await frame();
    assert(await evaluate('document.querySelector("#memory-choices [data-fact=resource_'+field+']").checkVisibility()'));
    await click('#memory-sheet-close');
    console.log('PASS',lang,field,goal);
  }
  // A real automatic exit, with history produced from play, must advertise
  // the same contract on the card, confirmation and next room.
  let previous=echoRun();
  // Follow actual water offers. The first trade at this paired exit is
  // a reserve offer, and intervening ferry/cargo routes can shift the
  // next ordinary garden. Bound the search so a lost route still fails.
  for(let i=0;i<=10;i++){
    const {room,startFact}=previous;
    previous.current=replay(room,findPlayableSolution(room,startFact).actions,startFact).state;
    assert(previous.current.won);
    const remembered=captureFact(room,previous.current,'resource_water');
    const request={protocolVersion:2,qualityVersion:1,seed:previous.seed,index:previous.index+1,
      director:{version:1,mode:'auto'},generationMode:'offline',remembered};
    const offer=directorTarget({...request,history:choiceHistory(previous,remembered,'auto')});
    if(offer.factRoute==='exchange'&&!offer.reserve)break;
    assert(i<10,'No ordinary water trade after ten water choices');
    previous=(await advanceRun(previous,request,{generateOffline:body=>generateRoom(body)})).nextRun;
  }
  await evaluate('localStorage.setItem("'+key+'",'+JSON.stringify(JSON.stringify(previous))+')');
  await command('Page.reload');await ready();
  const waterCard='#memory-choices [data-fact=resource_water]';
  for(const lang of ['zh-CN','en']){
    await select('#language',lang);await click('#open-memory');await frame();
    const copy=lang==='en'?/water or charge/i:/水多还是电多/;
    assert.match(await evaluate('document.querySelector("'+waterCard+'").textContent'),copy);
    await click(waterCard);await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No confirmation');
    assert.match(await evaluate('document.querySelector("#preview-consequence").textContent'),copy);
    if(lang==='zh-CN'){
      await click('#memory-dialog [value=edit]');await frame();await click('#memory-sheet-close');await frame();
    }else{
      await click('#preview-confirm');
      await poll(()=>evaluate('!document.querySelector("#trade-guide").hidden'),'Expected an automatic trade room');
      assert.equal(await evaluate('JSON.parse(localStorage.getItem("'+key+'")).verification.factRoute'),'exchange');
    }
  }
  for(const k of other)assert.equal(await evaluate('localStorage.getItem('+JSON.stringify(k)+')'),'reserved');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS 30 sizes/themes/languages, both wins, rates, actual forecasts, undo, reload and isolated storage.');
}finally{await page?.close();server.close()}
