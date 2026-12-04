// Copyright Dong. Own offline server/profile; never loads credentials or the user's browser.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createGameServer} from '../server.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {makeState} from '../app/game/engine.mjs';
import {validateRoom} from '../app/game/schema.mjs';
import {puzzleFact} from '../test/helpers/puzzle-fixtures.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
const output=resolve('work/viewport-v013');await mkdir(output,{recursive:true});
const fact=puzzleFact(),level=await generateRoom({protocolVersion:2,qualityVersion:1,index:1,seed:781045,remembered:fact,generationMode:'offline',director:{version:1,mode:'spatial'}});
const cleanLevel=structuredClone(level);
level.brief.challenge={zh:'计算每次操作后的水电状态，观察通路和设备条件，决定怎样使用已保留的事实。'.repeat(8),en:'Plan resources, inspect the real device conditions and keep track of the inherited fact before choosing an operation. '.repeat(5)};
for(const [i,o]of level.room.objects.entries())if(o.actions.length&&o.id!==fact.definition.objectId){
  o.label='完整设备名称与用途需要清晰展示'+i;level.room.translations.en[o.label]='ACompleteDeviceNameWhoseCharactersMustRemainReadableAndWhoseActionMustStayVisible'+i;
  o.hint='检查当前资源和前置条件后再操作，完整说明应当能在设备面板内部阅读，不把操作按钮挤到浏览器下方。';level.room.translations.en[o.hint]='Inspect the resources and preconditions before operating. This full device explanation must scroll inside its panel while the action stays in view. '.repeat(2);
}
level.room=validateRoom(level.room);
const run={formatVersion:2,index:1,seed:781045,room:level.room,current:makeState(level.room,fact),startFact:fact,entryPhrase:'幼苗已经开花',latestPhrase:'',recent:[],puzzleHistory:[],undoHistory:[],assetLibrary:level.room.assets,verification:level};
const server=createGameServer().listen(0,'127.0.0.1');await once(server,'listening');const page=await ownedBrowser(),{command,evaluate,click,select,capture}=page;
const checks=[],bounds=[];
const only=process.argv.find(a=>a.startsWith('--case='))?.slice(7);
async function check(name,fn){if(only&&!name.includes(only))return;try{await fn();checks.push({name,passed:true});console.log('PASS | '+name)}catch(e){checks.push({name,passed:false,error:e.message});console.log('FAIL | '+name+' | '+e.message)}}
const ready=()=>poll(()=>evaluate('Boolean(document.querySelector("#room-title")?.textContent)'),'Game not ready');
const frames=()=>evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
const rects=()=>evaluate(`(()=>{const box=id=>{const n=document.querySelector(id),r=n?.getBoundingClientRect();return r?{top:r.top,left:r.left,right:r.right,bottom:r.bottom,width:r.width,height:r.height,visible:n.checkVisibility()}:null};return{viewport:[innerWidth,innerHeight],scroll:[scrollX,scrollY],page:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],map:box('#board-wrap'),mapArea:box('#map-viewport'),player:box('#player-marker'),controls:box('.board-controls'),inspector:box('#inspector'),action:box('#inspection-action'),feedback:box('#play-feedback'),hint:box('#hint-text'),note:box('#game-note'),memory:box('#open-memory')}})()`);
function inView(box,width,height){return box?.visible&&box.left>=-1&&box.top>=-1&&box.right<=width+1&&box.bottom<=height+1}
try{
  await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await ready();
  const raw=JSON.stringify(run);await evaluate(`localStorage.setItem('one-sentence-world/run/1',${JSON.stringify(raw)})`);await command('Page.reload');await ready();
  for(const [width,height]of [[1920,1080],[1536,864],[1366,768],[1280,720],[1280,600],[1024,768],[1024,576],[1024,480],[820,620],[800,600],[640,480],[390,844],[320,568]]){
    await check('viewport '+width+'x'+height+' selected actions/feedback across languages and themes',async()=>{
      await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=800});
      for(const locale of ['zh-CN','en'])for(const theme of ['forest','graphite','paper']){
        await select('#language',locale);await select('#theme',theme);await evaluate('scrollTo(0,0)');await frames();
        const before=await rects();assert.equal(before.page[0]<=width,true,'Global horizontal overflow');
        assert.equal(before.feedback?.height,width>800&&height>540?84:96,'Feedback height must reset when changing layout modes');
        if(width>800&&height>540){assert.equal(before.page[1]<=height+1,true,'Desktop is still a scrolling document: '+JSON.stringify(before));assert(inView(before.controls,width,height));assert(inView(before.memory,width,height));assert(inView(before.mapArea,width,height));assert(before.mapArea.bottom<=before.controls.top+1,'Map area overlaps its walking controls');assert(before.player.top>=before.mapArea.top-1&&before.player.bottom<=before.mapArea.bottom+1,'Player clipped by the map slot');assert(await evaluate('document.querySelector("#resource-summary")?.checkVisibility()'),'Current resources hidden behind long mission prose');}
        for(const o of level.room.objects.filter(o=>o.actions.length)){
          await click('#map-markers [data-object-id="'+o.id+'"]');await frames();const box=await rects();bounds.push({width,height,locale,theme,object:o.id,...box});
          assert(inView(box.inspector,width,height),'Selected device outside viewport: '+JSON.stringify(box));
          if(box.action.visible){assert(inView(box.action,width,height),'Selected action outside viewport');assert(await evaluate('document.querySelector("#inspection-action").scrollHeight<=document.querySelector("#inspection-action").clientHeight+1'),'Action text needs scrolling inside the button');}
          assert.equal(box.scroll[1],before.scroll[1],'Selecting a device moved the whole page');
          if(width<=800||height<=540){await click('#inspection-close');assert.equal(await evaluate('document.querySelector("#inspector").dataset.open'),'false');}
        }
        assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),raw,'Viewing/resizing changed saved game');
        await click('#wait-turn');await frames();const feedback=await rects();assert(inView(feedback.feedback,width,height),'Feedback strip is offscreen');assert(inView(feedback.note,width,height),'Latest result is offscreen');
      }
    });
  }
  await check('hints stay in the visible strip and modal controls take precedence',async()=>{
    await command('Emulation.setDeviceMetricsOverride',{width:1024,height:576,deviceScaleFactor:1,mobile:false});await frames();await click('#request-hint');await poll(()=>evaluate('document.querySelector("#hint-text").dataset.state==="ready"'),'Hint missing');const r=await rects();assert(inView(r.hint,1024,576));assert(inView(r.feedback,1024,576));
    await click('#open-memory');assert(await evaluate('document.querySelector("#memory-sheet").open'));await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await poll(()=>evaluate('!document.querySelector("#memory-sheet").open'),'Memory did not close');
    assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),raw);
  });
  await check('open details survive resizing and Escape restores focus without hiding feedback',async()=>{
    await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await frames();await click('#map-markers [data-object-id="'+level.room.objects.find(o=>o.actions.length).id+'"]');
    assert(inView((await rects()).inspector,390,844));await command('Emulation.setDeviceMetricsOverride',{width:1280,height:600,deviceScaleFactor:1,mobile:false});await frames();assert(inView((await rects()).inspector,1280,600));
    await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await frames();await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape'});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape'});assert.equal(await evaluate('document.querySelector("#inspector").dataset.open'),'false');assert(await evaluate('document.activeElement.matches(".map-marker,.device-entry")'));
  });
  await check('narrow panel yields to audio and memory and restores rebuilt language controls',async()=>{
    await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await frames();const id=level.room.objects.find(o=>o.actions.length).id;
    await click('#map-markers [data-object-id="'+id+'"]');await click('#audio-menu summary');await frames();assert(await evaluate('document.querySelector("#audio-menu").open'));assert.equal(await evaluate('document.querySelector("#inspector").dataset.open'),'false');
    assert(await evaluate('(()=>{const b=document.querySelector("#audio-start"),r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})()'),'Audio activation is covered');await click('#audio-menu summary');
    await click('#map-markers [data-object-id="'+id+'"]');await select('#language','en');await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',windowsVirtualKeyCode:27});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',windowsVirtualKeyCode:27});assert.equal(await evaluate('document.activeElement.dataset.objectId'),id);
    await click('#map-markers [data-object-id="'+id+'"]');await click('#open-memory');assert(await evaluate('document.querySelector("#memory-sheet").open'));assert.equal(await evaluate('document.querySelector("#inspector").dataset.open'),'false');await click('#memory-sheet-close');assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),raw);
  });
  await check('reduced visual viewport keeps feedback and memory controls above a virtual keyboard',async()=>{
    await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await frames();
    try{await evaluate('Object.defineProperty(visualViewport,"height",{configurable:true,get:()=>300});visualViewport.dispatchEvent(new Event("resize"))');await frames();const f=(await rects()).feedback;assert(f.bottom<=301,'Feedback stayed below the visible viewport');await click('#open-memory');const dialog=await evaluate('(()=>{const r=document.querySelector("#memory-sheet").getBoundingClientRect();return{top:r.top,bottom:r.bottom}})()');assert(dialog.top>=0&&dialog.bottom<=301,'Memory form is behind the keyboard');await click('#memory-sheet-close');}
    finally{await evaluate('delete visualViewport.height;visualViewport.dispatchEvent(new Event("resize"))');await frames()}
  });
  for(const [width,height,name]of [[1366,768,'desktop'],[1024,576,'short-desktop'],[390,844,'phone']]){await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=800});await select('#language','zh-CN');await select('#theme','graphite');await evaluate('scrollTo(0,0)');await click('#map-markers [data-object-id="'+level.room.objects.find(o=>o.actions.length).id+'"]');await frames();await capture(join(output,name+'.png'));}
  const cleanRun={...run,room:cleanLevel.room,current:makeState(cleanLevel.room,fact),assetLibrary:cleanLevel.room.assets,verification:cleanLevel};await evaluate(`localStorage.setItem('one-sentence-world/run/1',${JSON.stringify(JSON.stringify(cleanRun))})`);await command('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});await command('Page.reload');await ready();
  const gate=cleanLevel.room.objects.find(o=>o.actions.length);await click('#map-markers [data-object-id="'+gate.id+'"]');await click('#inspection-action');await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Snapshot walk unfinished');await click('#inspection-action');await click('#request-hint');await poll(()=>evaluate('document.querySelector("#hint-text").dataset.state==="ready"'),'Snapshot hint missing');
  const next=cleanLevel.room.objects.find(o=>o.actions.length&&o.id!==gate.id);await click('#map-markers [data-object-id="'+next.id+'"]');
  for(const locale of ['zh-CN','en'])for(const theme of ['forest','graphite','paper']){await select('#language',locale);await select('#theme',theme);await frames();await capture(join(output,'clean-'+theme+'-'+locale+'.png'));}
  await select('#language','zh-CN');await select('#theme','graphite');await command('Emulation.setDeviceMetricsOverride',{width:1024,height:576,deviceScaleFactor:1,mobile:false});await frames();await capture(join(output,'clean-short.png'));
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await frames();await evaluate('scrollTo(0,document.querySelector(".board-panel").getBoundingClientRect().top+scrollY-document.querySelector(".site-header").getBoundingClientRect().height-8)');await click('#map-markers [data-object-id="'+next.id+'"]');await frames();await capture(join(output,'clean-phone.png'));
  assert.deepEqual(page.errors,[]);if(checks.some(c=>!c.passed))throw Error('Viewport regressions failed');
}finally{await writeFile(join(output,'checks.json'),JSON.stringify(checks,null,2));await writeFile(join(output,'bounds.json'),JSON.stringify(bounds,null,2));await page.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
