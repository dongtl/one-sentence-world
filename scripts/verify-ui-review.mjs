// Copyright Dong. Offline UI regressions; own profile/server only, synthetic checkpoints.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createGameServer} from '../server.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {findSolution,replay} from '../app/game/engine.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
const output=resolve('work/ui-review');await mkdir(output,{recursive:true});
const server=createGameServer().listen(0,'127.0.0.1');await once(server,'listening');
const page=await ownedBrowser(),{command,evaluate,click,select}=page;
const solution=findSolution(greenhouse,null,{withRestore:true}).actions;
const won=replay(greenhouse,solution).state;
const beforeReset=replay(greenhouse,solution.slice(0,solution.findIndex(action=>action.type==='restore'))).state;
const fixture=current=>({formatVersion:2,seed:123,index:0,room:greenhouse,current,startFact:null,entryPhrase:'',latestPhrase:'',recent:[],puzzleHistory:[],undoHistory:[],verification:null,assetLibrary:{}});
const checks=[],failures=[];
async function check(name,fn){try{await fn();checks.push({name,passed:true});console.log('PASS | '+name)}catch(error){checks.push({name,passed:false,error:error.message});failures.push(name);console.log('FAIL | '+name+' | '+error.message)}}
const ready=()=>poll(()=>evaluate('Boolean(document.querySelector("#room-title")?.textContent)'),'Game not ready');
async function load(current,width=1366,height=768){await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await evaluate(`localStorage.setItem('one-sentence-world/run/1',${JSON.stringify(JSON.stringify(fixture(current)))})`);await command('Page.reload');await ready();await select('#language','en');await evaluate('scrollTo(0,0);new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')}
const trusted=async selector=>{const p=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);await command('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await command('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p})};
async function chooseWater(){await click('#open-memory');await click('[data-fact="resource_water"]');await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Preview missing')}
try{
  await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await ready();
  await check('audio panel and activation stay within the viewport at820px',async()=>{
    await load(beforeReset,820,768);await click('#audio-menu summary');const r=await evaluate('(()=>{const a=document.querySelector("#audio-controls").getBoundingClientRect(),b=document.querySelector("#audio-start").getBoundingClientRect();return{left:a.left,right:a.right,startLeft:b.left,startRight:b.right,width:innerWidth}})()');
    assert(r.left>=8&&r.right<=r.width-8,JSON.stringify(r));assert(r.startLeft>=8&&r.startRight<=r.width-8);
  });
  await check('written narration remains visible after a real fact reset with Sound closed',async()=>{
    await load(beforeReset);await click('#audio-menu summary');await click('#audio-start');await click('#audio-menu summary');await chooseWater();const before=await evaluate('localStorage.getItem("one-sentence-world/run/1")');await click('#preview-confirm');await poll(()=>evaluate('localStorage.getItem("one-sentence-world/run/1")!=='+JSON.stringify(before)),'Reset not committed');
    await poll(()=>evaluate('Boolean(document.querySelector("#narration-caption").textContent)'),'Caption absent');
    assert.equal(await evaluate('document.querySelector("#audio-menu").open'),false);assert.equal(await evaluate('document.querySelector("#narration-caption").checkVisibility()'),true);
  });
  await check('completed-room launcher and sheet explain next-room progression in both languages',async()=>{
    await load(won);for(const locale of ['zh-CN','en']){await select('#language',locale);assert.match(await evaluate('document.querySelector(".memory-launcher").innerText'),/下一关|next room/i);await click('#open-memory');assert.match(await evaluate('document.querySelector("#memory-sheet-title").innerText'),/下一关|next room/i);await click('#memory-sheet-close')}
  });
  await check('pending generation keeps the memory sheet closed and cancellation reachable',async()=>{
    await load(won);const raw=await evaluate('localStorage.getItem("one-sentence-world/run/1")');await evaluate('globalThis.Worker=class{addEventListener(){}postMessage(){}terminate(){}}');await chooseWater();await click('#preview-confirm');await poll(()=>evaluate('!document.querySelector("#generation-banner").hidden'),'Generation not pending');
    assert.equal(await evaluate('document.querySelector("#open-memory").disabled'),true);await trusted('#open-memory');assert.equal(await evaluate('document.querySelector("#memory-sheet").open'),false);
    await trusted('#generation-cancel');await poll(()=>evaluate('document.querySelector("#generation-banner").hidden'),'Cancel did not finish');assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),raw);
  });
  await check('changing only the room aspect triggers a fresh board fit without any resize',async()=>{
    await load(beforeReset,1440,1000);const result=await evaluate(`(async()=>{const{attachViewportLayout}=await import('/app/web/viewport.mjs');await document.fonts.ready;let room={grid:Array(7).fill('.'.repeat(9))},fits=0;const panel=document.createElement('div');panel.style.cssText='position:absolute;top:0;left:-10000px;width:700px;padding:12px';const area=document.createElement('div');area.className='map-viewport';const board=document.createElement('div');board.className='board-wrap';board.style.aspectRatio='9 / 7';area.append(board);panel.append(area);document.body.append(panel);const frames=async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame)};const layout=attachViewportLayout({getRoom:()=>{fits++;return room},boardWrap:board,panel,mapViewport:area,header:document.querySelector('.site-header')});try{await frames(12);const before={width:board.offsetWidth,height:board.offsetHeight,fits};room={grid:Array(7).fill('.'.repeat(11))};board.style.aspectRatio='11 / 7';await frames(6);return{before,after:{width:board.offsetWidth,height:board.offsetHeight,fits}}}finally{layout.dispose();panel.remove()}})()`);
    assert.equal(result.after.width/result.after.height,11/7,JSON.stringify(result));
  });
  if(failures.length)throw Error(failures.length+' UI review regressions failed');
}finally{await writeFile(join(output,'checks.json'),JSON.stringify(checks,null,2));await page.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
