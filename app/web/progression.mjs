// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {makeState, replay} from '../game/engine.mjs';
import {assertInheritance,captureFact} from '../game/facts.mjs';
import {checkDraft} from '../game/harness.mjs';
import {generationPlan} from '../game/rooms.mjs';
import {mergeAssetLibrary, validateCarriedFact} from '../game/schema.mjs';
import {deviceKey,reserveKey,readPuzzleHistory,reviewPuzzle,puzzleHistoryEntry} from '../game/puzzle-quality.mjs';
import {checkProposal} from '../game/check-proposal.mjs';
import {validateRoom} from '../game/schema.mjs';
import {projectProgram,projectVerification} from '../game/diagnostic-data.mjs';
import {normalizeDirector,readDirectorContract,directorTarget,reserveOffer,resourceRoute} from '../game/director.mjs';
const stable=value=>JSON.stringify(value,(_,item)=>item&&typeof item==='object'&&!Array.isArray(item)?
  Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);

export function pairedExit(run){
  return run.current.won&&run.room.technique==='generated'&&run.startFact?.definition?.type==='boolean'&&
    run.room.memoryFacts?.filter(d=>d.type==='boolean').length===2&&run.puzzleHistory?.length>0;
}

// Rebuild roles from the current room on every exit, including old saves
// and demos with a passive inherited device. Do not persist the hint.
export function choiceHistory(run,fact,mode){
  const rows=readPuzzleHistory(run.puzzleHistory);
  for(const row of rows)delete row.deviceChoice;
  if(!rows.length||mode!=='auto'||!run.current.won||fact?.sourceRoomId!==run.room.id)return rows;
  const latest=rows.at(-1),index=run.index+1;
  if(pairedExit(run)){
    if(fact.definition.type==='boolean'){
      const role=run.startFact.definition.id===fact.definition.id?'older':'earned';
      latest.deviceChoice={role,key:deviceKey(fact),index};
    }else if(index>3||(!run.verification?.quality?.prism&&!run.verification?.quality?.bloomRoute)){
      latest.deviceChoice={role:'reserve',key:reserveKey(fact),index};
      if(!reserveOffer(fact,rows,index))delete latest.deviceChoice;
    }
  }else if(run.room.technique==='generated'&&fact.definition.type==='boolean'&&
      run.room.memoryFacts?.filter(d=>d.type==='boolean').length===1){
    // Compare locally. Only the selected object and a one-use role travel
    // to generation. Its alternative job can be derived from history.
    const ordinary=directorTarget({remembered:fact,seed:run.seed,index,history:rows,director:{version:1,mode}});
    if(!ordinary.factRoute){
      const route=resourceRoute(captureFact(run.room,run.current,'resource_water'),rows);
      if((route==='reset'||route==='spatial')&&ordinary.tags.includes(route))
        latest.deviceChoice={role:'alternate',key:deviceKey(fact),index};
    }
  }
  return rows;
}

