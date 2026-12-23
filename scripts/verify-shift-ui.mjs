// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {shiftRun} from '../app/web/offline-demo.mjs';

const output='work/shift-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=shift';
const key='demo/shift/'+SAVE_KEY;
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
  const demo=shiftRun(),clock=demo.room.timers[0];
  const panel='#shift-tools',action='#inspection-action';
  const choice=n=>panel+' [data-stop="'+n+'"]';
  const shown=s=>evaluate('Boolean(document.querySelector('+JSON.stringify(s)+')?.checkVisibility())');
  assert(await shown(panel),'Shift panel not visible');
  const obscured=()=>evaluate(`['#wait-turn','#undo-turn','#request-hint'].filter(selector=>{
    const b=document.querySelector(selector),r=b.getBoundingClientRect();
    return !b.contains(document.elementFromPoint(r.left+r.width/2,r.bottom-3))||b.scrollWidth>b.clientWidth+1;
  })`);
  await dimensions(320,568);
  assert(await evaluate(`[...document.querySelectorAll('#map-markers .map-caption')].every(c=>{
    const badge=c.getBoundingClientRect(),tile=c.parentElement.getBoundingClientRect();
    return badge.right<=tile.left+tile.width*.5&&badge.bottom<=tile.top+tile.height*.5;
  })`),'Phone badges cover the center of a tram tile');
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
  const newRoom=async()=>{
    await writeKey(key,JSON.stringify(demo));await reload();
    await poll(()=>shown(choice(3)),'No platform');
  };
  const total=()=>read('#shift-total');
  for(const lang of ['zh-CN','en']){
    const en=lang==='en';
    await dimensions(1366,768);await newRoom();await select('#language',lang);await frame();
    for(const [w,h] of [[1366,768],[1024,576],[390,844],[320,568]]){
      await dimensions(w,h);await newRoom();
      assert(!await shown('#counter-meter'));
      assert.match(await total(),/3\s*\/\s*11/);
      await operate(3);
      await operate(4);
      assert.match(await total(),/6\s*\/\s*11/);
      await operate(5);
      assert.match(await read(choice(5)),en?/high/i:/高压/);
      assert.match(await read(choice(4)),/3/);
      assert.match(await read(choice(7)),/\+2/);
      if(w===1366){
        await operate(7);
        assert.match(await total(),/8\s*\/\s*11/);
        await click('#undo-turn');await settled();
        assert.match(await total(),/6\s*\/\s*11/);
      }
      await reload();
      assert.match(await total(),/6\s*\/\s*11/);
      assert.match(await total(),en?/Carry 3/:/继承 3/);
      assert.match(await read(choice(4)),/✓.*3/);
      if(w===1366){
        assert.match(await read('#device-catalog .device-entry:nth-child(4) .device-status'),en?/Latched.*3/:/已接.*3/);
        await click(choice(8));
        assert.match(await read('#operation-forecast'),/6.*10/);
        assert.match(await total(),/6\s*\/\s*11/);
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
          const buttons=document.querySelectorAll('#shift-tools button:not([hidden])');
          if(buttons.length!==4)bad.push('Missing switches');
          for(const el of [document.querySelector('#shift-status'),document.querySelector('#shift-total'),...buttons]){
            const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
            if(!el.contains(hit)||r.bottom>board.top+1||el.scrollWidth>el.clientWidth+1||r.left<0||r.right>innerWidth+1)
              bad.push([el.innerText,hit?.id,r.y,el.scrollWidth,el.clientWidth]);
          }
          return bad;
        })()`);
        if(problems.length)await capture(output+'/bad.png');
        assert.deepEqual(problems,[],lang+' '+theme+' '+w+' '+JSON.stringify(problems));
        if(w===320||w===390)assert.deepEqual(await obscured(),[],lang+' phone feedback must leave actions visible');
        if(theme===(en?'graphite':'paper')&&[320,1366].includes(w))
          await capture(output+'/'+lang+(w===320?'-phone':'')+'.png');
        layouts++;
      }
      await operate(8);
      assert.equal(await shown(choice(3)),false,'No dispatch with one missing coil');
      await operate(7);
      assert.match(await total(),/12\s*\/\s*11/);
      assert.match(await read('#shift-status'),en?/over/i:/超/);
      assert(!await shown(choice(3)));
      await operate(7);await operate(5);await operate(7);
      assert.match(await total(),/11\s*\/\s*11/);
      assert(await shown(choice(3)));
      await operate(3);
      assert(await shown('#counter-meter'));
      assert.match(await read('#counter-meter'),en?/Ticket countdown/:/验票余拍/);
      const sent=await values();
      if(w===1366){
        const walk=6;
        for(let i=sent[clock];i>walk+1;i--)await click('#wait-turn');
        assert(await shown(choice(6)));
        const arrival=await read('#shift-status');
        await click('#wait-turn');
        assert(!await shown(choice(6)),'The stamp button must disappear when the walk consumes the entire clock');
        assert.match(arrival,en?/arrival.*1|1.*arrival/i:/抵达.*1/);
        assert.match(await read('#shift-status'),en?/too late/i:/赶不上/);
        for(let i=walk;i>1;i--)await click('#wait-turn');
        assert(!await shown(choice(6)),'One beat left at the platform cannot earn full charge');
        assert.match(await read('#shift-status'),en?/too late/i:/赶不上/);
        await click('#wait-turn');
        await reload();
        assert.match(await read('#shift-status'),en?/retry/i:/重发/);
        await operate(3);
        assert.deepEqual(await values(),sent);
      }
      await click(choice(6));await click(action);await settled();
      const early=w===1024||w===390;
      const beats=(await values())[clock];
      assert(beats>=2);
      if(!early){
        for(let i=1;i<beats;i++)await page.click('#wait-turn');
        await frame();
        assert.match(await read('#shift-status'),en?/Last beat/i:/最后一拍/);
      }
      await operate(6);
      const v=await values();
      assert.deepEqual([v.water,v.power],early?[3,1]:[2,3]);
      await click('#map-markers [data-kind=exit]');await click(action);await settled();
      assert((await state()).won);
      await page.click('#open-memory');await frame();
      assert.match(await read('#memory-choices'),en?/ticket is stamped/i:/车票已经盖章/);
      wins++;
    }
    console.log('PASS',lang,'coil preview, release, undo, reload, expiry, retry and both ticket rewards');
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',layouts,'layouts,',wins,'touch finishes, no API requests');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
