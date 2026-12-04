// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Own headless process, disposable profile, own ephemeral offline server only.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createGameServer} from '../server.mjs';
import {findPlayableSolution} from '../app/game/engine.mjs';
const executable=[process.env.BROWSER_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium','/usr/bin/google-chrome'].filter(Boolean).find(existsSync);
if(!executable)throw Error('Set BROWSER_PATH to Chromium.');
const output=resolve('work/playtest-v090');await mkdir(output,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'osw-v090-owned-'));
const server=createGameServer({provider:{}}).listen(0,'127.0.0.1');await once(server,'listening');
let browser,socket;
async function poll(check,message){for(let i=0;i<180;i++){const r=await check();if(r)return r;await delay(100)}throw Error(message)}
try{
  browser=spawn(executable,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run',
    '--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=1440,1000','about:blank'],{windowsHide:true,stdio:'ignore'});
  const endpoint=await poll(async()=>{try{const [port]=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/);
    return (await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find(t=>t.url==='about:blank')?.webSocketDebuggerUrl}catch{return null}},'Owned browser not started');
  socket=new WebSocket(endpoint);await once(socket,'open');let seq=0;const pending=new Map(),errors=[];
  socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);
    const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timeout);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)});
  const command=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,timeout=setTimeout(()=>reject(Error('CDP '+method)),15000);pending.set(id,{resolve,reject,timeout});socket.send(JSON.stringify({id,method,params}))});
  const evaluate=async expression=>{const r=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value};
  const click=async s=>{await evaluate('document.querySelector('+JSON.stringify(s)+').click()');await poll(()=>evaluate('document.querySelector("#stop-walk").hidden'),'Walking did not finish')};
  const key=async key=>{await evaluate('document.querySelector("#board").focus({preventScroll:true})');
    await command('Input.dispatchKeyEvent',{type:'keyDown',key});await command('Input.dispatchKeyEvent',{type:'keyUp',key})};
  const saved=()=>evaluate('JSON.parse(localStorage.getItem("one-sentence-world/run/1"))');
  const ready=()=>poll(()=>evaluate('Boolean(document.querySelector("#room-title")?.textContent&&document.querySelector("[data-fact]"))'),'Game not ready');
  const screenshot=async name=>{const r=await command('Page.captureScreenshot',{format:'png'});await writeFile(join(output,name),Buffer.from(r.data,'base64'))};
  const choose=async id=>{await click('[data-fact="'+id+'"]');await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Preview absent')};
  const confirm=async index=>{const original=await evaluate('localStorage.getItem("one-sentence-world/run/1")');await click('#preview-confirm');
    await poll(()=>evaluate('!document.querySelector("#memory-dialog").open&&!document.querySelector("#memory-submit").disabled&&localStorage.getItem("one-sentence-world/run/1")!=='+JSON.stringify(original)),
      'Transition did not finish');assert.equal((await saved()).index,index)};
  const play=async()=>{const run=await saved();for(const a of findPlayableSolution(run.room,run.startFact,{initialState:run.current}).actions){
    if(a.type==='move')await key(a.dx===1?'ArrowRight':a.dx===-1?'ArrowLeft':a.dy===1?'ArrowDown':'ArrowUp');
    else if(a.type==='interact'){await click('[data-object-id="'+a.id+'"]');await click('#inspection-action')}
    else if(a.type==='wait')await click('#wait-turn');
    else {await choose(a.fact.definition?.id??'resource_'+a.fact.field);await confirm(run.index);assert.equal(await evaluate('document.querySelector("#undo-turn").disabled'),true,'No undo across a reset')}
  }assert.equal((await saved()).current.won,true,JSON.stringify({active:await evaluate('document.activeElement.id'),note:await evaluate('document.querySelector("#game-note").textContent'),state:(await saved()).current}))};
  await command('Runtime.enable');await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});await ready();
  assert.equal(await evaluate('Boolean(document.querySelector("#undo-turn"))'),true,'Need undo control');
  await click('#mission-action');const walked=await saved();assert.equal(walked.undoHistory.length,1);assert(walked.current.turn>1);
  await command('Page.reload');await ready();await click('#undo-turn');const initial=await saved();assert.equal(initial.current.turn,0);
  await click('#mission-action');await click('#mission-action');await play();
  await choose('resource_water');
  assert.doesNotMatch(await evaluate('document.querySelector("#preview-title").textContent'),/浮桥渠|配电室|Bridge canal|Circuit room/i,'Free generation must not promise a fixed next room');
  await click('#memory-dialog button[value="edit"]');await poll(()=>evaluate('!document.querySelector("#memory-dialog").open&&document.activeElement.id==="memory-phrase"'),'Preview did not cancel');
  await evaluate('document.querySelector("#director-mode").value="timed";document.querySelector("#director-inspiration").value="An original lunar greenhouse"');
  await choose('greenhouse_bloom');await confirm(1);let first=await saved();assert.equal(first.verification.director.mode,'timed');assert(first.verification.quality.tags.includes('timed'));
  assert(!JSON.stringify(first).includes('An original lunar greenhouse'));assert.equal(await evaluate('document.querySelector("#director-inspiration").value'),'');
  assert.equal(await evaluate('document.querySelectorAll("#live-state [data-timer=true]").length'),first.room.timers.length);
  const beforeHint=first.current;for(let n=0;n<3;n++)await click('#request-hint');assert.deepEqual((await saved()).current,beforeHint);
  await poll(()=>evaluate('document.querySelector("#hint-text").dataset.state==="ready"'),'Background hint did not finish');
  assert(await evaluate('!document.querySelector("#hint-text").hidden&&document.querySelector("#hint-text").textContent.length>3'));
  await key('ArrowUp');assert.equal(await evaluate('document.querySelector("#hint-text").hidden'),false,'Detailed guidance survives a move');
  assert.equal(await evaluate('document.querySelector("#request-hint").textContent'),'查看这一步提示');
  await click('#undo-turn');assert.deepEqual((await saved()).current,beforeHint);
  await evaluate('document.querySelector("#language").value="en";document.querySelector("#language").dispatchEvent(new Event("change"))');
  assert.doesNotMatch(await evaluate('document.querySelector("#hint-text").innerText'),/[\u3400-\u9fff]/u,'Active hints must switch language');
  await evaluate('document.querySelector("#language").value="zh-CN";document.querySelector("#language").dispatchEvent(new Event("change"))');
  await click('[data-object-id="'+first.room.objects.find(o=>o.actions.length).id+'"]');
  assert.equal(await evaluate('document.querySelector("#inspector").getBoundingClientRect().bottom<=innerHeight'),true,'Selected action should be visible at desktop');
  await click('#device-rules summary');assert(await evaluate('document.querySelectorAll("#device-rules .rule-branch").length>0'));
  await play();const completed=await evaluate('localStorage.getItem("one-sentence-world/run/1")');
  await evaluate('document.querySelector("#director-mode").value="routing";globalThis.originalFetch=fetch;globalThis.fetch=(url,options)=>String(url).includes("/api/next")?new Promise((resolve,reject)=>options.signal.addEventListener("abort",()=>reject(options.signal.reason),{once:true})):originalFetch(url,options)');
  await choose((await saved()).verification.factProof.next.definitionId);await click('#preview-confirm');
  await poll(()=>evaluate('!document.querySelector("#generation-banner").hidden'),'Visible progress absent');await delay(1100);
  assert(await evaluate('document.querySelector("#generation-elapsed").textContent.length>0'));await click('#generation-cancel');
  await poll(()=>evaluate('!document.querySelector("#memory-submit").disabled'),'Cancel did not release controls');
  assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),completed,'Cancel preserves raw saved progress');
  await evaluate('globalThis.localCancelQueued=false;globalThis.fetch=(url,options)=>{if(String(url).includes("/api/next")){localCancelQueued=true;setTimeout(()=>document.querySelector("#generation-cancel").click(),0);return Promise.reject(new Error("test local recovery disconnect"))}return originalFetch(url,options)}');
  await choose((await saved()).verification.factProof.next.definitionId);await click('#preview-confirm');
  await poll(()=>evaluate('localCancelQueued&&!document.querySelector("#memory-dialog").open&&!document.querySelector("#memory-submit").disabled'),'Local cancellation did not finish');
  assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")')===completed,true,'Queued cancellation must beat local synthesis and commit');
  assert.match(await evaluate('document.querySelector("#game-note").textContent'),/取消|canceled/i,'Cancellation is not a generation failure');
  await evaluate('globalThis.fetch=originalFetch');await choose((await saved()).verification.factProof.next.definitionId);await confirm(2);
  const second=await saved();assert(second.verification.quality.tags.includes('routing'));assert.equal(second.undoHistory.length,0);
  await writeFile(join(output,'displayed-run.json'),JSON.stringify(second,null,2));
  const displayDevice=second.room.objects.find(o=>o.actions.length===1)??second.room.objects.find(o=>o.actions.length);
  await click('[data-object-id="'+displayDevice.id+'"]');
  await evaluate('document.querySelector("#device-rules").open=true');
  for(const width of [1440,390,320]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:width===1440?1100:1000,deviceScaleFactor:1,mobile:width<600});
    for(const locale of ['zh-CN','en']){
      await evaluate('document.querySelector("#language").value='+JSON.stringify(locale)+';document.querySelector("#language").dispatchEvent(new Event("change"));scrollTo(0,0)');
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,width+'/'+locale+' overflow');
      if(locale==='en')assert.doesNotMatch(await evaluate('document.querySelector("main").innerText'),/[\u3400-\u9fff]/u);
      await screenshot(width+'-'+locale+'.png');
    }
  }
  assert.deepEqual(errors,[]);await writeFile(join(output,'evidence.json'),JSON.stringify({tutorial:true,undoAcrossRefresh:true,
    contracts:[first.verification.director,second.verification.director],cancelPreservedSave:true,viewports:[1440,390,320]},null,2));
  console.log('PASS | owned playtest: undo/refresh/reset boundary, live timers, rule branches, three hints, timed/routing contracts, visible wait/cancel with unchanged save, zh/en 1440/390/320.');
}finally{
  socket?.close();browser?.kill();if(browser)await Promise.race([once(browser,'exit').catch(()=>{}),delay(2000)]);
  await new Promise(resolve=>server.close(resolve));const checked=resolve(profile);
  if(checked.startsWith(resolve(tmpdir())+(process.platform==='win32'?'\\':'/'))&&checked.includes('osw-v090-owned-'))await rm(checked,{recursive:true,force:true,maxRetries:5,retryDelay:100}).catch(()=>{});
}
