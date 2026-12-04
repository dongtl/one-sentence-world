// Copyright Dong. Only our disposable headless profile and in-process offline server.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createGameServer} from '../server.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {makeState,replay,findPlayableSolution} from '../app/game/engine.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {puzzleFact,choiceRoom} from '../test/helpers/puzzle-fixtures.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
const out=resolve('work/gameplay-ui-v012');await mkdir(out,{recursive:true});
const fact=puzzleFact(),level=await generateRoom({protocolVersion:2,qualityVersion:1,index:1,seed:781045,remembered:fact,generationMode:'offline',director:{version:1,mode:'reset'}});
let scene=level,remembered=fact;
const fixture=current=>({formatVersion:2,index:1,seed:781045,room:scene.room,current,startFact:remembered,entryPhrase:'幼苗已经开花',latestPhrase:'',recent:[],puzzleHistory:[],undoHistory:[],verification:scene,assetLibrary:scene.room.assets});
const server=createGameServer().listen(0,'127.0.0.1');await once(server,'listening');
const page=await ownedBrowser(),{command,evaluate,click,select,capture}=page,checks=[];
const saved=()=>evaluate('JSON.parse(localStorage.getItem("one-sentence-world/run/1"))');
const ready=()=>poll(()=>evaluate('Boolean(document.querySelector("#room-title")?.textContent)'),'Game not ready');
async function load(current=makeState(scene.room,remembered),width=1366,height=768){await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});await evaluate(`localStorage.setItem('one-sentence-world/run/1',${JSON.stringify(JSON.stringify(fixture(current)))})`);await command('Page.reload');await ready();await select('#language','zh-CN');await evaluate('scrollTo(0,0);new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')}
async function playScene(){
  await load();for(const a of scene.solution){
    if(a.type==='move'){const key=a.dx===1?'ArrowRight':a.dx===-1?'ArrowLeft':a.dy===1?'ArrowDown':'ArrowUp';await command('Input.dispatchKeyEvent',{type:'keyDown',key});await command('Input.dispatchKeyEvent',{type:'keyUp',key});}
    else if(a.type==='interact'){await click('#map-markers [data-object-id="'+a.id+'"]');await click('#inspection-action');}
    else if(a.type==='wait')await click('#wait-turn');
    else{await click('#open-memory');await click('#memory-choices [data-fact="'+(a.fact.definition?.id??'resource_'+a.fact.field)+'"]');await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Reset preview absent');const original=(await saved()).current.turn;await click('#preview-confirm');await poll(()=>evaluate('!document.querySelector("#memory-dialog").open&&!document.querySelector("#memory-sheet").open'),'Reset still open');assert((await saved()).current.turn<original);}
  }assert.equal((await saved()).current.won,true);
}
async function check(name,fn){try{await fn();checks.push({name,passed:true});console.log('PASS | '+name)}catch(e){checks.push({name,passed:false,error:e.message});console.log('FAIL | '+name+' | '+e.message)}}
const route=()=>evaluate('(()=>{const c=document.querySelector("#board"),r=c.getBoundingClientRect();c.dispatchEvent(new MouseEvent("click",{clientX:r.left+r.width*7.5/9,clientY:r.top+r.height*5.5/7,bubbles:true}))})()');
try{
  await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await ready();
  await check('generated rooms fit their map slot and retain44px complete-name controls in both languages',async()=>{
    await load();for(const locale of ['zh-CN','en']){await select('#language',locale);await evaluate('new Promise(requestAnimationFrame)');
      assert(await evaluate('document.querySelector("#board-wrap").getBoundingClientRect().width/9>=24'));
      assert(await evaluate('[...document.querySelectorAll(".device-entry")].every(b=>b.getBoundingClientRect().height>=44)'));
      const items=await evaluate('[...document.querySelectorAll("#device-catalog button")].map(b=>({id:b.dataset.objectId,name:b.querySelector(".device-name").textContent,wrap:getComputedStyle(b.querySelector(".device-name")).whiteSpace}))');
      assert.equal(items.length,level.room.objects.length+1);for(const item of items){assert(item.name.length>0);assert.notEqual(item.wrap,'nowrap');}
      assert.equal(await evaluate('[...document.querySelectorAll("#map-markers .map-caption")].every(n=>/^\\d+$/.test(n.textContent))'),true);
      assert.equal(await evaluate('document.querySelector("#inspection-action").hidden'),false);
      if(locale==='en')assert.doesNotMatch(await evaluate('document.querySelector("#inherited").textContent'),/[\u3400-\u9fff]/u,'The carried fact must use its canonical translated identity even when the saved player phrase was Chinese');
    }
  });
  await check('a real non-spoiler challenge is visible without expanding generation logs',async()=>{
    await load();assert.equal(await evaluate('document.querySelector("#mission-brief").checkVisibility()'),true);assert.equal(await evaluate('document.querySelector("#mission-brief").textContent'),level.brief.challenge.zh);assert.equal(await evaluate('document.querySelector("#room-status").open'),false);
    await select('#language','en');assert.equal(await evaluate('document.querySelector("#mission-brief").textContent'),level.brief.challenge.en);
  });
  await check('walking paints and saves a prefix, stops on Escape, and undo returns to its start',async()=>{
    await load();const before=(await saved()).current;await route();const partial=await saved();assert(partial.current.turn>0&&partial.current.turn<6);assert.equal(partial.undoHistory.length,1);
    await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape'});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape'});const stopped=(await saved()).current;
    await evaluate('new Promise(resolve=>setTimeout(resolve,400))');assert.deepEqual((await saved()).current,stopped);assert.equal(await evaluate('document.querySelector("#stop-walk").hidden'),true);
    await command('Page.reload');await ready();assert.deepEqual((await saved()).current,stopped);await click('#undo-turn');assert.deepEqual((await saved()).current,before);
    await route();await click('#open-memory');assert.equal(await evaluate('document.querySelector("#memory-sheet").open'),true);const modal=(await saved()).current;await evaluate('new Promise(resolve=>setTimeout(resolve,400))');assert.deepEqual((await saved()).current,modal);
  });
  await check('offline choice is explicit and completing a real required-reset room opens next-room selection',async()=>{
    await load(replay(level.room,level.solution,fact).state);await click('#open-memory');
    assert.equal(await evaluate('document.querySelector("#next-generation-mode").checkVisibility()'),true);assert.deepEqual(await evaluate('[...document.querySelector("#next-generation-mode").options].map(o=>o.value)'),['ai','offline']);assert.equal(await evaluate('document.querySelector("#next-generation-mode").value'),'offline');
    assert.equal(await evaluate('document.querySelector("#next-generation-mode option[value=ai]").disabled'),true);
    assert.equal(await evaluate('Boolean(document.querySelector("#director-mode option[value=reset]")&&document.querySelector("#director-mode option[value=spatial]"))'),true);
  });
  await check('phone catalogue keeps complete touch targets and follows walking controls',async()=>{
    for(const width of [390,320]){await load(undefined,width,844);const data=await evaluate('(()=>{const l=document.querySelector("#device-catalog"),c=document.querySelector(".board-controls");return{overflow:document.documentElement.scrollWidth>innerWidth,below:l.getBoundingClientRect().top>=c.getBoundingClientRect().bottom,min:Math.min(...[...l.querySelectorAll("button")].map(b=>b.getBoundingClientRect().height))}})()');assert.equal(data.overflow,false);assert(data.below);assert(data.min>=44);}
  });
  await check('a configured-AI UI can deliberately bypass every remote generation request',async()=>{
    const injected=await command('Page.addScriptToEvaluateOnNewDocument',{source:'globalThis.remoteNextCalls=0;const originalFetch=fetch;globalThis.fetch=(url,...args)=>{if(String(url)==="/api/health")return Promise.resolve(new Response(JSON.stringify({mode:"model"}),{headers:{"Content-Type":"application/json"}}));if(String(url).includes("/api/next"))remoteNextCalls++;return originalFetch(url,...args)}'});
    try{await load(replay(level.room,level.solution,fact).state);await poll(()=>evaluate('!document.querySelector("#next-generation-mode option[value=ai]").disabled'),'Configured choice unavailable');assert.equal(await evaluate('document.querySelector("#next-generation-mode").value'),'ai');await click('#open-memory');await select('#next-generation-mode','offline');await click('#memory-choices button');await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Next preview absent');assert.match(await evaluate('document.querySelector("#director-preview").textContent'),/内置/);await click('#preview-confirm');await poll(()=>evaluate('JSON.parse(localStorage.getItem("one-sentence-world/run/1")).index===2&&!document.querySelector("#memory-submit").disabled'),'Offline room not delivered',30000);assert.equal(await evaluate('remoteNextCalls'),0);assert.equal((await saved()).verification.source,'offline');}
    finally{await command('Page.removeScriptToEvaluateOnNewDocument',{identifier:injected.identifier})}
  });
  await check('required-reset and terrain-crossing rules are playable through the actual UI',async()=>{
    await playScene();scene=await generateRoom({protocolVersion:2,qualityVersion:1,index:1,seed:781045,remembered:fact,generationMode:'offline',director:{version:1,mode:'spatial'}});assert(scene.quality.tags.includes('spatial'));await playScene();
  });
  await check('offline free-text interpretation cannot call memory, generation or localization models',async()=>{
    const won=replay(greenhouse,findPlayableSolution(greenhouse).actions).state,bloom=captureFact(greenhouse,won,'greenhouse_bloom');
    const injected=await command('Page.addScriptToEvaluateOnNewDocument',{source:'globalThis.modelRequests=[];const nativeFetch=fetch;globalThis.fetch=(url,...args)=>{if(String(url)==="/api/health")return Promise.resolve(new Response(JSON.stringify({mode:"model"})));if(/^\\/api\\/(memory|next|localize)$/.test(String(url))){modelRequests.push(String(url));return Promise.resolve(new Response(JSON.stringify({fact:'+JSON.stringify(bloom)+'}),{headers:{"Content-Type":"application/json"}}))}return nativeFetch(url,...args)}'});
    try{scene={room:greenhouse};remembered=null;await load(won);await poll(()=>evaluate('!document.querySelector("#next-generation-mode option[value=ai]").disabled'),'Configured UI absent');await click('#open-memory');await select('#next-generation-mode','offline');await evaluate('document.querySelector("#memory-phrase").value="The little plant is flowering.";document.querySelector("#memory-form").requestSubmit()');
      assert.deepEqual(await evaluate('modelRequests'),[]);await poll(()=>evaluate('!document.querySelector("#memory-error").hidden'),'Offline unsupported phrase needs local guidance');assert.equal(await evaluate('document.querySelector("#memory-dialog").open'),false);
      await click('#memory-choices [data-fact=greenhouse_bloom]');await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Canonical fact unavailable offline');assert.deepEqual(await evaluate('modelRequests'),[]);
    }finally{await command('Page.removeScriptToEvaluateOnNewDocument',{identifier:injected.identifier});scene=level;remembered=fact;await load()}
  });
  await check('pending background hints cannot stall walking saves or publish a stale result',async()=>{
    try{scene={room:choiceRoom()};remembered=fact;const right={type:'move',dx:1,dy:0},up={type:'move',dx:0,dy:-1};
      const state=replay(scene.room,[right,right,right,up,{type:'interact',id:'selector'},{type:'interact',id:'converter'},up,up,up,right,{type:'interact',id:'workshop'}],fact).state;await load(state);
      await evaluate('globalThis.hintWorkers=[];const NativeWorker=Worker;globalThis.Worker=class{constructor(url,options){if(!String(url).endsWith("/hint-worker.mjs"))return new NativeWorker(url,options);const w={listeners:{},addEventListener(k,fn){this.listeners[k]=fn},postMessage(data){this.input=data},terminate(){this.stopped=true}};hintWorkers.push(w);return w}}');
      await click('#request-hint');assert.equal(await evaluate('hintWorkers.length'),1,'Search must yield to a background worker');
      await command('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowLeft'});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowLeft'});assert.equal((await saved()).current.turn,state.turn+1);
      await evaluate('hintWorkers[0].listeners.message({data:{hint:{text:"obsolete result"}}})');assert.notEqual(await evaluate('document.querySelector("#hint-text").textContent'),'obsolete result');assert.equal(await evaluate('hintWorkers[0].stopped'),true);
      await route();await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape'});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape'});const stopped=(await saved()).current;await evaluate('new Promise(resolve=>setTimeout(resolve,250))');assert.deepEqual((await saved()).current,stopped);
    }finally{scene=level;remembered=fact;await load()}
  });
  const artifact=process.argv.find(a=>a.startsWith('--replay-model='))?.slice('--replay-model='.length);
  if(artifact)await check('previously accepted real-model rules and drawings replay without new model calls',async()=>{
    const data=JSON.parse(await readFile(artifact,'utf8'));scene=data.level;remembered=data.request.remembered;assert.equal(scene.source,'model');await playScene();await load();await capture(join(out,'historical-model-zh.png'));await select('#language','en');await capture(join(out,'historical-model-en.png'));
  });
  scene=level;remembered=fact;await load();await capture(join(out,'desktop-zh.png'));await select('#language','en');await capture(join(out,'desktop-en.png'));await load(undefined,390,844);await capture(join(out,'phone.png'));
  assert.deepEqual(page.errors,[]);if(checks.some(c=>!c.passed))throw Error('Gameplay UI regressions failed');
}finally{await writeFile(join(out,'checks.json'),JSON.stringify(checks,null,2));await page.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
