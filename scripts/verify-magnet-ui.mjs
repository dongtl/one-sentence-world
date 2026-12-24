// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';

const output='work/magnet-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=magnet';
const key='demo/magnet/'+SAVE_KEY;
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
  const panel='#magnet-tools',action='#inspection-action';
  const choice=n=>panel+' [data-stop="'+n+'"]';
  const shown=s=>evaluate('Boolean(document.querySelector('+JSON.stringify(s)+')?.checkVisibility())');
  assert(await shown(panel),'Magnet panel not visible');
  const {magnetRun}=await import('../app/web/offline-demo.mjs');
  const demo=magnetRun();
  const state=async()=>(await saved()).current;
  const platform=()=>evaluate('document.querySelector("#magnet-track").dataset.car');
  const enabled=()=>evaluate('[...document.querySelectorAll("#magnet-tools button[data-ready=true]")].map(e=>Number(e.dataset.stop))');
  async function enter(selector){
    await evaluate('document.querySelector('+JSON.stringify(selector)+').focus()');
    for(const type of ['keyDown','keyUp'])await command('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,
      ...(type==='keyDown'?{text:'\r',unmodifiedText:'\r'}:{})});
    await frame();
  }
  async function operate(n,activate=click){
    assert((await enabled()).includes(n),'Expected station '+n);
    const before=await state();
    await activate(choice(n));
    assert.deepEqual(await state(),before,'Inspecting spent a move');
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await activate(action);await settled();
    }
    await activate(action);await settled();
    assert.notDeepEqual((await state()).values,before.values,'Failed to use #'+n);
  }
  let layouts=0,wins=0;
  const start=async()=>{await writeKey(key,JSON.stringify(demo));await reload();await poll(()=>shown(choice(3)),'No car')};
  for(const lang of ['zh-CN','en']){
    const en=lang==='en';
    await dimensions(1366,768);await start();await select('#language',lang);await frame();
    await enter(choice(5));
    assert.equal((await state()).turn,0);
    assert.equal(await evaluate('document.querySelector("#magnet-tools [aria-pressed=true]").dataset.stop'),'5');
    assert.match(await read('#operation-forecast'),en?/power the car first/:/先在 3 号/);
    for(const [width,height] of [[1366,768],[1024,576],[960,480],[390,844],[320,568]]){
      const water=width===1366||width===320;
      await dimensions(width,height);await start();
      assert.deepEqual(await enabled(),[3]);
      await operate(3);
      assert.deepEqual(await enabled(),[5]);
      if(width===1366){
        await click(choice(4));
        assert.match(await read('#operation-forecast'),en?/magnet/i:/磁芯/);
        assert.equal(await platform(),'left');
      }
      await operate(5);
      if(width===1366){
        await page.click('#undo-turn');await frame();assert.equal(await platform(),'left');
        await operate(5);
      }
      assert.equal(await platform(),'right');
      await operate(3);
      assert.deepEqual(await enabled(),[4,6,7]);
      if(width===1366){
        await click(choice(4));
        assert.match(await read('#inspection-status'),en?/Left.*→/:/左台.*→/);
        assert.match(await read('#operation-forecast'),en?/will.*right/i:/将.*右台/);
      }
      const snapshot=await state();await reload();assert.deepEqual(await state(),snapshot);
      assert.equal(await platform(),'left');
      assert.match(await read(panel),en?/Magnet/:/磁芯/);
      for(const theme of ['forest','graphite','paper']){
        await select('#theme',theme);await frame();
        const problems=await evaluate(`(()=>{
          const bad=[],board=document.querySelector('#board').getBoundingClientRect();
          if(board.height<140||document.documentElement.scrollWidth>innerWidth+1||
            (innerWidth>=960&&document.documentElement.scrollHeight>innerHeight+1))bad.push(['Board',board.height]);
          const tag=document.querySelector('#map-markers .map-marker .map-caption').getBoundingClientRect();
          if(tag.width>board.width/9*0.55||tag.height>board.height/7*0.55)bad.push('Marker hides artwork');
          const buttons=document.querySelectorAll('#magnet-tools button');
          if(buttons.length!==5)bad.push('Missing stations');
          if(document.querySelectorAll('#magnet-track [data-loaded=true]').length!==3)bad.push('Lost freight');
          for(const el of [...buttons,document.querySelector('#magnet-track'),...document.querySelectorAll('#trade-guide [data-pair]')]){
            const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
            if(!el.contains(hit)||el.scrollWidth>el.clientWidth+1||r.left<0||r.right>innerWidth+1||r.bottom>board.top+1)
              bad.push([el.innerText,hit?.id,r.y,el.scrollWidth,el.clientWidth]);
          }
          if(innerWidth>=1366){
            const list=document.querySelector('#device-catalog'),rows=list.querySelectorAll('.device-entry');
            if(rows.length!==8||rows[7].getBoundingClientRect().bottom>list.getBoundingClientRect().bottom+1)bad.push('Exit requires scrolling');
          }
          return bad;
        })()`);
        if(problems.length)await capture(output+'/bad.png');
        assert.deepEqual(problems,[],lang+' '+theme+' '+width+' '+JSON.stringify(problems));
        if(theme===(en?'graphite':'paper')&&[320,1366].includes(width))await capture(output+'/'+lang+(width===320?'-phone':'')+'.png');
        layouts++;
      }
      for(const stop of [water?6:4,5,water?4:6,3,5])await operate(stop);
      const goal=water?'water':'power';
      assert.equal(await evaluate('document.querySelector("#trade-guide [data-matched=true]")?.dataset.pair'),goal);
      await operate(7,width===1366?enter:click);
      const signed=await saved();
      assert.deepEqual(await enabled(),[]);
      const {values}=await state(),ends=demo.verification.quality.tradeFinishes[goal];
      assert.deepEqual([values.water,values.power],[ends.water,ends.power]);
      await click('#map-markers [data-kind=exit]');await click(action);await settled();
      assert((await state()).won);
      await page.click('#open-memory');await frame();
      assert.match(await read('#memory-choices'),en?/received all three loads/i:/已签收全部货物/);
      await page.click('#memory-sheet-close');await frame();wins++;
      if(width===1366||width===320){
        assert(!signed.current.won);
        await writeKey(key,JSON.stringify(signed));await reload();
        await page.click('#open-memory');await frame();
        await page.click('#memory-choices [data-fact="'+demo.room.memoryFacts.at(-1).id+'"]');await frame();
        assert.match(await read('#preview-consequence'),en?/cannot win/:/无法通关/);
        await page.click('#preview-confirm');await frame();await reload();
        assert.deepEqual(await enabled(),[]);
        assert.match(await read('#goal-conditions'),en?/Restart/:/重开本关/);
        await click(choice(7));
        assert.match(await read('#operation-forecast'),en?/Restart the room/:/重开本关/);
        assert.doesNotMatch(await read('#operation-forecast'),/undo|撤销/i);
        await page.click('#restart-room');await frame();
        assert.deepEqual(await enabled(),[3]);
      }
    }
    console.log('PASS',lang,'keyboard selection and signing, interlocks, undo, reload, receipt resets, both payouts and exit facts');
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',layouts,'layouts,',wins,'finishes, no API requests');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
