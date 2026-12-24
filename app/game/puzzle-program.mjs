// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {validateCarriedFact,validateRoomPlan,OBJECT_KINDS,mergeAssetLibrary} from './schema.mjs';
import {sentenceKey} from './facts.mjs';
import {stationLabels} from './station-names.mjs';
import {floorPlan,assignSites} from './puzzle-layout.mjs';
import {testConditions} from './engine.mjs';

const IDENTIFIER=/^[a-z][a-z0-9_]{0,23}$/i;
const validId=value=>typeof value==='string'&&IDENTIFIER.test(value)&&!['constructor','prototype'].includes(value.toLowerCase());
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const requireValue=(condition,message)=>{if(!condition)throw new Error(message);};
const LAYOUTS={
  open:['#########','#.......#','#.......#','#.......#','#.......#','#.......#','#########'],
  ring:['#########','#.......#','#...#...#','#...#...#','#...#...#','#.......#','#########'],
  split:['#########','#...#...#','#...#...#','#.......#','#...#...#','#.......#','#########'],
  canal:['#########','#...~...#','#...~...#','#...~...#','#...~...#','#...~...#','#########']
};
const SLOTS=[[3,1],[5,1],[7,3],[3,5],[5,5],[7,5]];

function checkPair(value,limit,enLimit){
  requireValue(record(value)&&typeof value.zh==='string'&&value.zh.trim()&&value.zh.length<=limit&&
    typeof value.en==='string'&&value.en.trim()&&value.en.length<=enLimit&&!/[\u3400-\u9fff]/u.test(value.en),'程序文案需要有界中英文');
}

