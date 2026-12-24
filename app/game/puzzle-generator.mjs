// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {generateWithTeam} from './generation-team.mjs';
import {compilePuzzle} from './puzzle-program.mjs';
import {expandMagnet} from './puzzle-magnet.mjs';
import {expandStarPlate} from './puzzle-plate.mjs';
import {expandShift} from './puzzle-shift.mjs';
import {expandLifts} from './puzzle-lifts.mjs';
import {expandYard} from './puzzle-yard.mjs';
import {expandSkyline} from './puzzle-skyline.mjs';
import {expandFreight} from './puzzle-freight.mjs';
import {expandPlotter} from './puzzle-plotter.mjs';
import {checkProposal} from './check-proposal.mjs';
import {expandHourglass} from './puzzle-hourglass.mjs';
import {expandComet} from './puzzle-comet.mjs';
import {expandConvoy} from './puzzle-convoy.mjs';
import {expandSkyRelay} from './puzzle-sky.mjs';
import {synthesizePuzzle,synthesizeAlternative,proceduralDrawings} from './puzzle-synthesis.mjs';
import {readPuzzleHistory,reviewPuzzle,puzzleFailureReport,visitStructure} from './puzzle-quality.mjs';
import {validateRoom} from './schema.mjs';
import {normalizeDirector,readDirectorContract,directorTarget} from './director.mjs';
import {makeState} from './engine.mjs';
import {expandProgramPatch,engineRepairEvidence} from './puzzle-repair.mjs';

