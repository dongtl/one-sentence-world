// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Runs only its own headless browser, temporary profile and ephemeral local server.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createGameServer} from '../server.mjs';
import {findSolution,makeState} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {validateRoom} from '../app/game/schema.mjs';
import {factRoom,waitingRoom} from '../test/helpers/facts-fixtures.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';

const candidates=[process.env.BROWSER_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium','/usr/bin/google-chrome'].filter(Boolean);
const executable=candidates.find(path=>existsSync(path));
if(!executable)throw new Error('Set BROWSER_PATH to an installed Chromium browser executable.');
const output=resolve('work/browser-checks'); await mkdir(output,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'osw-v070-owned-'));
const server=createGameServer({provider:{async translate(room){return {en:{...room.translations?.en,
  ...Object.fromEntries(missingEnglish(room).map(text=>[text,'Migration fixture']))}}}}})
  .listen(0,'127.0.0.1'); await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
let browser,socket;
async function poll(check,message){for(let i=0;i<140;i++){const result=await check();if(result)return result;await delay(100)}throw new Error(message)}
try {
  browser=spawn(executable,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run',
    '--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=1440,1000','about:blank'],{windowsHide:true,stdio:'ignore'});
  const endpoint=await poll(async()=>{try{const [port]=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/);
    return (await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find(t=>t.type==='page')?.webSocketDebuggerUrl}catch{return null}},'Owned browser did not start');
  socket=new WebSocket(endpoint); await once(socket,'open');
  const pending=new Map(),errors=[];let seq=0;
  socket.addEventListener('message',event=>{const msg=JSON.parse(event.data);
    if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails);
    const waiting=pending.get(msg.id);if(!waiting)return;pending.delete(msg.id);clearTimeout(waiting.timeout);
    if(msg.error)waiting.reject(new Error(msg.error.message));else waiting.resolve(msg.result)});
  const command=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;
    const timeout=setTimeout(()=>{pending.delete(id);reject(new Error('Timed out: '+method))},10000);
    pending.set(id,{resolve,reject,timeout});socket.send(JSON.stringify({id,method,params}))});
  const evaluate=async expression=>{const r=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value};
  const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  const key=async name=>{await command('Input.dispatchKeyEvent',{type:'keyDown',key:name});await command('Input.dispatchKeyEvent',{type:'keyUp',key:name})};
  const saved=()=>evaluate('JSON.parse(localStorage.getItem("one-sentence-world/run/1"))');
  const ready=()=>poll(()=>evaluate('document.querySelector("#room-title")?.textContent&&document.querySelectorAll("#memory-choices [data-fact]").length>=2'),'Game did not become interactive');
  const confirm=async()=>{const original=await evaluate('localStorage.getItem("one-sentence-world/run/1")');await click('#preview-confirm');
    try {await poll(()=>evaluate('!document.querySelector("#memory-dialog").open&&!document.querySelector("#memory-submit").disabled&&'+
      '(localStorage.getItem("one-sentence-world/run/1")!=='+JSON.stringify(original)+'||!document.querySelector("#memory-error").hidden)'),'Generation did not finish')}
    catch(error){throw new Error(error.message+' '+JSON.stringify({errors,ui:await evaluate('({open:document.querySelector("#memory-dialog").open,busy:document.querySelector("#memory-submit").disabled,error:document.querySelector("#memory-error").textContent,warning:document.querySelector("#save-warning-message").textContent,progress:document.querySelector("#generation-progress").textContent})')}))}};
  const choose=async id=>{await click('[data-fact="'+id+'"]');await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Fact preview did not open')};
  const setLanguage=async locale=>{await evaluate('document.querySelector("#language").value='+JSON.stringify(locale)+';document.querySelector("#language").dispatchEvent(new Event("change"))')};
  const capture=async name=>{const shot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(output,name),Buffer.from(shot.data,'base64'))};
  let waitCount=0;
  const play=async(room,fact)=>{for(const action of findSolution(room,fact,{withRestore:room.technique==='greenhouse'}).actions){
    if(action.type==='move')await key(action.dx===1?'ArrowRight':action.dx===-1?'ArrowLeft':action.dy===1?'ArrowDown':'ArrowUp');
    else if(action.type==='interact'){await evaluate('document.querySelectorAll("#map-markers .map-marker")['+room.objects.findIndex(o=>o.id===action.id)+'].click()');await click('#inspection-action')}
    else if(action.type==='wait'){if(waitCount++===0)await key('.');else await click('#wait-turn')}
    else {await evaluate('document.querySelector("#memory-phrase").value="水箱是满的";document.querySelector("#memory-form").requestSubmit()');
      await poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'Reset preview absent');await confirm()}
  }};
  await command('Runtime.enable');await command('Page.enable');await command('Page.navigate',{url:base});await ready();
  assert.equal(await evaluate('document.querySelectorAll("#memory-choices [data-fact]").length'),2);
  await play(greenhouse,null);
  assert.equal((await saved()).current.won,true,JSON.stringify({save:await saved(),errors,mission:await evaluate('document.querySelector("#mission-title").textContent'),note:await evaluate('document.querySelector("#game-note").textContent')}));
  assert.equal(await evaluate('document.querySelectorAll("#memory-choices [data-fact]").length'),3,'Victory must offer the flower fact');
  const wonRaw=await evaluate('localStorage.getItem("one-sentence-world/run/1")');
  await choose('greenhouse_bloom');await click('#memory-dialog button[value="edit"]');
  await poll(()=>evaluate('!document.querySelector("#memory-dialog").open&&document.activeElement.id==="memory-phrase"'),'Preview did not cancel');
  assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),wonRaw);
  for(const id of ['resource_water','resource_power','greenhouse_bloom']){
    if((await saved()).index===1){await click('#greenhouse-replay');await click('#branch-dialog button[value="confirm"]');
      await poll(async()=> (await saved()).index===0,'Greenhouse checkpoint not restored')}
    await choose(id);await confirm();
    const stage=await saved();assert.equal(stage.index,1);assert.equal(stage.startFact.definition.id,id);
    assert.deepEqual(stage.greenhouseExit.state,JSON.parse(wonRaw).current);
  }
  const first=await saved();await play(first.room,first.startFact);assert.equal((await saved()).current.won,true);
  const outgoing=(await saved()).verification.factProof.next;
  await evaluate('globalThis.originalFetch=fetch;globalThis.fetch=(url,...args)=>String(url).includes("/api/next")?Promise.reject(new Error("simulated disconnect")):originalFetch(url,...args)');
  await choose(outgoing.definitionId);await confirm();
  const second=await saved();assert.equal(second.index,2);assert.equal(second.verification.source,'offline');
  assert.equal(second.startFact.definition.id,outgoing.definitionId);
  await command('Page.reload');await ready();assert.deepEqual((await saved()).current,second.current);
  for(const width of [1440,390,320]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<600});
    for(const locale of ['zh-CN','en']){await setLanguage(locale);
      assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'Horizontal overflow: '+width+'/'+locale);
      assert.doesNotMatch(await evaluate('document.querySelector("main").innerText'),/undefined/,'Room labels must be defined');
      if(locale==='en')assert.doesNotMatch(await evaluate('document.querySelector("main").innerText'),/[\u3400-\u9fff]/u);
      assert.equal(await evaluate('document.querySelector("#trace").open'),false);
      await evaluate('scrollTo(0,0)');await capture('v070-'+width+'-'+locale+'.png');
    }
  }
  await play(second.room,second.startFact);
  await choose((await saved()).verification.factProof.next.definitionId);await confirm();
  assert.equal((await saved()).index,3,'After a reload the normal server path works again');
  const preserved=await saved();preserved.index=1000000;
  preserved.current=(await import('../app/game/engine.mjs')).replay(preserved.room,
    findSolution(preserved.room,preserved.startFact).actions,preserved.startFact).state;
  await evaluate('localStorage.setItem("one-sentence-world/run/1",'+JSON.stringify(JSON.stringify(preserved))+')');
  await command('Page.reload');await ready();
  const beforeFailure=await evaluate('localStorage.getItem("one-sentence-world/run/1")');
  await choose(preserved.verification.factProof.next.definitionId);await confirm();
  assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),beforeFailure);
  assert.equal(await evaluate('document.querySelector("#memory-error").hidden'),false);
  const legacy=JSON.parse(wonRaw);delete legacy.formatVersion;
  delete legacy.room.schemaVersion;delete legacy.room.memoryFacts;legacy.room.title='迁移专用温室';
  for(const object of legacy.room.objects)delete object.stateField;
  const legacyRaw=JSON.stringify(legacy);
  await evaluate('localStorage.setItem("one-sentence-world/run/1",'+JSON.stringify(legacyRaw)+');localStorage.removeItem("one-sentence-world/backup/0.6")');
  await command('Page.reload');await ready();
  await poll(()=>evaluate('document.querySelector("#room-title").textContent==="Migration fixture"'),'Legacy translation did not finish');
  assert.equal(await evaluate('localStorage.getItem("one-sentence-world/run/1")'),legacyRaw,'Loading/auto translation must not migrate-write the original save');
  assert.equal(await evaluate('localStorage.getItem("one-sentence-world/backup/0.6")'),null);
  async function loadSynthetic(room,current,startFact=null){
    const data={formatVersion:2,index:2,seed:781045,room,current,startFact,entryPhrase:'',latestPhrase:'',recent:[],verification:null,
      assetLibrary:room.assets??{},greenhouseExit:null,resetRecord:null};
    await evaluate('localStorage.setItem("one-sentence-world/run/1",'+JSON.stringify(JSON.stringify(data))+')');
    await command('Page.reload');await ready();
  }
  const ambiguous=factRoom();
  ambiguous.translations.en[ambiguous.memoryFacts[0].statements[1]]='The seedling bloomed.';
  ambiguous.translations.en[ambiguous.memoryFacts[1].statements[1]]='The seedling bloomed.';
  const ambiguousRoom=validateRoom(ambiguous);const initial=makeState(ambiguousRoom);
  await loadSynthetic(ambiguousRoom,{...initial,values:{...initial.values,bloom:1,other_bloom:1,power:0}});
  for(const id of ['flower_bloom','other_bloom']){
    await choose(id);await confirm();assert.equal((await saved()).resetRecord.fact.definition.id,id,'Direct choice must preserve its id');
  }
  const timedRoom=validateRoom(waitingRoom());const fullWater=captureFact(greenhouse,JSON.parse(wonRaw).current,'resource_water');
  await loadSynthetic(timedRoom,makeState(timedRoom,fullWater),fullWater);
  await play(timedRoom,fullWater);assert.equal((await saved()).current.won,true,'Validated waiting solution must be playable');
  assert.deepEqual(errors,[]);
  console.log('PASS | owned headless browser: tutorial, three choices, cancel, checkpoint return, binary carry, disconnect fallback, refresh, wait key/button, direct IDs with ambiguous English, no migration write on load, zh/en at 1440/390/320');
  console.log('Screenshots: '+output);
} finally {
  socket?.close();if(browser){browser.kill();await Promise.race([once(browser,'exit').catch(()=>{}),delay(3000)])}
  await new Promise(resolve=>server.close(resolve));
  const checked=resolve(profile);if(checked.startsWith(resolve(tmpdir())+ (process.platform==='win32'?'\\':'/'))&&checked.includes('osw-v070-owned-')){
    await rm(checked,{recursive:true,force:true,maxRetries:5,retryDelay:100}).catch(()=>{});
  }
}
