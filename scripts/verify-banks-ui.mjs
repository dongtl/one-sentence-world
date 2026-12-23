// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {banksRun} from '../app/web/offline-demo.mjs';

const output='work/banks-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=banks';
const key='demo/banks/'+SAVE_KEY;
let page;
try{
  await mkdir(output,{recursive:true});
  page=await ownedBrowser();
  const {command,evaluate,select,capture}=page;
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
  const settled=async()=>{await frame();await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walk stuck')};
  async function click(selector){
    await frame();
    const point=await evaluate(`(()=>{
      const e=document.querySelector(${JSON.stringify(selector)}),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);
      return {hit:e.contains(hit),x,y,id:hit?.id||hit?.className};
    })()`);
    if(!point.hit)await capture(output+'/blocked.png');
    assert(point.hit,selector+' '+JSON.stringify(point));
    const {x,y}=point;
    await command('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await command('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await frame();
  }
  await command('Emulation.setTouchEmulationEnabled',{enabled:true});
  await dimensions(1366,768);
  await command('Page.navigate',{url:root});await ready();
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await writeKey(SAVE_KEY,'campaign');await writeKey(BACKUP_KEY,'backup');
  const demo=banksRun(),forecast='#operation-forecast',action='#inspection-action';
  const marker=n=>'#map-markers [data-object-id="'+demo.room.objects[n-1].id+'"]';
  const shown=s=>evaluate('!!document.querySelector('+JSON.stringify(s)+')?.checkVisibility()');
  async function close(){
    if(await shown('#inspection-close'))await click('#inspection-close');
  }
  async function tap(s){
    await evaluate('document.querySelector('+JSON.stringify(s)+').scrollIntoView({block:"center"})');
    await click(s);
  }
  async function choose(n){
    await close();await tap(marker(n));
  }
  async function operate(n){
    await choose(n);
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click(action);await settled();
    }
    assert(!await evaluate('document.querySelector("#inspection-action").disabled'),'Blocked #'+n);
    await click(action);await settled();
  }
  const payout=forecast+' .bank-outcome';
  let checks=0,wins=0;
  assert.match(await read('#room-title'),/互供站|exchange/i);
  for(const lang of ['zh-CN','en']){
    const en=lang==='en';
    await dimensions(1366,768);await select('#language',lang);
    for(const [w,h] of [[1366,768],[1024,576],[390,844],[320,568]]){
      await dimensions(w,h);
      await writeKey(key,JSON.stringify(demo));await reload();
      assert(!await shown(payout));
      await operate(3);
      const opened=await saved();
      assert.deepEqual([opened.current.values.water,opened.current.values.power],[1,1]);
      await reload();
      for(const theme of ['forest','graphite','paper']){
        await select('#theme',theme);await frame();
        for(const n of [4,5]){
          await choose(n);
          assert(await shown(payout),'Missing payout #'+n+' '+await read(forecast));
          assert.match(await read(payout),n===4?(en?/water 1.*charge 0/i:/水 1.*电 0/):(en?/water 0.*charge 1/i:/水 0.*电 1/));
          assert(await shown(forecast+' .forecast-effect'),'Immediate changes missing');
          const issues=await evaluate(`(()=>{const bad=[];
            for(const el of document.querySelectorAll('#inspection-action,.bank-outcome')){
              const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.bottom-2);
              if(!el.contains(hit)||r.top<0||r.bottom>innerHeight||r.right>innerWidth||el.scrollWidth>el.clientWidth+1)
                bad.push([el.outerHTML.slice(0,160),r.y,r.bottom,hit?.id]);
            }
            return bad;
          })()`);
          if(issues.length)await capture(output+'/blocked.png');
          assert.deepEqual(issues,[],lang+' '+w+' '+theme+' #'+n);
          assert.deepEqual((await saved()).current,opened.current);
          if(n===5&&theme===(en?'graphite':'paper')&&[1366,320].includes(w))
            await capture(output+'/'+lang+(w===320?'-phone':'')+'.png');
          await close();checks++;
        }
      }
      if(w===1366){
        await operate(5);
        assert(!await shown(payout));
        await close();await tap('#undo-turn');await settled();
        await choose(4);assert(await shown(payout));await close();
      }
      const first=w===1366||w===320?5:4;
      await operate(first);await close();
      await reload();
      await choose(9-first);assert(!await shown(payout));await close();
      await operate(9-first);await operate(6);await close();
      await tap('#map-markers [data-kind=exit]');await click(action);await settled();
      const {current}=await saved();
      assert(current.won);
      assert.deepEqual([current.values.water,current.values.power],first===4?[1,0]:[0,1]);
      wins++;
    }
    console.log('PASS',lang,'before/after fork, reload, undo and both payouts');
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',checks,'forecasts,',wins,'touch wins, no API calls');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
