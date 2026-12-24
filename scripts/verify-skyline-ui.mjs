// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {skylineRun} from '../app/web/offline-demo.mjs';

const output='work/skyline-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=skyline';
const key='demo/skyline/'+SAVE_KEY;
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
  const demo=skylineRun(),forecast='#operation-forecast',action='#inspection-action';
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

  const tools='#skyline-tools',target='#skyline-action',screen='#skyline-current';
  const lever=n=>'#skyline-slide-'+n;
  const shape=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').dataset.shape');
  const disabled=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').disabled');
  const focus=async()=>{
    if(await evaluate('document.documentElement.dataset.playLayout==="narrow"'))
      assert(await evaluate('document.activeElement.matches("#skyline-tools button:enabled")&&document.activeElement.checkVisibility()'));
  };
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

  const mural=()=>evaluate(`(()=>{
    const c=document.querySelector('#board-wrap canvas');
    const row=c.getContext('2d').getImageData(0,0,c.width,Math.floor(c.height/7));
    return [...row.data].reduce((a,b)=>Math.imul(a^b,16777619)>>>0,2166136261);
  })()`);
  let wins=0;
  for(const lang of ['zh-CN','en']){
    const en=lang==='en';
    await dimensions(1366,768);await select('#language',lang);
    for(const [w,h,route] of [[1366,768,'power'],[1024,480,'water'],[390,844,'power'],[320,568,'water']]){
      await dimensions(w,h);await writeKey(key,JSON.stringify(demo));await reload();
      assert(await shown(tools),'No skyline controls');
      assert.match(await read('#room-title'),en?/Skyline theatre/:/叠影剧场/);
      const reveal=async()=>{await evaluate('document.querySelector("#skyline-tools").scrollIntoView({block:"start"})');await frame()};
      if(w<800)await reveal();
      assert.match(await read(target),en?/Light/:/点灯/);
      await operate(target,3);await focus();
      assert.equal(await shape(screen),'231312');
      assert(await disabled(lever(5))&&await disabled(lever(6)));
      assert(!await shown(target));
      if(w===1366){
        for(const [width,height] of [[960,480],[1152,540],[801,541],[801,590],[900,600],[1280,600],[1536,864],[1910,915]]){
          await dimensions(width,height);await frame();
          await visible('#skyline-tools,#skyline-tools [data-shape],#skyline-tools button,#board-wrap,#play-feedback');
        }
        await dimensions(w,h);await frame();
      }
      for(const theme of ['forest','paper','graphite']){
        await select('#theme',theme);await frame();await reveal();
        if(w>800){
          assert(await evaluate('document.documentElement.scrollHeight<=innerHeight+1'),'Desktop must fit');
          await visible('#board-wrap,#play-feedback,#request-hint');
        }
        await visible('#skyline-tools,#skyline-tools [data-shape],#skyline-tools button');
      }
      await select('#theme',en?'graphite':'paper');
      if(w===1366){
        await click('#map-markers [data-object-id="'+demo.room.objects[7].id+'"]');
        await click('#device-rules-title');
        const rules=await read('#rule-branches');
        assert.doesNotMatch(rules,/Space before|左侧空格/);
        for(const word of ['323100','031231',en?'Projector':'投影灯',en?'Printed':'已印影'])
          assert(rules.includes(word),rules);
        await click('#device-rules-title');
        await click(lever(4));await frame();
        await capture(output+'/'+lang+'.png');
        assert((await read(forecast)).includes('233120'),await read(forecast));
      }
      if(w===320)await capture(output+'/'+lang+'-phone.png');
      const before=await mural();
      await operate(lever(4),4,'233120');await focus();
      assert.notEqual(await mural(),before,'The projected skyline must follow the rails');
      assert.equal(await shape(screen),'233120');
      if(w===1366){
        await operate(lever(5),5,'231312');
        assert.equal(await shape(screen),'231312');
        await click('#undo-turn');await settled();
        assert.equal(await shape(screen),'233120');
      }
      await reload();assert.equal(await shape(screen),'233120');await reveal();
      await operate(lever(4),4,'231200');
      if(route==='water'){
        await operate(lever(4),4,'332000');
        await operate(lever(7),7,'323100');
      }else{
        for(const value of ['033200','032310','031231'])await operate(lever(7),7,value);
      }
      assert.equal(await shape(screen),await shape('#skyline-'+route));
      await focus();
      assert.match(await read(target),en?/Print/:/印影/);
      await operate(target,8);
      await tap('#map-markers [data-kind=exit]');await click(action);await settled();
      const {current}=await saved();
      assert(current.won);
      assert.deepEqual([current.values.water,current.values.power],route==='water'?[3,1]:[1,3]);
      wins++;console.log('PASS',lang,w,h,route);
    }
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',wins,'finishes, both silhouettes, three themes, reversal, undo, reload, no API calls.');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