// Compare compiled behavior independently of names, artwork and translations.
export function programRules(room){
  return JSON.stringify([room.grid,room.start,room.exit.at,room.exit.when,room.timers,room.water,
    Object.entries(room.fields).map(([key,f])=>[key,f.start,f.max]),
    room.objects.map(o=>[o.id,o.at,o.stateField,o.actions.map(a=>[a.when,a.set,a.add])]),
    room.memoryFacts.map(f=>[f.id,f.objectId,f.subjectId,f.field,f.property])]);
}
export function compilePuzzle(input,{index,seed,remembered,library={}}) {
  requireValue(Number.isInteger(index)&&index>=1&&index<=1000000&&Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff,'程序关卡参数无效');
  requireValue(record(input)&&input.programVersion===1&&JSON.stringify(input).length<=24000,'需要有界的 version-1 关卡程序');
  function inspect(value,depth=0){
    requireValue(depth<=16,'关卡程序嵌套过深');
    if(value&&typeof value==='object')for(const [key,child] of Object.entries(value)){
      requireValue(!['__proto__','constructor','prototype'].includes(key),'关卡程序包含非法原型键');inspect(child,depth+1);
    }
    requireValue(!['function','symbol','bigint'].includes(typeof value),'关卡程序只能包含 JSON 数据');
  }
  inspect(input);
  const allowed=['programVersion','title','intro','challenge','resources','fields','devices','exit','outgoing','timers','layout','terrainWhen'];
  requireValue(Object.keys(input).every(key=>allowed.includes(key)),'关卡程序包含不支持的字段');
  const fact=validateCarriedFact(remembered);requireValue(fact.version===2,'开放关卡程序需要完整事实');
  const inherited=fact.definition;
  const effectiveLibrary=fact.subject?.recipe?mergeAssetLibrary(library,{[fact.subject.kind]:fact.subject.recipe}):library;
  const en={...fact.translations.en};
  function pair(value,limit=120,enLimit=240){
    checkPair(value,limit,enLimit);
    const zh=value.zh.trim();if(!Object.hasOwn(en,zh))en[zh]=value.en.trim();return zh;
  }
  const title=pair(input.title,45,180),intro=pair(input.intro,180,600);
  pair(input.challenge,360,640);
  const brief={title:structuredClone(input.title),goal:structuredClone(input.intro),challenge:structuredClone(input.challenge)};
  const reserved=new Set([inherited.id,inherited.subjectId,inherited.objectId,inherited.field,fact.sourceRoomId,'water','power',...Object.keys(effectiveLibrary)].filter(Boolean));
  const namespace=seed.toString(36)+'_'+index.toString(36);
  function allocate(base){let result=base,n=1;while(reserved.has(result))result=base.slice(0,19)+'_'+(n++).toString(36);reserved.add(result);return result;}
  requireValue(record(input.resources)&&['water','power'].every(id=>Number.isInteger(input.resources[id])&&input.resources[id]>=0&&input.resources[id]<=3),'程序水电起点必须在零到三之间');
  const fields={water:{start:input.resources.water,max:3},power:{start:input.resources.power,max:3}};
  fields[inherited.field]={start:fact.value===0?1:0,max:inherited.max};
  requireValue(record(input.fields)&&Object.keys(input.fields).length<=6,'程序额外字段数量无效');
  const aliases=new Map([['water','water'],['power','power'],['memory',inherited.field]]);
  for(const [alias,definition] of Object.entries(input.fields)){
    requireValue(!['water','power','memory'].includes(alias),'Remove fields.'+alias+': this reserved alias is already supplied by the compiler. Use it in conditions, do not redeclare it.');
    requireValue(validId(alias)&&record(definition),'Invalid field alias '+alias+': use 1–24 letters/digits/underscores starting with a letter and a {start,max} definition.');
    const id=allocate('s_'+namespace+'_'+aliases.size.toString(36));aliases.set(alias,id);
    fields[id]={start:definition.start,max:definition.max,...(definition.label!=null?{label:pair(definition.label,40,120)}:{})};
  }
  requireValue(Object.keys(fields).length<=9,'程序字段超过引擎上限');
  const resolve=alias=>{requireValue(aliases.has(alias),'Unknown field '+String(alias)+'. Available aliases: '+[...aliases.keys()].join(', '));return aliases.get(alias);};
  const conditions=list=>{
    requireValue(Array.isArray(list),'程序条件必须是数组');
    const mapped=list.map(condition=>{
      if(record(condition)){
        requireValue(Object.keys(condition).length===3&&['field','op','value'].every(key=>Object.hasOwn(condition,key)),'程序具名条件格式错误');
        condition=[condition.field,condition.op,condition.value];
      }
      requireValue(Array.isArray(condition)&&condition.length===3,'程序条件格式错误');return [resolve(condition[0]),condition[1],condition[2]];
    });
    return [...new Map(mapped.map(condition=>[JSON.stringify(condition),condition])).values()];
  };
  const effects=value=>{
    requireValue(record(value??{}),'程序效果必须是字典');const result={};
    for(const [alias,amount] of Object.entries(value??{})){
      const id=resolve(alias);requireValue(!Object.hasOwn(result,id),'程序效果存在别名冲突');result[id]=amount;
    }return result;
  };
  const layout=input.layout??'open';
  requireValue(typeof layout==='string','程序布局类型无效');
  const plan=Object.hasOwn(LAYOUTS,layout)?null:floorPlan(layout,{index,seed,remembered:fact});
  if(layout==='canal'||layout==='ford')requireValue(Array.isArray(input.terrainWhen)&&input.terrainWhen.length>0,layout+' 布局需要 terrainWhen 通行条件');
  requireValue(Array.isArray(input.devices)&&input.devices.length>=1&&input.devices.length<=6,'程序需要一至六台互动装置');
  const deviceIds=new Map();
  for(const device of input.devices){
    requireValue(record(device)&&validId(device.key)&&!deviceIds.has(device.key),'程序装置 key 无效或重复');
    requireValue(Object.keys(device).every(key=>['key','kind','label','hint','stateField','actions','at'].includes(key)),'程序装置包含不支持的字段');
    deviceIds.set(device.key,allocate('o_'+namespace+'_'+deviceIds.size.toString(36)));
  }
  const outgoing=input.outgoing;
  // The first device can supply actions for the carried object. It has
  // no new identity, slot, state binding, name or drawing of its own.
  const active=input.devices[0].kind==='memory';
  if(active){
    const first=input.devices[0];
    requireValue(fact.subject&&first.at==null&&first.stateField==null&&first.label==null&&
      outgoing?.device!==first.key,'memory 只能操作继承对象，不得指定位置、名称、状态绑定或作为新装置');
    deviceIds.set(first.key,inherited.objectId);
  }
  requireValue(input.devices.slice(1).every(d=>d.kind!=='memory'),'memory 只能是第一台装置');
  requireValue(record(outgoing)&&deviceIds.has(outgoing.device)&&validId(outgoing.property)&&
    Object.hasOwn(input.fields,outgoing.field)&&input.fields[outgoing.field].max===1,'出关事实必须绑定新的二值装置字段');
  const sites=plan?assignSites(plan,input.devices.slice(Number(active)),outgoing.device):SLOTS;
  const issues=[];
  for(const device of input.devices)if(Array.isArray(device.actions))for(const [i,action] of device.actions.entries()){
    if(record(action)&&Object.keys(action.set??{}).length===0&&Object.values(action.add??{}).every(value=>value===0))
      issues.push(device.key+' action '+(i+1)+': no effects. Remove this failure/no-op action.');
  }
  const outgoingDevice=input.devices.find(device=>device.key===outgoing.device);
  if(Array.isArray(outgoingDevice.actions)&&!outgoingDevice.actions.some(action=>[0,1].some(before=>{
    const conditions=(action.when??[]).map(c=>record(c)?[c.field,c.op,c.value]:c);
    if(conditions.some(c=>c?.[0]===outgoing.field&&(c[1]==='='?before!==c[2]:c[1]==='>='?before<c[2]:before>c[2])))return false;
    const after=Math.max(0,Math.min(1,(action.set?.[outgoing.field]??before)+(action.add?.[outgoing.field]??0)));
    return before!==after;
  })))
    issues.push(outgoing.device+': a successful action must actually change outgoing field '+outgoing.field+
      '. Its own guard currently prevents a change. Move the final progress effect onto this device and require the changed fact at exit.');
  requireValue(!issues.length,issues.join(' '));
  requireValue(input.timers==null||(Array.isArray(input.timers)&&input.timers.every(value=>typeof value==='string')),
    'timers must contain names only, e.g. ["clock"]. Declare clock:{start:0,max:12} in fields, not an object in timers.');
  const outgoingField=resolve(outgoing.field),outgoingObject=deviceIds.get(outgoing.device);
  // A flower keeps its recipe when carried into the next room. Do not
  // reuse a control drawing for it or reuse its drawing on a later switch.
  const bloom=outgoingDevice.kind==='plant'&&outgoing.property==='bloom';
  const art=outgoingDevice.kind==='lamp'&&outgoing.property==='beacon'?'回潮灯塔。':
    active&&outgoing.property==='magnet_load'?'磁力货场缆车。':
    active&&outgoing.property==='convoy'?'运河船队运单。':
    active&&outgoing.property==='charted'?'星图暗房底片。':
    active&&outgoing.property==='airlift'?'云帆空投箱。':
    outgoingDevice.kind==='console'&&outgoing.property==='inverted'?'回流沙漏。':
    outgoing.property==='duet'?'双钟八音盒。':
    outgoing.property==='glazed'?'双釉瓷窑。':
    active&&outgoing.property==='prism'?'双面聚光棱镜。':
    bloom?'开花植物。':active&&outgoing.property==='honey'?'蜂蜜罐。':
    active&&outgoing.property==='seeds'?'种子匣。':'';
  const reuse=!art&&index%3!==1?Object.entries(effectiveLibrary).reverse().find(([kind,recipe])=>kind!==fact.subject?.kind&&recipe.role==='control'):null;
  const customKind=reuse?.[0]??allocate('a_'+namespace);
  const briefs={};
  const objects=[];
  const stationLabel=stationLabels(fact,en);
  for(const [zh,english,hint,hintEn,kind,at] of [
    ['水箱','Water tank','查看当前水量。','Inspect the current water level.','tank',[1,2]],
    ['电池','Battery','查看当前电量。','Inspect the current battery charge.','battery',[2,5]]]){
    const label=stationLabel({zh,en:english});
    objects.push({id:allocate(kind+'_'+namespace),kind,label,hint:pair({zh:hint,en:hintEn}),at,actions:[]});
  }
  if(fact.subject&&!active){
    const hint=pair({zh:'这件对象保留了上一关的状态。',en:'This object keeps the state carried from the last room.'});
    objects.push({id:inherited.objectId,kind:fact.subject.kind,label:fact.subject.label,hint,at:[1,1],actions:[],stateField:inherited.field,
      ...(fact.subject.recipe?{visualWhen:[[inherited.field,'=',1]]}:{})});
  }
  for(const [position,device] of input.devices.entries()){
    const carried=device.kind==='memory';
    requireValue(carried||OBJECT_KINDS.includes(device.kind),'程序装置需要内置功能种类');
    requireValue(Array.isArray(device.actions)&&device.actions.length>=1&&device.actions.length<=4,'程序装置需要一至四个动作');
    if(!carried)checkPair(device.label,28,100);
    const label=carried?fact.subject.label:stationLabel(device.label),hint=pair(device.hint,120,300);
    const object={id:deviceIds.get(device.key),kind:carried?fact.subject.kind:device.key===outgoing.device?customKind:device.kind,
      label,hint,at:carried?[1,1]:device.at??sites[position-Number(active)],actions:device.actions.map(action=>{
        requireValue(record(action)&&Object.keys(action).every(key=>['when','set','add','text'].includes(key)),'程序动作包含不支持的字段');
        return {when:conditions(action.when),set:effects(action.set),add:effects(action.add),text:pair(action.text,90,240)};
      })};
    if(carried){
      object.stateField=inherited.field;
      if(fact.subject.recipe)object.visualWhen=[[inherited.field,'=',1]];
    }else if(device.stateField!=null)object.stateField=resolve(device.stateField);
    if(device.key===outgoing.device){object.stateField=outgoingField;object.visualWhen=[[outgoingField,'=',1]];
      if(!reuse)briefs[customKind]={role:art?'other':'control',description:(art+label+'。'+hint).slice(0,180)};
    }
    objects.push(object);
  }
  const label=pair(outgoing.label,28,100);
  requireValue(record(outgoing.statements)&&Array.isArray(outgoing.statements.zh)&&Array.isArray(outgoing.statements.en)&&
    outgoing.statements.zh.length===2&&outgoing.statements.en.length===2,'出关事实需要真与假两种中英文句子');
  const sentences=outgoing.statements.zh.map((text,i)=>pair({zh:text,en:outgoing.statements.en[i]},120,240));
  const inheritedSentences=new Set(inherited.statements.map(sentenceKey));
  const inheritedEnglish=new Set(inherited.statements.map(s=>sentenceKey(en[s]??s)));
  const reservedPhrases=new Set([...inheritedSentences,...sentences.map(sentenceKey)]);
  for(let value=0;value<2;value++){
    const original=sentences[value];
    if(!inheritedSentences.has(sentenceKey(original))&&!objects.some(o=>o.label===original))continue;
    // A name in a previous room can itself contain the generated suffix.
    for(let attempt=1;;attempt++){
      const tag=attempt===1?String(index):index+'-'+attempt;
      const suffix='（新装置 '+tag+'）';
      const candidate=original.length+suffix.length<=120?original+suffix:label+' · '+tag+' = '+value;
      if(Object.hasOwn(en,candidate)||reservedPhrases.has(sentenceKey(candidate)))continue;
      const english=outgoing.statements.en[value].trim();
      const distinct='Room '+tag+' · '+english;
      const qualify=inheritedEnglish.has(sentenceKey(english))&&distinct.length<=120;
      if(qualify&&inheritedEnglish.has(sentenceKey(distinct)))continue;
      reservedPhrases.add(sentenceKey(candidate));
      sentences[value]=candidate;
      en[candidate]=qualify?distinct:english;
      break;
    }
  }
  const definition={id:allocate('f_'+namespace),subjectId:allocate('d_'+namespace),property:outgoing.property.toLowerCase(),field:outgoingField,
    objectId:outgoingObject,type:'boolean',max:1,label,statements:sentences};
  const exitHint=pair({zh:'满足目标后，从出口离开。',en:'Meet the objective, then leave through the exit.'});
  const raw={schemaVersion:2,id:allocate('r_'+namespace),technique:'generated',title,intro,grid:plan?.grid??LAYOUTS[layout],start:[1,5],
    exit:{at:[7,1],when:conditions(input.exit),hint:exitHint},fields,objects,
    memoryFacts:[...(fact.subject?[inherited]:[]),definition],timers:(input.timers??[]).map(resolve),translations:{en},
    ...(input.terrainWhen?{water:conditions(input.terrainWhen)}:{})};
  const checked=validateRoomPlan({room:raw,briefs},effectiveLibrary);
  if(layout==='ford'){
    // The exit itself is on the far side. Crossing to leave is insufficient
    // if a near-bank action or an expiring timer can finish all the work.
    const {room}=checked;
    const required=room.exit.when.filter(([field])=>field===outgoingField);
    const bypass=room.objects.some(o=>o.at[0]<4&&o.actions.some(a=>
      Object.hasOwn(a.set,outgoingField)||Object.hasOwn(a.add,outgoingField)));
    requireValue(!bypass&&!room.timers.includes(outgoingField)&&
      !testConditions(required,{[outgoingField]:room.fields[outgoingField].start}),
      '渡口需要在彼岸完成交付。Require a changed outgoing.field at exit. Only far bank devices may write it. Do not use a timer for this field.');
  }
  return {...checked,brief,program:structuredClone(input),library:effectiveLibrary,aliases:Object.fromEntries(aliases)};
}
