// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {findSolution,replay} from './engine.mjs';
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const requireValue=(condition,message)=>{if(!condition)throw Error(message)};
export function expandProgramPatch(output,previous){
  if(!record(output)||!Object.hasOwn(output,'patch'))return output;
  requireValue(record(previous)&&Object.keys(output).length===1,'修订补丁 patch 需要唯一封装和上一份程序');
  requireValue(JSON.stringify(output).length<=64000,'修订补丁过大');let nodes=0;
  function safe(value,depth=0){requireValue(depth<=16&&++nodes<=4000,'修订补丁嵌套过深');if(value&&typeof value==='object')for(const [key,item]of Object.entries(value)){
    requireValue(!['__proto__','prototype','constructor'].includes(key),'修订补丁包含原型 prototype 键');safe(item,depth+1);}}
  safe(output);const patch=output.patch;
  requireValue(record(patch)&&Object.keys(patch).every(key=>['title','intro','challenge','resources','fields','devices','exit','outgoing','timers','layout','terrainWhen'].includes(key)),'修订补丁包含未知字段');
  const next=structuredClone(previous);
  for(const [key,value]of Object.entries(patch))if(!['fields','devices','resources','outgoing'].includes(key))next[key]=structuredClone(value);
  if(patch.resources!=null){requireValue(record(patch.resources)&&Object.keys(patch.resources).every(key=>['water','power'].includes(key)),'修订资源格式无效');next.resources={...next.resources,...structuredClone(patch.resources)};}
  if(patch.fields!=null){requireValue(record(patch.fields),'修订字段必须是字典');next.fields={...next.fields};for(const [key,value]of Object.entries(patch.fields)){
    if(value===null)delete next.fields[key];else {requireValue(record(value),'修订字段定义无效');next.fields[key]={...next.fields[key],...structuredClone(value)};}}
  }
  if(patch.devices!=null){requireValue(Array.isArray(patch.devices),'修订装置必须是数组');const devices=new Map(next.devices.map(device=>[device.key,device])),changed=new Set();
    for(const change of patch.devices){requireValue(record(change)&&typeof change.key==='string'&&!changed.has(change.key),'修订装置 key 重复 duplicate 或无效');changed.add(change.key);
      if(change.remove===true){requireValue(Object.keys(change).every(key=>['key','remove'].includes(key))&&devices.has(change.key),'删除装置补丁无效');devices.delete(change.key);}
      else {requireValue(!Object.hasOwn(change,'remove'),'删除标记无效');devices.set(change.key,{...devices.get(change.key),...structuredClone(change)});}}
    next.devices=[...devices.values()];
  }
  if(patch.outgoing!=null){requireValue(record(patch.outgoing),'出关事实补丁无效');next.outgoing={...next.outgoing,...structuredClone(patch.outgoing)};}
  return next;
}

export function engineRepairEvidence({program,plan,fact,target,error}){
  // The failure is a win without the incoming fact. The intended win with it
  // says nothing about missing mechanics, which have not been measured yet.
  if(error.evidence?.reason==='memory-bypass'){
    return {...error.evidence,message:error.message};
  }
  const measured=error.quality,missingTags=(target.tags??[]).filter(tag=>!measured?.tags?.includes(tag));
  const evidence={kind:measured?'quality':error.evidence?.kind??'rules',message:String(error.message??'Retained draft').slice(0,1200),
    ...(error.evidence??{}),...(measured?{measured:{minInteractions:measured.minInteractions,decisions:measured.decisions,tags:measured.tags,resetRequired:measured.resetRequired},required:target}:{}),missingTags};
  if(plan?.room){const direct=findSolution(plan.room,fact);if(direct.status==='solved'){
    const aliases=new Map(Object.entries(plan.aliases).map(([name,id])=>[id,name])),devices=plan.room.objects.filter(object=>object.actions.length),keys=new Map(devices.map((device,i)=>[device.id,program.devices[i].key]));
    const values=state=>({...Object.fromEntries(Object.entries(state.values).map(([id,value])=>[aliases.get(id)??id,value])),water:state.values.water,power:state.values.power});
    let before;const route=[];replay(plan.room,direct.actions,fact,(result,action)=>{if(action.type==='interact')route.push({device:keys.get(action.id),operation:result.interactionIndex,after:values(result.state)});before=result.state;});
    evidence.noResetRoute=route.slice(0,12);
  }}
  if(missingTags.includes('exchange'))evidence.exchangeAdvice='The displayed no-reset winning route bypasses the exchange. Make an existing real exchange operation set a new binary exchanged flag, and require that flag at the final device. Keep its actual negative and positive resource effects, and keep genuine alternative consequences; do not add a no-op verification button.';
  if(missingTags.includes('reset')&&target.crossing==='beacon'){
    evidence.resetPlan={advice:'After lighting the far beacon, require an actual reset retaining either the remaining water or the outgoing light. No supply can bypass that fork.'};
  }else if(missingTags.includes('reset')&&target.usesBloom){
    evidence.resetPlan={advice:'Operate the inherited flower and put seeds in the new vault. Drain a resource before storing. Require the changed outgoing seed flag and the replenished resource after a real reset. Leave no resource-only path.'};
  }else if(missingTags.includes('reset')){
    const retained=fact.definition.type==='resource'?fact.definition.field:'water',other=retained==='water'?'power':'water';
    evidence.resetPlan={retainedResource:retained,retainedValue:fact.definition.type==='resource'&&fact.value===3?2:3,
      replenishedResource:other,replenishedDefault:3,replenishedAfterPreparation:0,mustEmptyBeforeReset:true,
      advice:'Use the incoming memory in preparation. Preparation changes the retained resource to the proposed value and exhausts the other resource. Subsequent work requires both that NEW retained value and the replenished default. Remove bypass supply loops. The player presses R to retain one true fact; never simulate reset with a normal device named reset. All other progress flags, including the original carried memory, revert to defaults.'};
  }
  return evidence;
}
