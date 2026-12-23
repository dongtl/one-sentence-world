// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Disposable headless test profile and offline fixture only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {createGameServer} from '../server.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {findSolution} from '../app/game/engine.mjs';

const server=createGameServer().listen(0,'127.0.0.1'),calls=[],output='work/ferry-balance-ui';
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
let page;
try{
  await mkdir(output,{recursive:true});
  page=await ownedBrowser();
  const {click,select,evaluate,command,capture}=page;
  const frame=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const saved=()=>evaluate('JSON.parse(localStorage.getItem('+JSON.stringify('demo/harbor/'+SAVE_KEY)+'))');
  const ready=async()=>{await poll(()=>evaluate('!!document.querySelector("#room-title")?.textContent'),'No room');await frame()};
  const read=sel=>evaluate('document.querySelector('+JSON.stringify(sel)+')?.innerText');
  const resize=async(width,height)=>{
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});await frame();
  };
  const tap=async selector=>{
    const point=await evaluate(`(()=>{
      const b=document.querySelector(${JSON.stringify(selector)});if(!b)return;
      const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(b.contains(document.elementFromPoint(x,y)))return {x,y};
    })()`);
    assert(point,'Unreachable '+selector);
    for(const type of ['mousePressed','mouseReleased'])await command('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
    await frame();
  };
  const inspect=async number=>{
    const before=await saved(),device=before.room.objects[number-1];
    const guide=before.verification.quality.ferry?'#ferry-guide':'#cargo-guide';
    await tap(guide+' button[data-object-id="'+device.id+'"]');
    assert.equal(await read('#inspection-number'),String(number));
    assert.deepEqual((await saved()).current,before.current);
  };
  const use=async number=>{
    await inspect(number);
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click('#inspection-action');await frame();
      await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walk stalled');
    }
    const turn=(await saved()).current.turn;
    await click('#inspection-action');await frame();
    assert.equal((await saved()).current.turn,turn+1,'Cannot operate #'+number);
  };
  const exit=async()=>{
    if(!(await saved()).current.won){
      await click('#map-markers [data-kind="exit"]');await click('#inspection-action');
      await poll(async()=>(await saved()).current.won,'Exit locked');await frame();
    }
    return (await saved()).current;
  };
  const layouts=async()=>{
    for(const theme of ['forest','graphite','paper']){
      await select('#theme',theme);await frame();
      for(const [w,h] of [[320,568],[390,844],[1024,576],[1366,768],[1910,915]]){
        await resize(w,h);
        const fits=await evaluate(`(()=>{
          const bar=document.getElementById('ferry-guide');
          return bar.checkVisibility()&&bar.scrollWidth<=bar.clientWidth+1&&
          [...bar.querySelectorAll('button:not([hidden])')].every(b=>b.clientHeight>=28&&b.scrollWidth<=b.clientWidth+1)&&
          document.documentElement.scrollWidth<=innerWidth+1&&document.getElementById('map-viewport').clientHeight>=130&&
          (innerWidth<1000||document.documentElement.scrollHeight<=innerHeight+1);
        })()`);
        assert(fits,'Port labels clipped at '+[theme,w,h]);
      }
    }
    await resize(1366,768);
  };
  await resize(1366,768);
  await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?demo=harbor'});await ready();
  assert(await evaluate('!!document.querySelector("#return-to-game")'),'Missing harbor demo');
  const reserved=[SAVE_KEY,BACKUP_KEY,'demo/ferry/'+SAVE_KEY];
  for(const k of reserved)await evaluate('localStorage.setItem('+JSON.stringify(k)+',"reserved")');
  const boards=new Map();
  for(const [lang,water,amount] of [['zh-CN',true,2],['en',false,3],['en',true,3],['zh-CN',false,2]]){
    const en=lang==='en',field=water?'water':'power',fact='resource_'+field;
    const port=en?(water?/near/i:/far/i):(water?/近港/:/远港/);
    await select('#language',lang);await click('#new-game');await click('#restart-dialog [value=confirm]');await frame();
    await poll(async()=>(await saved())?.index===3,'Demo restart failed');
    assert.match(await read('#ferry-guide'),en?/near.*far/is:/近港.*远港/s);
    if(water!==en)await layouts();
    await select('#theme',en?'graphite':'paper');await frame();
    await inspect(water?3:4);
    assert.match(await read('#inspection-description'),port);
    assert.match(await read('#inspection-description'),water?/8–10/:/16–20/);
    if(water!==en)await capture(output+'/'+lang+'.png');
    await use(water?3:4);
    if(!water)await use(5);
    await use(water?6:7);
    const before=await saved();
    await tap('#compare-ferry');
    await poll(()=>evaluate('!!document.querySelector("#ferry-comparison tbody")'),'Missing comparison');
    const counts=await evaluate('[...document.querySelectorAll("#ferry-comparison td")].map(c=>Number(c.textContent))');
    assert.equal(counts.length,6);
    assert.match(await read('#ferry-estimate'),port);
    assert(water?counts[2]<counts[5]:counts[2]>counts[5]);
    await resize(320,568);
    assert(await evaluate('(()=>{const d=document.getElementById("ferry-comparison");return d.scrollHeight<=d.clientHeight+1&&d.scrollWidth<=d.clientWidth+1})()'));
    await resize(1366,768);
    if(water!==en)await capture(output+'/'+lang+'-compare.png');
    await tap('#close-ferry-comparison');
    assert.deepEqual(await saved(),before);
    if(amount===3)await use(5);
    await use(water?7:6);await use(8);
    const done=await exit(),offset=amount===2?0:3;
    assert.equal(done.values[field],amount);assert.equal(done.turn-before.current.turn,counts[offset]);
    await click('#open-memory');await frame();
    const button='#memory-choices [data-fact="'+fact+'"]';
    await select('#director-mode','timed');assert.doesNotMatch(await read(button),port);
    await select('#director-mode','auto');assert.match(await read(button),port);
    await click(button);await frame();
    assert.match(await read('#preview-consequence'),port);
    await click('#preview-confirm');
    await poll(async()=>(await saved()).index===4,'No cargo room');await frame();
    await command('Page.reload');await ready();
    const arrived=await saved(),{room,startFact}=arrived;
    assert.equal(startFact.value,amount);assert.equal(startFact.definition.field,field);
    assert.match(await read('#mission-description'),port);
    if(boards.has(field))assert.deepEqual(room,boards.get(field));else boards.set(field,room);
    const path=findSolution(room,startFact);
    for(const a of path.actions.filter(a=>a.type==='interact'))await use(1+room.objects.findIndex(o=>o.id===a.id));
    const arrival=await exit();
    assert.equal(arrival.turn,counts[offset+1]);
    assert.equal(done.turn-before.current.turn+arrival.turn,counts[offset+2]);
    console.log('PASS',lang,field,amount,'paid/full totals',counts[2],counts[5]);
  }
  for(const k of reserved)assert.equal(await evaluate('localStorage.getItem('+JSON.stringify(k)+')'),'reserved');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS 30 layouts, 4 full transitions, actual wins, manual override, old save isolation and no API calls.');
}finally{try{await page?.close()}finally{server.close()}}
