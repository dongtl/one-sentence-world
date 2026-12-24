// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {liftsRun,seedlingRun,switchbackRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {replay} from '../app/game/engine.mjs';

const switchback=process.argv.includes('--switchback');
const example=switchback?'switchback':'lifts';
const output='work/'+example+'-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo='+example;
const key='demo/'+example+'/'+SAVE_KEY;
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
  const demo=switchback?switchbackRun():liftsRun();
  const forecast='#operation-forecast',action='#inspection-action';
  const marker=n=>'#lift-keys [data-stop="'+n+'"]';
  const shown=s=>evaluate('!!document.querySelector('+JSON.stringify(s)+')?.checkVisibility()');
  async function close(){
    if(await shown('#inspection-close'))await click('#inspection-close');
  }
  async function tap(s){
    await evaluate('document.querySelector('+JSON.stringify(s)+').scrollIntoView({block:"center"})');
    await click(s);
  }
  async function choose(n){
    await close();await tap(marker(n));
  }
  async function operate(n){
    await choose(n);
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click(action);await settled();
    }
    assert(!await evaluate('document.querySelector("#inspection-action").disabled'),'Blocked #'+n);
    await click(action);await settled();
    if(n===7&&await shown(marker(8))&&await evaluate('document.documentElement.dataset.playLayout==="narrow"')){
      assert.equal(await evaluate('document.activeElement?.dataset.stop??null'),'8','Dispatch and retry must focus the receipt');
      await visible(marker(8));
    }
  }
  const chart='#lift-tools',status='#lift-status',now='#lift-floors';
  const floors=()=>evaluate('[...document.querySelectorAll("#lift-floors [aria-current=true]")].map(e=>e.textContent).join("")');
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
  let checks=0,wins=0;
  assert.match(await read('#room-title'),/升降机|双塔|lifts/i);
  const art=()=>evaluate(`(()=>{
    const canvas=document.querySelector('.board-wrap canvas'),ctx=canvas.getContext('2d');
    const w=canvas.width/9,h=canvas.height/7;
    return [3,4].map(y=>Array.from(ctx.getImageData(3.2*w,(y+.15)*h,.6*w,.7*h).data)
      .reduce((hash,b)=>Math.imul(hash^b,16777619)>>>0,2166136261));
  })()`);
  async function verifySwitchbacks(){
    const disabled=n=>evaluate('document.querySelector('+JSON.stringify(marker(n))+').disabled');
    const gate='#lift-floors [data-gate="true"]';
    // Short and stacked layouts collapse the catalogue until requested.
    const switchStatus=()=>evaluate('document.querySelector("#device-catalog .device-entry:nth-child(4) .device-status").textContent');
    const controls='#lift-keys button,#lift-status,#lift-floors b,#lift-orders';
    const reveal=async()=>{
      await evaluate('document.querySelector("#lift-tools").scrollIntoView({block:"center"})');
      await frame();
    };
    const unchanged=await readKey('demo/lifts/'+SAVE_KEY);
    for(const lang of ['zh-CN','en']){
      const en=lang==='en';
      await dimensions(1366,768);await select('#language',lang);
      for(const [w,h] of [[1366,768],[960,480],[390,844],[320,568]]){
        await dimensions(w,h);await writeKey(key,JSON.stringify(demo));await reload();
        assert.equal(await read('#room-title'),en?'Switchback lifts':'换轨双塔');
        assert(await shown(gate),'A marked floor needs to be visible');
        assert.equal(await read(gate),'1');
        assert(await shown('#lift-floors [data-car="a"] [data-gate="true"]'));
        assert.equal(await floors(),'30');
        await operate(3);await close();
        assert(await disabled(4));assert(await disabled(5));
        assert.match(await switchStatus(),/A1/,'the catalogue should explain the lock');
        assert.match(await read(status),en?/Opposite/i:/反向/);
        assert.match(await read(status),/A1/);
        const initial=(await saved()).current;
        if(w===1366){
          for(const [width,height] of [[801,541],[820,560],[900,600],[960,480],[1024,576],[1280,650],[1910,915]]){
            await dimensions(width,height);await frame();
            await visible(controls+',#board-wrap,#play-feedback');
          }
          await dimensions(w,h);await frame();
        }
        await operate(6);await close();
        assert.equal(await floors(),'21');
        const one=(await saved()).current;
        for(const theme of ['forest','graphite','paper']){
          await select('#theme',theme);await frame();await reveal();
          await visible(controls);
          if(w>800)await visible('#board-wrap,#play-feedback');
          await choose(6);await frame();
          assert.match(await read(forecast),/A2 B1.*A1 B2/);
          assert.match(await read(forecast),en?/unlock/i:/解锁/);
          assert(await shown(gate+'[data-next="true"]'));
          assert(await disabled(4),'preview must not enable the clutch');
          assert.deepEqual((await saved()).current,one);
          if(w===1366&&theme===(en?'graphite':'paper'))await capture(output+'/'+lang+'.png');
          await close();checks++;
        }
        if(w===1366){
          await tap('#undo-turn');await settled();
          assert.deepEqual((await saved()).current.values,initial.values,'undo the drive');
          await tap('#undo-turn');await settled();
          assert.deepEqual((await saved()).current,initial,'undo the preceding walk');
          await operate(6);
        }
        await operate(6);await close();await reload();await reveal();
        assert.equal(await floors(),'12');assert(!await disabled(4));
        assert.match(await switchStatus(),en?/ready/i:/可换/);
        assert.match(await read(status),en?/ready/i:/可换/);
        await choose(4);
        assert.match(await read('#inspection-status'),en?/ready to switch/i:/可换轨/,'an internal mode must not hide the switch state');
        await close();await reveal();
        if(w===320||w===960)await capture(output+'/'+lang+(w===320?'-phone':'-short')+'.png');
        if(w===960){
          await evaluate('document.querySelector('+JSON.stringify(marker(4))+').focus()');
          for(const type of ['keyDown','keyUp'])await command('Input.dispatchKeyEvent',
            {type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,...(type==='keyDown'?{text:'\r'}:{})});
          await frame();
          assert.equal(await read('#inspection-number'),'4');
          await close();
        }
        const water=w===1366||w===320;
        for(const step of (water?'455':'466545'))await operate(Number(step));
        await close();
        assert.equal(await floors(),water?'33':'20');
        assert(await shown(marker(7)));
        await operate(7);await close();
        if(w===390){
          for(let i=0;i<5;i++)await tap('#wait-turn');
          await reload();assert(!await shown(marker(8)));await operate(7);await close();
        }
        await operate(8);await close();
        await tap('#map-markers [data-kind=exit]');await click(action);await settled();
        const {current}=await saved();
        assert(current.won);
        assert.deepEqual([current.values.water,current.values.power],water?[3,1]:[1,3]);
        wins++;
        console.log('PASS',lang,w,h,water?'water':'power');
      }
    }
    assert.equal(await readKey('demo/lifts/'+SAVE_KEY),unchanged);
    assert.equal(wins,8);
  }
  if(switchback)await verifySwitchbacks();
  else{
    for(const lang of ['zh-CN','en']){
      const en=lang==='en';
      await dimensions(1366,768);await select('#language',lang);
      for(const [w,h] of [[1366,768],[1024,576],[390,844],[320,568]]){
        const water=w===1366||w===320;
        await dimensions(w,h);
        await writeKey(key,JSON.stringify(demo));await reload();
        assert(await shown(chart));
        assert(await shown('.board-wrap[data-lifts]'));
        const [up,down]=await art();
        assert.notEqual(up,down);
        assert.equal(await floors(),'30');
        if(w===1366){
          await tap('#open-memory');await tap('#memory-choices [data-fact=resource_power]');
          await click('#preview-confirm');await settled();
          assert.deepEqual((await saved()).current,demo.current);
        }
        await operate(3);await close();
        await reload();
        const opened=await saved();
        assert.equal(opened.current.values.power,1);
        assert.equal(await read(marker(5)),'#5 A– B↑');
        assert.equal(await read(marker(6)),'#6 A↓ B–');
        assert.match(await read(status),en?/together/i:/同向/);
        assert.equal(await read('#lift-water'),en?'Water A0 B2':'满水 A0 B2');
        assert.equal(await read('#lift-power'),en?'Charge A1 B3':'满电 A1 B3');
        for(const theme of ['forest','graphite','paper']){
          await select('#theme',theme);await frame();
          await evaluate('document.querySelector("#lift-tools").scrollIntoView({block:"center"})');await frame();
          await visible('#lift-keys button,#lift-status,#lift-floors,#lift-orders');
          const badge=await evaluate(`(()=>{
            const tile=document.querySelector('#map-markers [data-object-id]'),caption=tile.querySelector('.map-caption');
            return caption.getBoundingClientRect().width/tile.getBoundingClientRect().width;
          })()`);
          assert(badge<=.5,'Device badge fills '+badge+' of a tile');
          if(w>=1000)assert(await evaluate('document.documentElement.scrollHeight<=innerHeight+1'));
          for(const n of [5,6]){
            await choose(n);
            assert.equal(await floors(),'30');
            assert.match(await read(forecast),n===5?/A3 B0.*A3 B1/:/A3 B0.*A2 B0/);
            await visible('#inspection-action,#operation-forecast .forecast-effect');
            assert.deepEqual((await saved()).current,opened.current);
            if(n===6&&theme===(en?'graphite':'paper')&&w===1366)await capture(output+'/'+lang+'.png');
            await close();checks++;
          }
        }
        if(w===1366){
          await operate(5);await close();await tap('#undo-turn');await settled();
          assert.equal(await floors(),'30');
        }
        await operate(water?6:5);await close();
        assert.equal(await floors(),water?'20':'31');
        await operate(4);await close();await reload();
        assert.match(await read(status),en?/opposite/i:/反向/);
        if(w===320){
          await capture(output+'/'+lang+'-phone.png');
          await visible('.map-intention');
        }
        await operate(6);await operate(6);await close();
        assert.equal(await floors(),water?'02':'13');
        assert(await shown(marker(7)));
        await operate(7);await close();
        const launched=await saved();
        if(w===1366||w===390){
          for(let i=0;i<5;i++)await tap('#wait-turn');
          await reload();
          assert.match(await read(status),en?/retry/i:/重发/);
          assert(!await shown(marker(8)));
          await operate(7);await close();
          assert.deepEqual((await saved()).current.values,launched.current.values);
        }
        await operate(8);await close();
        await tap('#map-markers [data-kind=exit]');await click(action);await settled();
        const {current}=await saved();
        assert(current.won);
        assert.deepEqual([current.values.water,current.values.power],water?[3,1]:[1,3]);
        wins++;
      }
      console.log('PASS',lang,'two deliveries, retry, undo, reset and reload');
    }
    // The zero-charge route uses a real, untimed battery room. It delivers
    // directly at #7 and must not leave a stale receipt action from the demo.
    let run=seedlingRun(29013);
    for(let index=1;index<=4;index++){
      const {level,nextRun}=await advanceRun(run,{index,seed:run.seed,protocolVersion:2,qualityVersion:1,
        generationMode:'offline',director:{version:1,mode:'auto'},
        remembered:captureFact(run.room,run.current,'resource_power')},{generateOffline:b=>generateRoom(b)});
      if(index<4)nextRun.current=replay(nextRun.room,level.solution,nextRun.startFact).state;
      run=nextRun;
    }
    await dimensions(1024,576);await writeKey(key,JSON.stringify(run));await reload();
    assert.equal(await floors(),'03');
    assert(!await shown(marker(8)));
    for(const n of [3,5,4,5,5,7])await operate(n);
    await close();
    await tap('#map-markers [data-kind=exit]');await click(action);await settled();
    assert((await saved()).current.won);
    assert.equal((await saved()).current.values.water,3);
    console.log('PASS zero-charge delivery without a clock');
  }
  assert.equal(await readKey(SAVE_KEY),'campaign');
  assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',checks,'forecasts,',wins,'touch wins, no API calls');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
