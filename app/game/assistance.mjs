// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
// Player-facing evidence comes from the same rules that execute the puzzle.
import {advance,findPlayableSolution,isBeside,testConditions} from './engine.mjs';
import {planWalk} from './navigation.mjs';
import {translate} from './i18n.mjs';
import {captureFact,factSentence} from './facts.mjs';

const english=locale=>locale==='en';
function text(room,value,locale,fallback){
  const result=translate(value,locale,room);
  return english(locale)&&/[\u3400-\u9fff]/u.test(result)?fallback:result;
}
function writers(room,id){return room.objects.filter(o=>o.stateField===id||o.actions.some(a=>
  Object.hasOwn(a.set,id)||Object.hasOwn(a.add,id)));}
function reversible(room,id){return room.objects.some(o=>new Set(o.actions.filter(a=>Object.hasOwn(a.set,id)).map(a=>a.set[id])).size>1);}
export function fieldLabel(room,id,locale='zh-CN'){
  const en=english(locale);
  if(id==='water')return en?'Water':'水量';
  if(id==='power')return en?'Power':'电量';
  if(room.fields[id]?.label)return text(room,room.fields[id].label,locale,'State '+(Object.keys(room.fields).indexOf(id)+1));
  const fact=room.memoryFacts?.find(f=>f.field===id);
  if(fact){const owner=room.objects.find(o=>o.id===fact.objectId),label=text(room,fact.label,locale,en?'Carried state':'保留状态');
    const name=owner?text(room,owner.label,locale,'Device '+(room.objects.indexOf(owner)+1)):'';
    return name&&!label.includes(name)?name+' · '+label:label;
  }
  const owners=writers(room,id),owner=owners.find(o=>o.stateField===id)??owners[0];
  const name=owner?text(room,owner.label,locale,'Device '+(room.objects.indexOf(owner)+1)):(en?'Room':'房间');
  const timer=room.timers.includes(id),mode=reversible(room,id);
  const suffix=timer?(en?'clock':'倒计时'):mode?(en?'mode':'档位'):room.fields[id]?.max===1?(en?'progress':'进度'):(en?'counter':'计数');
  const siblings=Object.keys(room.fields).filter(f=>f!=='water'&&f!=='power'&&writers(room,f)[0]?.id===owners[0]?.id&&
    room.timers.includes(f)===timer&&reversible(room,f)===mode&&(room.fields[f].max===1)===(room.fields[id].max===1));
  return name+' · '+suffix+(siblings.length>1?' '+(siblings.indexOf(id)+1):'');
}

export function conditionView(room,state,condition,locale='zh-CN'){
  const [field,op,value]=condition,label=fieldLabel(room,field,locale),current=state.values[field];
  const fact=room.memoryFacts?.find(f=>f.field===field),en=english(locale);
  let currentText,meaning=label+' '+(op==='>='?'≥':op==='<='?'≤':'=')+' '+value;
  if(op==='='&&fact?.type==='boolean'){
    const owner=room.objects.find(o=>o.id===fact.objectId),name=owner?text(room,owner.label,locale,'Device '+(room.objects.indexOf(owner)+1)):label;
    const statement=text(room,fact.statements[value],locale,label+' = '+value);
    meaning=statement.includes(name)?statement:name+' · '+statement;
    currentText=text(room,fact.statements[current],locale,label+' = '+current);
  }else if(op==='='&&room.fields[field].max===1&&!reversible(room,field)&&!room.timers.includes(field))
    meaning=value===1?label:(en?'Not yet: ':'尚未：')+label;
  return {field,label,current,currentText,op,value,met:testConditions([condition],state.values),
    text:meaning};
}

export function roomReadout(room,state,locale='zh-CN'){
  return Object.entries(room.fields).map(([field,definition])=>({field,label:fieldLabel(room,field,locale),
    value:state.values[field],max:definition.max,timer:room.timers.includes(field),mode:reversible(room,field),
    goal:room.exit.when.some(c=>c[0]===field),retained:room.memoryFacts?.some(f=>f.field===field)??false}));
}

// A spent one-way step can be one condition away forever. Ignore it when
// explaining what's missing, but keep all branches in the exact rules.
function pendingConditions(room,branches){
  function spent({field,op,value,current}){
    const definition=room.fields[field];
    if(op!=='='||definition.max!==1||value!==definition.start||room.timers.includes(field))return false;
    return !room.objects.some(o=>o.actions.some(a=>{
      const after=(a.set[field]??current)+(a.add[field]??0);
      return value===0?after<=0:after>=1;
    }));
  }
  const candidates=branches.map(b=>b.conditions.filter(c=>!c.met)).filter(missing=>!missing.some(spent));
  return candidates.length?candidates.reduce((a,b)=>b.length<a.length?b:a):[];
}

// At a hard stop, name a reversing control only if a walk there and back
// actually enables an opposite step in the engine. Never apply these actions.
function reversalAtLimit(room,state,object,locale){
  if(room.timers.length)return;
  for(const rule of object.actions)for(const [field,delta] of Object.entries(rule.add)){
    if(!delta||['water','power'].includes(field)||room.fields[field].max<=1)continue;
    const candidate=state.values[field]+delta;
    if(candidate>=0&&candidate<=room.fields[field].max)continue;
    if(!testConditions(rule.when.filter(c=>c[0]!==field),state.values))continue;
    for(const lever of room.objects){
      const gear=lever.stateField;
      if(!gear||!rule.when.some(c=>c[0]===gear)||!reversible(room,gear))continue;
      const there=planWalk(room,state,lever.at,true);
      if(!there)continue;
      const flip=advance(room,there.arrival,{type:'interact',id:lever.id});
      if(!flip.changed||flip.state.values[gear]===state.values[gear]||flip.state.values[field]!==state.values[field])continue;
      const back=planWalk(room,flip.state,object.at,true);
      if(!back)continue;
      const step=advance(room,back.arrival,{type:'interact',id:object.id});
      const change=step.state.values[field]-state.values[field];
      if(change*delta<0)return {control:text(room,lever.label,locale,'Gear lever'),delta:change};
    }
  }
}

