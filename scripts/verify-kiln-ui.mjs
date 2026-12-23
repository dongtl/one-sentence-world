// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Offline fixture server and disposable browser profile only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {listMemoryFacts} from '../app/game/facts.mjs';
import {findPlayableSolution,findSolution,replay,restoreFact} from '../app/game/engine.mjs';
import {depotRun,gardenRun,kilnRun} from '../app/web/offline-demo.mjs';

const output='work/kiln-ui',calls=[];
const server=createGameServer({provider:null}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const root='http://127.0.0.1:'+server.address().port+'/?demo=depot';
let key='demo/depot/'+SAVE_KEY;
let page;
try{
  await mkdir(output,{recursive:true});
  page=await ownedBrowser();
  const {command,evaluate,select,click,capture}=page;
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
  async function operate(index){
    const room=(await saved()).room;
    const selector='#kiln-tools [data-object-id="'+room.objects[index-1].id+'"]';
    await click(selector);await frame();
    if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
      await click('#inspection-action');await settled();
    }
    assert(!await evaluate('document.querySelector("#inspection-action").disabled'),'Blocked #'+index);
    await click('#inspection-action');await settled();
  }
  function finish(run,actions=findPlayableSolution(run.room,run.startFact).actions){
    run.current=replay(run.room,actions,run.startFact).state;
    assert(run.current.won);
    return run;
  }

  const exit={...finish(depotRun()),index:96,puzzleHistory:[...gardenRun().puzzleHistory,...depotRun().puzzleHistory]};
  await command('Page.navigate',{url:root});await ready();
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await writeKey(SAVE_KEY,'campaign');await writeKey(BACKUP_KEY,'backup');
  for(const lang of ['zh-CN','en']){
    await writeKey(key,JSON.stringify(exit));await reload();await dimensions(1366,768);
    await select('#language',lang);
    const name=lang==='en'?'Glaze wheel':'转盘烧瓷';
    await openSheet();await select('#director-mode','exchange');
    assert(!(await read(card('resource_water'))).includes(name));
    await select('#director-mode','auto');
    assert((await read(card('resource_water'))).includes(name),'Missing '+name);
    await click(card('resource_water'));
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No preview');
    assert((await read('#director-preview')).includes(name));
    assert.equal((await saved()).index,96);
    await click('#preview-confirm');
    await poll(async()=> (await saved())?.index===97,'No kiln');await frame();
    assert((await saved()).verification.quality.kiln);
    assert(!await evaluate('document.querySelector("#kiln-tools").hidden'));
  }
  const depotSave=await readKey(key);
  key='demo/kiln/'+SAVE_KEY;
  await command('Page.navigate',{url:root.replace('depot','kiln')});await ready();
  const initial=kilnRun(),{room,startFact}=initial,{kiln,tradeFinishes}=initial.verification.quality;
  const mark=()=>evaluate('Number(document.querySelector("#counter-meter [data-position=now]").textContent)');
  const match=()=>evaluate('document.querySelector("#trade-guide [data-matched=true]")?.dataset.pair??null');
  let checks=0;
  for(const lang of ['zh-CN','en']){
    const en=lang==='en',field=en?'power':'water';
    await writeKey(key,JSON.stringify(initial));await reload();await dimensions(1366,768);
    await select('#language',lang);
    const sol=findSolution({...room,exit:{...room.exit,when:[...room.exit.when,[field,'=',tradeFinishes[field][field]]]}},startFact);
    const path=sol.actions.filter(a=>a.type==='interact').map(a=>1+room.objects.findIndex(o=>o.id===a.id));
    await operate(path.shift());
    await operate(path.shift());
    const before=(await saved()).current;
    await click('#undo-turn');await frame();
    assert.equal(await mark(),0);
    await operate(5);
    await reload();
    assert.deepEqual((await saved()).current.values,before.values);
    const ovenState=()=>read('.device-entry[data-object-id="'+room.objects[2].id+'"] .device-status');
    assert.equal(await ovenState(),en?'Match the mark':'还差刻度');
    const brush=path[0];
    await click('#kiln-tools [data-object-id="'+room.objects[brush-1].id+'"]');await frame();
    const expected=(before.values[kiln.dial]+(brush===4?kiln.blue:kiln.gold))%kiln.period;
    assert.equal(await evaluate('Number(document.querySelector("#counter-meter [data-position=next]").textContent)'),expected);
    for(const theme of ['forest','paper','graphite']){
      await select('#theme',theme);
      for(const [w,h] of [[320,568],[390,844],[1024,576],[1366,768]]){
        await dimensions(w,h);
        if(w<800&&await evaluate('document.querySelector("#inspection-close").checkVisibility()')){
          await click('#inspection-close');await frame();
        }
        const shape=await evaluate(`(()=>{
          const items=[...document.querySelectorAll('#kiln-tools button,#trade-guide .trade-pair,#counter-meter .counter-tick')];
          const board=document.querySelector('#board').getBoundingClientRect();
          const bad=items.filter(el=>{const b=el.getBoundingClientRect();
            const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
            return b.width<9||b.left<0||b.right>innerWidth+1||b.height<16||el.scrollWidth>el.clientWidth+1||b.bottom>board.top+1||
              (el.tagName==='BUTTON'&&!el.contains(hit));
          }).map(el=>el.outerHTML.slice(0,150));
          return {bad,items:items.length,height:Math.round(board.height),scroll:document.documentElement.scrollWidth-innerWidth};
        })()`);
        if(shape.bad.length||shape.height<140||shape.scroll>1)await capture(output+'/bad.png');
        assert.deepEqual(shape.bad,[],lang+' '+theme+' '+w+' '+JSON.stringify(shape));
        assert(shape.height>=140&&shape.scroll<=1,JSON.stringify(shape));
        assert.equal(shape.items,kiln.period+6);
        assert(await evaluate(`[...document.querySelectorAll('#map-markers .map-marker .map-caption')].filter(el=>el.checkVisibility()).every(el=>{
          const n=el.getBoundingClientRect(),m=el.closest('.map-marker').getBoundingClientRect();
          return n.right<=m.x+m.width*.51 && n.bottom<=m.y+m.height*.55;
        })`),'A station number hides the center of the brush at width '+w);
        if(theme===(en?'graphite':'paper')&&[320,1366].includes(w))
          await capture(output+'/'+lang+(w===320?'-phone':'')+'.png');
        checks++;
      }
    }
    let wrapped=false,missed=false;
    while(path.length>1){
      const old=await mark();
      await operate(path.shift());
      const state=(await saved()).current;
      assert.equal(await mark(),state.values[kiln.dial]);
      if(await mark()<old)wrapped=true;
      const same=Object.entries(tradeFinishes).find(([,p])=>p.water===state.values.water&&p.power===state.values.power);
      const ready=same&&kiln[same[0]+'Mark']===await mark();
      if(same&&!ready)missed=true;
      assert.equal(await match(),ready?same[0]:null);
    }
    assert(wrapped&&missed);
    assert.equal(await match(),field);
    assert.equal(await ovenState(),en?'Ready to fire':'可以烧成');
    await operate(path.shift());
    assert.equal(await match(),field);
    assert.equal(await ovenState(),en?'Fired':'瓷器已烧成');
    const fired=await saved();
    const piece=listMemoryFacts(room,fired.current).find(f=>f.definition.property==='glazed');
    const reset={...fired,current:restoreFact(room,fired.current,piece),undoHistory:[]};
    await writeKey(key,JSON.stringify(reset));await reload();
    assert.equal(await ovenState(),en?'Restart the room':'请重开本关');
    assert.equal(await match(),null);
    fired.verification.quality.kiln=false;
    fired.verification.quality.tradeFinishes={water:{water:3,power:1},power:{water:1,power:3}};
    await writeKey(key,JSON.stringify(fired));await reload();
    assert.equal(await match(),field);
    assert.equal(await mark(),kiln[field+'Mark']);
    await reload();
    await click('#map-markers [data-kind=exit]');await frame();await click('#inspection-action');await settled();
    assert((await saved()).current.won);
    await openSheet();
    assert.match(await read('#memory-choices'),en?/ceramic piece is fired/:/这件瓷器已经烧成/);
    console.log('PASS',lang,field,'wrap, wrong mark, fire, reload and exit');
  }
  assert.equal(await readKey('demo/depot/'+SAVE_KEY),depotSave);
  assert.equal(await readKey(SAVE_KEY),'campaign');assert.equal(await readKey(BACKUP_KEY),'backup');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS',checks,'layouts, both offers, two ceramic outcomes, separate saves and no API calls');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
