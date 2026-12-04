// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {compilePuzzle} from '../app/game/puzzle-program.mjs';
import {findSolution,findPlayableSolution,replay,makeState} from '../app/game/engine.mjs';
import {captureFact,assertInheritance} from '../app/game/facts.mjs';
import {validateRoom,mergeAssetLibrary} from '../app/game/schema.mjs';
import {reviewPuzzle,puzzleTarget,puzzleHistoryEntry} from '../app/game/puzzle-quality.mjs';
import {puzzleFact,choiceRoom} from './helpers/puzzle-fixtures.mjs';
const url=new URL('../app/game/puzzle-synthesis.mjs',import.meta.url);
const synth=existsSync(url)?await import(url):{};

test('约束合成连续二十关有实质选择、多种机制和可继承的新事实',()=>{
  assert.equal(typeof synth.synthesizePuzzle,'function');
  let remembered=puzzleFact(),library={},history=[];
  const profiles=new Set(),mechanics=new Set(),strategies=new Set();
  const accepted=[];
  for(let index=1;index<=20;index++){
    const target=puzzleTarget({index,seed:781045,history});let result,lastError;
    for(let attempt=0;attempt<128;attempt++)try{
      const ctx={index,seed:781045,remembered,library,history,target,attempt};
      const plan=compilePuzzle(synth.synthesizePuzzle(ctx),ctx);
      const room=validateRoom({...plan.room,assets:synth.proceduralDrawings(plan.briefs,ctx)},{library:plan.library});
      const solution=findPlayableSolution(room,remembered);if(solution.status!=='solved')throw new Error(solution.status);
      const proof=reviewPuzzle(room,remembered,solution.actions,{history,target});
      assertInheritance(room,remembered);const end=replay(room,solution.actions,remembered).state;
      assert(!replay(room,solution.actions).state.won);
      result={room,solution,proof,end,brief:plan.brief};break;
    }catch(error){lastError=error.message;}
    assert(result,'Room '+index+' target '+target.tags.join('+')+' could not pass quality: '+lastError+'; prior='+JSON.stringify(accepted));
    const {room,proof,end,brief}=result;
    const next=room.memoryFacts.find(definition=>definition.type==='boolean'&&definition.field!==remembered.definition.field);
    assert.notEqual(end.values[next.field],room.fields[next.field].start);
    remembered=captureFact(room,end,next.id);library=mergeAssetLibrary(library,room.assets);
    history=[...history,puzzleHistoryEntry(proof,brief)].slice(-20);
    profiles.add(proof.tags.join('+'));mechanics.add(proof.mechanics);strategies.add(proof.strategy);
    accepted.push({index,profile:proof.tags.join('+'),ops:proof.minInteractions,choices:proof.decisions});
  }
  assert.equal(mechanics.size,20);assert(profiles.size>=4,JSON.stringify(accepted));
  assert(strategies.size>=8,JSON.stringify(accepted));
});

test('有限合成也能承接水电所有值及成立的假装置事实',()=>{
  const origin=choiceRoom(),initial=puzzleFact();
  const candidates=[initial,{...initial,value:0},...['water','power'].flatMap(field=>[0,1,2,3].map(value=>
    captureFact(origin,{...makeState(origin,initial),values:{...makeState(origin,initial).values,[field]:value}},'resource_'+field)))];
  for(const seed of [24681357,781045])for(const remembered of candidates){
    const target=puzzleTarget({index:1,seed});let accepted=false,lastError;
    for(let attempt=0;attempt<128;attempt++)try{
      const context={index:1,seed,remembered,library:{},history:[],target,attempt};
      const compiled=compilePuzzle(synth.synthesizePuzzle(context),context);
      const room=validateRoom({...compiled.room,assets:synth.proceduralDrawings(compiled.briefs,context)},{library:compiled.library});
      const solution=findSolution(room,remembered);if(solution.status!=='solved')throw new Error(solution.status);
      reviewPuzzle(room,remembered,solution.actions,{target});
      assert(!replay(room,solution.actions).state.won);accepted=true;break;
    }catch(error){lastError=error.message;}
    assert(accepted,remembered.definition.field+'='+remembered.value+': '+lastError);
  }
});
