// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {yardRun} from '../app/web/offline-demo.mjs';

const output='work/yard-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=yard';
const key='demo/yard/'+SAVE_KEY;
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
  const demo=yardRun(),forecast='#operation-forecast',action='#inspection-action';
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

  const tools='#yard-tools',target='#yard-action',cars='#yard-cars',order='#yard-order';
  const lever=n=>'#yard-swap-'+n;
  const arrange=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').dataset.cars');
  const disabled=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').disabled');
  async function checkFocus(){
    if(await evaluate('document.documentElement.dataset.playLayout==="narrow"'))
      assert.equal(await evaluate('document.activeElement.id||document.activeElement.tagName'),'yard-action','Keep keyboard focus on the visible order action');
  }
  async function operate(selector,n,expected){
    await close();
    await visible(selector);
    assert.equal(await evaluate('document.querySelector('+JSON.stringify(selector)+').dataset.objectId'),demo.room.objects[n-1].id);
    await click(selector);
    if(expected)assert((await read(forecast)).includes(expected),await read(forecast));
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await visible(action);await click(action);await settled();
    }
    await visible(action);await click(action);await settled();await close();
  }

  const train=()=>evaluate(`(()=>{
    const c=document.querySelector('#board-wrap canvas');
    const row=c.getContext('2d').getImageData(0,0,c.width,Math.floor(c.height/7));
    return [...row.data].reduce((a,b)=>Math.imul(a^b,16777619)>>>0,2166136261);
  })()`);
  let wins=0;
  for(const lang of ['zh-CN','en']){
    const en=lang==='en',line=value=>en?value:value.replaceAll('W','水').replaceAll('P','电');
    await dimensions(1366,768);await select('#language',lang);
    for(const [w,h,route] of [[1366,768,'power'],[1024,480,'water'],[390,844,'power'],[320,568,'water']]){
      await dimensions(w,h);await writeKey(key,JSON.stringify(demo));await reload();
      assert(await shown(tools),'No switchyard');
      assert.match(await read('#room-title'),en?/Switchyard/:/车厢编组/);
      if(w<800)await evaluate('document.querySelector("#yard-tools").scrollIntoView({block:"start"})');
      await operate(target,3);
      await checkFocus();
      assert.match(await read(target),en?/Keep/:/留/);
      await click(target);assert(await shown('#memory-choices.reset-choices'));
      await tap('#memory-choices [data-fact=resource_'+route+']');
      await click('#preview-confirm');await settled();
      await checkFocus();
      await operate(target,3);
      assert.equal(await arrange(cars),'WPPW');
      assert.equal(await arrange(order),route==='water'?'WWPP':'PPWW');
      assert(await disabled(lever(5)));
      for(const theme of ['forest','paper','graphite']){
        await select('#theme',theme);await frame();
        await evaluate('document.querySelector("#yard-tools").scrollIntoView({block:"start"})');await frame();
        if(w>800){
          assert(await evaluate('document.documentElement.scrollHeight<=innerHeight+1'));
          await visible('#board-wrap,#play-feedback,#request-hint');
        }
        await visible('#yard-tools,#yard-cars,#yard-order,#yard-tools button');
      }
      const first=route==='power'?4:6,mid=first===4?'PWPW':'WPWP';
      await select('#theme',en?'graphite':'paper');
      if(w===1366){
        await click(lever(first));await frame();
        await capture(output+'/'+lang+'.png');
        assert((await read(forecast)).includes(line(mid)),await read(forecast));
      }
      if(w===320)await capture(output+'/'+lang+'-phone.png');
      const before=await train();
      await operate(lever(first),first,line(mid));
      assert.notEqual(await train(),before,'Train on the map must follow actual swaps');
      assert.equal(await arrange(cars),mid);
      if(w===1366){
        await operate(lever(first),first,line('WPPW'));
        assert.equal(await arrange(cars),'WPPW');
        await click('#undo-turn');await settled();
        assert.equal(await arrange(cars),mid);
      }
      await reload();assert.equal(await arrange(cars),mid);
      await evaluate('document.querySelector("#yard-tools").scrollIntoView({block:"start"})');
      await operate(lever(5),5,line(route==='water'?'WWPP':'PPWW'));
      assert.equal(await arrange(cars),await arrange(order));
      await checkFocus();
      assert.match(await read(target),en?/Dispatch/:/发车/);
      await operate(target,7);
      await tap('#map-markers [data-kind=exit]');await click(action);await settled();
      const {current}=await saved();
      assert(current.won);
      assert.deepEqual([current.values.water,current.values.power],route==='water'?[3,1]:[1,3]);
      wins++;console.log('PASS',lang,w,h,route);
    }
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',wins,'finishes, both orders, three themes, reversal, undo, reload, no API calls.');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
