// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {plotterRun} from '../app/web/offline-demo.mjs';

const output='work/plotter-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=plotter';
const key='demo/plotter/'+SAVE_KEY;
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
  const demo=plotterRun(),forecast='#operation-forecast',action='#inspection-action';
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

  const tools='#plotter-tools',target='#plotter-action',go='#plotter-run',back='#plotter-back';
  const button=c=>'#plotter-'+c;
  const state=()=>evaluate('({...document.querySelector("#plotter-tools").dataset})');
  async function checkGrid(water){
    assert(await shown('#plotter-grid'),'Show the rehearsal board in short windows too');
    await visible('#plotter-grid b');
    const path=await evaluate(`[...document.querySelectorAll('#plotter-grid b')].flatMap((e,i)=>
      e.dataset.track==='true'?[i+(e.dataset.head==='true'?e.textContent:'')]:[])`);
    assert.deepEqual(path,water?['3','4','6↓']:['1','2→','4']);
  }
  const disabled=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').disabled');
  const append=async word=>{for(const token of word)await click(button(token))};
  async function press(key,code){
    for(const type of ['keyDown','keyUp'])await command('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:13,
      ...(type==='keyDown'?{text:'\r',unmodifiedText:'\r'}:{})});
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
    if(n===7&&await evaluate('document.documentElement.lang==="en"'))
      assert.match(await read('#goal-conditions'),/Weld in 1 turn\b/);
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
      assert(await shown(tools),'No plotter controls');
      assert.match(await read('#room-title'),en?/Circuit plotter/:/光刻工坊/);
      const reveal=async()=>{await evaluate('document.querySelector("#plotter-tools").scrollIntoView({block:"start"})');await frame()};
      if(w<800)await reveal();
      const controls='#plotter-tools,#plotter-tools button,#plotter-orders strong,#plotter-screen strong';
      assert.match(await read(target),en?/Power/:/通电/);
      assert(await disabled(go)&&await disabled(button('L')));
      await operate(target,3);
      assert.equal((await state()).current,'b2w');
      assert.equal((await state()).left,'9');
      assert.notEqual(await read('#inspection-number'),'3');
      if(w===1366){
        await append('RFRF');
        for(const [width,height] of [[960,480],[801,480],[1152,540],[801,541],[801,590],[900,600],[1280,600],[1024,670],[1536,864],[1910,915]]){
          await dimensions(width,height);await frame();
          // Below 960 × 480 this short window uses the stacked phone layout.
          const stacked=width<960&&height<=540;
          if(stacked)await reveal();
          if(width===960&&height===480)await capture(output+'/'+lang+'-compact.png');
          await checkGrid(false);
          await visible(controls+',#play-feedback'+(stacked?'':',#board-wrap'));
        }
        await dimensions(w,h);await frame();
        assert.equal((await state()).draft,'RFRF');
        await reload();assert.equal((await state()).draft,'');
      }
      for(const theme of ['forest','paper','graphite']){
        await select('#theme',theme);await frame();await reveal();
        if(w>800){
          assert(await evaluate('document.documentElement.scrollHeight<=innerHeight+1'),'Desktop must fit');
          await visible('#board-wrap,#play-feedback,#request-hint');
        }
        await visible(controls);
      }
      await select('#theme',en?'graphite':'paper');
      if(w===1366){
        await append('F');
        if(en)assert.equal(await evaluate('document.getElementById("plotter-run").title'),'Cost 1 turn');
        assert(await disabled(button('F')),'no step through the edge');
        await click(back);
        await append('R');
        await click('#wait-turn');
        assert.equal((await state()).draft,'');
        await append('RFRF');
        assert(await disabled(go));
        assert.equal((await state()).phase,'late');
        await click('#undo-turn');await settled();
        assert.equal((await state()).draft,'');
        assert.equal((await state()).left,'9');
        await append('RF');await click(go);
        assert.equal((await state()).current,'b1n');
        await reload();
        assert.equal((await state()).current,'b1n');
        await click('#undo-turn');await settled();
        assert.equal((await state()).current,'b2w');
      }
      const before=await readKey(key),word=route==='water'?'FLF':'RFRF',dest=route==='water'?'a3s':'c1e';
      const initial=await mural();
      if(w===1024){
        await evaluate('document.getElementById("plotter-F").focus()');
        await press('Enter','Enter');
        assert.equal((await state()).draft,'F');
        await append(word.slice(1));
      }else await append(word);
      const preview=await state();
      assert.equal(preview.draft,word);
      assert.equal(preview.current,'b2w');assert.equal(preview.preview,dest);
      assert.equal(preview.phase,'match');
      await checkGrid(route==='water');
      assert.equal(await readKey(key),before,'rehearsal is free');
      assert(await disabled(target),'do not weld the preview');
      if(w===1366){
        assert(await shown('#plotter-trace'),'A command preview needs a visible cost breakdown');
        assert.deepEqual(await evaluate('[...document.querySelectorAll("#plotter-trace li")].map(e=>e.dataset.pose)'),
          ['b2n','b1n','b1e','c1e']);
        assert.equal(await evaluate('[...document.querySelectorAll("#plotter-trace li")].reduce((k,e)=>k+Number(e.dataset.cost),0)'),Number(preview.cost));
        await visible('#plotter-trace li');
      }
      await visible(controls);
      if(w===1366||w===320)await capture(output+'/'+lang+(w===320?'-phone':'')+'.png');
      await click(go);await frame();
      const executed=await state();
      assert.equal(executed.draft,'');assert.equal(executed.current,dest);
      assert.equal(executed.phase,'weld');
      assert(!await shown('#plotter-trace'));
      assert.notEqual(await mural(),initial);
      assert.equal((await saved()).current.turn,JSON.parse(before).current.turn+Number(preview.cost));
      assert.match(await read(target),en?/Weld/:/焊接/);
      if(w<800)assert(await evaluate('document.activeElement.id==="plotter-action"'));
      await operate(target,7);
      assert.equal((await state()).phase,'done');
      await tap('#map-markers [data-kind=exit]');await click(action);await settled();
      const {current}=await saved();
      assert(current.won);
      assert.deepEqual([current.values.water,current.values.power],route==='water'?[3,1]:[1,3]);
      wins++;console.log('PASS',lang,w,h,route);
    }
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',wins,'finishes, both pads, three themes, touch, keyboard, late arrival, preview, undo, reload and no API calls.');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
