// Copyright Dong. Own offline server/profile; never loads credentials or the user's browser.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createGameServer} from '../server.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {makeState,advance} from '../app/game/engine.mjs';
import {validateRoom} from '../app/game/schema.mjs';
import {puzzleFact} from '../test/helpers/puzzle-fixtures.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
const output=resolve('work/viewport-v014');await mkdir(output,{recursive:true});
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
async function pointer(selector){
  const point=await evaluate(`(()=>{const n=document.querySelector(${JSON.stringify(selector)}),r=n.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return{x,y,hit:n.contains(document.elementFromPoint(x,y))}})()`);
  assert(point.hit,'Pointer target is covered: '+selector);
  await command('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
  await command('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});await frames();
}
async function nativeKey(key,code,windowsVirtualKeyCode){for(const type of ['keyDown','keyUp'])await command('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,...(type==='keyDown'&&key==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})});await frames();}
async function fresh(width=1024,height=576,saved=run){await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=800});await evaluate(`localStorage.setItem('one-sentence-world/run/1',${JSON.stringify(JSON.stringify(saved))})`);await command('Page.reload');await ready();await frames();if(width<=800){await evaluate('scrollTo(0,document.querySelector(".board-panel").getBoundingClientRect().top+scrollY-document.querySelector(".site-header").getBoundingClientRect().height-8)');await frames();}}
const rects=()=>evaluate(`(()=>{const box=id=>{const n=document.querySelector(id),r=n?.getBoundingClientRect();return r?{top:r.top,left:r.left,right:r.right,bottom:r.bottom,width:r.width,height:r.height,visible:n.checkVisibility()}:null};return{viewport:[innerWidth,innerHeight],scroll:[scrollX,scrollY],page:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],map:box('#board-wrap'),mapArea:box('#map-viewport'),player:box('#player-marker'),controls:box('.board-controls'),inspector:box('#inspector'),action:box('#inspection-action'),feedback:box('#play-feedback'),hint:box('#hint-text'),note:box('#game-note'),memory:box('#open-memory')}})()`);
function inView(box,width,height){return box?.visible&&box.left>=-1&&box.top>=-1&&box.right<=width+1&&box.bottom<=height+1}
try{
  await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await ready();
  const raw=JSON.stringify(run);await evaluate(`localStorage.setItem('one-sentence-world/run/1',${JSON.stringify(raw)})`);await command('Page.reload');await ready();
  for(const [width,height]of [[1920,1080],[1536,864],[1366,768],[1280,720],[1280,600],[1024,768],[1024,576],[1024,480],[960,480],[820,620],[800,600],[640,480],[390,844],[320,568]]){
    await check('viewport '+width+'x'+height+' selected actions/feedback across languages and themes',async()=>{
      await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=800});
      for(const locale of ['zh-CN','en'])for(const theme of ['forest','graphite','paper']){
        await select('#language',locale);await select('#theme',theme);await evaluate('scrollTo(0,0)');await frames();
        const before=await rects();assert.equal(before.page[0]<=width,true,'Global horizontal overflow');
        const desktop=width>800&&height>540||width>=960&&height>=480;
        assert.equal(before.feedback?.height,desktop?(height<=540?56:84):96,'Feedback height must reset when changing layout modes');
        if(desktop){assert.equal(before.page[1]<=height+1,true,'Desktop is still a scrolling document: '+JSON.stringify(before));assert(inView(before.controls,width,height));assert(inView(before.memory,width,height));assert(inView(before.mapArea,width,height));assert(before.mapArea.bottom<=before.controls.top+1,'Map area overlaps its walking controls');assert(before.player.top>=before.mapArea.top-1&&before.player.bottom<=before.mapArea.bottom+1,'Player clipped by the map slot');assert(await evaluate('document.querySelector("#resource-summary")?.checkVisibility()'),'Current resources hidden behind long mission prose');}
        for(const o of level.room.objects.filter(o=>o.actions.length)){
          await click('#map-markers [data-object-id="'+o.id+'"]');await frames();const box=await rects();bounds.push({width,height,locale,theme,object:o.id,...box});
          assert(inView(box.inspector,width,height),'Selected device outside viewport: '+JSON.stringify(box));
          if(box.action.visible){assert(inView(box.action,width,height),'Selected action outside viewport');assert(await evaluate('document.querySelector("#inspection-action").scrollHeight<=document.querySelector("#inspection-action").clientHeight+1'),'Action text needs scrolling inside the button');}
          assert.equal(box.scroll[1],before.scroll[1],'Selecting a device moved the whole page');
          if(!desktop){await click('#inspection-close');assert.equal(await evaluate('document.querySelector("#inspector").dataset.open'),'false');}
        }
        assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),raw,'Viewing/resizing changed saved game');
        // This untimed fixture has no wait button. The keyboard shortcut
        // produces a non-mutating explanation in the feedback strip.
        await evaluate('document.activeElement.blur()');await nativeKey('.','Period',190);
        const feedback=await rects();assert(inView(feedback.feedback,width,height),'Feedback strip is offscreen');assert(inView(feedback.note,width,height),'Latest result is offscreen');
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
  await check('review support panels never cover action, memory or walking controls',async()=>{
    await fresh();const id=level.room.objects.find(o=>o.actions.length).id;await pointer('#map-markers [data-object-id="'+id+'"]');
    for(const panel of ['.help-panel','#trace']){
      await pointer(panel+'>summary');assert(await evaluate('document.querySelector('+JSON.stringify(panel)+').open'));
      for(const selector of ['#inspection-action','#open-memory','#undo-turn','#request-hint'])assert(await evaluate(`(()=>{const n=document.querySelector(${JSON.stringify(selector)}),r=n.getBoundingClientRect();return n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})()`),'Support panel covers '+selector);
      await evaluate('document.querySelector('+JSON.stringify('#map-markers [data-object-id="'+id+'"]')+').focus({preventScroll:true})');await nativeKey('Enter','Enter',13);assert.equal(await evaluate('document.querySelector('+JSON.stringify(panel)+').open'),false,'Selecting a device must dismiss support prose');
    }
  });
  await check('review compact catalogue preserves focus after pointer selection and resizing',async()=>{
    const focused=[];await fresh();await pointer('#catalogue-panel>summary');await pointer('#device-catalog .device-entry');focused.push(await evaluate('document.activeElement.matches("#inspection-action,#inspection-name")'));
    await command('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});await frames();await evaluate('document.querySelector("#device-catalog .device-entry").focus({preventScroll:true})');
    await command('Emulation.setDeviceMetricsOverride',{width:1024,height:576,deviceScaleFactor:1,mobile:false});await frames();focused.push(await evaluate('document.activeElement.matches("#catalogue-panel>summary")'));
    await pointer('#catalogue-panel>summary');await evaluate('document.querySelector("#device-catalog .device-entry").focus({preventScroll:true})');await nativeKey('Enter','Enter',13);focused.push(await evaluate('document.activeElement.matches("#inspection-action,#inspection-name")'));assert.deepEqual(focused,[true,true,true],'Pointer selection / resize / keyboard selection lost focus: '+await evaluate('JSON.stringify({active:document.activeElement.outerHTML,catalogue:document.querySelector("#catalogue-panel").open})'));
  });
  await check('review scrolling prose with native arrow keys never issues a game command',async()=>{
    await fresh();await pointer('#map-markers [data-object-id="'+level.room.objects.find(o=>o.actions.length).id+'"]');
    const move=[['ArrowUp',0,-1,38],['ArrowRight',1,0,39],['ArrowDown',0,1,40],['ArrowLeft',-1,0,37]].find(([,dx,dy])=>advance(run.room,run.current,{type:'move',dx,dy}).changed);assert(move,'Fixture needs a legal move to detect accidental commands');
    const read=[];for(const selector of ['.mission-scroll','.inspector-body','#feedback-content']){
      const before=await evaluate('localStorage.getItem("one-sentence-world/run/1")');await evaluate(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});if(n.scrollHeight<=n.clientHeight){const p=document.createElement('p');p.textContent='Long readable feedback. '.repeat(80);n.append(p)}n.scrollTop=0;n.focus({preventScroll:true})})()`);
      await nativeKey('ArrowDown','ArrowDown',40);await evaluate('new Promise(resolve=>setTimeout(resolve,180))');const scrolled=await evaluate('document.querySelector('+JSON.stringify(selector)+').scrollTop>0');await nativeKey(move[0],move[0],move[3]);
      read.push({selector,saved:(await evaluate('localStorage.getItem("one-sentence-world/run/1")'))===before,scrolled});
    }assert(read.every(r=>r.saved&&r.scrolled),'Native prose scrolling must preserve the game: '+JSON.stringify(read));
  });
  await check('review narrow walking leaves the follow-up action visible and respects dismissal',async()=>{
    await fresh(390,844);const id=level.room.objects.find(o=>o.actions.length).id;await pointer('#map-markers [data-object-id="'+id+'"]');await pointer('#inspection-action');await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walk did not finish');
    assert.equal(await evaluate('document.querySelector("#inspector").dataset.open'),'true','Arrival hid the selected device action');assert(inView((await rects()).action,390,844));
    await pointer('#inspection-close');await frames();assert.equal(await evaluate('document.querySelector("#inspector").dataset.open'),'false','Explicit dismissal reopened itself');
  });
  await check('review accessible action name includes its visible wording in both languages',async()=>{
    await fresh();await pointer('#map-markers [data-object-id="'+level.room.objects.find(o=>o.actions.length).id+'"]');
    for(const locale of ['en','zh-CN']){await select('#language',locale);await frames();const visible=await evaluate('document.querySelector("#inspection-action").textContent.trim()');const {root}=await command('DOM.getDocument');const {nodeId}=await command('DOM.querySelector',{nodeId:root.nodeId,selector:'#inspection-action'});const {nodes}=await command('Accessibility.getPartialAXTree',{nodeId});assert(nodes.find(n=>n.role?.value==='button')?.name?.value.includes(visible),'Accessible name omits visible action wording');}
  });
  await check('directory ordinary room shows every number including the exit at screenshot-sized desktops',async()=>{
    const saved={...run,room:cleanLevel.room,current:makeState(cleanLevel.room,fact),assetLibrary:cleanLevel.room.assets,verification:cleanLevel};
    for(const [width,height]of [[1536,732],[1366,768]]){await fresh(width,height,saved);for(const locale of ['zh-CN','en'])for(const theme of ['forest','graphite','paper']){await select('#language',locale);await select('#theme',theme);await frames();await evaluate('document.querySelector("#device-catalog").scrollTop=0');
      assert(await evaluate('(()=>{const n=document.querySelector("#room-title");return n.scrollHeight<=n.clientHeight})()'),'A normal room title has an unnecessary scroll control');const geometry=await evaluate('(()=>{const p=document.querySelector("#catalogue-panel").getBoundingClientRect(),n=document.querySelector("#device-catalog").lastElementChild,r=n.getBoundingClientRect();return{top:r.top,bottom:r.bottom,panelBottom:p.bottom,count:document.querySelector("#device-catalog").children.length,summary:Number(document.querySelector("#catalogue-count")?.textContent)}})()');assert(geometry.bottom<=geometry.panelBottom+1,'Last numbered device is clipped by the catalogue: '+JSON.stringify(geometry));assert.equal(geometry.summary,geometry.count);await pointer('#device-catalog .device-entry:last-child');assert(await evaluate('document.querySelector("#device-catalog").lastElementChild.getAttribute("aria-pressed")==="true"'));assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),JSON.stringify(saved));
    }}
  });
  await check('directory overflow controls reach the final entry and map selection locally reveals its number',async()=>{
    for(const [width,height]of [[1366,600],[1024,576]]){await fresh(width,height);await select('#language','en');await frames();if(width<=1100)await pointer('#catalogue-panel>summary');assert(await evaluate('document.querySelector("#catalogue-next")?.checkVisibility()'),'Overflow navigation is missing');
      const before=await evaluate('localStorage.getItem("one-sentence-world/run/1")');let attempts=0;while(!await evaluate('document.querySelector("#catalogue-next").disabled')&&attempts++<20)await pointer('#catalogue-next');assert(attempts>0&&attempts<20,'Cannot reach the catalogue end');await pointer('#device-catalog .device-entry:last-child');
      if(width<=1100){await pointer('#catalogue-panel>summary');await pointer('#catalogue-previous');await nativeKey('Escape','Escape',27);}else await evaluate('document.querySelector("#device-catalog").scrollTop=0');
      await pointer('#map-markers [data-object-id="'+level.room.objects.find(o=>o.actions.length).id+'"]');await pointer('#map-markers .map-marker:last-child');if(width<=1100)await pointer('#catalogue-panel>summary');await frames();assert(await evaluate('(()=>{const list=document.querySelector("#device-catalog"),p=list.getBoundingClientRect(),r=list.lastElementChild.getBoundingClientRect();return r.top>=p.top-1&&r.bottom<=p.bottom+1})()'),'Selected number did not become locally visible');assert.equal(await evaluate('scrollY'),0);assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),before);
    }
  });
  await check('directory compact header returns play space and keeps metadata and actionable warnings accessible',async()=>{
    const saved={...run,room:cleanLevel.room,current:makeState(cleanLevel.room,fact),assetLibrary:cleanLevel.room.assets,verification:cleanLevel};await fresh(1536,732,saved);assert(await evaluate('document.querySelector(".layout").getBoundingClientRect().top<=96'),'Ordinary game header still occupies over96px');const before=await evaluate('localStorage.getItem("one-sentence-world/run/1")'),top=await evaluate('document.querySelector(".layout").getBoundingClientRect().top');
    await pointer('#room-details>summary');assert(await evaluate('document.querySelector("#generation-source").checkVisibility()'));assert(await evaluate('(()=>{const n=document.querySelector("#export-diagnostics"),r=n.getBoundingClientRect();return n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})()'),'Diagnostic action is hidden');assert.equal(await evaluate('document.querySelector(".layout").getBoundingClientRect().top'),top);await nativeKey('Escape','Escape',27);assert(await evaluate('document.activeElement.matches("#room-details>summary")'));assert.equal(await evaluate('document.querySelector("#room-details").open'),false);
    await pointer('#room-details>summary');await pointer('#open-memory');assert.equal(await evaluate('document.querySelector("#room-details").open'),false);await pointer('#memory-sheet-close');
    await command('Emulation.setDeviceMetricsOverride',{width:1024,height:576,deviceScaleFactor:1,mobile:false});await evaluate('document.querySelector("#room-title").textContent="LongUnbrokenRoomTitleThatMustRemainReadableWithoutConsumingTheGameSurface".repeat(2)');await frames();assert(await evaluate('document.querySelector(".layout").getBoundingClientRect().top<=120'),'Long heading occupies the game surface');await evaluate('document.querySelector("#room-title").focus({preventScroll:true})');assert(await evaluate('document.activeElement.id==="room-title"'),'Long heading cannot be read with the keyboard');const readingMove=[['ArrowUp',0,-1,38],['ArrowRight',1,0,39],['ArrowDown',0,1,40],['ArrowLeft',-1,0,37]].find(([,dx,dy])=>advance(saved.room,saved.current,{type:'move',dx,dy}).changed);assert(readingMove);await nativeKey(readingMove[0],readingMove[0],readingMove[3]);await nativeKey('ArrowDown','ArrowDown',40);await poll(()=>evaluate('document.querySelector("#room-title").scrollTop>0'),'Long title does not scroll');assert((await evaluate('localStorage.getItem("one-sentence-world/run/1")'))===before,'Reading the room title spent a turn');
    await evaluate('for(const id of ["translation-status","translation-retry"]){const n=document.getElementById(id);n.hidden=false;n.textContent="Translation requires attention"}');assert(await evaluate('!document.querySelector("#translation-status").closest("#room-details")&&!document.querySelector("#translation-retry").closest("#room-details")'));assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),before);
  });
  await check('route start label fits a short desktop tile without truncation',async()=>{
    await fresh(1024,576);await select('#language','en');await frames();
    const label=await evaluate(`(()=>{const n=document.querySelector('#player-marker .map-caption');
      return {word:n.textContent,ink:n.scrollWidth,available:n.clientWidth};})()`);
    assert.equal(label.word,'You');assert(label.ink<=label.available,'Clipped player label '+JSON.stringify(label));
  });
  await check('route details on a phone use only the space their content needs',async()=>{
    const saved={...run,index:0,room:greenhouse,current:makeState(greenhouse),startFact:null,entryPhrase:'',verification:null,assetLibrary:{}};
    await fresh(390,844,saved);await select('#language','zh-CN');await frames();
    await pointer('#map-markers [data-object-id="tank"]');
    const blank=await evaluate('document.querySelector("#inspector").getBoundingClientRect().bottom-document.querySelector("#inspection-description").getBoundingClientRect().bottom');
    assert(blank<40,'Empty space under the tank description covers '+Math.round(blank)+'px of gameplay');
    await pointer('#inspection-close');
    await pointer('#map-markers [data-object-id="pump"]');
    await pointer('#device-rules>summary');assert(inView((await rects()).action,390,844));
    await pointer('#inspection-close');
  });
  await check('revision narrow resize retains catalogue navigation focus and cannot spend a turn',async()=>{
    await fresh(1365,550);await select('#language','en');await frames();await pointer('#catalogue-next');assert(await evaluate('document.activeElement.id==="catalogue-next"'),'Fixture needs an enabled focused next control');const before=await evaluate('localStorage.getItem("one-sentence-world/run/1")');await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await frames();const focused=await evaluate('Boolean(document.activeElement.closest("#catalogue-panel"))');const move=[['ArrowUp',0,-1,38],['ArrowRight',1,0,39],['ArrowDown',0,1,40],['ArrowLeft',-1,0,37]].find(([,dx,dy])=>advance(run.room,run.current,{type:'move',dx,dy}).changed);assert(move);await nativeKey(move[0],move[0],move[3]);assert((await evaluate('localStorage.getItem("one-sentence-world/run/1")'))===before,'Hidden navigation focus let a reading key spend a turn');assert(focused,'Focus escaped the catalogue during narrow resize');
  });
  await check('revision resizing preserves the visible keyboard-focused entry ahead of the selected item',async()=>{
    await fresh(1366,550);await select('#language','en');await pointer('#device-catalog .device-entry:first-child');let tabs=0;while(!await evaluate('document.activeElement.matches("#device-catalog .device-entry:last-child")')&&tabs++<20)await nativeKey('Tab','Tab',9);assert(tabs<20,'Native Tab did not reach the exit');const before=await evaluate('localStorage.getItem("one-sentence-world/run/1")');await command('Emulation.setDeviceMetricsOverride',{width:1365,height:550,deviceScaleFactor:1,mobile:false});await frames();assert(await evaluate('(()=>{const n=document.activeElement,list=document.querySelector("#device-catalog"),r=n.getBoundingClientRect(),p=list.getBoundingClientRect();return n.matches(".device-entry:last-child")&&r.top>=p.top-1&&r.bottom<=p.bottom+1})()'),'Resize scrolled the focused exit out of view');assert((await evaluate('localStorage.getItem("one-sentence-world/run/1")'))===before);
  });
  await check('revision phone room information can close by touch and survives a reduced visual viewport',async()=>{
    for(const [width,height]of [[390,844],[320,568]]){await fresh(width,height);await select('#language','zh-CN');await evaluate('scrollTo(0,0)');await frames();await pointer('#room-details>summary');await capture(join(output,'room-info-'+width+'.png'));await pointer('#room-details>summary');assert.equal(await evaluate('document.querySelector("#room-details").open'),false,'Room information covers its own toggle');await pointer('#room-details>summary');await pointer('#room-details-close');assert.equal(await evaluate('document.querySelector("#room-details").open'),false);}
    await fresh(390,844);await evaluate('scrollTo(0,0)');await frames();await pointer('#room-details>summary');try{await evaluate('Object.defineProperty(visualViewport,"height",{configurable:true,get:()=>300});visualViewport.dispatchEvent(new Event("resize"))');await frames();const close=await evaluate('(()=>{const r=document.querySelector("#room-details-close").getBoundingClientRect();return{top:r.top,bottom:r.bottom}})()');assert(close.top>=0&&close.bottom<=300);await pointer('#room-details-close');}finally{await evaluate('delete visualViewport.height;visualViewport.dispatchEvent(new Event("resize"))');await frames();}
  });
  await check('revision compact catalogue always exposes navigation when its actual list overflows',async()=>{
    const saved={...run,index:0,room:greenhouse,current:makeState(greenhouse),startFact:null,entryPhrase:'',verification:null,assetLibrary:{}};await fresh(1024,610,saved);await select('#language','zh-CN');await pointer('#catalogue-panel>summary');
    for(let height=600;height<=620;height++){await command('Emulation.setDeviceMetricsOverride',{width:1024,height,deviceScaleFactor:1,mobile:false});await frames();assert(await evaluate('(()=>{const n=document.querySelector("#device-catalog");return n.scrollHeight<=n.clientHeight+1||!document.querySelector("#catalogue-navigation").hidden})()'),'Overflow has no range or navigation at1024x'+height);}
  });
  await fresh(1366,768);
  for(const [width,height,name]of [[1366,768,'desktop'],[1024,576,'short-desktop'],[390,844,'phone']]){await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=800});await select('#language','zh-CN');await select('#theme','graphite');await evaluate('scrollTo(0,0)');await click('#map-markers [data-object-id="'+level.room.objects.find(o=>o.actions.length).id+'"]');await frames();await capture(join(output,name+'.png'));}
  const cleanRun={...run,room:cleanLevel.room,current:makeState(cleanLevel.room,fact),assetLibrary:cleanLevel.room.assets,verification:cleanLevel};await evaluate(`localStorage.setItem('one-sentence-world/run/1',${JSON.stringify(JSON.stringify(cleanRun))})`);await command('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});await command('Page.reload');await ready();
  const gate=cleanLevel.room.objects.find(o=>o.actions.length);await click('#map-markers [data-object-id="'+gate.id+'"]');await click('#inspection-action');await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Snapshot walk unfinished');await click('#inspection-action');await click('#request-hint');await poll(()=>evaluate('document.querySelector("#hint-text").dataset.state==="ready"'),'Snapshot hint missing');
  const next=cleanLevel.room.objects.find(o=>o.actions.length&&o.id!==gate.id);await click('#map-markers [data-object-id="'+next.id+'"]');
  for(const locale of ['zh-CN','en'])for(const theme of ['forest','graphite','paper']){await select('#language',locale);await select('#theme',theme);await frames();await capture(join(output,'clean-'+theme+'-'+locale+'.png'));}
  await select('#language','zh-CN');await select('#theme','graphite');await command('Emulation.setDeviceMetricsOverride',{width:1024,height:576,deviceScaleFactor:1,mobile:false});await frames();await capture(join(output,'clean-short.png'));
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await frames();await evaluate('scrollTo(0,document.querySelector(".board-panel").getBoundingClientRect().top+scrollY-document.querySelector(".site-header").getBoundingClientRect().height-8)');await click('#map-markers [data-object-id="'+next.id+'"]');await frames();await capture(join(output,'clean-phone.png'));
  assert.deepEqual(page.errors,[]);if(checks.some(c=>!c.passed))throw Error('Viewport regressions failed');
}finally{await writeFile(join(output,'checks.json'),JSON.stringify(checks,null,2));await writeFile(join(output,'bounds.json'),JSON.stringify(bounds,null,2));await page.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
