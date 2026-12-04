// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Complete unused quotas of the four jobs. Cross-job drafts require explicit donors.
import assert from 'node:assert/strict';
import {readFile,writeFile,copyFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {createGenerationLogger} from '../app/server/generation-log.mjs';
import {generateRoom} from '../app/game/harness.mjs';
import {replay} from '../app/game/engine.mjs';
import {selectRepairDraft} from './helpers/model-evaluation.mjs';
async function auditLegacyTransfers(){
  const output=resolve('work/model-v012-eval'),reportPath=join(output,'report.json'),report=JSON.parse(await readFile(reportPath,'utf8'));
  const records=(await readFile(join(output,'generation-runs/runs.ndjson'),'utf8')).trim().split(/\r?\n/).map(JSON.parse);
  const artifacts=await Promise.all(report.jobs.map(job=>readFile(join(output,job.context+'-'+job.requestedThinking+'.json'),'utf8').then(JSON.parse)));
  await copyFile(reportPath,join(output,'report-before-provenance-audit.json'),1).catch(error=>{if(error.code!=='EEXIST')throw error});
  for(const [index,job] of report.jobs.entries())if(job.continuation){
    const artifact=artifacts[index];
    // Reconstruct the OLD selector for audit only; new requests never use it.
    const legacy=records.find(row=>row.index===artifact.request.index&&row.seed===artifact.request.seed&&row.programs?.some(p=>p.compiled));
    const donorIndex=artifacts.findIndex(a=>a.level.diagnosticId===legacy?.id);assert(donorIndex>=0,'Unknown legacy draft source');
    const selected=selectRepairDraft({recipient:job,artifact,records,donor:report.jobs[donorIndex],donorArtifact:artifacts[donorIndex]});
    const provenance={...selected.provenance,selection:'reconstructed-from-legacy-index-seed-selector'};
    job.continuation.draftProvenance=provenance;
    const path=join(output,job.context+'-'+job.requestedThinking+'-continuation.json'),result=JSON.parse(await readFile(path,'utf8'));
    await writeFile(path,JSON.stringify({...result,continuationProvenance:provenance},null,2));
  }
  report.provenanceAudit={newModelCalls:0,correction:'Both continuations transferred fast-initial drafts into the paired thinking jobs remaining quotas. This is not same-job thinking-draft repair.'};
  await writeFile(reportPath,JSON.stringify(report,null,2));console.log(JSON.stringify({newModelCalls:0,transfers:report.jobs.flatMap(j=>j.continuation?[j.continuation.draftProvenance]:[])}));
}
async function main(){
  if(process.argv.includes('--audit-only'))return auditLegacyTransfers();
  if(!process.argv.includes('--model'))throw Error('Use --model only for unused rounds of the authorized four jobs.');
  const path=process.argv.find(arg=>arg.startsWith('--env-file='))?.slice(11)??process.env.OSW_MODEL_ENV_FILE;
  if(!path)throw Error('An explicit environment file is required.');
  const env={...process.env,...parseEnv(await readFile(path,'utf8'))},endpoint=new URL(env.OSW_MODEL_URL);
  assert.equal(endpoint.origin,'https://api.deepseek.com');assert.equal(env.OSW_MODEL_NAME,'deepseek-flash');
  const output=resolve('work/model-v012-eval'),reportPath=join(output,'report.json'),report=JSON.parse(await readFile(reportPath,'utf8'));
  assert.equal(report.jobs.length,4);assert.equal(new Set(report.jobs.map(job=>job.context+'/'+job.requestedThinking)).size,4);
  const records=(await readFile(join(output,'generation-runs/runs.ndjson'),'utf8')).trim().split(/\r?\n/).map(line=>JSON.parse(line));
  const logger=createGenerationLogger({directory:join(output,'continuation-runs'),secrets:[env.OSW_MODEL_API_KEY].filter(Boolean)});
  const save=()=>writeFile(reportPath,JSON.stringify(report,null,2));
  for(const job of report.jobs){
    const used=job.continuation?.calls??{design:0,draw:0},remaining=4-job.calls.design-used.design;
    assert(remaining>=0);assert(job.calls.draw+used.draw<=2);
    if(remaining===0||job.continuation?.source==='model')continue;
    const artifact=JSON.parse(await readFile(join(output,job.context+'-'+job.requestedThinking+'.json'),'utf8'));
    const donorMode=process.argv.find(arg=>arg.startsWith('--transfer-from='))?.slice(16);
    const donor=donorMode?report.jobs.find(other=>other.context===job.context&&other.requestedThinking===donorMode):undefined;
    if(donorMode)assert(donor,'Explicit donor job not found');
    const donorArtifact=donor?JSON.parse(await readFile(join(output,donor.context+'-'+donor.requestedThinking+'.json'),'utf8')):undefined;
    const selected=selectRepairDraft({recipient:job,artifact,records,donor,donorArtifact}),seed=selected.program;
    const raw=modelFromEnvironment({...env,OSW_PUZZLE_THINKING:'disabled'}),calls={...used},started=performance.now();
    job.continuation={...(job.continuation??{}),phase:'bounded-fast-patch',calls,draftProvenance:selected.provenance,actualSettings:raw.puzzleSettings,status:'running'};await save();
    const provider={...raw,async planPuzzle(...args){assert(job.calls.design+calls.design<4,'Authorized per-job design quota exhausted');calls.design++;await save();return raw.planPuzzle(...args)},
      async draw(...args){assert(job.calls.draw+calls.draw<2,'Authorized per-job drawing quota exhausted');calls.draw++;await save();return raw.draw(...args)}};
    console.log(JSON.stringify({continue:job.context,originalThinking:job.requestedThinking,remainingDesignRounds:remaining,actualSettings:raw.puzzleSettings}));
    try{const level=await generateRoom(artifact.request,{provider,initialProgram:seed,designAttempts:remaining,onDiagnostic:logger});
      assert(replay(level.room,level.solution,artifact.request.remembered).state.won);
      Object.assign(job.continuation,{status:'complete',source:level.source,elapsedMs:Math.round(performance.now()-started),attempts:level.attempts,quality:level.quality});
      await writeFile(join(output,job.context+'-'+job.requestedThinking+'-continuation.json'),JSON.stringify({request:artifact.request,level,continuationProvenance:selected.provenance},null,2));
    }catch(error){Object.assign(job.continuation,{status:'failed',error:String(error.message).slice(0,900),elapsedMs:Math.round(performance.now()-started)});}
    await save();console.log(JSON.stringify({context:job.context,...job.continuation,calls:undefined,quality:undefined,attempts:undefined,totalCalls:{design:job.calls.design+calls.design,draw:job.calls.draw+calls.draw}}));
  }
  report.finalSummary={authorizedJobs:4,totalDesignCalls:report.jobs.reduce((n,job)=>n+job.calls.design+(job.continuation?.calls.design??0),0),
    totalDrawCalls:report.jobs.reduce((n,job)=>n+job.calls.draw+(job.continuation?.calls.draw??0),0),
    modelDeliveredAfterRepair:report.jobs.filter(job=>job.source==='model'||job.continuation?.source==='model').length};
  assert(report.finalSummary.totalDesignCalls<=16);assert(report.finalSummary.totalDrawCalls<=8);await save();console.log(JSON.stringify(report.finalSummary));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main().catch(error=>{console.error(error.message);process.exitCode=1});
