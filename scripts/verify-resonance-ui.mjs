// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {resonanceRun} from '../app/web/offline-demo.mjs';

const output='work/resonance-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=resonance';
const key='demo/resonance/'+SAVE_KEY;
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
  const demo=resonanceRun(),forecast='#operation-forecast',action='#inspection-action';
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

  const shift='#timed-reposition';
  async function choose(n){
    await close();
    await tap('#map-markers [data-object-id="'+demo.room.objects[n-1].id+'"]');
    assert.equal(await read('#inspection-number'),String(n));
  }
  async function operate(n){
    await choose(n);
    if(await evaluate('document.querySelector("#inspection-action").getAttribute("aria-describedby")==="operation-forecast"')){
      await click(action);await settled();
    }
    assert(await shown(action),'No operation at #'+n);
    await click(action);await settled();await close();
  }
  const walk=async selector=>{await click(selector);await settled()};
  const now=async()=> (await saved()).current;
  const position=async()=>{
    const s=await now();return [s.x,s.y,s.values[demo.room.timers[0]]];
  };
  let previews=0,wins=0;
  for(const lang of ['zh-CN','en']){
    const en=lang==='en';
    await dimensions(1366,768);await select('#language',lang);
    for(const [w,h] of [[1366,768],[960,480],[390,844],[320,568]]){
      await dimensions(w,h);await writeKey(key,JSON.stringify(demo));await reload();
      assert.match(await read('#room-title'),en?/Echo reconstruction/:/回声重构/);
      await operate(3);
      await tap('#open-memory');await tap('#memory-choices [data-fact=resource_power]');
      await click('#preview-confirm');await settled();
      const reset=await now();
      assert.deepEqual([reset.values.power,reset.values.water],[2,3]);
      assert.equal((await saved()).resetRecord.fact.value,2);
      for(const theme of ['forest','graphite','paper']){
        await select('#theme',theme);await frame();await choose(4);
        assert.match(await read(forecast),en?/right.*clock/i:/右侧.*超时/);
        const directory=await evaluate('document.querySelector("#device-catalog .device-entry:nth-child(4) .device-status").textContent');
        assert.match(directory,en?/right/i:/右侧/);
        assert.match(await read(action),/4/);
        await visible(action+','+forecast+' strong');
        assert.deepEqual(await now(),reset);
        assert(!await shown(shift));
        if(w===1366&&theme===(en?'graphite':'paper'))await capture(output+'/'+lang+'.png');
        await close();previews++;
      }
      await choose(4);await walk(action);
      assert.deepEqual(await position(),[3,3,0]);
      await close();await tap('#undo-turn');await settled();
      assert.deepEqual(await now(),reset,'undo one complete walk');
      // Deliberately choose the shorter wrong side and reload the save.
      for(let i=0;i<2;i++)await tap('button[data-dy="-1"]');
      const near=await now();
      assert.deepEqual(await position(),[1,3,0]);
      await reload();await choose(4);
      assert(await shown(shift));assert(await shown(action));
      assert.match(await read(shift),en?/switch sides/i:/换边/);
      assert.match(await read(action),en?/operate/i:/操作/);
      assert.match(await evaluate('document.querySelector("#inspection-status").textContent'),en?/too slow/i:/超时/);
      await visible(action+','+shift);
      assert.deepEqual(await now(),near);
      if(w===320||w===960)await capture(output+'/'+lang+(w===320?'-phone':'-short')+'.png');
      if(w===390){
        await close();await tap('#request-hint');
        await poll(()=>evaluate('document.querySelector("#hint-text").dataset.state==="ready"'),'No hint');
        await choose(4);
        const measurements=[];
        for(const width of [568,480]){
          await dimensions(width,320);await frame();
          assert(await shown('#hint-text'));
          assert(await shown(shift)&&await shown(action));
          const heights=await evaluate(`(()=>{
            const box=document.querySelector('.inspector-body'),forecast=document.querySelector('#operation-forecast');
            const button=document.querySelector('#inspection-action').getBoundingClientRect();
            const sheet=document.querySelector('#inspector').getBoundingClientRect();
            return [box.clientHeight,Math.min(box.getBoundingClientRect().bottom,forecast.getBoundingClientRect().bottom)-
              forecast.getBoundingClientRect().top,Math.round(sheet.bottom-button.bottom)];
          })()`);
          measurements.push([width,...heights]);
          await capture(output+'/'+lang+'-'+width+'.png');
        }
        console.log('Landscape',lang,JSON.stringify(measurements));
        for(const [,body,forecast,margin] of measurements){
          assert(body>=36&&forecast>=24&&margin>=0,'Both actions and the forecast must fit with a visible hint');
        }
        for(const width of [568,480]){
          await dimensions(width,320);await frame();
          await visible(action+','+shift+',#inspection-close');
          await evaluate('document.querySelector("#device-rules-title").scrollIntoView({block:"nearest"})');
          await frame();await visible('#device-rules-title');
          await evaluate('document.querySelector(".inspector-body").scrollTop=0');
        }
        assert.deepEqual(await now(),near,'rotating or reading the rules cannot take a turn');
      }
      if(w===960){
        await evaluate('document.querySelector("#timed-reposition").focus()');
        for(const type of ['keyDown','keyUp'])await command('Input.dispatchKeyEvent',
          {type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,...(type==='keyDown'?{text:'\r'}:{})});
        await settled();
      }else await walk(shift);
      if(w===390)await dimensions(w,h);
      assert.deepEqual(await position(),[3,3,0]);
      assert(!await shown(shift));
      if(w===1366){
        await tap('#undo-turn');await settled();assert.deepEqual(await now(),near);
        await choose(4);
        await walk(action);assert.deepEqual(await position(),[1,3,12],'operate in place by choice');
        await tap('#undo-turn');await settled();assert.deepEqual(await now(),near);
        await choose(4);await walk(shift);
      }
      await operate(4);assert.equal((await position())[2],12);
      await operate(5);assert.equal((await position())[2],4);
      await reload();await choose(6);
      assert.match(await read(forecast),/4 → 1/);
      await walk(action);assert.equal((await position())[2],1);
      await walk(action);await close();
      await tap('#map-markers [data-kind=exit]');await walk(action);
      assert((await now()).won);wins++;
      console.log('PASS',lang,w,h,'reset, forecast, opposite side, undo, resume and seal with one tick');
    }
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  assert.equal(wins,8);assert.equal(previews,24);
  console.log('PASS',previews,'forecasts,',wins,'wins, no API calls');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
