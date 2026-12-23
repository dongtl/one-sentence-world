// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Only the project's disposable profile and a local fixture.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY,BACKUP_KEY} from '../app/web/saves.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';

const output='work/first-flower',calls=[];
const parsed=[];
const server=createGameServer({provider:{async parseFact({phrase}){
  parsed.push(phrase);
  return {id:'greenhouse_bloom',value:1};
}}}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
const initial={formatVersion:2,seed:20261204,index:0,room:greenhouse,
  current:replay(greenhouse,findPlayableSolution(greenhouse).actions).state,
  assetLibrary:{},startFact:null,recent:[],puzzleHistory:[],undoHistory:[],resetRecord:null,
  entryPhrase:'',latestPhrase:'',verification:null,greenhouseExit:null};
const root='http://127.0.0.1:'+server.address().port;
const demoKey='demo/seedling/'+SAVE_KEY;
let page;
try{
  await mkdir(output,{recursive:true});
  page=await ownedBrowser();
  const {command,evaluate,select,click,capture}=page;
  const frame=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const ready=async()=>{
    await poll(()=>evaluate('!!document.querySelector("#room-title")?.textContent'),'No room');await frame();
  };
  const reload=async()=>{await command('Page.reload');await ready()};
  const storage=k=>evaluate('localStorage.getItem('+JSON.stringify(k)+')');
  const set=(k,v)=>evaluate('localStorage.setItem('+JSON.stringify(k)+','+JSON.stringify(v)+')');
  const saved=async key=>JSON.parse(await storage(key));
  const read=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').innerText');
  const card=id=>'#memory-choices [data-fact="'+id+'"]';
  const flower=card('greenhouse_bloom');
  const preview=async selector=>{
    await click(selector);
    await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No preview');
    return read('#preview-consequence');
  };
  const edit=async()=>{
    await click('#memory-dialog [value=edit]');
    await poll(()=>evaluate('document.activeElement.id==="memory-phrase"'),'Phrase cannot be edited');
  };
  const next=async(key,index)=>{
    await click('#preview-confirm');
    await poll(async()=> (await saved(key))?.index===index,'Failed transition');await frame();
    return saved(key);
  };
  const dimensions=async(width,height)=>{
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});await frame();
  };
  async function checkSheet(width,height,lang,theme){
    await dimensions(width,height);await select('#theme',theme);await select('#language',lang);
    await click('#open-memory');await frame();
    const result=await evaluate(`(()=>{
      const sheet=document.querySelector('#memory-sheet'),s=sheet.getBoundingClientRect();
      const buttons=Array.from(document.querySelectorAll('#memory-choices button'));
      return {width:sheet.scrollWidth<=sheet.clientWidth+1,visible:buttons.filter(b=>{
        const r=b.getBoundingClientRect();
        return r.top>=s.top&&r.bottom<=s.bottom&&r.left>=s.left&&r.right<=s.right&&
          b.scrollWidth<=b.clientWidth+1&&b.scrollHeight<=b.clientHeight+1&&
          b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }).length,art:buttons.filter(b=>b.querySelector('canvas[aria-hidden=true]')).length,
      focus:buttons[0]===document.activeElement};
    })()`);
    assert.deepEqual(result,{width:true,visible:3,art:3,focus:true},[lang,theme,width,height].join(' '));
    assert.match(await read(flower),lang==='en'?/pollen/i:/采粉/);
    assert.match(await read('#memory-description'),lang==='en'?/charge|cost|bill/i:/计费/);
    assert.match(await read('#memory-description'),lang==='en'?/typed.*preview/i:/自写.*预览.*计费/);
    await click('#memory-sheet-close');await frame();
  }

  await command('Page.navigate',{url:root});await ready();
  const beforeExit=replay(greenhouse,findPlayableSolution(greenhouse).actions.slice(0,-1)).state;
  await set(SAVE_KEY,JSON.stringify({...initial,current:beforeExit}));await set(BACKUP_KEY,'reserved');await reload();
  await poll(()=>evaluate('document.querySelector("#next-generation-mode").value==="ai"'),'No mock provider');
  await dimensions(320,568);await click('#open-memory');
  await evaluate('document.querySelector("#memory-phrase").value="my draft"');
  await click('#memory-sheet-close');await frame();
  await evaluate('document.querySelector("#board").focus()');
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight'});
  await command('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight'});
  await poll(async()=> (await saved(SAVE_KEY)).current.won,'Failed to step onto the exit');
  await click('#open-memory');await frame();
  assert.equal(await evaluate('document.querySelector("#memory-phrase").value'),'my draft');
  assert.equal(await evaluate('document.querySelector("#memory-sheet").scrollTop'),0,'An old draft hid the choices');
  assert(await evaluate('document.activeElement===document.querySelector("#memory-choices button")'));
  await click('#memory-sheet-close');await frame();
  const waterArt=()=>evaluate("document.querySelector('#memory-choices [data-fact=resource_water] canvas').toDataURL()");
  await select('#theme','paper');
  const paper=await waterArt();
  await select('#theme','graphite');
  assert(paper!==await waterArt(),'The water card must follow the board palette without switching languages');
  for(const lang of ['zh-CN','en'])for(const theme of ['paper','graphite','forest']){
    for(const [w,h] of [[375,667],[320,568],[390,844],[1024,576],[1366,768],[1910,915]])await checkSheet(w,h,lang,theme);
  }
  await dimensions(1280,720);await click('#open-memory');
  await select('#director-mode','routing');
  assert.doesNotMatch(await read(flower),/pollen|winter/i);
  await select('#director-mode','auto');
  assert.match(await preview(flower),/pollen/i);
  assert.match(await read('#director-preview'),/cost|bill|charge/i);
  // Native dialog close events are queued. A player may have dismissed the
  // sheet before the preview's edit callback gets a chance to restore focus.
  await evaluate(`new Promise(resolve=>{
    const dialog=document.querySelector('#memory-dialog');
    dialog.addEventListener('close',()=>resolve(true),{once:true});
    dialog.querySelector('[value=edit]').click();
    document.querySelector('#memory-sheet-close').click();
  })`);
  await frame();
  assert.equal(await evaluate('document.querySelector("#memory-sheet").open'),false,'Edit reopened the dismissed sheet');
  await click('#open-memory');await preview(flower);
  await edit();
  assert.deepEqual(parsed,[],'Card previews must be local');
  await evaluate('document.querySelector("#memory-phrase").value="The seedling has flowers.";document.querySelector("#memory-form").requestSubmit()');
  await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Missing simulated interpretation');
  assert.deepEqual(parsed,['The seedling has flowers.']);
  assert.match(await read('#preview-consequence'),/pollen/i);
  await edit();await select('#next-generation-mode','offline');
  assert.match(await read('#memory-description'),/offline/i);
  await evaluate('document.querySelector("#memory-phrase").value="This seedling is blooming.";document.querySelector("#memory-form").requestSubmit()');
  await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Typed opening was rejected');
  assert.match(await read('#preview-consequence'),/pollen/i);
  assert.doesNotMatch(await read('#director-preview'),/cost|bill|charge/i);
  await edit();
  await click('#memory-sheet-close');await frame();
  await click('#open-memory');
  assert.match(await preview(flower),/pollen/i);
  const pollen=await next(SAVE_KEY,1);
  assert.equal(pollen.verification.quality.bloomRoute,'timed');

  async function play(key,run){
    const ids=run.room.objects.filter(o=>o.actions.length).map(o=>o.id);
    const settle=async()=>{await frame();await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walking')};
    const use=async i=>{
      await click('#map-markers [data-object-id="'+ids[i]+'"]');await frame();
      if(await evaluate('document.querySelector("#inspection-action").hasAttribute("aria-describedby")')){
        await click('#inspection-action');await settle();
      }
      assert(!await evaluate('document.querySelector("#inspection-action").disabled'),'Blocked station '+ids[i]);
      await click('#inspection-action');await settle();
    };
    assert.equal(ids[0],'flower');
    await use(0);
    const first=(await saved(key)).current;
    await reload();assert.deepEqual((await saved(key)).current,first);
    if(key===SAVE_KEY){
      for(let i=0;i<first.values[run.room.timers[0]];i++)await click('#wait-turn');
      await frame();assert.match(await read('#bloom-guide'),/gather/i);
      await use(0);await use(1);await use(2);await use(4);
    }else{
      await use(1);await click('#open-memory');await frame();
      assert.match(await preview(card(run.verification.factProof.next.definitionId)),/开春/);
      await click('#preview-confirm');await poll(async()=>!!(await saved(key)).resetRecord,'No winter reset');
      await reload();assert.match(await read('#bloom-guide'),/开春/);
      await use(2);await use(3);await use(4);
    }
    if(!(await saved(key)).current.won){
      await click('#map-markers [data-kind=exit]');await frame();await click('#inspection-action');await settle();
    }
    assert((await saved(key)).current.won);
  }
  await play(SAVE_KEY,pollen);
  const campaign=await storage(SAVE_KEY),callCount=calls.length;
  await command('Page.navigate',{url:root+'/?demo=seedling'});await ready();
  await poll(()=>evaluate('document.querySelector("#memory-sheet").open'),'Demo did not open at the choice');
  assert.equal(await evaluate('document.querySelector("#next-generation-mode").value'),'offline');
  for(const lang of ['en','zh-CN']){
    await click('#memory-sheet-close');await frame();
    await select('#language',lang);await select('#theme',lang==='en'?'graphite':'paper');
    await click('#open-memory');await frame();
    assert.match(await read(flower),lang==='en'?/seed/i:/留种/);
    await capture(output+'/'+lang+'.png');
  }
  for(const [id,route] of [['resource_water','spatial'],['resource_power','timed'],['greenhouse_bloom','reset']]){
    await preview(card(id));
    const run=await next(demoKey,1);
    assert.equal(run.startFact.definition.id,id);
    assert.equal(run.verification.factRoute,route);
    assert.equal(run.verification.source,'offline');
    if(id==='greenhouse_bloom'){await play(demoKey,run);break}
    await click('#greenhouse-replay');await click('#branch-dialog [value=confirm]');
    await poll(async()=> (await saved(demoKey)).index===0,'Missing checkpoint');await frame();
    assert.match(await read(flower),/留种/);
  }
  await click('#new-game');await click('#restart-dialog [value=confirm]');
  await poll(()=>evaluate('document.querySelector("#memory-sheet").open'),'Replay did not return to choices');
  assert.equal(await storage(SAVE_KEY),campaign);
  assert.equal(await storage(BACKUP_KEY),'reserved');
  assert.deepEqual(calls.filter(url=>url!=='/api/health'),['/api/memory']);
  assert.equal(calls.length,callCount);
  assert.deepEqual(page.errors,[]);
  console.log('PASS 36 layouts, both victories, retry, winter, reload, return, replay and one mock phrase. No real model calls.');
}finally{try{await page?.close()}finally{server.closeAllConnections();server.close()}}
