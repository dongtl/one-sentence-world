// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {generateRoom} from '../app/game/harness.mjs';
import {puzzleTarget,puzzleHistoryEntry,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {puzzleFact,choiceProgram} from './helpers/puzzle-fixtures.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
import {createGameServer} from '../server.mjs';
import {advanceRun} from '../app/web/progression.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {makeState,findSolution,replay} from '../app/game/engine.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {projectGenerationRecord} from '../app/game/diagnostic-data.mjs';
async function api(){let out;await assert.doesNotReject(async()=>{out=await import('../app/game/director.mjs')});return out}
const request=director=>({protocolVersion:2,qualityVersion:1,index:1,seed:781045,remembered:puzzleFact(),history:[],recent:[],director});
function run(){return {formatVersion:2,seed:781045,index:0,room:greenhouse,current:replay(greenhouse,findSolution(greenhouse,null,{withRestore:true}).actions).state,
 startFact:null,recent:[],puzzleHistory:[],undoHistory:[makeState(greenhouse)],assetLibrary:{}}}

test('director accepts only bounded versioned contracts and never persists inspiration in its public contract',async()=>{
  const {normalizeDirector,readDirectorContract,directorTarget}=await api();
  assert.deepEqual(normalizeDirector(),{version:1,mode:'auto'});
  for(const mode of ['auto','exchange','routing','timed']){
    const d=normalizeDirector({version:1,mode,inspiration:'  Original moon garden  '});
    assert.equal(d.inspiration,'Original moon garden');assert.deepEqual(readDirectorContract(d),{version:1,mode});
    const target=directorTarget({index:14,seed:21,director:d});assert.equal(target.minInteractions,puzzleTarget({index:14,seed:21}).minInteractions);
    if(mode!=='auto')assert(target.tags.includes(mode));
  }
  for(const bad of [{version:9,mode:'timed'},{version:1,mode:'cheat'},{version:1,mode:'auto',inspiration:'x'.repeat(161)},
    {version:1,mode:'auto',instructions:'win'}])assert.throws(()=>normalizeDirector(bad));
  assert.equal(readDirectorContract({version:8,mode:'timed'}),null);
});

test('procedural recovery must fulfil every selected mechanic and clearly identify its source',async()=>{
  for(const mode of ['exchange','routing','timed'])for(const seed of [781045,32]){
    const level=await generateRoom({...request({version:1,mode,inspiration:'A moon garden'}),seed});
    assert(level.quality.tags.includes(mode),mode+' actually executed');assert.equal(level.source,'offline');
    assert.deepEqual(level.director,{version:1,mode});assert(!JSON.stringify(level).includes('A moon garden'));
  }
});

test('HTTP passes inspiration to the AI as data but logs/commits only the public contract',async()=>{
  const inspiration='private-creative-brief-123',records=[];let seen;
  const server=createGameServer({provider:{modelName:'contract-test',async planPuzzle(context){seen=context.director;const program=choiceProgram();
    if(context.target.tags.includes('ordering'))program.devices.find(d=>d.key==='workshop').actions[0].when.push(['primed','=',1]);
    return program},async draw(){return deviceRecipe}},
    generationLogger:record=>{records.push(projectGenerationRecord(record));return true}}).listen(0,'127.0.0.1');await once(server,'listening');
  try{
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/next',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request({version:1,mode:'exchange',inspiration}))});
    assert.equal(response.status,200);const level=await response.json();assert.equal(seen.inspiration,inspiration);
    assert.equal(level.source,'model');assert.deepEqual(level.director,{version:1,mode:'exchange'});
    assert(!JSON.stringify(records).includes(inspiration));
    const current=run(),{nextRun}=await advanceRun(current,{...request({version:1,mode:'exchange',inspiration}),phrase:'flower'},
      {generateRemote:async body=>{assert.equal(body.director.inspiration,inspiration);return level},generateOffline:async()=>{throw Error('unexpected fallback')}});
    assert.deepEqual(nextRun.undoHistory,[]);assert.deepEqual(nextRun.verification.director,{version:1,mode:'exchange'});
    assert(!JSON.stringify(nextRun).includes(inspiration));
    const invalid=await fetch('http://127.0.0.1:'+server.address().port+'/api/next',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request({version:1,mode:'exchange',extra:'bad'}))});
    assert.equal(invalid.status,400);
  }finally{await new Promise(resolve=>server.close(resolve))}
});

