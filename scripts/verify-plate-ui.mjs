// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {plateRun} from '../app/web/offline-demo.mjs';
import {plateChart} from '../app/game/puzzle-plate.mjs';

const output='work/plate-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=plate';
const key='demo/plate/'+SAVE_KEY;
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
  const demo=plateRun(),chart=plateChart(demo);
  const panel='#plate-tools',action='#inspection-action';
  const choice=n=>panel+' [data-stop="'+n+'"]';
  const shown=s=>evaluate('Boolean(document.querySelector('+JSON.stringify(s)+')?.checkVisibility())');
  assert(await shown(panel),'Plate panel not visible');
  const state=async()=>(await saved()).current;
  const values=async()=>(await state()).values;
  async function operate(n){
    await click(choice(n));
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click(action);await settled();
    }
    await click(action);await settled();
  }
  let layouts=0,wins=0;
  const lit=part=>evaluate(`[...document.querySelectorAll('#plate-'+${JSON.stringify(part)}+' [data-lit=true]')].map(n=>n.innerText).join('')`);
  const newRoom=async()=>{
    await writeKey(key,JSON.stringify(demo));await reload();
    await poll(()=>shown(choice(3)),'No exposure');
  };
  for(const lang of ['zh-CN','en']){
    const en=lang==='en';
    await dimensions(1366,768);await newRoom();await select('#language',lang);await frame();
    assert.equal(await lit('goal'),'AD');assert.equal(await lit('other'),'B');
    await operate(3);await operate(4);
    assert.deepEqual([(await values()).water,(await values()).power],[2,2]);
    await operate(4);await operate(3);
    await page.click('#open-memory');await frame();
    await page.click('#memory-choices [data-fact=resource_power]');await frame();
    assert.match(await read('#preview-consequence'),en?/keep full water/i:/保留满水/);
    await page.click('#memory-dialog [value="edit"]');await frame();await page.click('#memory-sheet-close');await frame();
    const viewports=[[1366,768],[1024,576],[390,844],[320,568]];
    for(const [w,h] of viewports){
      const water=w===1366||w===320;
      await dimensions(w,h);await newRoom();
      if(!water)await operate(4);
      await operate(3);
      await click('#plate-keep');
      await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Missing preview');
      assert(!await evaluate('document.querySelector("#preview-consequence").classList.contains("unwinnable")'));
      if(w===320)await capture(output+'/'+lang+'-reset.png');
      await click('#preview-confirm');
      await poll(async()=>!!(await saved()).resetRecord,'No reset');
      await frame();
      assert.equal((await values())[chart.carrier],0);
      await operate(8);await operate(water?5:4);
      await reload();
      const current=water?'AB':'A';
      assert.equal(await lit('other'),current);
      assert.equal(await lit('goal'),water?'AD':'B');
      if(w===1366){
        await click(choice(6));
        assert.match(await read('#goal-conditions'),en?/After #6.*AC/:/6 号.*AC/);
        assert.equal(await lit('other'),'AB','Inspection spent a move');
      }
      for(const theme of ['forest','graphite','paper']){
        await select('#theme',theme);await frame();
        const problems=await evaluate(`(()=>{
          const bad=[],board=document.querySelector('#board').getBoundingClientRect();
          if(board.height<140||document.documentElement.scrollWidth>innerWidth+1)bad.push('Board size');
          if(innerWidth>=1366){
            const list=document.querySelector('#device-catalog'),rows=list.querySelectorAll('.device-entry');
            if(rows.length!==9||list.scrollHeight>list.clientHeight+1||rows[8].getBoundingClientRect().bottom>list.getBoundingClientRect().bottom+1)
              bad.push(['Exit #9 needs scrolling',list.scrollHeight,list.clientHeight]);
          }
          const buttons=document.querySelectorAll('#plate-tools button:not([hidden])');
          if(buttons.length!==4)bad.push('Missing switches');
          const stars=document.querySelectorAll('#plate-tools [data-lit]');
          if(stars.length!==8)bad.push('Missing stars');
          for(const el of [document.querySelector('#plate-status'),...stars,...buttons]){
            const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
            if(!el.contains(hit)||r.bottom>board.top+1||el.scrollWidth>el.clientWidth+1||r.left<0||r.right>innerWidth+1)
              bad.push([el.innerText,hit?.id,r.y,el.scrollWidth,el.clientWidth]);
          }
          return bad;
        })()`);
        if(problems.length)await capture(output+'/bad.png');
        assert.deepEqual(problems,[],lang+' '+theme+' '+w+' '+JSON.stringify(problems));
        if(theme===(en?'graphite':'paper')&&[320,1366].includes(w))
          await capture(output+'/'+lang+(w===320?'-phone':'')+'.png');
        layouts++;
      }
      await operate(water?5:4);assert.equal(await lit('other'),'');
      await operate(water?5:4);assert.equal(await lit('other'),current);
      for(const n of water?[6,7]:[5])await operate(n);
      assert.equal(await lit('other'),await lit('goal'));
      await operate(8);
      const v=await values();
      assert.deepEqual([v.water,v.power],water?[3,1]:[1,3]);
      await click('#map-markers [data-kind=exit]');await click(action);await settled();
      assert((await state()).won);
      await page.click('#open-memory');await frame();
      assert.match(await read('#memory-choices'),en?/star chart is printed/i:/星图已冲印完成/);
      wins++;
    }
    console.log('PASS',lang,'switch plates, reset warning, real reset, load, undo a pair, reload and print');
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',layouts,'layouts,',wins,'touch finishes, no API requests');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
