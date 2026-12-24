// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {freightRun} from '../app/web/offline-demo.mjs';

const output='work/freight-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=freight';
const key='demo/freight/'+SAVE_KEY;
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
  const demo=freightRun(),forecast='#operation-forecast',action='#inspection-action';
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

  const tools='#freight-tools',target='#freight-action';
  const crate=n=>'#freight-crate-'+n;
  const disabled=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').disabled');
  const phase=()=>evaluate('document.querySelector("#freight-tools").dataset.phase');
  const clock=()=>evaluate('Number(document.querySelector("#freight-clock").dataset.turns)');
  const load=()=>evaluate('Number(document.querySelector("#freight-load").dataset.weight)');
  async function press(key,code){
    for(const type of ['keyDown','keyUp'])await command('Input.dispatchKeyEvent',{type,key,code});
    await frame();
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
      assert(await shown(tools),'No freight controls');
      assert.match(await read('#room-title'),en?/Tide freight/:/赶潮装船/);
      const reveal=async()=>{await evaluate('document.querySelector("#freight-tools").scrollIntoView({block:"start"})');await frame()};
      if(w<800)await reveal();
      assert.match(await read(target),en?/Open/:/开闸/);
      assert(await disabled(crate(4)));
      await operate(target,3);
      assert.equal(await clock(),12);
      assert.equal(await phase(),'sailing');
      assert.equal(await load(),0);
      assert.notEqual(await read('#inspection-number'),'3','Never default to dumping the cargo');
      if(w===1366){
        for(const [width,height] of [[960,480],[1152,540],[801,541],[801,590],[900,600],[1280,600],[1536,864],[1910,915]]){
          await dimensions(width,height);await frame();
          await visible('#freight-tools,#freight-tools strong,#freight-tools button,#board-wrap,#play-feedback');
        }
        await dimensions(w,h);await frame();
      }
      for(const theme of ['forest','paper','graphite']){
        await select('#theme',theme);await frame();await reveal();
        if(w>800){
          assert(await evaluate('document.documentElement.scrollHeight<=innerHeight+1'),'Desktop must fit');
          await visible('#board-wrap,#play-feedback,#request-hint');
        }
        await visible('#freight-tools,#freight-tools strong,#freight-tools button');
      }
      await select('#theme',en?'graphite':'paper');
      if(w===1366){
        await operate(crate(7),7);
        await operate(crate(5),5,en?'Short by 3':'差 3 回合');
        assert.equal(await load(),7);
        assert.equal(await phase(),'late');
        await click('#wait-turn');await click('#wait-turn');
        assert.equal(await phase(),'expired');
        await operate(target,3,en?'Clear':'清空');
        assert.equal(await clock(),12);assert.equal(await load(),0);
        await operate(crate(4),4);
        await operate(crate(5),5,en?'No order':'重量不符');
        assert.equal(await phase(),'mismatch');
        await operate(target,3);
        assert.equal(await clock(),12);assert.equal(await load(),0);
        await click('#wait-turn');await click('#undo-turn');await settled();
        assert.equal(await clock(),12);
        await writeKey(key,JSON.stringify(demo));await reload();
        await operate(target,3);
        await click('#wait-turn');
      }
      const before=await mural();
      const [a,b,sum]=route==='water'?[4,6,3]:[5,7,7];
      if(w===1024){
        await evaluate('document.getElementById("freight-crate-4").focus()');
        await press('ArrowDown','ArrowDown');await press('e','KeyE');
        assert.equal(await load(),1);
      }else await operate(crate(a),a);
      assert.notEqual(await mural(),before,'Loaded crate should appear on the boat');
      const remaining=await clock(),carried=await load();
      assert(carried>0&&remaining>0);
      assert(await disabled(crate(a)));
      if(w<800)assert(await evaluate('document.activeElement.matches("#freight-tools button:enabled")'));
      await reload();await reveal();
      assert.equal(await clock(),remaining);assert.equal(await load(),carried);
      assert.notEqual(await read('#inspection-number'),'3');
      if(w===1366){
        await click(crate(b));await frame();
        assert.match(await read(forecast),en?/Last turn/:/最后 1 回合/);
        await capture(output+'/'+lang+'.png');
      }
      if(w===320)await capture(output+'/'+lang+'-phone.png');
      await operate(crate(b),b,(en?'Total ':'合重 ')+sum);
      assert.equal(await load(),sum);assert.equal(await phase(),'deliver');
      assert.equal(await read('#inspection-number'),'8');
      assert.match(await read(target),en?/Deliver/:/交货/);
      await operate(target,8);
      assert.equal(await phase(),'done');
      await tap('#map-markers [data-kind=exit]');await click(action);await settled();
      const {current}=await saved();
      assert(current.won);
      assert.deepEqual([current.values.water,current.values.power],route==='water'?[3,1]:[1,3]);
      wins++;console.log('PASS',lang,w,h,route);
    }
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',wins,'finishes, both tide orders, three themes, deadline, wrong weight, retry, undo, reload, keyboard, no API calls.');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