export function deviceRules(room,current,id,locale='zh-CN',routes){
  const object=room.objects.find(o=>o.id===id);
  if(!object?.actions.length||current.won)return {branches:[],nearby:false};
  const route=routes ? routes.get(id)??null : planWalk(room,current,object.at,true);
  const state=route?.arrival??current;
  const first=route?object.actions.findIndex(a=>testConditions(a.when,state.values)):-1;
  const branches=object.actions.map((action,index)=>{
    const eligible=testConditions(action.when,state.values),selected=index===first;
    // Only the first matching branch is an executable forecast. Other branches
    // show their nominal effects, never pretend to have executed.
    const result=selected?advance(room,state,{type:'interact',id}):null;
    const changed=new Set([...Object.keys(action.set),...Object.keys(action.add),...(selected?room.timers:[])]);
    const effects=[...changed].map(field=>({field,label:fieldLabel(room,field,locale),before:state.values[field],
      ...(selected?{after:result.state.values[field],wasted:Math.max(0,(action.set[field]??state.values[field])+(action.add[field]??0)-room.fields[field].max)}:{}),
      set:action.set[field],add:action.add[field],max:room.fields[field].max}))
      .filter(e=>!selected||e.before!==e.after||Object.hasOwn(action.set,e.field)||Object.hasOwn(action.add,e.field));
    return {index,eligible,selected,conditions:action.when.map(c=>conditionView(room,state,c,locale)),effects};
  });
  return {route,nearby:isBeside(current,object.at),branches,
    reversal:first===-1&&route?reversalAtLimit(room,state,object,locale):undefined,
    pending:first===-1?pendingConditions(room,branches):[]};
}

export function deviceNumber(room,id){
  return room.objects.findIndex(o=>o.id===id)+1;
}

export function numberedName(number,name,locale){
  return english(locale)?'#'+number+' '+name:number+' 号「'+name+'」';
}

export function deviceReference(room,id,locale='zh-CN'){
  const number=deviceNumber(room,id);
  if(!number)return '';
  return numberedName(number,text(room,room.objects[number-1].label,locale,'Device'),locale);
}

export function hintFor(room,state,{locale='zh-CN',level=1,maxStates=16000}={}){
  const en=english(locale),tier=Math.min(3,Math.max(1,level));
  if(state.won)return {status:'won',text:en?'Choose one true fact for the next world.':'选择一句真实的事实，写给下一个世界。'};
  const solution=findPlayableSolution(room,null,{initialState:state,maxStates});
  if(solution.status==='budget')return {status:'budget',text:en?'Analysis reached its limit. Inspect the rules or undo your last experiment.':'分析达到上限。可以查看规则，或撤销上一次尝试。'};
  if(solution.status==='unsolved')return {status:'unsolved',text:en?'No route from this state. Undo an experiment or restart this room.':'当前状态已没有通关路线。撤销上一次尝试，或重开本关。'};
  const next=solution.actions[0],operation=solution.actions.find(a=>a.type==='interact'||a.type==='restore');
  const missing=room.exit.when.filter(c=>!testConditions([c],state.values)).map(c=>conditionView(room,state,c,locale).text);
  let answer=missing.length?(en?'The exit still needs: ':'出口还需要：')+missing.join(en?'; ':'；'):
    (en?'The exit is open. Walk to it.':'出口已打开，走到出口即可。');
  let target;
  if(tier>=2&&operation?.type==='restore')answer=en?'A reset preserves one true fact. Compare the resource and device states in the preview.':'重置可以留下一个真实状态。预览不同事实保留后的资源与装置状态。';
  else if(tier>=2&&operation){target=operation.id;
    answer=(en?'Inspect ':'先查看 ')+deviceReference(room,target,locale)+
      (en?'. Check requirements and timers before moving.':'。移动前先看看条件和倒计时。');}
  if(tier===3){
    if(next?.type==='move')answer=en?'Move one tile '+(next.dx===1?'right':next.dx===-1?'left':next.dy===1?'down':'up')+'.':
      '先向'+(next.dx===1?'右':next.dx===-1?'左':next.dy===1?'下':'上')+'移动一格。';
    else if(next?.type==='interact')answer=(en?'Operate ':'操作 ')+deviceReference(room,next.id,locale)+(en?'.':'。');
    else if(next?.type==='wait')answer=en?'Wait one turn.':'等待一回合。';
    else if(next?.type==='restore'){
      const fact=next.fact.version===2?next.fact:captureFact(room,state,'resource_'+next.fact.field);
      const sentence=factSentence(fact,locale,room);answer=en?'Keep “'+sentence+'” and reset.':'保留「'+sentence+'」后重置。';}
  }
  return {status:'solved',level:tier,text:answer,...(target?{target}:{}),...(tier===3?{nextAction:next}:{})};
}
