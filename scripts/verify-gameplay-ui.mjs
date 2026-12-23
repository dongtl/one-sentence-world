// Copyright Dong. Only our disposable headless profile and in-process offline server.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createGameServer} from '../server.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {advance,makeState,replay,findPlayableSolution} from '../app/game/engine.mjs';
import {planWalk} from '../app/game/navigation.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {puzzleFact,choiceRoom} from '../test/helpers/puzzle-fixtures.mjs';
import {pressRequest,paths} from '../test/helpers/press-fixture.mjs';
import {resolveSceneColor} from '../app/web/themes.mjs';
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
  await check('local validation notice reaches the live banner and survives reload in both languages',async()=>{
    const injected=await command('Page.addScriptToEvaluateOnNewDocument',{source:`
      const originalFetch=fetch;
      globalThis.fetch=(url,...args)=>{
        if(String(url)==='/api/health')return Promise.resolve(Response.json({mode:'model'}));
        if(String(url)==='/api/next')return Promise.resolve(Response.json({protocolVersion:2,source:'model',solution:[]}));
        return originalFetch(url,...args);
      }`});
    try{
      await load(replay(level.room,level.solution,fact).state);
      await poll(()=>evaluate('!document.querySelector("#next-generation-mode option[value=ai]").disabled'),'Configured choice unavailable');
      await evaluate(`globalThis.notices=[];const banner=document.querySelector('#generation-live');
        new MutationObserver(()=>notices.push(banner.textContent)).observe(banner,{childList:true,subtree:true});`);
      await click('#open-memory');await select('#next-generation-mode','ai');await click('#memory-choices button');
      await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No confirmation');
      await click('#preview-confirm');
      await poll(async()=> (await saved()).index===2,'Recovery not delivered',30000);
      assert.match(await evaluate('notices.join(" ")'),/未通过本地复核/);
      await command('Page.reload');await ready();
      const trace=()=>evaluate('document.querySelector("#trace .team-timeline").textContent');
      assert.match(await trace(),/未通过本地复核/);
      await select('#language','en');assert.match(await trace(),/local validation/);
    }finally{await command('Page.removeScriptToEvaluateOnNewDocument',{identifier:injected.identifier})}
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
  const timed=JSON.parse(await readFile(new URL('../test/fixtures/puzzle-timer-choice.json',import.meta.url),'utf8'));
  const up={type:'move',dx:0,dy:-1},right={type:'move',dx:1,dy:0};
  const clockStart=[up,right,right,right,right,right,up,{type:'interact',id:'o_gqnp_5_2'}];
  const consoleMarker='#map-markers [data-object-id="o_gqnp_5_3"]';
  const forecast=()=>evaluate('document.querySelector("#operation-forecast").innerText');
  const rawSave=()=>evaluate('localStorage.getItem("one-sentence-world/run/1")');
  const settled=()=>poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walk did not finish');
  await check('wait is absent without clocks and advances only an active countdown',async()=>{
    scene={room:choiceRoom()};remembered=fact;await load();
    const wait=()=>evaluate('(()=>{const b=document.querySelector("#wait-turn");return [b.checkVisibility(),b.disabled]})()');
    assert.deepEqual(await wait(),[false,true]);
    scene=timed;remembered=timed.fact;await load();
    assert.deepEqual(await wait(),[true,true]);
    const before=replay(scene.room,clockStart,remembered).state;
    await load(before);assert.deepEqual(await wait(),[true,false]);
    await click('#wait-turn');
    const after=(await saved()).current,timer=scene.room.timers[0];
    assert.equal(after.turn,before.turn+1);
    assert.equal(after.values[timer],before.values[timer]-1);
    for(let i=0;i<after.values[timer];i++)await click('#wait-turn');
    assert.deepEqual(await wait(),[true,true]);
  });
  await check('a hint arriving after a manual choice highlights its suggestion without changing the selected device',async()=>{
    scene={room:choiceRoom()};remembered=fact;await load();
    await evaluate(`globalThis.hintWorkers=[];const NativeWorker=Worker;globalThis.Worker=class{
      constructor(url,options){
        if(!String(url).endsWith('/hint-worker.mjs'))return new NativeWorker(url,options);
        const worker={listeners:{},addEventListener(k,fn){this.listeners[k]=fn},postMessage(){},terminate(){}};
        hintWorkers.push(worker);return worker;
      }
    }`);
    await click('#request-hint');await click('#request-hint');
    await click('#map-markers [data-object-id=selector]');
    await evaluate('hintWorkers.at(-1).listeners.message({data:{hint:{text:"Check the converter",target:"converter"}}})');
    await poll(()=>evaluate('document.querySelector("#hint-text").dataset.state==="ready"'),'Late hint missing');
    assert.equal(await evaluate('document.querySelector("#inspection-name").innerText'),'换向开关');
    assert.equal(await evaluate('document.querySelector(".map-target")?.dataset.objectId'),'converter');
    await click('#inspection-action');
    await click('#map-markers [data-object-id=workshop]');
    assert(await evaluate('document.querySelector("#stop-walk").hidden'));
    await evaluate('hintWorkers.at(-1).listeners.message({data:{hint:{text:"After interruption",target:"converter"}}})');
    await poll(()=>evaluate('document.querySelector("#hint-text").innerText==="After interruption"'),'Interrupted hint missing');
    assert.equal(await evaluate('document.querySelector("#inspection-name").innerText'),'制造台');
  });
  await check('refreshing a real hint on arrival cannot spend water instead of switching the selected relay',async()=>{
    scene={room:choiceRoom()};remembered=fact;await load();
    await click('#request-hint');await click('#request-hint');
    const hintReady=()=>poll(()=>evaluate('document.querySelector("#hint-text").dataset.state==="ready"'),'Hint did not finish');
    await hintReady();await click('#map-markers [data-object-id=selector]');
    await click('#inspection-action');await settled();await hintReady();
    const arrival=(await saved()).current;assert.deepEqual([arrival.x,arrival.y],[4,4]);
    await click('#inspection-action');
    const actual=(await saved()).current.values;
    assert.deepEqual([actual.mode,actual.water,actual.power],[1,1,2]);
    assert.equal(await evaluate('document.querySelector("#inspection-name").innerText'),'换向开关');
  });
  async function checkBlockedApproach(marker){
    const before=(await saved()).current.turn;
    const theme=await evaluate('document.querySelector("#theme").value');
    const warning=resolveSceneColor('#f0c889',theme);
    await evaluate(`globalThis.routeStrokes=[];const c=document.querySelector('#board').getContext('2d');
      const original=c.setLineDash.bind(c);
      c.setLineDash=dashes=>{if(dashes.join(',')==='3,9')routeStrokes.push(c.strokeStyle);return original(dashes)}`);
    await click(marker);
    assert.equal(await evaluate('routeStrokes.at(-1)'),warning);
    const copy=await forecast();
    const firstStep=await evaluate(`(()=>{
      routeStrokes.length=0;document.querySelector('#inspection-action').click();
      return {color:routeStrokes.at(-1),turn:JSON.parse(localStorage.getItem('one-sentence-world/run/1')).current.turn};
    })()`);
    assert.equal(firstStep.turn,before+1);
    assert.equal(firstStep.color,warning);
    await settled();assert.equal((await saved()).current.won,false);
    return copy;
  }
  await check('an unreachable clock deadline keeps the warning color in each theme after the first step',async()=>{
    scene=timed;remembered=timed.fact;
    for(const theme of ['forest','paper','graphite']){
      await load(replay(scene.room,[...clockStart,up],remembered).state);
      await select('#theme',theme);
      await checkBlockedApproach(consoleMarker);
    }
  });
  await check('a currently open exit keeps the warning on a walk that arrives too late',async()=>{
    const room=structuredClone(timed.room);
    room.exit.when=[[room.timers[0],'>=',1]];
    scene={room};remembered=timed.fact;
    const left={type:'move',dx:-1,dy:0};
    const late=replay(room,[...clockStart,left,left],remembered);
    assert(late.valid&&!late.state.won&&late.state.values[room.timers[0]]>0);
    await load(late.state);
    assert.match(await checkBlockedApproach('#map-markers [data-kind=exit]'),/抵达时出口已锁定/);
  });
  await check('the catalogue accounts for travel before selection and changes status when a route becomes viable',async()=>{
    scene=timed;remembered=timed.fact;
    const late=replay(scene.room,[...clockStart,up],remembered).state;
    await load(late);
    const status=()=>evaluate('document.querySelector(\'#device-catalog [data-object-id="o_gqnp_5_3"] .device-status\').innerText');
    assert.match(await status(),/抵达.*(不可|无法)/);
    await click(consoleMarker);assert.match(await status(),/抵达.*(不可|无法)/);
    await select('#language','en');assert.match(await status(),/blocked on arrival/i);
    await load(replay(scene.room,clockStart,remembered).state);
    assert.match(await status(),/抵达.*可操作/);
  });
  await check('exit conditions distinguish the desired fact from the currently true sentence',async()=>{
    scene=timed;remembered=timed.fact;
    await load();
    const goal=()=>evaluate('document.querySelector("#goal-conditions").innerText');
    assert.match(await goal(),/出口仍锁着/);assert.match(await goal(),/出口已打开/);
    await select('#language','en');
    assert.match(await goal(),/the exit is still locked/i);assert.match(await goal(),/the exit is open/i);
    const won=replay(scene.room,findPlayableSolution(scene.room,remembered).actions,remembered).state;
    await load(won);
    assert.doesNotMatch(await goal(),/出口仍锁着/);
    assert.match(await goal(),/✓.*出口已打开/);
  });
  await check('travel time changes the forecast without changing the saved room or scrolling the page',async()=>{
    scene=timed;remembered=timed.fact;
    const late=replay(scene.room,[...clockStart,up],remembered).state;
    for(const [width,height,locale] of [[1366,768,'zh-CN'],[1024,576,'en'],[320,568,'zh-CN'],[390,844,'en']]){
      await load(late,width,height);await select('#language',locale);
      const before=await rawSave(),y=await evaluate('scrollY');
      await click(consoleMarker);
      const copy=await forecast();
      assert.match(copy,/5 (回合|turns)/);
      assert.match(copy,/4 → 0/);
      assert.match(copy,locale==='en'?/blocked|too late/i:/无法操作|赶不上/);
      assert.equal(await evaluate('scrollY'),y);
      assert.equal(await rawSave(),before);
      assert(await evaluate(`(()=>{
        const body=document.querySelector('.inspector-body').getBoundingClientRect();
        const label=document.querySelector('#operation-forecast strong').getBoundingClientRect();
        const action=document.querySelector('#inspection-action'),r=action.getBoundingClientRect();
        return label.top>=body.top-1&&label.bottom<=body.bottom+1&&action.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      })()`),'Cost or walk button out of view');
      await capture(join(out,'clock-'+width+'.png'));
      await click('#inspection-action');await settled();
      const arrived=(await saved()).current;
      assert.equal(arrived.turn,14);
      assert.equal(arrived.values[scene.room.timers[0]],0);
      assert.equal(await evaluate('document.querySelector("#inspection-action").hidden'),true);
      assert.doesNotMatch(await forecast(),/5 (回合|turns)/);
      await click('#undo-turn');assert.deepEqual((await saved()).current,late);
      assert.match(await forecast(),/4 → 0/);
    }
  });
  await check('right-on-time walk stops before operation and feedback reports the real change in either language',async()=>{
    scene=timed;remembered=timed.fact;
    await load(replay(scene.room,clockStart,remembered).state);await click(consoleMarker);
    assert.match(await forecast(),/5 → 1/);
    await capture(join(out,'clock-ready.png'));
    await click('#inspection-action');await settled();
    const before=await saved();assert.equal(before.current.turn,12);assert.equal(before.current.values.s_gqnp_5_4,0);
    assert.match(await forecast(),/1 → 0/);
    await click('#inspection-action');const after=await saved();
    assert.equal(after.current.turn,13);assert.equal(after.current.values.s_gqnp_5_4,1);
    const note=()=>evaluate('document.querySelector("#game-note").innerText');
    assert.match(await note(),/0 → 1/);assert.match(await note(),/1 → 0/);
    await select('#language','en');assert.match(await note(),/Run phase one/);assert.doesNotMatch(await note(),/[\u3400-\u9fff]/u);
    await capture(join(out,'clock-operated-en.png'));
    await click('#undo-turn');assert.doesNotMatch(await note(),/0 → 1/);
    assert.deepEqual((await saved()).current,before.current);
    await click('#map-markers [data-object-id="tank_gqnp_5"]');
    assert.equal(await evaluate('document.querySelector("#operation-forecast").hidden'),true);
  });
  await check('offline generation never attributes an automatic choice to AI in the form or confirmation',async()=>{
    scene=level;remembered=fact;
    for(const locale of ['zh-CN','en']){
      await load(replay(level.room,level.solution,fact).state);
      await select('#language',locale);await click('#open-memory');
      const auto=await evaluate('document.querySelector("#director-mode option[value=auto]").textContent');
      assert.doesNotMatch(auto,/AI/i);
      assert.equal(await evaluate('document.querySelector("#director-inspiration").checkVisibility()'),false);
      assert.doesNotMatch(await evaluate('document.querySelector("#director-panel h3").textContent'),/AI/);
      await click('#memory-choices button');
      await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No offline confirmation');
      assert.doesNotMatch(await evaluate('document.querySelector("#director-preview").textContent'),/AI/i);
    }
  });
  await check('venting before closing leaves only the power valve in either language',async()=>{
    const request=pressRequest();remembered=request.remembered;scene=await generateRoom(request);
    const devices=scene.room.objects.filter(o=>o.actions.length);
    const station=key=>devices[scene.design.devices.findIndex(d=>d.key===key)];
    let state=makeState(scene.room,remembered);
    for(const key of ['powerValve','press','vent']){
      const device=station(key),walk=planWalk(scene.room,state,device.at,true);
      const step=advance(scene.room,walk.arrival,{type:'interact',id:device.id});
      assert(step.changed);state=step.state;
    }
    await load(state);
    for(const locale of ['zh-CN','en']){
      await select('#language',locale);
      await click('#map-markers [data-object-id="'+station('press').id+'"]');
      const copy=await forecast();
      assert.match(copy,locale==='en'?/power valve/i:/蓄电阀/);
      assert.doesNotMatch(copy,/press loaded|overheat|压机已装料|压机过热/i);
    }
  });
  await check('the same depot has two playable endings with different reserves in Chinese and English',async()=>{
    const request=pressRequest();remembered=request.remembered;scene=await generateRoom(request);
    const devices=scene.room.objects.filter(o=>o.actions.length);
    for(const path of paths){
      const en=path.keep==='power';
      await load(undefined,1440,900);
      await select('#language',en?'en':'zh-CN');
      await select('#theme',en?'paper':'forest');
      const challenge=await evaluate('document.querySelector("#mission-brief").textContent');
      assert.match(challenge,en?/water.*power/i:/蓄水.*蓄电/);
      for(const [i,key] of path.keys.entries()){
        const device=devices[scene.design.devices.findIndex(d=>d.key===key)];
        const marker='#map-markers [data-object-id="'+device.id+'"]';
        await click(marker);
        const before=(await saved()).current;
        if(Math.abs(before.x-device.at[0])+Math.abs(before.y-device.at[1])!==1){
          await click('#inspection-action');await settled();
        }
        const current=(await saved()).current;
        assert(await evaluate('!document.querySelector("#inspection-action").hidden'),key+' cannot be operated');
        if(i===1){
          assert.match(await forecast(),en?/Water 2 → 1|Power 2 → 3/:/电量 2 → 0|水量 2 → 3/);
          await capture(join(out,'depot-'+(en?'en':'zh-CN')+'.png'));
        }
        await click('#inspection-action');assert.equal((await saved()).current.turn,current.turn+1);
        if(i===1){
          assert.match(await evaluate('document.querySelector("#game-note").innerText'),en?/vent/i:/关掉蓄水阀/);
          assert(await evaluate('document.querySelector("#inspection-action").hidden'));
          const remaining=await forecast();
          assert.match(remaining,en?/power valve/i:/蓄水阀/);
          if(en)assert.match(remaining,/overheat|cooling/i);
          assert.doesNotMatch(remaining,/press loaded|已装料/i);
        }else if(key==='press'){
          assert.match(await forecast(),en?/done|complete|no further/i:/本轮已完成/);
        }
      }
      await click('#map-markers [data-kind=exit]');await click('#inspection-action');await settled();
      const end=(await saved()).current;assert(end.won);
      assert.deepEqual([end.values.water,end.values.power],[path.water,path.power]);
      await click('#open-memory');
      assert(await evaluate('Boolean(document.querySelector(\'#memory-choices [data-fact=resource_'+path.keep+']\'))'));
    }
  });
  scene=level;remembered=fact;
  const artifact=process.argv.find(a=>a.startsWith('--replay-model='))?.slice('--replay-model='.length);
  if(artifact)await check('previously accepted real-model rules and drawings replay without new model calls',async()=>{
    const data=JSON.parse(await readFile(artifact,'utf8'));scene=data.level;remembered=data.request.remembered;assert.equal(scene.source,'model');await playScene();await load();await capture(join(out,'historical-model-zh.png'));await select('#language','en');await capture(join(out,'historical-model-en.png'));
  });
  scene=level;remembered=fact;await load();await capture(join(out,'desktop-zh.png'));await select('#language','en');await capture(join(out,'desktop-en.png'));await load(undefined,390,844);await capture(join(out,'phone.png'));
  await check('the offline depot link keeps its own progress and never touches the main save or provider',async()=>{
    const normal=await rawSave(),base='http://127.0.0.1:'+server.address().port;
    await evaluate('localStorage.setItem("one-sentence-world/backup/0.6","keep-this-backup")');
    const injected=await command('Page.addScriptToEvaluateOnNewDocument',{source:`
      if(location.search==='?demo=depot'){
        globalThis.apiCalls=[];
        const nativeFetch=fetch;
        globalThis.fetch=(url,...args)=>{
          if(new URL(url,location.href).pathname.startsWith('/api/')){
            apiCalls.push(String(url));return Promise.reject(new Error("Offline demo called the API"));
          }
          return nativeFetch(url,...args);
        };
      }`});
    const checkIsolation=async()=>{
      assert.deepEqual(await evaluate('apiCalls'),[]);
      assert.equal(await rawSave(),normal);
      assert.equal(await evaluate('localStorage.getItem("one-sentence-world/backup/0.6")'),'keep-this-backup');
    };
    try{
      await command('Page.navigate',{url:base+'/?demo=depot'});await ready();
      assert.equal(await evaluate('document.querySelector("#room-title").textContent'),'双程货运站');
      assert.match(await evaluate('document.querySelector("#room-tag").textContent'),/试玩/);
      assert.equal(await evaluate('document.querySelector("#next-generation-mode").value'),'offline');
      for (const type of ['keyDown','keyUp']) await command('Input.dispatchKeyEvent',{type,key:'ArrowUp'});
      assert.match(await evaluate('document.querySelector("#turn").textContent'),/01/);
      await checkIsolation();
      await command('Page.reload');await ready();
      assert.match(await evaluate('document.querySelector("#turn").textContent'),/01/);
      await select('#language','en');
      assert.equal(await evaluate('document.querySelector("#room-title").textContent'),'Two-stroke depot');
      await click('#new-game');
      assert.match(await evaluate('document.querySelector("#restart-dialog").innerText'),/demo/i);
      await click('#restart-dialog [value=confirm]');
      await poll(()=>evaluate('document.querySelector("#turn").textContent.includes("00")'),'Demo did not restart');
      await checkIsolation();
      await click('#return-to-game');
      await poll(()=>evaluate('!location.search&&Boolean(document.querySelector("#room-title")?.textContent)'),'Demo could not return to game');
      assert.equal(await rawSave(),normal);
    }finally{await command('Page.removeScriptToEvaluateOnNewDocument',{identifier:injected.identifier})}
  });
  assert.deepEqual(page.errors,[]);if(checks.some(c=>!c.passed))throw Error('Gameplay UI regressions failed');
}finally{await writeFile(join(out,'checks.json'),JSON.stringify(checks,null,2));await page.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
