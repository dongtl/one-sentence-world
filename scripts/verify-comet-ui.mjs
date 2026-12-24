// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {walkDevices,planWalk} from '../app/game/navigation.mjs';
import {restoreFact,advance} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {cometRun} from '../app/web/offline-demo.mjs';
import {cometChart} from '../app/game/puzzle-comet.mjs';

const output='work/comet-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=comet';
const key='demo/comet/'+SAVE_KEY;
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
  const demo=cometRun(),forecast='#operation-forecast',action='#inspection-action';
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

  const target='#comet-target',guide='#comet-tools',status='#comet-status';
  const chart=cometChart(demo),f=chart.fields;
  const values=async()=>(await saved()).current.values;
  const sky=()=>evaluate(`(()=>{
    const c=document.querySelector('.board-wrap canvas'),w=c.width/9,h=c.height/7;
    return [...c.getContext('2d').getImageData(2*w,h,w*5,h).data].reduce((a,b)=>Math.imul(a^b,16777619)>>>0,2166136261);
  })()`);
  const checkFocus=async()=>{
    if(await evaluate('document.documentElement.dataset.playLayout==="narrow"'))
      assert(await evaluate('document.activeElement?.id==="comet-target"'),'Return to the next control');
  };
  const {room}=demo;
  const at=(s,n)=>walkDevices(room,s,[room.objects[n-1]]);
  const split=at(demo.current,3);
  const armed=at(restoreFact(room,split,captureFact(room,split,'resource_power')),4);
  const from=planWalk(room,armed,[5,2]).arrival;
  function until(s,count){
    while(s.values[f.clock]>count)s=advance(room,s,{type:'wait'}).state;
    return s;
  }
  const first=at(until(from,7),7);
  const middle=until(planWalk(room,first,[4,3]).arrival,1);
  const sealed=at(at(middle,6),4);
  const album=room.memoryFacts.at(-1).id;
  async function keyPress(key,code=key){
    for(const type of ['keyDown','keyUp'])await command('Input.dispatchKeyEvent',{type,key,code});
    await frame();
  }
  async function loadAt(current){
    await writeKey(key,JSON.stringify({...demo,current}));await reload();
    assert.deepEqual(await values(),current.values);
  }
  async function checkSharedTile(){
    // Legal power route. The second shutter and the retry station share [4,3].
    await loadAt(first);
    await keyPress('ArrowDown');await keyPress('ArrowLeft');
    for(let i=0;i<3;i++)await keyPress('.','Period');
    assert.deepEqual((await saved()).current,middle);
    const inspected=await read('#inspection-number');
    await keyPress('e','KeyE');
    const shotCount=(await values())[f.shots];
    // Check a real reset through the dialog, both immediately and on reload.
    await loadAt(sealed);
    await keyPress('r','KeyR');
    await tap('#memory-choices [data-fact="'+album+'"]');
    assert(await shown('#preview-confirm'));
    await click('#preview-confirm');await settled();
    const result=await values();
    assert.equal(result[f.album],1);assert.equal(result[f.shots],0);
    const recovery=()=>evaluate('document.querySelector("#comet-target").dataset.command||document.querySelector("#comet-status").innerText');
    const before=await recovery();await reload();
    assert.deepEqual({inspected,shotCount,before,after:await recovery()},
      {inspected:'6',shotCount:2,before:'restart',after:'restart'});
    await loadAt(middle);
    await tap('#map-markers [data-object-id="'+room.objects[3].id+'"]');
    await keyPress('e','KeyE');
    assert.deepEqual(await values(),armed.values,'Explicit #4 must still rewind');
    console.log('PASS shared lens, explicit retry, album-only reset and reload');
  }
  let wins=0,waits=0;
  async function approach(n){
    await close();
    assert.equal(await evaluate('document.querySelector("#comet-target").dataset.objectId'),demo.room.objects[n-1].id);
    await visible(guide+','+target+','+status);
    await click(target);
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await visible(action);
      await click(action);await settled();
    }
  }
  async function press(){
    assert(await shown(action));
    await visible(action);
    await click(action);await settled();await close();
  }
  for(const lang of ['zh-CN','en']){
    const en=lang==='en';
    await dimensions(1366,768);await select('#language',lang);
    await checkSharedTile();
    for(const [w,h,route] of [[1366,768,'water'],[1024,480,'power'],[390,844,'water'],[320,568,'power']]){
      await dimensions(w,h);await writeKey(key,JSON.stringify(demo));await reload();
      assert(await shown(guide));
      assert.match(await read('#room-title'),en?/Comet/:/彗星/);
      await approach(3);await press();await checkFocus();
      assert.match(await read(target),en?/Keep|Reset/:/留/);
      await click(target);
      assert(await shown('#memory-choices.reset-choices'));
      await tap('#memory-choices [data-fact=resource_'+route+']');
      await click('#preview-confirm');await settled();await checkFocus();
      await approach(4);await press();await checkFocus();
      const armed=await values();
      assert.equal(armed[f.clock],12);assert.equal(armed[f.track],route==='water'?1:2);
      for(const theme of ['forest','graphite','paper']){
        await select('#theme',theme);await frame();
        await evaluate('document.querySelector("#comet-tools").scrollIntoView({block:"start"})');await frame();
        await visible('#comet-tools,#comet-status,#comet-target,#comet-schedule,#comet-clock b');
        if(w>=1000){
          assert(await evaluate('document.documentElement.scrollHeight<=innerHeight+1'));
          await visible('#board-wrap,#play-feedback,#wait-turn,#request-hint');
          assert(await evaluate(`[...document.querySelectorAll('.sidebar details:not([open])>summary')].every(e=>
            !e.checkVisibility() || e.getBoundingClientRect().bottom<=document.querySelector('#play-feedback').getBoundingClientRect().top)`),
            'Support controls must not overlap the feedback strip');
        }
      }
      if(w===390||w===1366){
        const before=await sky();
        await tap('#wait-turn');
        assert.notEqual(await sky(),before,'The comet must move with the turn counter');
        for(let i=1;i<6;i++)await tap('#wait-turn');
        await reload();
        assert.match(await read(target),en?/Retry/:/重拍/);
        await approach(4);await press();
        assert.deepEqual(await values(),armed);
      }
      if(w===1366){
        await tap('#undo-turn');await settled();
        assert.notEqual((await values())[f.clock],12);
        await evaluate('document.querySelector("#comet-tools").scrollIntoView({block:"start"})');
        await approach(4);await press();
        assert.deepEqual(await values(),armed);
      }
      for(const [i,{beat,station}] of chart[route].entries()){
        assert((await read(target)).includes('#'+station));
        if(!i&&w===320)await capture(output+'/'+lang+'-phone.png');
        if(!i&&w===1366){
          await select('#theme',en?'graphite':'forest');
          await click(target);await frame();
          await capture(output+'/'+lang+'.png');
        }
        await approach(station);
        let count=(await values())[f.clock];
        assert(count>=beat);
        while(count>beat){
          assert.match(await read(action),en?/Wait/:/等待/);
          const item='.device-catalog [data-object-id="'+demo.room.objects[station-1].id+'"]';
          // Compact layouts can collapse the catalog while the inspector is open.
          const caption=item+' .device-status';
          const text=await evaluate('document.querySelector('+JSON.stringify(caption)+').textContent');
          assert.match(text,en?/Wait/:/等/);
          if(await shown(caption))assert.equal(await read(caption),text);
          await visible(action+', '+forecast+' .forecast-effect');
          await click(action);await settled();
          assert.equal((await values())[f.clock],--count);waits++;
        }
        assert.match(await read(action),en?/Shoot|Photo/:/拍摄/);
        if(!i&&w===1366)await capture(output+'/'+lang+'-ready.png');
        await press();await checkFocus();
        const shot=await values();
        assert.equal(shot[f.shots],i+1);
        if(!i){
          await reload();assert.deepEqual(await values(),shot);
          if(w===1366){
            await tap('#map-markers [data-object-id="'+demo.room.objects[3].id+'"]');
            assert.match(await read(forecast),en?/erase|discard/i:/清空/);
            await close();
          }
        }
      }
      await approach(4);await press();
      assert.equal((await values())[f.album],1);
      await tap('#map-markers [data-kind=exit]');await click(action);await settled();
      const {current}=await saved();
      assert(current.won);
      assert.deepEqual([current.values.water,current.values.power],route==='water'?[3,1]:[1,3]);
      wins++;console.log('PASS',lang,w,h,route);
    }
  }
  assert(waits>0);
  assert.equal(await readKey(SAVE_KEY),'campaign');assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',wins,'finishes,',waits,'timed waits. Retry, undo, both branches, reload, no API calls.');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