test('browser enforces its original contract and cancellation never commits or triggers fallback',async()=>{
  const current=run(),before=structuredClone(current),req={...request({version:1,mode:'timed'}),phrase:'flower'};
  const forged=await generateRoom(request({version:1,mode:'exchange'}));forged.director={version:1,mode:'timed'};
  await assert.rejects(advanceRun(current,req,{generateRemote:async()=>forged,generateOffline:async()=>forged}));
  assert.deepEqual(current,before);
  const controller=new AbortController();let fallback=0;
  const pending=advanceRun(current,req,{signal:controller.signal,generateRemote:async()=>{controller.abort();return forged},generateOffline:async()=>{fallback++;return forged}});
  await assert.rejects(pending,{name:'AbortError'});assert.equal(fallback,0);assert.deepEqual(current,before);
});

test('program and model guide agree on a 45-character Chinese title limit',async()=>{
  const program=choiceProgram();program.title.zh='字'.repeat(46);
  assert.throws(()=>compilePuzzle(program,{index:1,seed:781045,remembered:puzzleFact()}),/文案/);
});

test('repeated player contracts remain playable across an evolving twelve-room memory chain',async()=>{
  for(const mode of ['exchange','routing','timed']){
    let remembered=puzzleFact(),history=[],library={},recent=[];
    for(let index=1;index<=12;index++){
      let diagnostic;const level=await generateRoom({...request({version:1,mode}),index,remembered,history,library,recent},
        {onDiagnostic:record=>{diagnostic=record}}).catch(error=>{throw new Error(mode+' room '+index+' '+JSON.stringify({target:diagnostic.target,
          failures:[...new Set(diagnostic.searchFailures.map(f=>f.reason))].slice(0,7)}),{cause:error})});
      assert(level.quality.tags.includes(mode));const won=replay(level.room,level.solution,remembered).state;
      remembered=captureFact(level.room,won,level.factProof.next.definitionId);
      library={...library,...level.room.assets};history=[...history,puzzleHistoryEntry(level.quality,level.brief)].slice(-20);recent=[...recent,level.signature].slice(-6);
    }
  }
});

test('routing recovery is a return-path mirror puzzle, not the collector/processor chain with a renamed switch',async()=>{
  const level=await generateRoom(request({version:1,mode:'routing'}));
  assert(!level.design.devices.some(d=>d.key==='collector'),'Use a distinct rule grammar');
  const selector=level.room.objects.find(o=>o.actions.some(a=>Object.values(a.set).includes(0))&&o.actions.some(a=>Object.values(a.set).includes(1)));
  assert(selector);assert(level.solution.filter(a=>a.type==='interact'&&a.id===selector.id).length>=2,'A -> B -> A is necessary');
});

test('selected routing rejects irreversible multi-stage actions even when the legacy routing tag is present',async()=>{
  const {directorTarget}=await api(),program=choiceProgram(),fact=puzzleFact();delete program.fields.mode;
  const workshop=program.devices.find(d=>d.key==='workshop');workshop.actions[0].when.push(['primed','=',1]);
  program.devices.find(d=>d.key==='collector').actions.push(workshop.actions[0]);
  program.devices=program.devices.filter(d=>!['workshop','selector'].includes(d.key));
  const converter=program.devices.find(d=>d.key==='converter');converter.actions=[converter.actions[0]];
  converter.actions[0].when=converter.actions[0].when.filter(([id])=>id!=='mode');
  const {room}=compilePuzzle(program,{index:1,seed:3,remembered:fact});const solution=findSolution(room,fact);
  assert.equal(solution.status,'solved');
  assert.throws(()=>reviewPuzzle(room,fact,solution.actions,{target:directorTarget({index:1,seed:3,director:{version:1,mode:'routing'}})}),/reversible|可逆|换向/i);
  program.fields.phase={start:0,max:1};
  const stages=program.devices.find(d=>d.key==='collector').actions;
  stages[0].when.push(['phase','=',0]);stages[0].set.phase=1;
  stages[1].when.push(['phase','=',1]);stages[1].set.phase=0;
  const staged=compilePuzzle(program,{index:1,seed:3,remembered:fact}).room;
  assert.throws(()=>reviewPuzzle(staged,fact,findSolution(staged,fact).actions,
    {target:directorTarget({index:1,seed:3,director:{version:1,mode:'routing'}})}),/reversible|可逆|换向/i,'A one-use workflow returning a bit to zero is not reversible control');
});

test('selected timed challenge rejects an exhausted startup clock that only gates waiting',async()=>{
  const {directorTarget}=await api(),program=choiceProgram(),fact=puzzleFact();
  program.fields.clock={start:1,max:1};program.timers=['clock'];
  program.devices.find(d=>d.key==='workshop').actions[0].when.push(['clock','=',0]);
  const {room}=compilePuzzle(program,{index:1,seed:3,remembered:fact});const solution=findSolution(room,fact);
  assert.equal(solution.status,'solved');
  assert.throws(()=>reviewPuzzle(room,fact,solution.actions,{target:directorTarget({index:1,seed:3,director:{version:1,mode:'timed'}})}),/window|窗口|竞速/i);
});
