// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';
import {depotRun,tramRun,bellsRun} from '../app/web/offline-demo.mjs';

const output='work/bells-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=depot';
let key='demo/depot/'+SAVE_KEY;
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
  const card=id=>'#memory-choices [data-fact="'+id+'"]';
  const openSheet=async()=>{
    await click('#open-memory');
    await poll(()=>evaluate('document.querySelector("#memory-sheet").open'),'No sheet');await frame();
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
  const exit=depotRun();
  exit.current=replay(exit.room,findPlayableSolution(exit.room,exit.startFact).actions,exit.startFact).state;
  exit.index=96;exit.current.values.power=0;
  exit.puzzleHistory=[...tramRun().puzzleHistory,{...exit.puzzleHistory[0],profile:'resource+spatial',family:'crossing'}];
  for(const lang of ['zh-CN','en']){
    await writeKey(key,JSON.stringify(exit));await reload();
    await select('#language',lang);
    const name=lang==='en'?'Twin bells':'双钟合奏';
    await openSheet();await select('#director-mode','timed');
    assert(!(await read(card('resource_power'))).includes(name));
    await select('#director-mode','auto');
    assert((await read(card('resource_power'))).includes(name),'Missing '+name);
    await page.click(card('resource_power'));await frame();
    assert((await read('#director-preview')).includes(name));
    assert.equal((await saved()).index,96);
    await page.click('#preview-confirm');
    await poll(async()=> (await saved())?.index===97,'No concert',15000);await frame();
    assert((await saved()).verification.quality.bells);
  }

  const depotSave=await readKey(key);
  key='demo/bells/'+SAVE_KEY;
  await command('Page.navigate',{url:root.replace('depot','bells')});await ready();
  const demo=bellsRun(),b=demo.verification.quality.bells;
  const values=async()=>(await saved()).current.values;
  const clock=async()=>(await values())[b.clock];
  const tool=n=>'#bell-tools button:nth-child('+(n-2)+')';
  const action='#inspection-action';
  async function approach(n){
    await click(tool(n));
    if(n===4||n===5){
      const forecast=await read('#operation-forecast');
      assert.doesNotMatch(forecast,/Blocked on arrival|抵达时无法操作/);
      if(n===4&&!(await values())[b.gold])
        assert.match(forecast,/Wait 2|等 2 拍/);
    }
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click(action);await settled();
    }
  }
  async function operate(n){
    await approach(n);await click(action);await settled();
  }
  async function waitTo(target){
    assert(await clock()>=target);
    for(let beat=await clock();beat>target;beat--){
      await click('#bell-wait');
      assert.equal(await clock(),beat-1);
    }
  }
  async function strike(n,beat){
    await approach(n);await waitTo(beat);
    assert((await read('#bell-status')).includes(String(beat)));
    await click(action);await settled();
    assert.equal((await values())[n===4?b.blue:b.gold],beat);
    assert.equal(await clock(),0);
  }
  // A designer can encode an exact beat as two inclusive bounds. No
  // positive equality remains for the generic counter to discover.
  const intervals=structuredClone(demo);
  for(const device of intervals.room.objects.slice(3,5))for(const a of device.actions){
    a.when=a.when.flatMap(([k,op,n])=>k===b.clock&&n>0?[[k,'>=',n],[k,'<=',n]]:[[k,op,n]]);
  }
  const field=intervals.room.fields[b.clock],enLabels=intervals.room.translations.en;
  delete enLabels[field.label];
  field.label='超长名称的双钟合奏倒数计时器';
  enLabels[field.label]='Remaining beats until the clock expires for this performance';
  await dimensions(320,568);
  await writeKey(key,JSON.stringify(intervals));await reload();
  for(const lang of ['zh-CN','en']){
    await select('#language',lang);await frame();
    assert(await evaluate('document.querySelector("#save-warning").hidden'),'Interval fixture was rejected');
    assert(await evaluate('document.querySelector("#bell-tools").checkVisibility()'),'Interval model lost its proof');
    assert(await evaluate('document.querySelector("#counter-meter").checkVisibility()'),'Interval model lost its meter');
    assert.equal(await read('#counter-meter strong'),lang==='en'?'Beats left':'本趟余拍');
    assert.equal(await evaluate('document.querySelectorAll("#counter-meter .counter-tick").length'),b.length+1);
    assert.equal(await evaluate('document.querySelectorAll("#counter-meter [data-mark=true]").length'),2);
  }
  await dimensions(1366,768);
  await operate(3);
  assert.equal(await read('#counter-meter .counter-reading'),String(b.length));
  console.log('PASS model interval clock, marks and short labels');
  let checks=0;
  for(const lang of ['zh-CN','en']){
    const en=lang==='en',first=en?5:4;
    await select('#language',lang);
    await writeKey(key,JSON.stringify(demo));await reload();await dimensions(1366,768);
    await operate(3);assert.equal(await clock(),b.length);
    await click('#undo-turn');await frame();assert.equal(await clock(),0);
    await operate(3);
    await strike(first,b.high);await reload();
    await operate(3);await waitTo(0);await reload();
    assert.equal((await values())[first===4?b.blue:b.gold],b.high);
    assert.match(await read('#bell-status'),en?/Retry/:/重发/);
    await operate(6);
    assert.equal((await values())[first===4?b.blue:b.gold],0);
    await operate(3);await strike(first,b.high);await operate(3);
    const checkpoint=await saved();
    for(const theme of ['forest','paper','graphite']){
      await select('#theme',theme);
      for(const [w,h] of [[320,568],[390,844],[1024,576],[1366,768]]){
        await dimensions(w,h);await frame();
        const bad=await evaluate(`(()=>{
          const bad=[];
          const board=document.querySelector('#board').getBoundingClientRect();
          if(innerWidth<=390&&document.querySelector('#inspector').checkVisibility())bad.push('Empty inspector covers the map');
          if(innerWidth<=390){
            if(document.querySelector('.header-actions').getBoundingClientRect().height>45)bad.push('Toolbar wraps');
            const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
            for(const select of document.querySelectorAll('.header-actions select')){
              const s=getComputedStyle(select);ctx.font=s.font;
              const text=ctx.measureText(select.selectedOptions[0].textContent).width;
              const room=select.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)-(s.appearance==='none'?0:16);
              if(text>room+1)bad.push([select.id,text,room]);
            }
          }
          if(board.height<140||document.documentElement.scrollWidth>innerWidth+1)bad.push('page');
          for(const el of document.querySelectorAll('#bell-tools button,#bell-guide>*:not([hidden]),#counter-meter .counter-tick')){
            const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
            if(!el.contains(hit)||r.bottom>board.top+1||r.left<0||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+1)bad.push([el.innerText,hit?.id,r.y]);
          }
          return bad;
        })()`);
        if(bad.length)await capture(output+'/bad.png');
        assert.deepEqual(bad,[],lang+' '+w+' '+JSON.stringify(bad));
        if(theme===(en?'graphite':'paper')&&[320,1366].includes(w))
          await capture(output+'/'+lang+(w===320?'-phone':'')+'.png');
        checks++;
      }
    }
    for(const [w,h] of [[320,568],[1024,576],[1366,768]]){
      await dimensions(w,h);await writeKey(key,JSON.stringify(checkpoint));await reload();await frame();
      await strike(9-first,b.low);
      await operate(6);
      const won=await values();
      assert.deepEqual([won.water,won.power],en?[1,3]:[3,1]);
      await click('#map-markers [data-kind=exit]');await click(action);await settled();
      assert((await saved()).current.won);
      await page.click('#open-memory');await frame();
      assert.match(await read('#memory-choices'),en?/music box holds/:/八音盒已录下/);
    }
    console.log('PASS',lang,'record, undo, miss, retry, erase, reload, touch and carry');
  }
  assert.equal(await readKey('demo/depot/'+SAVE_KEY),depotSave);
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',checks,'layouts, six touch finishes, both orders, no API calls');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
