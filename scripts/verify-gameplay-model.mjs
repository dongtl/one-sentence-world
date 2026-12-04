// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Explicit four-job configured-model comparison; never invoked by unit tests.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {once} from 'node:events';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {createGameServer} from '../server.mjs';
import {createGenerationLogger} from '../app/server/generation-log.mjs';
import {greenhouse} from '../app/game/rooms.mjs';
import {captureFact} from '../app/game/facts.mjs';
import {findSolution,replay} from '../app/game/engine.mjs';
import {checkDraft} from '../app/game/harness.mjs';
import {reviewPuzzle} from '../app/game/puzzle-quality.mjs';
import {directorTarget} from '../app/game/director.mjs';

async function main(){
  if(!process.argv.includes('--model'))throw Error('Use --model to run the four real generation jobs.');
  const path=process.argv.find(arg=>arg.startsWith('--env-file='))?.slice(11)??process.env.OSW_MODEL_ENV_FILE??fileURLToPath(new URL('../.env',import.meta.url));
  const env={...process.env,...parseEnv(await readFile(path,'utf8'))},output=resolve('work/model-v012-eval');await mkdir(output,{recursive:true});
  const won=replay(greenhouse,findSolution(greenhouse,null,{withRestore:true}).actions).state;
  const contexts=[{name:'bloom-exchange',index:1,seed:781045,remembered:captureFact(greenhouse,won,'greenhouse_bloom'),director:{version:1,mode:'auto'}},
    {name:'full-water-reset',index:2,seed:37,remembered:captureFact(greenhouse,won,'resource_water'),director:{version:1,mode:'reset'}}];
  const rows=[],logger=createGenerationLogger({directory:join(output,'generation-runs'),secrets:[env.OSW_MODEL_API_KEY].filter(Boolean)});
  async function save(){await writeFile(join(output,'report.json'),JSON.stringify({jobs:rows,summary:['disabled','enabled'].map(mode=>{
    const jobs=rows.filter(row=>row.requestedThinking===mode);return {requestedThinking:mode,total:jobs.length,modelDelivered:jobs.filter(row=>row.source==='model').length,
      offlineDelivered:jobs.filter(row=>row.source==='offline').length,failed:jobs.filter(row=>row.error).length,elapsedMs:jobs.map(row=>row.elapsedMs)};})},null,2));}
  for(const context of contexts)for(const thinking of ['disabled','enabled']){
    const raw=modelFromEnvironment({...env,OSW_PUZZLE_THINKING:thinking});if(!raw)throw Error('Configure model URL and name.');
    const calls={design:0,draw:0},provider={...raw,async planPuzzle(...args){calls.design++;return raw.planPuzzle(...args)},async draw(...args){calls.draw++;return raw.draw(...args)}};
    const server=createGameServer({provider,generationLogger:logger}).listen(0,'127.0.0.1');await once(server,'listening');
    const started=performance.now(),request={protocolVersion:2,qualityVersion:1,...context};delete request.name;
    console.log(JSON.stringify({begin:context.name,requestedThinking:thinking,actualSettings:raw.puzzleSettings}));let row;
    try{
      const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/next',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(68000)});
      if(!response.ok)throw Error((await response.json()).error??'Generation failed');const level=await response.json();
      const checked=checkDraft(level.room,request.remembered,[],{protocolVersion:2,plan:{technique:'generated'}});
      assert(replay(level.room,level.solution,request.remembered).state.won);
      const quality=reviewPuzzle(level.room,request.remembered,checked.solution,{target:directorTarget(request)});
      row={context:context.name,requestedThinking:thinking,actualSettings:raw.puzzleSettings,model:raw.modelName,source:level.source,
        provenance:level.provenance,elapsedMs:Math.round(performance.now()-started),calls,quality,attempts:level.attempts};
      await writeFile(join(output,context.name+'-'+thinking+'.json'),JSON.stringify({request,level},null,2));
    }catch(error){row={context:context.name,requestedThinking:thinking,actualSettings:raw.puzzleSettings,model:raw.modelName,elapsedMs:Math.round(performance.now()-started),calls,error:String(error.message).slice(0,900)};}
    finally{server.closeAllConnections();await new Promise(done=>server.close(done));}
    rows.push(row);await save();console.log(JSON.stringify({context:row.context,requestedThinking:thinking,source:row.source,calls,elapsedMs:row.elapsedMs,error:row.error}));
  }
  if(rows.length!==4||rows.some(row=>row.error))process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main().catch(error=>{console.error(error.message);process.exitCode=1});
