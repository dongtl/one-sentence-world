// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {hintFor} from '../app/game/assistance.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {missingEnglish,translate} from '../app/game/i18n.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {exitName} from '../app/game/station-names.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {depotRun,gardenRun,pollenRun} from '../app/web/offline-demo.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {loadSavedRun} from '../app/web/saves.mjs';

const pollen=await pollenRun();
const label=(room,i)=>translate(room.objects[i].label,'en',room);
function compile(change,zh='月光花',en='Moonflower'){
  const design=structuredClone(pollen.verification.design);
  const fact=structuredClone(pollen.startFact);
  delete fact.translations.en[fact.subject.label];
  fact.subject.label=zh;
  fact.translations.en[zh]=en;
  change(design);
  const context={index:pollen.index,seed:pollen.seed,remembered:fact};
  const original=structuredClone(design);
  const {room,program}=compilePuzzle(design,context);
  assert.deepEqual(program,original);
  assert.deepEqual(compilePuzzle(program,context).room,room);
  assert.deepEqual(missingEnglish(room),[]);
  assert.equal(room.objects[2].label,zh);
  assert.equal(label(room,2),en);
  const key=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
  for(const names of [[...room.objects.map(o=>o.label),exitName(room,'zh-CN')],[...room.objects.map((_,i)=>label(room,i)),exitName(room,'en')]]){
    assert.equal(new Set(names.map(key)).size,names.length,JSON.stringify(names));
  }
  return room;
}

test('a real offline continuation keeps Moonflower and the newly authored Dew bed distinct',async()=>{
  const run=gardenRun();
  run.current=replay(run.room,findPlayableSolution(run.room,run.startFact).actions,run.startFact).state;
  const flower=run.verification.factProof.next;
  const obj=run.room.objects.find(o=>o.id===flower.objectId);
  delete run.room.translations.en[obj.label];
  obj.label='露花床';
  run.room.translations.en[obj.label]='Moonflower';
  const remembered=captureFact(run.room,run.current,flower.definitionId);
  const body={seed:run.seed,index:2,protocolVersion:2,qualityVersion:1,director:{version:1,mode:'auto'},remembered,generationMode:'offline'};
  const {level,nextRun}=await advanceRun(run,body,{generateOffline:b=>generateRoom(b)});
  const {room}=nextRun;
  assert.equal(room.objects[2].id,obj.id);
  assert.equal(room.objects[2].label,'露花床');
  assert.equal(label(room,2),'Moonflower');
  assert.notEqual(room.objects[3].label,room.objects[2].label);
  assert.equal(label(room,3),'Dew bed');
  assert.deepEqual(room.assets[obj.kind],remembered.subject.recipe);
  assert.equal(replay(room,level.solution,remembered).state.won,true);
  assert.equal(findPlayableSolution(room).status,'unsolved');
  assert.deepEqual(level.design.devices[1].label,{zh:'露花床',en:'Dew bed'});
  const dew=room.objects.findIndex(o=>o.label==='露花床（B）')+1;
  assert(dew);
  assert(level.brief.challenge.zh.includes(dew+' 号'));
  assert(level.brief.challenge.en.includes('#'+dew));
});

test('timed directions name the correct bed by map number even when the original flower is called Sun bed',()=>{
  const room=compile(()=>{},'日花床','Sun bed');
  const sun=room.objects.findIndex(o=>o.label==='日花床（B）')+1;
  assert(sun);
  const arrival=room.objects.find(o=>o.label==='露花床').actions[0].text;
  assert(arrival.includes(sun+' 号'));
  assert(translate(arrival,'en',room).includes('#'+sun));
});

test('a v0.26 program with punctuation beside a generated name still compiles on replay',()=>{
  const room=compile(d=>{d.outgoing.statements.zh=['花灯','花灯（新装置 2）。']},'花灯');
  const statements=room.memoryFacts.at(-1).statements;
  assert.deepEqual(statements.map(s=>translate(s,'en',room)),pollen.verification.design.outgoing.statements.en);
});

