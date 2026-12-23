// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {skyRun} from '../app/web/offline-demo.mjs';
import {skyChart} from '../app/game/puzzle-sky.mjs';

const output='work/sky-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=sky';
const key='demo/sky/'+SAVE_KEY;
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
  const demo=skyRun(),chart=skyChart(demo);
  const panel='#sky-tools',action='#inspection-action';
  const choice=n=>panel+' [data-stop="'+n+'"]';
  const shown=s=>evaluate('Boolean(document.querySelector('+JSON.stringify(s)+')?.checkVisibility())');
  assert(await shown(panel),'Sky flight panel not visible');
  const state=async()=>(await saved()).current;
  const remaining=async()=>(await state()).values[chart.clock];
  async function operate(n){
    await click(choice(n));
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click(action);await settled();
    }
    await click(action);await settled();
  }
  let layouts=0,finishes=0;
  for(const lang of ['zh-CN','en']){
    const en=lang==='en';
    await dimensions(1366,768);
    const stale=structuredClone(demo);
    stale.verification.brief.goal={zh:'去 4 号收帆',en:'Dock at #4'};
    stale.verification.brief.challenge={zh:'借风恢复到 2',en:'Restore range to 2'};
    await writeKey(key,JSON.stringify(stale));await reload();
    await select('#language',lang);await frame();
    await click('#open-memory');await frame();
    await page.click('#memory-choices [data-fact="resource_water"]');await frame();
    assert.match(await read('#preview-consequence'),en?/keep.*#3/i:/保留.*3 号/);
    await page.click('#memory-dialog [value="edit"]');await frame();
    await page.click('#memory-sheet-close');await frame();
    assert.equal((await state()).turn,0);
    assert.equal(await read('#mission-brief'),demo.verification.brief.challenge[en?'en':'zh']);
    assert.equal(await read('#mission-description'),demo.verification.brief.goal[en?'en':'zh']);
    assert.match(await read('#sky-status'),en?/7 steps/:/7 步/);
    assert.match(await read(choice(4)),en?/range 3/i:/航程 3/);
    assert.match(await read(choice(5)),en?/range 8/i:/航程 8/);
    await operate(4);await click('#undo-turn');await frame();
    assert.equal((await state()).values.water,2);
    await operate(4);await operate(3);
    const inflight=await saved();
    assert.equal(await remaining(),3);
    for(const theme of ['forest','graphite','paper']){
      await select('#theme',theme);
      for(const [w,h] of [[1366,768],[1024,576],[390,844],[320,568]]){
        await dimensions(w,h);await frame();
        const problems=await evaluate(`(()=>{
          const bad=[],board=document.querySelector('#board').getBoundingClientRect();
          const inPhone=innerWidth<500;
          if(board.height<140||document.documentElement.scrollWidth>innerWidth+1)bad.push('Board size');
          if(inPhone&&document.querySelector('#inspector').checkVisibility())bad.push('Inspector covers the map');
          if(innerWidth>=1366){
            const list=document.querySelector('#device-catalog'),rows=list.querySelectorAll('.device-entry');
            if(rows.length!==9||list.scrollHeight>list.clientHeight+1||
                rows[8].getBoundingClientRect().bottom>list.getBoundingClientRect().bottom+1)
              bad.push(['Exit #9 needs scrolling',list.scrollHeight,list.clientHeight]);
          }
          const buttons=document.querySelectorAll('#sky-tools button:not([hidden])');
          if(buttons.length!==3)bad.push('Missing flight controls');
          if(document.querySelector('#wait-turn').checkVisibility())bad.push('Two wait buttons');
          if(inPhone){
            const undo=document.querySelector('#undo-turn').getBoundingClientRect();
            if(!document.elementFromPoint(undo.x+undo.width/2,undo.bottom-2)?.closest('#undo-turn'))
              bad.push('Undo covered by feedback');
          }
          for(const el of [document.querySelector('#sky-status'),...buttons]){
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
    }
    assert.match(await read(choice(7)),en?/short|late/i:/差|不足/);
    assert.match(await read(choice(6)),/2/);
    await click('#sky-wait');await click('#sky-wait');await click('#sky-wait');
    assert.equal(await remaining(),0);
    await reload();
    assert.match(await read('#sky-status'),en?/retry/i:/重飞/);
    await operate(3);
    assert.equal(await remaining(),3);
    for(const [w,h,via] of [[320,568,true],[390,844,false],[1024,576,true],[1366,768,false]]){
      await dimensions(w,h);
      await writeKey(key,JSON.stringify(via?inflight:demo));await reload();
      if(via){
        await operate(6);await reload();
        assert.equal(await remaining(),10);
        assert.match(await read(choice(7)),/9/);
      }else{
        await operate(5);await operate(3);
        assert.equal(await remaining(),8);
        assert.match(await read(choice(7)),/7/);
      }
      await operate(7);
      assert.equal(await remaining(),0);
      await operate(8);
      const {values:v}=await state();
      assert.deepEqual([v.water,v.power],via?[3,1]:[1,3]);
      await click('#map-markers [data-kind=exit]');await click(action);await settled();
      assert((await state()).won);
      await page.click('#open-memory');await frame();
      assert.match(await read('#memory-choices'),en?/glider cargo is safely stored/i:/滑翔货物已安全入库/);
      finishes++;
    }
    console.log('PASS',lang,'both flights, undo, late and retry, reload after lift, package memory');
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',layouts,'layouts,',finishes,'touch finishes, no API requests');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
