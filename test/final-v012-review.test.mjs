// Copyright Dong. Regressions from the independent final review.
import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzePuzzle,puzzleHistoryEntry} from '../app/game/puzzle-quality.mjs';
import {findPlayableSolution,replay} from '../app/game/engine.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {resetRoom} from './helpers/reset-fixtures.mjs';
import {puzzleFact,choiceProgram} from './helpers/puzzle-fixtures.mjs';
const hints=await import('../app/web/hints.mjs').catch(()=>({}));
const evidence=await import('../scripts/helpers/model-evaluation.mjs').catch(()=>({}));
test('an exhaustive compressed graph keeps its reset necessity proof at a small valid budget',()=>{
  const room=resetRoom(),fact=puzzleFact(),solution=findPlayableSolution(room,fact).actions;
  for(const maxStates of [25,60]){const q=analyzePuzzle(room,fact,solution,{maxStates});assert(q.exhaustive);assert.equal(q.resetRequired,true);assert.equal(q.family,'reset');assert.equal(q.resetAnalysis,'unsolved');}
});
for(const mode of ['reset','spatial'])test('twelve consecutive '+mode+' preferences preserve real mechanics and recent novelty',async()=>{
  let remembered=puzzleFact(),history=[],library={},recent=[];const profiles=new Set();
  for(let index=1;index<=12;index++){
    let diagnostic;
    const level=await generateRoom({protocolVersion:2,qualityVersion:1,index,seed:781045,remembered,history,library,recent,generationMode:'offline',director:{version:1,mode}},
      {onDiagnostic:r=>{diagnostic=r}}).catch(error=>{throw new Error(mode+' room '+index+' '+JSON.stringify({target:diagnostic?.target,failures:[...new Set(diagnostic?.searchFailures?.map(f=>f.reason))].slice(0,5)}),{cause:error})});
    assert(level.quality.tags.includes(mode));if(mode==='reset')assert.equal(level.quality.resetRequired,true);
    assert(!history.some(h=>h.mechanics===level.quality.mechanics));assert(!history.slice(-2).some(h=>h.strategy===level.quality.strategy));
    const won=replay(level.room,level.solution,remembered).state;assert(won.won);remembered=captureFact(level.room,won,level.factProof.next.definitionId);
    profiles.add(level.quality.tags.join('+'));library={...library,...level.room.assets};history=[...history,puzzleHistoryEntry(level.quality,level.brief)].slice(-20);recent=[...recent,level.signature].slice(-6);
  }assert(profiles.size>=2);
});
test('a failed thinking first request retries fast even when no previous draft exists',async()=>{
  const payloads=[];const provider=modelFromEnvironment({OSW_MODEL_URL:'https://api.deepseek.com/chat/completions',OSW_MODEL_NAME:'deepseek-flash',OSW_PUZZLE_THINKING:'enabled'},async(_,init)=>{
    payloads.push(JSON.parse(init.body));return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(choiceProgram())}}]}));
  });const context={index:1,seed:7,remembered:puzzleFact(),target:{tags:['resource','exchange']}};
  await provider.planPuzzle({...context,attempt:0});await provider.planPuzzle({...context,attempt:1,previous:null,feedback:'first request timed out'});
  assert.equal(payloads[0].thinking.type,'enabled');assert.equal(payloads[1].thinking.type,'disabled');assert.equal(payloads[1].max_tokens,8192);assert.equal(payloads[1].reasoning_effort,undefined);
});
test('a cancelled background hint ignores late worker results and terminates its work',async()=>{
  const workers=[];class FakeWorker{constructor(url){this.url=url;this.listeners={};workers.push(this)}addEventListener(k,fn){this.listeners[k]=fn}postMessage(data){this.input=data}terminate(){this.stopped=true}}
  const abort=new AbortController();const p=hints.hintInWorker({}, {turn:3},{locale:'en',level:2,signal:abort.signal,WorkerClass:FakeWorker});
  const rejected=assert.rejects(p,e=>e.name==='AbortError');abort.abort();workers[0].listeners.message({data:{hint:{text:'stale'}}});await rejected;assert.equal(workers[0].stopped,true);
  const next=hints.hintInWorker({}, {turn:4},{locale:'en',level:3,WorkerClass:FakeWorker});workers[1].listeners.message({data:{hint:{text:'current'}}});assert.equal((await next).text,'current');assert.equal(workers[1].stopped,true);
});
test('model draft selection binds diagnostic IDs and requires an explicit same-context donor',()=>{
  const recipient={context:'bloom',requestedThinking:'enabled'},donor={context:'bloom',requestedThinking:'disabled'};
  const request={index:1,seed:7,remembered:{field:'water',value:3}},thinking={request,level:{diagnosticId:'thinking-id'}},fast={request,level:{diagnosticId:'fast-id'}};
  const records=[{id:'fast-id',index:1,seed:7,programs:[{compiled:true,program:choiceProgram()}]},{id:'thinking-id',index:1,seed:7,programs:[]}];
  assert.equal(typeof evidence.selectRepairDraft,'function');assert.throws(()=>evidence.selectRepairDraft({recipient,artifact:thinking,records}),/draft|草稿/i);
  const selected=evidence.selectRepairDraft({recipient,artifact:thinking,records,donor,donorArtifact:fast});
  assert.equal(selected.provenance.donorJob,'bloom/disabled');assert.equal(selected.provenance.recipientJob,'bloom/enabled');assert.equal(selected.provenance.draftDiagnosticId,'fast-id');assert.equal(selected.provenance.recipientDiagnosticId,'thinking-id');assert.equal(selected.provenance.transfer,true);assert.deepEqual(selected.program,choiceProgram());
  assert.throws(()=>evidence.selectRepairDraft({recipient,artifact:thinking,records,donor,donorArtifact:{...fast,request:{...request,seed:8}}}),/context|上下文/i);
});