export async function advanceRun(run, request, {generateRemote, generateOffline, onProgress,signal} = {}) {
  if(request.generationMode!=null&&!['ai','offline'].includes(request.generationMode))throw new Error('生成方式无效');
  signal?.throwIfAborted();
  if (!run.current.won || request.protocolVersion !== 2 || request.index !== run.index + 1 ||
      request.index > 1000000 || request.seed !== run.seed ||
      (request.qualityVersion!=null&&request.qualityVersion!==1)) throw new Error('关卡切换请求无效');
  const fact = validateCarriedFact(request.remembered);
  const binding = assertInheritance(run.room, fact);
  if (fact.version !== 2 || run.current.values[binding.field] !== fact.value) throw new Error('这条事实还没有成立');
  const library = fact.subject?.recipe ? mergeAssetLibrary(run.assetLibrary, {[fact.subject.kind]: fact.subject.recipe}) : run.assetLibrary;
  const body = {protocolVersion: 2,index: request.index,seed: run.seed,remembered: fact,
    ...(request.generationMode!=null?{generationMode:request.generationMode}:{}),
    recent: [...run.recent],library: structuredClone(library),...(request.qualityVersion===1?
      {qualityVersion:1,history:choiceHistory(run,fact,request.director?.mode),...(request.director!=null?{director:normalizeDirector(request.director)}:{})}:{})};
  const target=body.qualityVersion===1?directorTarget(body):null;
  const plan = target?{technique:'generated',requireMemory:Boolean(target.factRoute)}:generationPlan(body);
  function checkedLevel(result, offline) {
    signal?.throwIfAborted();
    if (!result || !['model','offline'].includes(result.source) || result.protocolVersion !== 2) throw new Error('生成结果未通过本地复核，请重试');
    const checked = checkDraft(result.room, fact, body.recent, {library,plan,protocolVersion: 2});
    const witness = replay(checked.room, result.solution, fact);
    if (!witness.valid || !witness.state.won) throw new Error('生成结果未通过本地复核，请重试');
    let quality,boundPlan;
    if(body.qualityVersion===1){
      if(result.provenance?.source!==result.source||(offline&&result.source!=='offline')||
        (result.source==='model'?typeof result.provenance.model!=='string'||!result.provenance.model.trim():result.provenance.model!=null))
        throw new Error('生成结果未通过本地复核，请重试');
      const context={...body,remembered:fact,target,library};
      boundPlan=checkProposal(result.design,context);
      const boundRoom=validateRoom({...boundPlan.room,assets:checked.room.assets},{library});
      if(stable(boundRoom)!==stable(checked.room)||stable(boundPlan.brief)!==stable(result.brief))throw new Error('生成结果未通过本地复核，请重试');
      if(result.qualityVersion!==1||!['title','goal','challenge'].every(key=>
        ['zh','en'].every(locale=>typeof result.brief?.[key]?.[locale]==='string'&&result.brief[key][locale].trim()&&
          result.brief[key][locale].length<=640&&(locale!=='en'||!/[\u3400-\u9fff]/u.test(result.brief[key][locale])))))
        throw new Error('生成结果未通过本地复核，请重试');
      if(body.director&&stable(readDirectorContract(result.director))!==stable(readDirectorContract(body.director)))throw new Error('生成关卡未兑现所选挑战要求');
      quality=reviewPuzzle(checked.room,fact,checked.solution,{history:body.history,target});
    }
    const source = offline ? 'offline' : result.source;
    return {...result,...checked,...(quality?{qualityVersion:1,quality,brief:boundPlan.brief,design:projectProgram(boundPlan.program)}:{}),source,provenance: {source,
      promptVersion:result.provenance?.promptVersion,
      model: source === 'model' ? result.provenance?.model ?? null : null}};
  }
  let level,received=false;
  if(body.generationMode==='offline'){
    level=checkedLevel(await generateOffline(structuredClone(body),onProgress),true);
  }else try {
    const candidate=await generateRemote(structuredClone(body),onProgress);
    received=true;
    level = checkedLevel(candidate, false);
  } catch (remoteError) {
    signal?.throwIfAborted();
    const bypass=['memory-bypass','memory-not-causal'].includes(remoteError?.evidence?.reason);
    const [detail,detailEn]=!received
      ? ['连接中断，正在准备内置关卡。','Connection interrupted. Preparing an offline room.']
      : bypass
        ? ['本地复核发现无需记忆也能通关，正在换用内置关卡。','Local replay found a win without the memory. Preparing an offline room.']
        : ['返回的关卡未通过本地复核，正在换用内置关卡。','The proposed room failed local validation. Preparing an offline room.'];
    const recovery={stage:'fallback',status:'running',detail,detailEn};
    onProgress?.({...recovery});
    signal?.throwIfAborted();
    try { level = checkedLevel(await generateOffline(structuredClone(body), onProgress), true); }
    catch (offlineError) { signal?.throwIfAborted();throw new AggregateError([remoteError,offlineError], '暂时无法生成下一关，本关进度仍保留。'); }
    // Retain only our own notice and the verified replacement's timeline.
    level.collaboration=[recovery,...(level.collaboration??[])].map((event,i)=>({...event,seq:i+1}));
  }
  signal?.throwIfAborted();
  const room = level.room;
  const nextRun = {...run,formatVersion: 2,room,index: body.index,current: makeState(room, fact),
    startFact: fact,entryPhrase: typeof request.phrase === 'string' ? request.phrase.slice(0,120) : '',latestPhrase: '',
    greenhouseExit: run.index === 0 ? structuredClone({state: run.current,phrase: run.latestPhrase,resetRecord: run.resetRecord}) : null,
    resetRecord: null,undoHistory:[],assetLibrary: mergeAssetLibrary(run.assetLibrary, room.assets),
    recent: [...run.recent,level.signature].filter(value => typeof value === 'string' && value.length < 5200).slice(-6),
    puzzleHistory: body.qualityVersion===1?[...choiceHistory(run),puzzleHistoryEntry(level.quality,level.brief,room,fact)].slice(-20):readPuzzleHistory(run.puzzleHistory),
    verification: {attempts: Array.isArray(level.attempts) ? level.attempts : [],impact: level.impact,
      assetProof: level.assetProof,factProof: level.factProof,source: level.source,provenance: level.provenance,
      collaboration: level.collaboration ?? [],...(body.qualityVersion===1?{
        qualityVersion:1,quality:level.quality,brief:level.brief,design:level.design,...(body.director?{director:readDirectorContract(body.director)}:{}),
        factRoute:target.factRoute,reserve:target.reserve,diagnosticId:level.diagnosticId??null,diagnosticSaved:level.diagnosticSaved??null}:{} )}};
  if(body.qualityVersion===1)nextRun.verification=projectVerification(nextRun.verification);
  return {nextRun,level};
}