export async function generatePuzzleRoom(request,{provider,onProgress,signal,onDiagnostic,diagnosticId,initialProgram,designAttempts=4}={},checks) {
  if(!Number.isInteger(designAttempts)||designAttempts<1||designAttempts>4)throw Error('设计尝试次数必须为一至四次');
  const {index,seed,remembered,library={},recent=[]}=request;
  const director=normalizeDirector(request.director);
  const history=readPuzzleHistory(request.history),target=directorTarget({index,seed,remembered,history,director:request.director});
  const context={index,seed,remembered,library,history,target,director};
  const designContract=target.tags.includes('reset')&&!target.preferResetFork&&!target.usesBloom&&!target.crossing?{...engineRepairEvidence({program:null,plan:null,fact:remembered,target,
    error:{message:'Build the required reset around an explicit recovery budget.',quality:{tags:[]}}}),kind:'design-contract'}:null;
  const collaboration=[],attempts=[],programs=[],searchFailures=[];
  const started=performance.now();let current,delivered,failure;
  function emit(event){const stamped={...event,seq:collaboration.length+1,elapsedMs:Math.round(performance.now()-started)};
    collaboration.push(stamped);onProgress?.(stamped);}
  function inspect(room,plan,report=true){
    // Before drawing, a new object's brief only carries its role. A legal
    // device reset needs a complete recipe. Supply one for the dry run only.
    // The team still validates the artist's own drawing and reruns inspect.
    if(Object.keys(plan.briefs).some(kind=>!room.assets[kind]?.idle)){
      room=validateRoom({...room,assets:proceduralDrawings(plan.briefs,context)},{library:plan.library});
    }
    let base;
    try{base=checks.reviewRules(room,Boolean(target.factRoute));}catch(error){
      if(error.evidence?.reason==='memory-bypass'){
        const keys=new Map(room.objects.filter(o=>o.actions.length).map((o,i)=>[o.id,plan.program.devices[i].key]));
        for(const step of error.evidence.withoutMemory.route)if(step.device)step.device=keys.get(step.device);
      }
      if(report&&error.message.includes('找不到通关路径')){
        const evidence=puzzleFailureReport(room,remembered),aliases=new Map(Object.entries(plan.aliases??{}).map(([a,id])=>[id,a]));
        const values=v=>Object.fromEntries(Object.entries(v).map(([id,value])=>[aliases.get(id)??id,value]));
        const report={...evidence,initialValues:values(makeState(room,remembered).values),
          closestExitValues:values(evidence.closestExitValues),unmetExit:evidence.unmetExit.map(([id,op,v])=>[aliases.get(id)??id,op,v])};
        error.evidence={kind:'rules',reason:'unreachable',...report};
        error.message+=' Engine reachable: '+JSON.stringify(report)+
          '. Values use your program aliases. Repair resource balance, dependencies or timer travel; never bypass memory.';
      }
      if(report&&error.message.includes('同一条解法仍然有效')){error.evidence={kind:'rules',reason:'memory-not-causal',message:'Counterfactual replay wins without the carried fact.'};error.message+=' Counterfactual replay also wins. Require memory = carried.value on a mandatory progress operation and remove bypasses.';}
      throw error;
    }
    if(report)emit({stage:'quality',status:'running',detail:'分析可达状态、选择后果与近期机制',detailEn:'Analyze reachable states, consequential choices, and recent mechanics.'});
    try{
      const quality=reviewPuzzle(room,remembered,base.solution,{history,target});
      if(report)emit({stage:'quality',status:'accepted',detail:'至少 '+quality.minInteractions+' 次必要交互，找到 '+quality.decisions+' 处有后果的选择',
        detailEn:'Verified at least '+quality.minInteractions+' interactions and '+quality.decisions+' consequential choice states.'});
      return {...base,qualityVersion:1,quality,brief:plan.brief,design:plan.program};
    }catch(error){
      error.stage='quality';
      if(report&&error.quality)error.message+=' Engine measured: '+JSON.stringify({minInteractions:error.quality.minInteractions,
        choices:error.quality.decisions,tags:error.quality.tags,required:target})+'. Revise actual operations to meet the missing target; changing names or prose will not help.';
      throw error;
    }
  }
  function finish(level,source){
    attempts.push({source,accepted:true,reason:source==='model'?'模型规则与玩法验收通过':'内置程序与玩法验收通过'});
    delivered={...level,source,protocolVersion:2,qualityVersion:1,attempts,collaboration,diagnosticId:diagnosticId??null,
      ...(request.director?{director:readDirectorContract(director)}:{}),
      provenance:{source,model:source==='model'?String(provider?.modelName??'custom-provider'):null,promptVersion:'puzzle-director-v38'}};
    return delivered;
  }
  try{
    signal?.throwIfAborted();
    if(provider){
      if(typeof provider.planPuzzle==='function'&&typeof provider.draw==='function'){
        const timeout=AbortSignal.timeout(52000),deadline=signal?AbortSignal.any([signal,timeout]):timeout;
        let previous=initialProgram?structuredClone(initialProgram):null,lastEvidence=null,seedFeedback=null;
        if(previous){try{current=compilePuzzle(previous,context);const checked=inspect(current.room,current,false);lastEvidence={kind:'retained-draft',message:'Keep the verified rules valid while revising.',measured:checked.quality};}
          catch(error){seedFeedback=String(error.message).slice(0,900);lastEvidence=engineRepairEvidence({program:previous,plan:current,fact:remembered,target,error});}}
        const adapter={async design({attempt,feedback},activeSignal){
          // Reset guidance starts with synthetic empty tags. A real bypass
          // precedes quality scoring, so keep those tags out of its evidence.
          const feedbackEvidence=designContract&&lastEvidence?.reason!=='memory-bypass'
            ?{...designContract,...lastEvidence}:lastEvidence;
          const proposal=await provider.planPuzzle({...context,attempt,feedback:feedback??seedFeedback,
            feedbackEvidence,previous},activeSignal);
          const program=proposal&&Object.hasOwn(proposal,'plotter')?expandPlotter(proposal,context):
            proposal&&Object.hasOwn(proposal,'freight')?expandFreight(proposal,context):
            proposal&&Object.hasOwn(proposal,'skyline')?expandSkyline(proposal,context):
            proposal&&Object.hasOwn(proposal,'yard')?expandYard(proposal,context):
            proposal&&Object.hasOwn(proposal,'hourglass')?expandHourglass(proposal,context):
            proposal&&Object.hasOwn(proposal,'comet')?expandComet(proposal,context):
            proposal&&Object.hasOwn(proposal,'twinLifts')?expandLifts(proposal,context):
            proposal&&Object.hasOwn(proposal,'tramShift')?expandShift(proposal,context):
            proposal&&Object.hasOwn(proposal,'canalConvoy')?expandConvoy(proposal,context):
            proposal&&Object.hasOwn(proposal,'magnetYard')?expandMagnet(proposal,context):
            proposal&&Object.hasOwn(proposal,'starPlate')?expandStarPlate(proposal,context):
            proposal&&Object.hasOwn(proposal,'skyRelay')?expandSkyRelay(proposal,context):
            expandProgramPatch(proposal,previous);
          previous=program;const artifact={attempt:attempt+1,program};programs.push(artifact);
          try{current=checkProposal(program,context);artifact.compiled=true;
            const {assets,...room}=current.room;return {room,briefs:current.briefs};
          }catch(error){artifact.rejection=String(error.message).slice(0,190);lastEvidence={kind:'compile',message:String(error.message).slice(0,1200),revision:attempt+1};throw error;}
        },draw:(brief,activeSignal)=>provider.draw(brief,activeSignal)};
        try{
          const level=await generateWithTeam({protocolVersion:2,index,seed,remembered,library,recent,history,plan:{...target,qualityVersion:1}},
            {provider:adapter,emit,signal:deadline,designAttempts,checkDrawing:checks.checkDrawing,
              reviewRules:room=>{try{return inspect(room,current);}catch(error){
                lastEvidence=engineRepairEvidence({program:previous,plan:current,fact:remembered,target,error});
                if(programs.length)programs.at(-1).rejection=String(error.message).slice(0,190);throw error;}}});
          return finish(level,'model');
        }catch(error){attempts.push({source:'model',accepted:false,reason:String(error.message||error).slice(0,190)});}
      }else attempts.push({source:'model',accepted:false,reason:'此服务未提供新规则程序设计接口'});
      signal?.throwIfAborted();
      emit({stage:'fallback',status:'running',detail:'模型未能交付合格挑战，尝试内置规则合成',detailEn:'The model did not deliver an accepted challenge. Trying procedural rule synthesis.'});
    }
    emit({stage:'design',status:'running',detail:'内置合成器组合资源、顺序、换向和计时规则',detailEn:'Procedural synthesis composes resource, ordering, routing, and timing rules.'});
    const previous=history.at(-1);
    const visits=target.factRoute&&visitStructure(previous?.pattern);
    // A return to the observatory and a linear tuning job have different
    // visit patterns, yet both make the player start again after one move.
    const separateResets=request.director?.mode==='auto'&&remembered.definition.field==='power'&&
      (target.factRoute==='timed'||target.avoidSwitchLoop)&&visits?.reset&&!target.reserve&&!target.usesPulse;
    const limit=128;
    let first,selected,alternatives=0;
    for(let attempt=0;attempt<limit;attempt++){
      // Late success on one grammar can skip every compact layout of
      // the other. Try the base and exchange versions of the compact
      // layout if both regular alternatives failed after a late success.
      const compact=separateResets&&first?.number>1&&alternatives>=2&&alternatives<4;
      if(alternatives>=2&&!compact)break;
      signal?.throwIfAborted();
      let candidate;
      try{
        const trial={...context,attempt:compact?1:attempt};
        if(first)alternatives++;
        const variant=compact?alternatives-2:alternatives;
        const program=first?synthesizeAlternative(trial,visits,variant):synthesizePuzzle(trial);
        const plan=compilePuzzle(program,context);
        const assets=proceduralDrawings(plan.briefs,trial);
        const room=validateRoom({...plan.room,assets},{library:plan.library});
        const level=inspect(room,plan,false);
        // Rejected rules are not published art. Check each candidate against the
        // accepted catalogue and its own drawings, not previous failed samples.
        const checkDrawing=checks.newDrawingCheck();
        for(const [kind,recipe] of Object.entries(assets))checkDrawing(kind,recipe);
        candidate={plan,level,number:attempt+1};
      }catch(error){
        signal?.throwIfAborted();
        searchFailures.push({attempt:attempt+1,reason:String(error.message||error).slice(0,190)});
        continue;
      }
      const {quality,brief}=candidate.level;
      const next=visits&&visitStructure(quality.pattern);
      const sameTitle=brief.title.en===previous?.title;
      const alike=next&&next.reset===visits.reset&&next.returnVisit===visits.returnVisit;
      const consecutive=separateResets&&quality.resetRequired;
      if(!first&&(consecutive||alike&&(quality.pattern===previous.pattern||sameTitle))&&candidate.number<limit){
        first=candidate;
        emit({stage:'quality',status:'running',
          detail:consecutive?'连续两关都要重置。正在比较其他方案。':sameTitle?'与上一关同名，解法也相似。正在比较其他方案。':'设备访问顺序与上一关相同。正在比较其他方案。',
          detailEn:consecutive?'Both rooms require a reset. Comparing alternatives.':sameTitle?'The same room has a similar solution. Comparing alternatives.':
            'The station visits repeat the previous solution. Comparing alternatives.'});
        continue;
      }
      if(first&&(!next||sameTitle||alike||consecutive))continue;
      selected=candidate;
      break;
    }
    signal?.throwIfAborted();
    const winner=selected??first;
    if(!winner)throw new Error('内置合成未找到满足玩法目标的候选：'+(searchFailures.at(-1)?.reason??'unknown'));
    current=winner.plan;
    const detail=first?(selected?'解法与上一关不同。':'保留首个通过验收的方案。'):'';
    const detailEn=first?(selected?' Chose a different route.':' After comparison, kept the first verified room.'):'';
    emit({stage:'quality',status:'accepted',detail:detail+'内置候选 '+winner.number+' 通过规则、选择与去重验收。',
      detailEn:'Procedural candidate '+winner.number+' passed rules, choices, and novelty checks.'+detailEn});
    emit({stage:'publish',status:'accepted',detail:'交付已验证的内置挑战',detailEn:'Deliver the verified procedural challenge.'});
    return finish(winner.level,'offline');
  }catch(error){failure=error;throw error;}
  finally{
    if(onDiagnostic){
      const record={id:diagnosticId??null,index,seed,qualityVersion:1,source:delivered?.source??'failed',
        model:provider?.modelName??null,target,history,remembered,director:readDirectorContract(director),brief:delivered?.brief??current?.brief??null,
        quality:delivered?.quality??null,programs,design:delivered?.design??null,room:delivered?.room??null,
        attempts,searchFailures,stages:collaboration,error:failure?String(failure.message).slice(0,250):null};
      try{const saved=await onDiagnostic(record);if(delivered)delivered.diagnosticSaved=saved!==false;}
      catch{if(delivered)delivered.diagnosticSaved=false;}
    }
  }
}
