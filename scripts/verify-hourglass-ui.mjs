// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {hourglassRun} from '../app/web/offline-demo.mjs';

const output='work/hourglass-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=hourglass';
const key='demo/hourglass/'+SAVE_KEY;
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
  const demo=hourglassRun(),forecast='#operation-forecast',action='#inspection-action';
  const shown=s=>evaluate('!!document.querySelector('+JSON.stringify(s)+')?.checkVisibility()');
  async function close(){
    if(await shown('#inspection-close'))await click('#inspection-close');
  }
  async function tap(s){
    await evaluate('document.querySelector('+JSON.stringify(s)+').scrollIntoView({block:"center"})');
    await click(s);
  }
  async function visible(selector){
    const issues=await evaluate(`(()=>{
      const bad=[];
      for(const e of document.querySelectorAll(${JSON.stringify(selector)})){
        if(!e.checkVisibility())continue;
        const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.bottom-2);
        if(!e.contains(hit)||r.top<0||r.bottom>innerHeight||r.right>innerWidth+1||r.x<0||e.scrollWidth>e.clientWidth+1)
          bad.push([e.outerHTML.slice(0,90),r.x,r.y,r.bottom,hit?.id]);
      }
      return bad;
    })()`);
    if(issues.length)await capture(output+'/blocked.png');
    assert.deepEqual(issues,[]);
  }

  const bar='#hourglass-tools',target='#hourglass-target',pause='#hourglass-wait';
  const now=async()=> (await saved()).current;
  const [sand,gate]=demo.room.timers;
  const clocks=async()=>{const s=await now();return [s.values[sand],s.values[gate]];};
  async function walk(n){
    await close();
    assert.match(await read(target),new RegExp('#'+n));
    await tap(target);
    assert.equal(await read('#inspection-number'),String(n));
    if(await evaluate('document.querySelector("#inspection-action").getAttribute("aria-describedby")==="operation-forecast"')){
      await click(action);await settled();
    }
  }
  async function use(n){
    await walk(n);await click(action);await settled();await close();
  }
  let wins=0;
  for(const lang of ['zh-CN','en']){
    const en=lang==='en';
    await dimensions(1366,768);await select('#language',lang);
    for(const [w,h,water] of [[1366,768,true],[960,480,false],[390,844,true],[320,568,false]]){
      await dimensions(w,h);await writeKey(key,JSON.stringify(demo));await reload();
      assert(await shown(bar),'Missing hourglass guide');
      const home=water?5:6,resource=water?'water':'power';
      await use(3);
      await tap(target);await tap('#memory-choices [data-fact=resource_'+resource+']');
      await click('#preview-confirm');await settled();
      assert.equal((await saved()).resetRecord.fact.definition.field,resource);
      await use(home);
      assert.deepEqual(await clocks(),[7,water?9:11]);
      if(w===1366){
        for(let i=0;i<7;i++)await tap(pause);
        assert.match(await read(target),en?/retry/i:/重试/);
        await use(home);
        assert.deepEqual(await clocks(),[7,9]);
      }
      await walk(4);assert.deepEqual(await clocks(),[4,water?6:8]);
      assert.match(await read('#inspection-status'),en?/flip available/i:/可翻转/);
      assert.match(await read(action),en?/flip/i:/翻转/);
      assert.match(await read(forecast),en?/sand/i:/沙/);await close();
      for(const theme of ['forest','graphite','paper']){
        await select('#theme',theme);await frame();
        await evaluate('document.querySelector("#hourglass-tools").scrollIntoView({block:"center"})');
        await visible(bar+','+target+','+pause+',#hourglass-status');
      }
      await select('#theme',en?'graphite':'paper');
      for(let i=0;i<(water?1:3);i++)await tap(pause);
      const atGlass=await now();
      await tap('#undo-turn');await settled();
      await tap(pause);assert.deepEqual(await now(),atGlass);
      await reload();assert.deepEqual(await now(),atGlass);
      if(w===1366||w===320)await capture(output+'/'+lang+(w===320?'-phone':'')+'.png');
      await use(4);
      assert.deepEqual(await clocks(),[water?4:6,4]);
      await reload();
      await walk(home);assert.deepEqual(await clocks(),[water?1:3,1]);
      await click(action);await settled();await close();
      assert.equal((await now()).values[resource],3);
      await tap('#map-markers [data-kind=exit]');await click(action);await settled();
      assert((await now()).won);wins++;
      console.log('PASS',lang,w,h,resource,'choice, flip, reload, exact return, exit');
    }
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  assert.equal(wins,8);console.log('PASS',wins,'wins, no API calls');
}catch(error){
  await page?.capture(output+'/failure.png');
  throw error;
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
