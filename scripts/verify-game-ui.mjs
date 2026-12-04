// Copyright Dong. Offline only; own browser/profile/server. No model credentials loaded.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createGameServer} from '../server.mjs';
import {findSolution} from '../app/game/engine.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
const output=resolve('work/game-ui-v011');await mkdir(output,{recursive:true});
const server=createGameServer().listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;const page=await ownedBrowser();
const {command,evaluate,select,capture}=page;const results=[];
const click=async selector=>{await page.click(selector);await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walking did not finish')};
const ready=()=>poll(()=>evaluate('Boolean(document.querySelector("#room-title")?.textContent&&document.querySelector("#board").width)'),'Game not ready');
const metrics=()=>evaluate(`(()=>{const rect=id=>{const r=document.querySelector(id)?.getBoundingClientRect();return r?{top:r.top,bottom:r.bottom,width:r.width,height:r.height}:null};return{viewport:[innerWidth,innerHeight],pageHeight:document.documentElement.scrollHeight,header:rect('.site-header'),audio:rect('#audio-controls'),intro:rect('.room-intro'),map:rect('#board-wrap'),controls:rect('.board-controls'),inspector:rect('#inspector'),memory:rect('#open-memory'),action:rect('#inspection-action')}})()`);
try{
  await command('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
  await command('Page.navigate',{url:base});await ready();
  results.push({baseline:await metrics()});await writeFile(join(output,'bounds.json'),JSON.stringify(results,null,2));
  assert((await metrics()).controls.bottom<=768,'Core map controls must fit the desktop first screen');
  assert.equal(await evaluate(`document.querySelectorAll('a[href="/swarm"]').length`),0,'The main game must not offer the extra rebuilding mode');
  await click('#mission-action');const original=await evaluate('localStorage.getItem("one-sentence-world/run/1")');assert(original);
  const sceneColors=new Set();
  for(const [width,height]of [[1910,915],[1536,864],[1528,732],[1366,768],[1280,720],[390,844],[320,740]]){
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
    for(const locale of ['zh-CN','en'])for(const theme of ['forest','graphite','paper']){
      await select('#language',locale);await select('#theme',theme);await evaluate('scrollTo(0,0)');
      await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      await poll(()=>evaluate('document.documentElement.dataset.theme==='+JSON.stringify(theme)),'Theme not applied');
      const box=await metrics();results.push({locale,theme,...box});
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'Horizontal overflow '+width+'/'+locale+'/'+theme);
      if(width>800){assert(box.map.bottom<=height+1,'Map clipped '+JSON.stringify(box));assert(box.controls.bottom<=height+1,'Controls below fold '+width+'/'+locale);assert(box.memory?.bottom<=height+1,'Memory launcher below fold');assert(box.action?.bottom<=height+1,'Device action below fold');}
      assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),original,'Visual preferences/resize must preserve gameplay bytes');
      if(width===1366&&locale==='zh-CN'){sceneColors.add(await evaluate('(()=>{const c=document.querySelector("#board");return Array.from(c.getContext("2d").getImageData(c.width*.02,c.height*.02,1,1).data).join(",")})()'));await capture(join(output,theme+'-desktop.png'));}
      if(width===1366&&locale==='en')await capture(join(output,theme+'-desktop-en.png'));
      if(width===390&&locale==='zh-CN')await capture(join(output,theme+'-phone.png'));
    }
  }
  assert.equal(sceneColors.size,3,'The actual Canvas terrain must change with the UI');
  await select('#theme','paper');await command('Page.reload');await ready();assert.equal(await evaluate('document.querySelector("#theme").value'),'paper');assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),original);
  await click('#open-memory');assert.equal(await evaluate('document.querySelector("#memory-sheet").open'),true);
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',windowsVirtualKeyCode:39});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',windowsVirtualKeyCode:39});
  assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),original,'Memory dialog must block background gameplay');
  await click('#memory-choices button');await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Missing true-fact preview');await click('#memory-dialog button[value=edit]');
  await poll(()=>evaluate('document.querySelector("#memory-sheet").open&&!document.querySelector("#memory-dialog").open&&document.activeElement.id==="memory-phrase"'),'Edit must return to the memory sheet');
  await click('#memory-sheet-close');assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),original);
  await click('#audio-menu summary');assert.equal(await evaluate('document.querySelector("#audio-menu").open'),true);await click('#audio-start');await evaluate('document.querySelector("#audio-settings").open=true');await click('#audio-mute-all');
  assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),original);assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
  await click('#audio-menu summary');
  await command('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
  // Restart-room is immediate; the separate new-game dialog is not involved.
  await click('#restart-room');
  await poll(()=>evaluate('!document.querySelector("#restart-dialog").open&&JSON.parse(localStorage.getItem("one-sentence-world/run/1")).current.turn===0'),'Restart not settled');
  await evaluate('document.querySelector("#board").focus()');
  for(const action of findSolution(greenhouse,null,{withRestore:true}).actions){
    if(action.type==='move'){const key=action.dx===1?'ArrowRight':action.dx===-1?'ArrowLeft':action.dy===1?'ArrowDown':'ArrowUp';await command('Input.dispatchKeyEvent',{type:'keyDown',key});await command('Input.dispatchKeyEvent',{type:'keyUp',key});}
    else if(action.type==='interact'){await click('#map-markers [data-object-id="'+action.id+'"]');await click('#inspection-action');}
    else if(action.type==='wait')await click('#wait-turn');
    else {await click('#open-memory');await evaluate('document.querySelector("#memory-phrase").value="水箱是满的";document.querySelector("#memory-form").requestSubmit()');await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Restore preview absent');const before=await evaluate('localStorage.getItem("one-sentence-world/run/1")');await click('#preview-confirm');await poll(()=>evaluate('!document.querySelector("#memory-dialog").open&&!document.querySelector("#memory-submit").disabled&&localStorage.getItem("one-sentence-world/run/1")!=='+JSON.stringify(before)),'Restore did not finish');}
  }
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("one-sentence-world/run/1")).current.won'),true);
  await click('#open-memory');await click('#memory-choices [data-fact="resource_water"]');await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Next room preview absent');await click('#preview-confirm');
  await poll(()=>evaluate('JSON.parse(localStorage.getItem("one-sentence-world/run/1")).index===1&&!document.querySelector("#memory-submit").disabled'),'Next room not delivered',30000);
  assert.equal(await evaluate('document.querySelector("#memory-sheet").open'),false,'Generation must return to the game');
  const laterRaw=await evaluate('localStorage.getItem("one-sentence-world/run/1")');
  await writeFile(join(output,'later-save.json'),laterRaw);
  for(const [width,height]of [[1366,768],[1528,732],[1280,720]])for(const locale of ['zh-CN','en']){
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await select('#language',locale);await evaluate('scrollTo(0,0);new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    const box=await metrics();results.push({laterRoom:true,locale,...box});
    assert(box.controls.bottom<=height+1,'Later room controls below fold');assert(box.memory.bottom<=height+1,'Later room memory entry below fold');assert(box.action.bottom<=height+1,'Later room device action below fold');assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),laterRaw);
  }
  const dense=await evaluate(`(async()=>{const {attachViewportLayout}=await import('/app/web/viewport.mjs');const panel=document.createElement('section');panel.style.cssText='position:absolute;left:-10000px;top:0;width:280px;padding:12px';panel.className='panel';const area=document.createElement('div');area.className='map-viewport';const board=document.createElement('div');board.className='board-wrap';area.append(board);panel.append(area);document.body.append(panel);const layout=attachViewportLayout({getRoom:()=>({grid:Array(17).fill('.'.repeat(13))}),boardWrap:board,panel,mapViewport:area,header:document.querySelector('.site-header')});await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));const r=board.getBoundingClientRect(),result={width:r.width,height:r.height,scrollWidth:area.scrollWidth,clientWidth:area.clientWidth,scroll:area.dataset.scroll};layout.dispose();panel.remove();return result})()`);
  assert.equal(dense.width,572);assert.equal(dense.height,748);assert(dense.scrollWidth>dense.clientWidth);assert.equal(dense.scroll,'true');
  assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),laterRaw,'Dense view probe must preserve real game state');
  assert.deepEqual(page.errors,[]);
  console.log('PASS | original game: desktop height budget, three scene themes, zh/en, phone320/390, preserved save/reload, memory preview/edit/key guard, header sound controls; no model calls');
}finally{await writeFile(join(output,'final-ui.json'),JSON.stringify(await evaluate('({run:JSON.parse(localStorage.getItem("one-sentence-world/run/1")),focus:document.activeElement.id,dialogs:[...document.querySelectorAll("dialog")].map(d=>({id:d.id,open:d.open})),error:document.querySelector("#memory-error").textContent,note:document.querySelector("#game-note").textContent})'),null,2));await writeFile(join(output,'bounds.json'),JSON.stringify(results,null,2));await page.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}

await import('./verify-ui-review.mjs');
