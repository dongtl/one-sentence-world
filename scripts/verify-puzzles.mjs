// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkDraft} from '../app/game/harness.mjs';
import {findSolution,replay} from '../app/game/engine.mjs';
import {captureFact,assertInheritance} from '../app/game/facts.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {mergeAssetLibrary} from '../app/game/schema.mjs';
import {puzzleHistoryEntry,reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {directorTarget} from '../app/game/director.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {createGenerationLogger} from '../app/server/generation-log.mjs';
import {createGameServer,loadOptionalEnvironment} from '../server.mjs';

export function inspectPuzzleLevel(level,request){
  assert.equal(level.qualityVersion,1);assert.equal(level.protocolVersion,2);
  assert(['model','offline'].includes(level.source));
  const checked=checkDraft(level.room,request.remembered,request.recent??[],
    {library:request.library??{},plan:{technique:'generated'},protocolVersion:2});
  assertInheritance(checked.room,request.remembered);assert.deepEqual(missingEnglish(checked.room),[]);
  const witness=replay(checked.room,level.solution,request.remembered);
  assert(witness.valid&&witness.state.won);assert(!replay(checked.room,level.solution).state.won);
  const quality=reviewPuzzle(checked.room,request.remembered,checked.solution,{history:request.history,target:directorTarget(request)});
  assert(checked.factProof.next);const nextFact=captureFact(checked.room,witness.state,checked.factProof.next.definitionId);
  assert.notEqual(nextFact.definition.subjectId,request.remembered.definition.subjectId);
  return {quality,nextFact,end:witness.state,signature:checked.signature};
}

// Descriptive only. A new map or route cannot pass a repeated rule set.
export function routeSample(room,solution){
  return {
    terrain:room.grid.join('/'),
    sites:room.objects.filter(o=>o.actions.length).map(o=>o.at.join(',')).sort().join('/'),
    walk:solution.filter(a=>a.type==='move').map(a=>a.dx<0?'L':a.dx>0?'R':a.dy<0?'U':'D').join('')
  };
}

export function summarizePuzzleChecks(results,{expected=20,model=false}={}){
  const accepted=results.filter(row=>row.passed);
  const routes=accepted.map(row=>row.route).filter(Boolean);
  const distinct=key=>new Set(routes.map(route=>route[key])).size;
  const modelAccepted=accepted.filter(row=>row.source==='model').length;
  const pairs=matches=>results.filter((row,i)=>i>0&&row.passed&&results[i-1].passed&&matches(results[i-1],row)).length;
  return {expected,delivered:accepted.length,complete:accepted.length===expected,modelRequested:model,
    modelAccepted,offlineAccepted:accepted.filter(row=>row.source==='offline').length,
    allModel:model&&accepted.length===expected&&modelAccepted===expected,
    mechanics:new Set(accepted.map(row=>row.quality.mechanics)).size,
    strategies:new Set(accepted.map(row=>row.quality.strategy)).size,
    interactionPatterns:new Set(accepted.map(row=>row.quality.pattern).filter(Boolean)).size,
    productionRooms:accepted.filter(row=>row.quality.productionChain).length,
    adjacentProduction:pairs((a,b)=>a.quality.productionChain&&b.quality.productionChain),
    adjacentTitles:pairs((a,b)=>a.title&&a.title===b.title),
    terrains:distinct('terrain'),stationSets:distinct('sites'),walks:distinct('walk'),
    meanWalkingTurns:routes.length?Number((routes.reduce((total,r)=>total+r.walk.length,0)/routes.length).toFixed(1)):null,
    profiles:[...new Set(accepted.map(row=>row.quality.tags.join('+')))],
    macroFamilies:[...new Set(accepted.map(row=>row.quality.family).filter(Boolean))],
    resetRequired:accepted.filter(row=>row.quality.resetRequired).length,
    minInteractions:accepted.length?Math.min(...accepted.map(row=>row.quality.minInteractions)):null,
    maxInteractions:accepted.length?Math.max(...accepted.map(row=>row.quality.minInteractions)):null,
    errors:results.filter(row=>!row.passed).map(row=>({index:row.index,error:row.error}))};
}

async function main(){
  const model=process.argv.includes('--model');
  const count=Number(process.argv.find(arg=>arg.startsWith('--count='))?.slice(8)??20);
  const seed=Number(process.argv.find(arg=>arg.startsWith('--seed='))?.slice(7)??781045);
  assert(Number.isInteger(count)&&count>=1&&count<=100);assert(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff);
  if(model)loadOptionalEnvironment(process.env.OSW_MODEL_ENV_FILE??fileURLToPath(new URL('../.env',import.meta.url)));
  const provider=model?modelFromEnvironment(process.env):null;
  if(model&&!provider)throw new Error('Configure a model in .env or OSW_MODEL_ENV_FILE.');
  const directory=resolve('work/puzzles-'+(model?'model':'offline'));await mkdir(directory,{recursive:true});
  const records=[],results=[];
  const logger=createGenerationLogger({directory:join(directory,'generation-runs'),secrets:[process.env.OSW_MODEL_API_KEY].filter(Boolean)});
  const server=createGameServer({provider,generationLogger:async record=>{records.push(record);return logger(record);}}).listen(0,'127.0.0.1');
  await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
  const tutorial=replay(greenhouse,findSolution(greenhouse,null,{withRestore:true}).actions).state;
  let remembered=captureFact(greenhouse,tutorial,'greenhouse_bloom'),library={},history=[],recent=[];
  async function save(){await writeFile(join(directory,'report.json'),JSON.stringify({model:provider?.modelName??null,seed,results,
    summary:summarizePuzzleChecks(results,{expected:count,model})},null,2)+'\n');}
  console.log(JSON.stringify({mode:model?'model':'offline',model:provider?.modelName??null,count,seed}));
  try{
    for(let index=1;index<=count;index++){
      const request={protocolVersion:2,qualityVersion:1,index,seed,remembered,library,history,recent},start=performance.now();
      const events=[];let row;
      try{
        const response=await fetch(base+'/api/next',{method:'POST',headers:{'content-type':'application/json',accept:'application/x-ndjson'},
          body:JSON.stringify(request),signal:AbortSignal.timeout(66000)});
        if(!response.ok)throw new Error((await response.json()).error??'Generation request failed');
        let level,buffer='';
        for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
          buffer+=chunk;let end;
          while((end=buffer.indexOf('\n'))>=0){const message=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);
            if(message.type==='result')level=message.level;
            if(message.type==='error')throw new Error(message.error);
            if(message.type==='progress'){events.push(message.event);if(message.event.status==='rejected')
              console.log(JSON.stringify({index,rejected:message.event.stage,reason:message.event.detail}));}
          }
        }
        if(!level)throw new Error('No delivered level.');
        const proof=inspectPuzzleLevel(level,request);
        row={index,passed:true,source:level.source,model:level.provenance?.model??null,title:level.room.title,
          quality:proof.quality,route:routeSample(level.room,level.solution),brief:level.brief,attempts:level.attempts,diagnosticId:level.diagnosticId,durationMs:Math.round(performance.now()-start)};
        await writeFile(join(directory,'room-'+String(index).padStart(2,'0')+'.json'),JSON.stringify({request,level,events},null,2)+'\n');
        remembered=proof.nextFact;library=mergeAssetLibrary(library,level.room.assets);
        history=[...history,puzzleHistoryEntry(proof.quality,level.brief)].slice(-20);recent=[...recent,proof.signature].slice(-6);
      }catch(error){row={index,passed:false,error:error.message,durationMs:Math.round(performance.now()-start)};}
      results.push(row);await save();
      console.log(JSON.stringify({index,passed:row.passed,source:row.source,title:row.title,profile:row.quality?.tags,
        interactions:row.quality?.minInteractions,choices:row.quality?.decisions,family:row.quality?.family,resetRequired:row.quality?.resetRequired,durationMs:row.durationMs,error:row.error}));
      if(!row.passed)break;
    }
  }finally{await new Promise(done=>server.close(done));}
  const summary=summarizePuzzleChecks(results,{expected:count,model});
  await save();console.log(JSON.stringify(summary));
  if(!summary.complete||(!model&&count>=20&&(summary.profiles.length<4||summary.mechanics<20||summary.strategies<8||summary.macroFamilies.length<4||summary.resetRequired<1))||
    (process.argv.includes('--require-model')&&!summary.allModel))process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main().catch(error=>{console.error(error.message);process.exitCode=1;});