test('per-language names survive case, spacing, suffix conflicts, resources and reserved exit',()=>{
  const room=compile(({devices})=>{
    devices[1].label.en='Ｍoon  Flower';
    devices[2].label={zh:'新月',en:'moonflower (B)'};
    devices[3].label={zh:'出口',en:'Exit'};
    devices[4].label={zh:'电池',en:'Water tank'};
  });
  assert.equal(room.objects[3].label,'露花床');
  assert.equal(room.objects[4].label,'新月');
  assert.equal(label(room,0),'Water tank');
  assert.equal(label(room,1),'Battery');
  for(const name of ['水箱','电池','出口'])compile(()=>{},name,'Dew bed');
  const gate=compile(()=>{},'出口','Exit');
  assert.equal(exitName(gate,'zh-CN'),'房间出口');
  assert.equal(exitName(gate,'en'),'Room exit');
});

test('repeated maximum-length names fit in the schema and remain valid when carried forward',()=>{
  const zh='花'+'🌱'.repeat(13)+'田',en='x'.repeat(95)+'🌱🌱!';
  const room=compile(({devices})=>{for(const d of devices.slice(1))d.label={zh,en}},zh,en);
  for(let i=3;i<room.objects.length;i++){
    assert(room.objects[i].label.length<=28&&room.objects[i].label.isWellFormed());
    assert(label(room,i).length<=100&&label(room,i).isWellFormed());
  }
  const source=captureFact(room,pollen.current,pollen.startFact.definition.id);
  const won=replay(room,findPlayableSolution(room,source).actions,source).state;
  assert(won.won);
  const fact=captureFact(room,won,room.memoryFacts.at(-1).id);
  assert.equal(fact.subject.label,room.objects.at(-1).label);
  assert.equal(fact.translations.en[fact.subject.label],label(room,room.objects.length-1));
});

test('a state label cannot supply the device translation when the two meanings differ',()=>{
  const room=compile(({fields})=>{fields.dew.label={zh:'露花床',en:'Dew received'}});
  assert.equal(label(room,3),'Dew bed');
  assert.equal(translate('露花床','en',room),'Dew received');
});

test('a passive inherited object keeps its translation across devices and generated fact suffixes',()=>{
  const depot=depotRun();
  const remembered=structuredClone(depot.startFact);
  delete remembered.translations.en[remembered.subject.label];
  remembered.subject.label='双程压机';
  remembered.translations.en['双程压机']='Press flower';
  const {room}=compilePuzzle(depot.verification.design,{index:depot.index,seed:depot.seed,remembered});
  assert.equal(room.objects[2].id,remembered.definition.objectId);
  assert.equal(label(room,2),'Press flower');
  assert.equal(label(room,3),'Two-stroke press');
  assert.notEqual(room.objects[2].label,room.objects[3].label);
  const phrase=pollen.startFact.definition.statements[0];
  const next=compile(d=>{d.outgoing.statements.zh[0]=phrase},phrase+'（新装置 '+pollen.index+'）','Carried flower');
  const statement=next.memoryFacts.at(-1).statements[0];
  assert.equal(translate(statement,'en',next),pollen.verification.design.outgoing.statements.en[0]);
  const authored=pollen.verification.design.outgoing.statements;
  const overlap=compile(()=>{},authored.zh[0],'Carried flower');
  assert.equal(translate(overlap.memoryFacts.at(-1).statements[0],'en',overlap),authored.en[0]);
});

test('legacy homonyms keep their original IDs and saves, targeted hints specify which one to inspect',()=>{
  const legacy=structuredClone(pollen);
  legacy.room.objects[3].label=legacy.room.objects[2].label;
  const raw=JSON.stringify(legacy);
  const {run,warning,needsBackup}=loadSavedRun({getItem:()=>raw},{greenhouse,freshRun:()=>assert.fail('discarded legacy save')});
  assert(!warning&&!needsBackup);
  const {room,current,startFact}=run;
  assert.equal(room.objects[2].label,room.objects[3].label);
  const solution=findPlayableSolution(room,startFact).actions;
  const op=solution.findIndex(a=>a.type==='interact');
  const nearby=replay(room,solution.slice(0,op),startFact).state;
  for(const locale of ['zh-CN','en']){
    assert.equal(hintFor(room,current,{locale}).target,undefined);
    const number=locale==='en'?/#3\b/:/3 号/;
    for(const [state,level] of [[current,2],[nearby,3]]){
      const hint=hintFor(room,state,{locale,level});
      assert.equal(hint.target,startFact.definition.objectId);
      assert.match(hint.text,number);
    }
  }
});
