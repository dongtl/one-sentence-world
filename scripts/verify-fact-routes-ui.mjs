// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong. Own disposable profile, loopback server and demo save.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {createGameServer} from '../server.mjs';
import {ownedBrowser,poll} from './helpers/owned-browser.mjs';
import {SAVE_KEY} from '../app/web/saves.mjs';
import {echoRun,seedlingRun} from '../app/web/offline-demo.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';
import {directorLabel} from '../app/game/director.mjs';

const out='work/fact-routes',run=echoRun(),key='demo/echo/'+SAVE_KEY;
const actions=findPlayableSolution(run.room,run.startFact).actions;
const beacon=run.room.objects.find(o=>o.kind==='relay'&&o.actions.length);
actions.splice(actions.findLastIndex(a=>a.id===beacon.id),0,{type:'wait'});
run.current=replay(run.room,actions,run.startFact).state;
assert(run.current.won);
assert.deepEqual([run.current.values.water,run.current.values.power],[1,3]);

const calls=[],server=createGameServer({provider:{}}).listen(0,'127.0.0.1');
await once(server,'listening');
server.on('request',req=>{if(req.url.startsWith('/api/'))calls.push(req.url)});
let page;
try {
  await mkdir(out,{recursive:true});
  page=await ownedBrowser();
  const {command,evaluate,click,select,capture}=page;
  const ready=()=>poll(()=>evaluate('Boolean(document.querySelector("#room-title")?.textContent)'),'No room');
  const saved=()=>evaluate('JSON.parse(localStorage.getItem("'+key+'"))');
  const text=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').textContent');
  const card=field=>'#memory-choices [data-fact=resource_'+field+']';
  const preview=()=>poll(()=>evaluate('document.querySelector("#memory-dialog").open'),'No preview');
  const edit=async(index=1)=>{
    await evaluate(`new Promise(resolve=>{
      const dialog=document.querySelector('#memory-dialog');
      dialog.addEventListener('close',()=>resolve(true),{once:true});
      dialog.querySelector('[value=edit]').click();
    })`);
    await poll(()=>evaluate('!document.querySelector("#memory-dialog").open && document.activeElement.id==="memory-phrase"'),'Edit failed');
    assert.equal((await saved()).index,index);
  };
  const size=async(width,height)=>{
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
    await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    const fits=await evaluate(`(()=>{
      const sheet=document.querySelector('#memory-sheet');
      return sheet.scrollWidth<=sheet.clientWidth+1 && [...sheet.querySelectorAll('button[data-fact]')].every(b=>
        b.checkVisibility() && b.scrollWidth<=b.clientWidth+1 && b.scrollHeight<=b.clientHeight+1)
    })()`);
    assert(fits,'Clipped memory choices at '+width+' x '+height);
  };
  await command('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?demo=echo'});await ready();
  await evaluate('localStorage.setItem("'+SAVE_KEY+'","reserved")');
  for(const lang of ['zh-CN','en']){
    await evaluate('localStorage.setItem("'+key+'",'+JSON.stringify(JSON.stringify(run))+')');
    await command('Page.reload');await ready();
    await select('#language',lang);
    const label=mode=>directorLabel(mode,lang);
    await click('#open-memory');
    const recipe=lang==='en'?'Two recipes':'雨电配方';
    assert((await text(card('water'))).includes(recipe),'No recipe forecast');
    assert((await text(card('power'))).includes(label('timed')),'No timer forecast');
    for(const theme of ['forest','paper','graphite']){
      await select('#theme',theme);
      for(const [w,h] of [[320,568],[390,844],[1366,768]])await size(w,h);
    }
    await select('#theme',lang==='en'?'graphite':'paper');
    await size(1280,800);
    await capture(out+'/'+lang+'.png');
    await select('#director-mode','routing');
    for(const field of ['water','power'])assert((await text(card(field))).includes(label('routing')));
    await click(card('water'));await preview();
    assert((await text('#director-preview')).includes(label('routing')));
    await edit();
    await select('#director-mode','auto');
    await click(card('water'));await preview();
    assert((await text('#director-preview')).includes(recipe));
    const consequence=await text('#preview-consequence');
    await edit();
    await evaluate(`document.querySelector('#memory-phrase').value=document.querySelector('[data-fact=resource_power] strong').textContent;
      document.querySelector('#memory-form').requestSubmit()`);
    await preview();
    assert((await text('#director-preview')).includes(label('timed')));
    assert.notEqual(await text('#preview-consequence'),consequence);
    if(lang==='zh-CN'){await edit();await click(card('water'));await preview()}
    const expected=lang==='en'?'timed':'exchange';
    await click('#preview-confirm');
    await poll(async()=> (await saved()).index===2,'No verified room',30000);
    assert.equal((await saved()).verification.factRoute,expected);
    assert.equal((await saved()).verification.reserve,lang==='en'?undefined:'mix');
    await command('Page.reload');await ready();
    await click('#room-details summary');
    assert(await evaluate('document.querySelector("#director-fulfilled").checkVisibility()'));
    assert((await text('#director-fulfilled')).includes(label(expected)));
    await click('#room-details-close');
    await click('#open-memory');
    assert(!(await text(card('water'))).includes(label('reset')));
    assert(!(await text(card('water'))).includes(recipe));
    await click(card('water'));await preview();
    assert(await evaluate('document.querySelector("#director-preview").hidden'));
    console.log('PASS',lang,expected,'after edits, confirmation, reload and in-room reset preview');
  }
  // Recreate the two consecutive hybrid clocks in the saved battery campaign.
  let charged=seedlingRun(29011),longRun;
  while(charged.index<4){
    const body={index:charged.index+1,seed:charged.seed,protocolVersion:2,qualityVersion:1,
      remembered:captureFact(charged.room,charged.current,'resource_power'),
      director:{version:1,mode:'auto'},generationMode:'offline'};
    const {level,nextRun}=await advanceRun(charged,body,{generateOffline:b=>generateRoom(b)});
    nextRun.current=replay(nextRun.room,level.solution,nextRun.startFact).state;
    assert(nextRun.current.won);
    charged=nextRun;
    if(charged.index===2)longRun=structuredClone(charged);
  }
  assert.equal(charged.current.values.power,1);
  for(const lang of ['zh-CN','en']){
    await evaluate('localStorage.setItem("'+key+'",'+JSON.stringify(JSON.stringify(charged))+')');
    await command('Page.reload');await ready();
    await select('#language',lang);
    await click('#open-memory');
    const label=lang==='en'?'Untimed routes':'不限时换向';
    const cardText=()=>text(card('power'));
    const device='#memory-choices [data-type="boolean"]';
    const offer=lang==='en'?'Budget and reset':'调配与重置';
    const source=lang==='en'?'#8 Receipt window':'8 号「双塔收货窗」';
    await select('#language',lang==='en'?'zh-CN':'en');
    assert(!(await text(device)).includes(offer));
    await select('#language',lang);
    assert((await text(device)).includes(source));
    assert((await text(device)).includes(offer),'Missing '+offer+' in '+await text(device));
    const tip=await text(device+' .challenge-tip');
    assert.match(tip,lang==='en'?/one fact/i:/一句/);
    assert((await cardText()).includes(label),'Missing '+label+' in '+await cardText());
    for(const theme of ['forest','paper','graphite']){
      await select('#theme',theme);
      for(const [w,h] of [[320,568],[480,720],[481,720],[960,480],[1366,768]]){
        await size(w,h);
        const adjacent=await evaluate(`(()=>{
          const card=document.querySelector('${device}');
          const reference=card.querySelector('strong').getBoundingClientRect();
          const name=card.querySelector('.challenge-name').getBoundingClientRect();
          return name.left>reference.left+10;
        })()`);
        assert.equal(adjacent,w>480);
        const visible=await evaluate(`(()=>{
          const sheet=document.querySelector('#memory-sheet'),bounds=sheet.getBoundingClientRect();
          return [...sheet.querySelectorAll('[data-fact]')].every(card=>{
            const box=card.getBoundingClientRect();
            return box.top>=bounds.top && box.bottom<=bounds.bottom;
          });
        })()`);
        assert(visible,'Choice below the fold at '+w+' x '+h+' in '+lang);
        if(theme==='paper'&&[320,481,960].includes(w))await capture(out+'/device-'+lang+'-'+w+'.png');
      }
    }
    await select('#director-mode','timed');
    assert(!(await cardText()).includes(label));
    assert(!(await text(device)).includes(offer));
    assert((await text(device)).includes(directorLabel('timed',lang)));
    assert((await text(device)).includes(source));
    assert((await cardText()).includes(directorLabel('timed',lang)));
    await select('#director-mode','spatial');
    const crossing=lang==='en'?'Open a crossing and reach the exit across the water.':'打通水道，过河抵达出口。';
    assert.equal(await text(device+' .challenge-tip'),crossing);
    await click(device);await preview();
    assert.equal(await text('#preview-consequence'),crossing);
    await edit(4);
    await select('#director-mode','auto');
    assert((await cardText()).includes(label));
    assert((await text(device)).includes(offer));
    await capture(out+'/cadence-'+lang+'.png');
    await click(device);await preview();
    assert((await text('#director-preview')).includes(offer));
    assert.equal(await text('#preview-consequence'),tip);
    assert((await text('#preview-source')).includes(source));
    await edit(4);
    await click(card('power'));await preview();
    assert((await text('#director-preview')).includes(label));
    assert.match(await text('#preview-consequence'),lang==='en'?/no countdown/i:/没有倒计时/);
    await click('#preview-confirm');
    await poll(async()=> (await saved()).index===5,'No untimed room',30000);
    await command('Page.reload');await ready();
    const next=await saved();
    assert.equal(next.verification.factRoute,'routing');
    assert.deepEqual(next.room.timers,[]);
    const solution=findPlayableSolution(next.room,next.startFact);
    assert(replay(next.room,solution.actions,next.startFact).state.won);
    console.log('PASS',lang,'untimed promise, override, confirm, reload and win');

    // Type the same device fact instead of clicking its card.
    await evaluate('localStorage.setItem("'+key+'",'+JSON.stringify(JSON.stringify(charged))+')');
    await command('Page.reload');await ready();
    await click('#open-memory');
    await evaluate(`document.querySelector('#memory-phrase').value=document.querySelector('${device} strong').textContent;
      document.querySelector('#memory-form').requestSubmit()`);
    await preview();
    assert((await text('#director-preview')).includes(offer));
    assert.equal(await text('#preview-consequence'),tip);
    assert((await text('#preview-source')).includes(source));
    await click('#preview-confirm');
    await poll(async()=> (await saved()).index===5,'No device room',30000);
    await command('Page.reload');await ready();
    const kept=await saved(),quality=kept.verification.quality;
    assert(quality.resetRequired&&quality.tags.includes('resource'));
    assert.equal(kept.startFact.definition.type,'boolean');
    const route=findPlayableSolution(kept.room,kept.startFact);
    assert(replay(kept.room,route.actions,kept.startFact).state.won);
    await click('#open-memory');
    assert(!(await text('#memory-choices')).includes(offer));
    console.log('PASS',lang,'device card, source, edits, typed preview, reload, reset and win');
  }
  // Seed 29011 used to offer the same pressure chamber for both
  // the empty tank and the newly sealed cooler at the third exit.
  for(const lang of ['zh-CN','en']){
    await evaluate('localStorage.setItem("'+key+'",'+JSON.stringify(JSON.stringify(longRun))+')');
    await command('Page.reload');await ready();
    await select('#language',lang);
    await click('#open-memory');
    const device='#memory-choices [data-type="boolean"]';
    const open=lang==='en'?'Open the canal':'开辟水道';
    const reset=directorLabel('reset',lang);
    assert((await text(card('water'))).includes(reset));
    assert((await text(device)).includes(open),'Device repeats water in '+await text(device));
    assert((await text(device)).includes(lang==='en'?'#5':'5 号'));
    for(const theme of ['forest','paper','graphite']){
      await select('#theme',theme);
      for(const [w,h] of [[320,568],[960,480],[1366,768]]){
        await size(w,h);
        assert(await evaluate(`(()=>{
          const sheet=document.querySelector('#memory-sheet').getBoundingClientRect();
          return [...document.querySelectorAll('#memory-choices button')].every(b=>{
            const r=b.getBoundingClientRect();
            return r.top>=sheet.top&&r.bottom<=sheet.bottom;
          });
        })()`));
      }
    }
    await capture(out+'/separate-'+lang+'.png');
    await select('#director-mode','reset');
    assert((await text(device)).includes(reset));
    await select('#director-mode','auto');
    await click(device);await preview();
    assert((await text('#director-preview')).includes(open));
    await edit(longRun.index);
    await evaluate('document.querySelector("#memory-form").requestSubmit()');
    await preview();
    assert((await text('#director-preview')).includes(open));
    await click('#preview-confirm');
    await poll(async()=> (await saved()).index===3,'No crossing',30000);
    await command('Page.reload');await ready();
    const kept=await saved(),quality=kept.verification.quality;
    assert.equal(quality.journey,'spatial');
    assert(!quality.resetRequired&&quality.tags.includes('spatial'));
    assert.equal(kept.room.objects[2].id,kept.startFact.definition.objectId);
    const route=findPlayableSolution(kept.room,kept.startFact);
    assert(route.actions.some(a=>a.type==='interact'&&a.id===kept.startFact.definition.objectId));
    assert(replay(kept.room,route.actions,kept.startFact).state.won);
    console.log('PASS',lang,'different water/device jobs, override, edit, confirm, reload and crossing');
  }
  // A generated English device statement can be longer than free text.
  const definition=longRun.room.memoryFacts.find(f=>f.type==='boolean');
  const sentence='A'.repeat(239)+'.';
  longRun.room.translations.en[definition.statements[longRun.current.values[definition.field]]]=sentence;
  await evaluate('localStorage.setItem("'+key+'",'+JSON.stringify(JSON.stringify(longRun))+')');
  await command('Page.reload');await ready();
  await select('#language','en');
  await click('#open-memory');
  const longCard='#memory-choices [data-type="boolean"]';
  assert.equal(await text(longCard+' strong'),sentence);
  await click(longCard);await preview();
  const label=await text('#director-preview');
  await edit(longRun.index);
  await evaluate('document.querySelector("#memory-phrase").select()');
  await command('Input.insertText',{text:sentence});
  assert.equal(await evaluate('document.querySelector("#memory-phrase").value.length'),sentence.length);
  await evaluate('document.querySelector("#memory-form").requestSubmit()');
  await preview();
  assert.equal(await text('#director-preview'),label);
  assert((await text('#preview-phrase')).includes(sentence));
  console.log('PASS full English device sentence through card, edit and local preview');
  assert.equal(await evaluate('localStorage.getItem("'+SAVE_KEY+'")'),'reserved');
  assert.deepEqual(calls,[]);assert.deepEqual(page.errors,[]);
  console.log('PASS 66 theme, locale and size combinations, no API requests or gameplay save changes');
} finally {await page?.close();server.close()}
