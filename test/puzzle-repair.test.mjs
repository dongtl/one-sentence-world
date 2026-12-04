// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync} from 'node:fs';
import {choiceProgram,puzzleFact} from './helpers/puzzle-fixtures.mjs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {deviceRecipe} from './helpers/facts-fixtures.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {resetProgram} from './helpers/reset-fixtures.mjs';
const url=new URL('../app/game/puzzle-repair.mjs',import.meta.url),repair=existsSync(url)?await import(url):{};
test('a bounded program patch preserves valid operations and never mutates the preceding draft',()=>{
  assert.equal(typeof repair.expandProgramPatch,'function');const previous=choiceProgram(),before=structuredClone(previous);
  const result=repair.expandProgramPatch({patch:{fields:{audit:{start:0,max:1,label:{zh:'已兑换',en:'Exchanged'}}},devices:[{key:'collector',hint:{zh:'先检查资源','en':'Inspect resources first.'}}]}},previous);
  assert.deepEqual(previous,before);assert.deepEqual(result.devices[0].actions,previous.devices[0].actions);assert(result.fields.audit);
  compilePuzzle(result,{index:1,seed:781045,remembered:puzzleFact()});
  const removed=repair.expandProgramPatch({patch:{fields:{mode:null},devices:[{key:'selector',remove:true}]}},previous);assert(!removed.fields.mode);assert(!removed.devices.some(d=>d.key==='selector'));
});
test('patches reject prototype keys, ambiguous envelopes and duplicate device changes',()=>{
  assert.equal(typeof repair.expandProgramPatch,'function');const previous=choiceProgram();
  assert.throws(()=>repair.expandProgramPatch(JSON.parse('{"patch":{"fields":{"__proto__":{"polluted":true}}}}'),previous),/原型|prototype/);
  assert.throws(()=>repair.expandProgramPatch({patch:{},programVersion:1},previous),/补丁|patch/);
  assert.throws(()=>repair.expandProgramPatch({patch:{devices:[{key:'collector'},{key:'collector'}]}},previous),/重复|duplicate/);
});
test('reset critique contains the actual no-reset route and a consistent resource recovery contract',()=>{
  assert.equal(typeof repair.engineRepairEvidence,'function');const program=choiceProgram(),fact=puzzleFact(),plan=compilePuzzle(program,{index:1,seed:781045,remembered:fact});
  const evidence=repair.engineRepairEvidence({program,plan,fact,target:{tags:['reset','resource']},error:{message:'reset missing',quality:{tags:['resource','exchange'],resetRequired:false}}});
  assert.equal(evidence.missingTags.includes('reset'),true);assert(evidence.noResetRoute.length>=3);
  assert.notEqual(evidence.resetPlan.retainedResource,evidence.resetPlan.replenishedResource);assert.equal(evidence.resetPlan.replenishedDefault,3);
});
test('a retained model draft can be repaired within the remaining explicit design-call quota',async()=>{
  const previous=choiceProgram();let calls=0;
  const level=await generateRoom({protocolVersion:2,qualityVersion:1,index:1,seed:781045,remembered:puzzleFact()},
    {initialProgram:previous,designAttempts:1,provider:{async planPuzzle(context){calls++;assert.deepEqual(context.previous,previous);assert(context.feedbackEvidence);return {patch:{title:{zh:'原作修订室',en:'Revised original room'}}}},async draw(){return deviceRecipe;}}});
  assert.equal(calls,1);assert.equal(level.source,'model');assert.equal(level.room.title,'原作修订室');
});
test('optional initial thinking switches to fast patch repair and defaults to measured fast mode',async()=>{
  const payloads=[],request=async(_,init)=>{payloads.push(JSON.parse(init.body));return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(choiceProgram())}}]}))};
  const env={OSW_MODEL_URL:'https://api.deepseek.com/chat/completions',OSW_MODEL_NAME:'deepseek-flash'},context={index:1,seed:781045,remembered:puzzleFact(),target:{tags:['resource','exchange']}};
  await modelFromEnvironment(env,request).planPuzzle(context);assert.equal(payloads[0].thinking.type,'disabled');
  await modelFromEnvironment({...env,OSW_PUZZLE_THINKING:'enabled'},request).planPuzzle({...context,previous:choiceProgram(),attempt:1});assert.equal(payloads[1].thinking.type,'disabled');
});
test('a reset first draft receives the same consistent recovery budget used by revisions',async()=>{
  let seen;const level=await generateRoom({protocolVersion:2,qualityVersion:1,index:1,seed:781045,remembered:puzzleFact(),director:{version:1,mode:'reset'}},
    {provider:{async planPuzzle(context){seen=context.feedbackEvidence;return resetProgram()},async draw(){return deviceRecipe;}}});
  assert.equal(level.source,'model');assert.equal(seen?.resetPlan?.replenishedDefault,3);assert.notEqual(seen.resetPlan.retainedResource,seen.resetPlan.replenishedResource);
});
