// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {roomReadout,deviceRules,conditionView} from '../game/assistance.mjs';
import {directorLabel} from '../game/director.mjs';
const element=id=>document.getElementById(id);
function node(tag,text,className){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(className)n.className=className;return n}
function effectText(effect,en){
  if(effect.after!==undefined)return effect.label+' '+effect.before+' → '+effect.after+(effect.wasted>0?
    (en?' (cap '+effect.max+'; wasted '+effect.wasted+')':'（上限 '+effect.max+'，溢出 '+effect.wasted+'）'):'');
  if(effect.set!==undefined)return effect.label+' → '+effect.set;
  return effect.label+' '+(effect.add>0?'+':'')+effect.add+(effect.add>0?(en?' (cap '+effect.max+')':'（上限 '+effect.max+'）'):'');
}
export function renderAssistance({run,locale,selected,busy}){
  const {room,current}=run,en=locale==='en',readout=roomReadout(room,current,locale);
  const live=element('live-state');live.hidden=room.technique==='greenhouse';
  element('room-status').hidden=live.hidden;
  live.replaceChildren(...readout.filter(r=>!['water','power'].includes(r.field)).map(r=>{
    const chip=node('div',null,'state-chip');chip.dataset.timer=String(r.timer);chip.dataset.field=r.field;
    chip.classList.toggle('ticking',r.timer&&r.value>0);
    chip.append(node('span',r.label),node('strong',r.value+' / '+r.max+(r.timer?(en?' turns':' 回合'):'')));return chip;
  }));
  const goals=element('goal-conditions');goals.hidden=room.technique==='greenhouse';
  goals.replaceChildren(...room.exit.when.map(c=>{const view=conditionView(room,current,c,locale);const item=node('li',(view.met?'✓ ':'○ ')+view.text+' · '+
    (en?'now ':'当前 ')+view.current,view.met?'met':'unmet');return item}));
  const details=element('device-rules'),forecast=element('operation-forecast'),content=element('rule-branches');
  const rules=deviceRules(room,current,selected,locale);details.hidden=!rules.branches.length;forecast.hidden=!rules.branches.length;
  if(rules.branches.length){
    const chosen=rules.branches.find(b=>b.selected),blocked=rules.branches.reduce((a,b)=>
      b.conditions.filter(c=>!c.met).length<a.conditions.filter(c=>!c.met).length?b:a);
    forecast.textContent=chosen?(en?'If operated now: ':'现在操作：')+chosen.effects.map(e=>effectText(e,en)).join(en?'; ':'；'):
      (en?'Still needs: ':'还需要：')+blocked.conditions.filter(c=>!c.met).map(c=>c.text+' ('+c.current+')').join(en?'; ':'；');
    if(!rules.nearby)forecast.textContent=(en?'Approach first. Moving consumes turns; these effects use current values. ':'需先靠近。移动会消耗回合，下列效果按当前数值预览。')+forecast.textContent;
    element('device-rules-title').textContent=en?'Exact rules · '+rules.branches.length+' operation(s)':'真实规则 · '+rules.branches.length+' 种操作';
    content.replaceChildren(...rules.branches.map(b=>{
      const block=node('section',null,'rule-branch');block.dataset.selected=String(b.selected);
      block.append(node('h4',(en?'Operation ':'操作 ')+(b.index+1)+' · '+(b.selected?(en?'executes first':'优先执行'):b.eligible?
        (en?'matches; higher branch takes priority':'满足条件，上方操作优先'):(en?'requirements unmet':'条件未满足'))));
      const list=node('ul');list.append(...b.conditions.map(c=>node('li',(c.met?'✓ ':'○ ')+c.text+' · '+(en?'now ':'当前 ')+c.current,c.met?'met':'unmet')));
      block.append(list,node('p',b.effects.map(e=>effectText(e,en)).join(en?'; ':'；')||
        (en?'No numeric change at the current values.':'当前数值不会改变。')));return block;
    }));
    const object=room.objects.find(o=>o.id===selected),field=readout.find(r=>r.field===object?.stateField);
    if(field&&(field.mode||field.max>1))element('inspection-status').textContent=(field.mode?(en?'Mode ':'档位 '):'')+field.value+' / '+field.max;
  }else content.replaceChildren();
  element('undo-turn').disabled=busy||!(run.undoHistory?.length);
  element('request-hint').disabled=busy||current.won;
  element('director-panel').hidden=!current.won;
  element('director-mode').disabled=busy;element('director-inspiration').disabled=busy;
  const fulfilled=element('director-fulfilled'),contract=run.verification?.director;
  fulfilled.hidden=!contract||contract.mode==='auto';
  if(contract)fulfilled.textContent=(en?'Verified challenge: ':'已兑现的挑战：')+directorLabel(contract.mode,locale)+
    (run.verification.source==='offline'?(en?' · Procedural recovery; inspiration was not used.':' · 本关由内置规则接手，未使用灵感。'):
      (en?' · AI wrote the playable rules.':' · AI 编写了本关的可玩规则。'));
}
