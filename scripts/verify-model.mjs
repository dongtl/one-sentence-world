// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {findSolution,replay} from '../app/game/engine.mjs';
import {assertInheritance,captureFact} from '../app/game/facts.mjs';
import {checkDraft,mechanicalSignature} from '../app/game/harness.mjs';
import {buildDraft,generationPlan,greenhouse} from '../app/game/rooms.mjs';
import {buildGenericDraft} from '../app/game/generic-rooms.mjs';
import {missingEnglish} from '../app/game/i18n.mjs';
import {validateRoom} from '../app/game/schema.mjs';
import {modelFromEnvironment} from '../app/server/provider.mjs';
import {createGameServer} from '../server.mjs';

const TYPES=['water','power','flower'];
const REQUIRED=['replay','counterfactual','english','identity','rules','next','newArt','stages','novelty'];

export function summarizeModelChecks(results) {
  const missingTypes=TYPES.filter(type=>!results.some(result=>result.factType===type&&result.source==='model'&&
    REQUIRED.every(key=>result.checks?.[key]===true)));
  return {passed:missingTypes.length===0,missingTypes};
}

// Recompute witnesses; neither success labels nor a supplied FactProof count as evidence.
export function inspectModelLevel(level,request) {
  const checks=Object.fromEntries(REQUIRED.map(key=>[key,false]));
  const errors=[];let room,checked;
  try { room=validateRoom(level.room,{library:request.library??{}}); }
  catch(error){errors.push(error.message)}
  if(room){
    try {assertInheritance(room,request.remembered);checks.identity=true}catch(error){errors.push(error.message)}
    checks.english=missingEnglish(room).length===0;
    try {const witness=replay(room,level.solution,request.remembered);
      checks.replay=witness.valid&&witness.state.won;
      const removed=replay(room,level.solution);checks.counterfactual=!(removed.valid&&removed.state.won);
    }catch(error){errors.push(error.message)}
    try {
      checked=checkDraft(room,request.remembered,request.recent??[],{protocolVersion:2,
        library:request.library??{},plan:generationPlan(request)});
      const plan=generationPlan(request);
      const reference=plan.generic ? buildGenericDraft(request) : buildDraft({...request,
        remembered:{field:request.remembered.definition.field,value:request.remembered.value},attempt:0});
      checks.novelty=level.source!=='model'||mechanicalSignature(room)!==mechanicalSignature(validateRoom(reference));
      checks.rules=level.protocolVersion===2;
      checks.next=request.factType!=='flower'||Boolean(checked.factProof.next);
      checks.newArt=request.factType==='power'||checked.assetProof.some(asset=>asset.mode==='new'&&
        (request.factType==='flower'||asset.opensCrossing));
    }catch(error){errors.push(error.message)}
  }
  const completed=stage=>level.collaboration?.some(event=>event.stage===stage&&event.status==='accepted');
  checks.stages=['design','rules','publish'].every(completed)&&
    (request.factType==='power'||completed('asset'));
  return {seed:request.seed,factType:request.factType,source:level.source,model:level.provenance?.model??null,
    checks,errors,room:room?.title,moves:checked?.impact.moves,baselineMoves:checked?.impact.baselineMoves,
    next:checked?.factProof.next??null,newArt:checked?.assetProof.filter(proof=>proof.mode==='new')??[],
    attempts:(level.attempts??[]).map(({source,accepted,reason})=>({source,accepted,reason}))};
}

async function verifyCase(base,body,factType,onArtifact) {
  const started=performance.now();let level;const events=[];
  try {
    const response=await fetch(base+'/api/next',{method:'POST',headers:{'content-type':'application/json',accept:'application/x-ndjson'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(65000)});
    if(!response.ok)throw new Error((await response.json()).error??'Generation request failed');
    let result,buffer='';
    for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
      buffer+=chunk;let end;
      while((end=buffer.indexOf('\n'))>=0){const message=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);
        if(message.type==='result')result=message.level;
        if(message.type==='error')throw new Error(message.error);
        if(message.type==='progress')events.push(message.event);
      }
    }
    if(!result)throw new Error('No validated result received');
    onArtifact?.({request:body,level:result});
    level=inspectModelLevel(result,{...body,factType});
  }catch(error){level={seed:body.seed,factType,source:'error',checks:{},errors:[error.message]}}
  return {...level,rejections:events.filter(event=>event.status==='rejected').map(({stage,attempt,detail,elapsedMs})=>({stage,attempt,detail,elapsedMs})),
    durationMs:Math.round(performance.now()-started)};
}

async function main() {
  const envPath=process.env.OSW_MODEL_ENV_FILE??fileURLToPath(new URL('../.env',import.meta.url));
  if(existsSync(envPath))process.loadEnvFile(envPath);
  const provider=modelFromEnvironment(process.env);
  if(!provider)throw new Error('Configure OSW_MODEL_URL and OSW_MODEL_NAME in the environment or OSW_MODEL_ENV_FILE.');
  const designAttempts=[];
  const design=provider.design.bind(provider);
  provider.design=async(context,signal)=>{
    const output=await design(context,signal);
    designAttempts.push({seed:context.seed,factType:context.remembered.definition?.type??context.remembered.field,
      attempt:context.attempt,mode:output.proposalMode??'room',feedback:context.feedback,grid:output.room?.grid,
      objects:output.room?.objects?.map(({id,kind,at})=>({id,kind,at})),briefKinds:Object.keys(output.briefs??{})});
    return output;
  };
  const won=replay(greenhouse,findSolution(greenhouse,null,{withRestore:true}).actions).state;
  const cases=[781045,24681357].flatMap(seed=>TYPES.map(factType=>({factType,body:{protocolVersion:2,index:1,seed,
    remembered:captureFact(greenhouse,won,factType==='flower'?'greenhouse_bloom':'resource_'+factType)}})));
  const server=createGameServer({provider}).listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  console.log('Model: '+provider.modelName+' | 6 requests | max concurrency 2');
  const results=new Array(cases.length),artifacts=[];let cursor=0;
  try {
    await Promise.all(Array.from({length:2},async()=>{
      while(cursor<cases.length){const index=cursor++;const {body,factType}=cases[index];
        results[index]=await verifyCase(base,body,factType,artifact=>artifacts.push(artifact));console.log(JSON.stringify(results[index]));}
    }));
  }finally{await new Promise(resolve=>server.close(resolve))}
  const summary=summarizeModelChecks(results);
  await mkdir('work',{recursive:true});
  await writeFile('work/model-checks-v070.json',JSON.stringify({model:provider.modelName,results,designAttempts,...summary},null,2)+'\n');
  await writeFile('work/model-artifacts-v070.json',JSON.stringify(artifacts,null,2)+'\n');
  console.log(JSON.stringify(summary));
  if(!summary.passed)process.exitCode=1;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  await main().catch(error=>{console.error(error.message);process.exitCode=1});
}
