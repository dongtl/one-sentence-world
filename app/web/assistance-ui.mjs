// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {roomReadout,conditionView,fieldLabel,deviceNumber} from '../game/assistance.mjs';
import {loomGuide} from '../game/loom-guide.mjs';
import {directorLabel,readFactRoute} from '../game/director.mjs';
import {builtInFerry,ferryDecision,nextHarbor} from './ferry-tradeoff.mjs';
import {harborName} from '../game/harbors.mjs';
import {cargoGuide} from './cargo-guide.mjs';
import {pulseGuide} from './pulse-guide.mjs';
import {beaconGuide} from './beacon-guide.mjs';
import {renderMagnet} from './magnet-guide.mjs';
import {renderPlate} from './plate-guide.mjs';
import {renderShift} from './shift-guide.mjs';
import {renderHourglass} from './hourglass-guide.mjs';
import {renderComet} from './comet-guide.mjs';
import {renderYard} from './yard-guide.mjs';
import {renderPlotter} from './plotter-guide.mjs';
import {renderFreight} from './freight-guide.mjs';
import {renderSkyline} from './skyline-guide.mjs';
import {liftGateStatus,renderLifts} from './lifts-guide.mjs';
import {renderConvoy} from './convoy-guide.mjs';
import {waterBerths} from '../game/puzzle-convoy.mjs';
import {bankForecast} from '../game/puzzle-quality.mjs';
import {renderSky} from './sky-guide.mjs';
import {bellForecast,renderBells} from './bells-guide.mjs';
import {prismGuide} from './prism-guide.mjs';
import {translate} from '../game/i18n.mjs';
import {makeState,testConditions} from '../game/engine.mjs';
const element=id=>document.getElementById(id);
function node(tag,text,className){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(className)n.className=className;return n}
function effectText(effect,en){
  if(effect.after!==undefined)return effect.label+' '+effect.before+' → '+effect.after+(effect.wasted>0?
    (en?' (cap '+effect.max+'; wasted '+effect.wasted+')':'（上限 '+effect.max+'，溢出 '+effect.wasted+'）'):'');
  if(effect.set!==undefined)return effect.label+' → '+effect.set;
  return effect.label+' '+(effect.add>0?'+':'')+effect.add+(effect.add>0?(en?' (cap '+effect.max+')':'（上限 '+effect.max+'）'):'');
}
export function renderOperationNote(container,room,before,after,message,locale,convoy){
  const changes=Object.keys(before).filter(id=>before[id]!==after[id]&&!convoy?.slots.includes(id)).map(id=>
    fieldLabel(room,id,locale)+' '+before[id]+' → '+after[id]);
  if(convoy){
    const from=waterBerths(convoy,before),to=waterBerths(convoy,after);
    if(from!==to)changes.unshift((locale==='en'?'Water boats ':'水船 ')+(from||'–')+' → '+to);
  }
  const summary=changes.join('  ·  ');
  if(container.firstChild?.textContent===message&&container.lastElementChild?.textContent===summary)return;
  container.replaceChildren(message);
  if(summary)container.append(node('span',summary,'effect-summary'));
}

export function turnCost(steps,en){
  return steps+(en?(steps===1?' turn':' turns'):' 回合');
}

export function approachSide(side,en){
  return en?{left:'Left side',right:'Right side',top:'Top side',bottom:'Bottom side'}[side]
    :{left:'左侧',right:'右侧',top:'上方',bottom:'下方'}[side];
}

function renderForecast(forecast,rules,room,current,en,bell,guide){
  const {route,branches}=rules;
  const chosen=branches.find(b=>b.selected);
  const walking=Boolean(route?.actions.length);
  const blocked=guide?.arrival?guide.arrival.early<0:bell?bell.late:branches.length?!chosen:!route?.arrival.won;
  forecast.hidden=!branches.length&&route===undefined;
  forecast.dataset.blocked=String(blocked);
  forecast.replaceChildren();
  if(forecast.hidden)return;
  if(!route){
    forecast.append(node('strong',en?'No walkable route yet.':'目前没有可通行的路线。'));
    return;
  }
  if(walking){
    const side=approachSide(route.timedApproach,en);
    const outcome=side?(en?'Use the '+side.toLowerCase()+' to beat the clock':'从'+side+'靠近，避免超时'):
      guide?.arrival?.early>0?(en?'Arrive early':'将提前抵达'):bell?bell.outcome:branches.length
      ? (chosen?(en?'Ready on arrival':'抵达后可操作'):(en?'Blocked on arrival':'抵达时无法操作'))
      : (route.arrival.won?(en?'Reach the exit':'可以离开房间'):(en?'Exit closes before arrival':'抵达时出口已锁定'));
    forecast.append(node('strong',turnCost(route.actions.length,en)+' · '+outcome));
    for(const timer of room.timers){
      const from=current.values[timer],to=route.arrival.values[timer];
      if(from===to)continue;
      const label=room.timers.length===1?(en?'Clock':'倒计时'):fieldLabel(room,timer,en?'en':'zh-CN');
      forecast.append(node('span',label+' '+from+' → '+to,'forecast-clock'));
    }
  }
  if(guide?.forecast){
    forecast.append(node('span',guide.forecast,'forecast-effect'));
    return;
  }
  if(!branches.length)return;
  if(bell&&!chosen){
    if(!walking)forecast.append(node('strong',bell.outcome));
    forecast.append(node('span',bell.hint,'forecast-effect'));
    return;
  }
  if(rules.reversal){
    const {control,delta}=rules.reversal;
    const amount=delta<0?'−'+Math.abs(delta):'+'+delta;
    forecast.append(node('span',en?'Step exceeds the scale. Use '+control+' to switch to '+amount+'.'
      :'当前档位会越界。用「'+control+'」换向后每次 '+amount+'。','forecast-effect'));
    return;
  }
  if(!chosen&&!rules.pending.length){
    forecast.append(node('span',en?'No further operations this round.':'本轮已完成，无法再次操作。','forecast-effect'));
    return;
  }
  const prefix=chosen?(walking?(en?'Then operate: ':'再操作：'):(en?'Operate now: ':'现在操作：'))
    :(en?'Still needs: ':'还需要：');
  const copy=chosen?chosen.effects.map(e=>effectText(e,en)):rules.pending.map(c=>{
    if(c.op==='='&&c.value===0&&room.fields[c.field].max===1&&!room.timers.includes(c.field)&&!c.currentText){
      const valve=room.objects.find(o=>o.kind==='valve'&&o.stateField===c.field);
      if(valve)return en?'Close '+translate(valve.label,'en',room):'关闭'+valve.label;
      return en?'Clear “'+c.label+'”':'解除「'+c.label+'」状态';
    }
    return c.text+' ('+(c.currentText??c.current)+')';
  });
  forecast.append(node('span',prefix+(copy.join(en?', ':'，')||(en?'No value changes.':'数值不变。')),'forecast-effect'));
}

// Use actual field bounds and the branch the engine would execute on arrival.
// A counter can be supplied by a model or by the offline composer.
function renderCounter(room,readout,rules,en,current,kiln,bells){
  const meter=element('counter-meter');
  const effects=room.objects.flatMap(o=>o.actions);
  // Exact positive beats need the value BEFORE operating. Preview the
  // actual arrival clock, not the zero left after a successful catch.
  const guards=effects.flatMap(a=>a.when).concat(room.exit.when);
  const timer=bells?readout.find(r=>r.field===bells.clock):readout.find(r=>r.timer&&guards.some(([key,op,n])=>key===r.field&&op==='='&&n>0));
  // Show the mark that arms a countdown until dispatch. A missed trip
  // leaves that mark complete, but its original launch is no longer legal.
  const departure=!bells&&timer?.value===0?readout.find(r=>!r.timer&&!r.retained&&
    !['water','power'].includes(r.field)&&r.max>=2&&r.max<=12&&effects.some(a=>a.add[r.field]>0)&&
    effects.some(a=>a.set[timer.field]>0&&a.when.some(([key,op,n])=>key===r.field&&op==='='&&n===r.max)&&
      (r.value<r.max||testConditions(a.when,current.values)))):undefined;
  const clock=departure?undefined:timer;
  const dial=kiln?readout.find(r=>r.field===kiln.dial):departure??clock??readout.find(r=>!r.timer&&!r.retained&&!['water','power'].includes(r.field)&&r.max>=2&&r.max<=8&&
    effects.some(a=>a.add[r.field]>0)&&effects.some(a=>a.add[r.field]<0));
  meter.hidden=!dial;
  if(!dial){meter.replaceChildren();meter.removeAttribute('aria-label');return;}
  const {field,value,max}=dial;
  const label=bells?(en?'Beats left':'本趟余拍'):dial.label;
  const next=clock?rules.route?.arrival.values[field]:
    rules.branches.find(b=>b.selected)?.effects.find(e=>e.field===field)?.after;
  const changed=next!==undefined&&value!==next;
  const reading=String(value)+(changed?' → '+next:'');
  const marks=new Set(kiln?[kiln.waterMark,kiln.powerMark]:
    guards.filter(([key,op,n])=>key===field&&op==='='&&(!clock||n>0)).map(c=>c[2]));
  const track=node('span',null,'counter-track');
  for(let i=0;i<=max;i++){
    const tick=node('span',String(i),'counter-tick');
    tick.dataset.position=i===value?'now':i===next?'next':'';
    if(kiln&&marks.has(i))tick.dataset.glaze=i===kiln.waterMark?'blue':'gold';
    tick.dataset.mark=String(marks.has(i));track.append(tick);
  }
  const caption=label+' '+(clock&&changed?value+(en?', on arrival ':'，抵达时 ')+next:reading);
  meter.dataset.clock=String(Boolean(clock));
  meter.setAttribute('aria-label',caption+(en?' out of ':' / ')+max+
    (marks.size?(en?'. Marked positions ':'。标记刻度 ')+[...marks].join(', '):''));
  meter.replaceChildren(node('strong',kiln?(en?'↻ Wheel':'↻ 窑盘'):label),node('span',reading,'counter-reading'),track);
}

function renderLoom(room,state,rules,en){
  const strip=element('loom-guide'),view=loomGuide(room,state,rules);
  strip.hidden=!view;
  strip.replaceChildren();
  if(!view)return;
  const labels=en?{now:'Now',next:'After',base:'Base',water:'Water',power:'Charge'}:
    {now:'现在',next:'操作后',base:'底纹',water:'水纹',power:'电纹'};
  function addPattern(id,bits,ready=false){
    const group=node('span',null,'weave-pattern');
    group.dataset.pattern=id;
    group.dataset.bits=bits.join('');
    group.dataset.ready=String(ready);
    group.append(node('strong',(ready?'✓ ':'')+labels[id]));
    const summary=[];
    for(const [index,value] of bits.entries()){
      const name='ABC'[index],lamp=node('span',name,'weave-lamp');
      lamp.dataset.on=String(value);
      group.append(lamp);
      summary.push(name+(en?(value?' on':' off'):(value?' 亮':' 灭')));
    }
    group.setAttribute('role','img');
    group.setAttribute('aria-label',labels[id]+' · '+summary.join(', ')+(ready?(en?' · Ready':' · 已匹配'):''));
    strip.append(group);
  }
  addPattern('now',view.now);
  if(view.next)addPattern('next',view.next);
  for(const goal of view.goals)addPattern(goal.id,goal.bits,goal.ready);
  if(view.blocked){
    const hint=view.lostDevice?
      (en?'Restart this room to recover the device state.':'重开本关可恢复继承的装置状态。'):
      (en?'Restart this room to recover the charge.':'重开本关可恢复继承的电量。');
    strip.append(node('strong',hint,'weave-clock'));
  }
  if(view.beats!==undefined){
    const travel=view.arrival!==view.beats?' → '+view.arrival:'';
    const text=view.beats===0?(en?'Expired · Recharge at loom':'已超时 · 回织机续时'):
      (en?'Beats ':'余拍 ')+view.beats+travel+(view.arrival===0?(en?' · Expires on arrival':' · 抵达时已超时'):'');
    const clock=node('strong',text,'weave-clock');
    clock.dataset.late=String(view.arrival===0);
    strip.append(clock);
  }
}

function kilnPhase({room,current,verification}){
  const {kiln,tradeFinishes:ends}=verification.quality,v=current.values;
  if(testConditions(room.exit.when,v))return 'done';
  const ready=room.objects[2].actions.some(a=>testConditions(a.when,v));
  if(!v[kiln.lit])return ready?'light':'lost';
  if(ready)return 'fire';
  return [ends.water,ends.power].some(p=>v.water===p.water&&v.power===p.power)?'mark':'coat';
}
const phaseLabels={
  done:['瓷器已烧成','Fired'],light:['等待点火','Ready to light'],lost:['请重开本关','Restart the room'],
  fire:['可以烧成','Ready to fire'],mark:['还差刻度','Match the mark'],coat:['上釉中','Glazing']
};
export function kilnStatus(run,id,en){
  if(!run.verification?.quality?.kiln||id!==run.room.objects[2]?.id)return;
  return phaseLabels[kilnPhase(run)][Number(en)];
}

// A glaze button only inspects its station. Walking and applying a coat
// keep the same confirmation, undo and touch behavior as a map click.
function renderGlazes(run,kiln,en,selected,busy){
  const bar=element('kiln-tools');
  bar.hidden=!kiln;
  if(!kiln)return;
  const {room,current}=run,now=current.values,phase=kilnPhase(run);
  const labels=en?[phase==='done'?'Fired':phase==='light'?'Light':phase==='fire'?'Fire':'Kiln','Blue +'+kiln.blue,'Gold +'+kiln.gold]:
    [phase==='done'?'已烧成':phase==='light'?'点火':phase==='fire'?'烧成':'窑台','青釉 +'+kiln.blue,'金釉 +'+kiln.gold];
  [...bar.children].forEach((button,i)=>{
    const device=room.objects[i+2];
    button.textContent=(en?'#'+(i+3):(i+3)+' 号')+' '+labels[i];
    button.dataset.objectId=device.id;
    button.dataset.ready=String(device.actions.some(a=>testConditions(a.when,now)));
    button.setAttribute('aria-pressed',String(selected===device.id));
    button.disabled=busy;
  });
}

// Only use bounded, locally verified reserves. Older saves have no pairs.
function renderTrades(run,rules,en,magnet){
  const strip=element('trade-guide'),{room,current,verification}=run;
  const ends=magnet?.ends??verification?.quality?.tradeFinishes;
  const valid=n=>Number.isInteger(n)&&n>=0&&n<=3;
  strip.hidden=(!magnet&&verification?.factRoute!=='exchange')||![ends?.water,ends?.power].every(p=>valid(p?.water)&&valid(p?.power))||
    ends.water.water<2||ends.water.power>1||ends.power.power<2||ends.power.water>1;
  strip.replaceChildren();
  if(strip.hidden)return;
  const chosen=rules.branches.find(b=>b.selected);
  const now=current.values,next={water:now.water,power:now.power};
  for(const e of chosen?.effects??[])if(e.field==='water'||e.field==='power')next[e.field]=e.after;
  const kiln=!magnet&&verification.quality.kiln;
  strip.dataset.wheel=String(Boolean(kiln));
  const garden=kiln||magnet?undefined:room.objects.find(o=>o.label.startsWith('花冠台 ')&&o.actions.length===2);
  const matching=garden?.actions.find(a=>testConditions(a.when,now));
  const open=testConditions(room.exit.when,now);
  const phase=kiln&&kilnPhase(run);
  const ready=open||Boolean(matching)||phase==='fire'||Boolean(magnet&&room.objects[6].actions.some(a=>a.set[magnet.signed]&&testConditions(a.when,now)));
  const names=magnet?(en?['Wheel','Motor']:['水轮','电机']):kiln?(en?['Celadon','Gold']:['青瓷','金瓷']):garden?(en?['Rain','Light']:['雨花','光花']):(en?['Water','Power']:['高水','高电']);
  function group(id,label,values,preview){
    const box=node('span',null,'trade-pair'),active=id!=='now'&&ready&&
      now.water===values.water&&now.power===values.power;
    box.dataset.pair=id;
    box.dataset.matched=String(active);
    box.dataset.amount=values.water+','+values.power;
    if(preview)box.dataset.next=preview.water+','+preview.power;
    if(garden&&id!=='now')box.append(node('span',null,'garden-petal'));
    const recipe=kiln&&id!=='now';
    const title=node('strong',(active?'✓ ':'')+label);
    if(recipe){
      const mark=kiln[id+'Mark'];
      title.append(node('span',(en?'mark ':'刻度 ')+mark,'glaze-mark'));
      box.dataset.partial=String(!active&&Boolean(now[kiln.lit])&&now.water===values.water&&now.power===values.power);
    }
    box.append(title);
    for(const field of ['water','power']){
      const change=preview&&preview[field]!==values[field]?'→'+preview[field]:'';
      const name=field==='water'?(en?'water':'水'):(en?'charge':'电');
      const amount=values[field]+change;
      box.append(node('span',en?amount+' '+name:name+' '+amount,field));
    }
    strip.append(box);
  }
  const status=phase==='light'?(en?'Light #3':'去 3 号点火'):phase==='fire'?(en?'Fire at #3':'去 3 号烧成'):
    phase==='lost'||phase==='mark'?phaseLabels[phase][Number(en)]:(en?'Now':'当前');
  group('now',status,now,chosen?next:null);
  group('water',names[0],ends.water);
  group('power',names[1],ends.power);
}

// The built-in beds and vault bind their own display fields. A model
// may design different machines, so keep its own readout and brief.
function renderBloom({room,current,verification,startFact},en){
  const bar=element('bloom-guide'),route=verification?.quality?.bloomRoute;
  bar.hidden=true;
  bar.replaceChildren();
  if(!route||verification.source!=='offline')return;
  const stations=room.objects.filter(o=>o.actions.length);
  if(stations.length!==5||stations[0].id!==startFact?.definition?.objectId)return;
  const [flower,first,second,third,last]=stations.map(o=>current.values[o.stateField]);
  const ready=testConditions(room.exit.when,current.values);
  function show(label,done=false){
    const item=node('span',(done?'✓ ':bar.children.length?'○ ':'')+label,'trade-pair');
    if(!bar.children.length)item.dataset.pair='now';
    item.dataset.matched=String(done);
    bar.append(item);
  }
  if(route==='timed'){
    const turns=current.values[room.timers[0]];
    if(first&&second)show(ready?(en?'Sealed':'已封蜜'):(en?'Ready to seal':'可以封蜜'),ready);
    else if(!flower)show(en?'Restart to recover the flower':'重开本关找回花');
    else show(turns?(en?'Pollen · '+turns+' turns':'花粉 · 剩 '+turns+' 回合'):(en?'Gather pollen':'采粉'));
    show(en?'Dew':'露花',first);show(en?'Sun':'日花',second);
  }else{
    // The vault is a new binary fact. Passing through winter clears the
    // original bloom and leaves the vault as the only surviving state.
    const spring=first&&!flower;
    show(spring?(en?'Spring':'已开春'):!flower?(en?'Seeds lost · Restart':'种子丢失 · 重开本关'):
      first?(en?'Winter · Keep one fact':'越冬 · 保留一句话'):(en?'Autumn · Collect seeds':'秋收 · 结籽装匣'),spring);
    show(spring?(en?'Soaked':'浸种'):(en?'Harvest':'结籽'),spring?third:current.values.water===0&&flower);
    show(spring?(en?'Seedlings':'育苗'):(en?'Stored':'装匣'),spring?last:first);
  }
  bar.hidden=false;
}

function renderFerry(run,en,selected,busy){
  const {room,current,verification,startFact}=run;
  const bar=element('ferry-guide'),proof=verification?.quality?.ferry;
  const compare=element('compare-ferry');
  compare.hidden=true;
  bar.hidden=true;
  if(!proof||!room.water?.length)return;
  const boats=['water','power'].map(k=>room.objects.find(o=>o.id===proof[k]));
  if(!boats.every(o=>o?.actions.length)||boats[0]===boats[1])return;
  const values=current.values,items=[];
  let phase='choose',status='';
  const add=(device,text,load='')=>items.push({device,text,load});
  const available=o=>o.actions.find(a=>testConditions(a.when,values));
  const builtIn=builtInFerry(verification);
  if(!testConditions(room.water,values)){
    if(boats.every(available)){
      // A reset can keep both guards true but change the eventual cargo.
      // The proof covers walks from the original values only.
      const initial=makeState(room,startFact).values;
      if(Object.keys(initial).some(id=>values[id]!==initial[id]))return;
      const harbors=['water','power'].map(field=>nextHarbor(run,field));
      status=harbors.some(Boolean)?(en?'Keep cargo · Auto routes':'自动选择 · 下关去向'):
        (en?'At exit · inspect':'出口余量 · 点选查看');
      const destination=i=>harbors[i]?' · '+harborName(harbors[i].port,en):'';
      add(boats[0],(en?'2–3 water':'留 2–3 水')+destination(0),'water');
      add(boats[1],(en?'2–3 charge':'留 2–3 电')+destination(1),'power');
      const chosen=boats.findIndex(boat=>boat.id===selected);
      const offer=harbors[chosen];
      if(offer){
        const name=harborName(offer.port,en),range=offer.min+'–'+offer.max;
        const resource=chosen===0?(en?'water':'水量'):(en?'charge':'电量');
        const message=en?'Keep the '+resource+' fact on Auto for '+name+'. At full load, express cuts '+range+' turns off the shortest manual route.':
          '在出口留下'+resource+'，用「自动选择」前往'+name+'。满载直启比手动启动的最短路线省 '+range+' 回合。';
        element('inspection-description').append(' '+message);
      }
    }else if(builtIn)status=en?'Permit lost · Restart room':'通航条件已失去 · 重开本关';
    else return;
  }else if(testConditions(room.exit.when,values)){
    status=en?'Delivered · '+values.water+' water · '+values.power+' charge':'已交货 · 水 '+values.water+' · 电 '+values.power;
  }else if(builtIn){
    const [,,signal,crane,tester,receipt]=room.objects.filter(o=>o.actions.length);
    if(!receipt)return;
    const home=values[room.water[0][0]]===1,load=home?'water':'power';
    status=home?(en?'Water ferry':'净水船'):(en?'Charge ferry':'蓄电船');
    if(available(receipt)){
      add(receipt,en?'Sign for cargo':'签收交货');
    }else{
      phase='jobs';
      const decision=ferryDecision(run);
      if(decision){
        compare.textContent=decision.follow?(en?'Compare · Shortcut?':'比较回合 · 捷径划算吗？'):(en?'Compare turns':'比较本关回合');
        compare.hidden=false;
      }
      add(signal,(en?'Signal ':'信号 ')+(values[signal.stateField]?'B':'A'));
      for(const [job,name] of [[crane,en?'Lift':'吊装'],[tester,en?'Test':'验货']]){
        const done=values[job.stateField],action=available(job);
        const fee=action?.add[load]===-1?' −1 '+(en?(home?'water':'charge'):(home?'水':'电')):'';
        add(job,(done?'✓ ':action?'':'○ ')+name+fee,fee?load:'');
      }
    }
  }else return; // Model-authored jobs can have entirely different controls.
  element('ferry-status').hidden=!compare.hidden;
  renderChoices(bar,room,{phase,status,items},en,selected,busy);
}

function renderCargo(run,en,selected,busy){
  const bar=element('cargo-guide'),guide=cargoGuide(run,en);
  bar.hidden=!guide;
  if(!guide)return;
  const meter=element('cargo-meter'),{gauge}=guide;
  meter.hidden=!gauge;
  if(gauge){
    meter.parentElement.className='cargo-readout '+gauge.field;
    if(meter.children.length!==gauge.goal)meter.replaceChildren(...Array.from({length:gauge.goal},()=>node('i')));
    [...meter.children].forEach((tick,i)=>tick.classList.toggle('filled',i<gauge.value));
  }
  renderChoices(bar,run.room,guide,en,selected,busy);
}

function renderChoices(bar,room,{phase,status,items},en,selected,busy){
  const title=bar.querySelector('strong');
  if(title.textContent!==status)title.textContent=status;
  bar.dataset.phase=phase;
  bar.querySelectorAll('button.trade-pair').forEach((button,i)=>{
    const item=items[i];button.hidden=!item;
    if(!item){delete button.dataset.objectId;return;}
    const {device,text,load}=item;
    const number=deviceNumber(room,device.id);
    button.textContent=(en?'#'+number:number+' 号')+(text.startsWith('→')?' ':' · ')+text;
    if(item.detail)button.append(node('span',item.detail,'route-reward'));
    button.classList.toggle('too-late',Boolean(item.late));
    button.dataset.objectId=device.id;button.dataset.load=load;
    button.setAttribute('aria-pressed',String(selected===device.id));button.disabled=busy;
  });
  bar.hidden=false;
}

export function renderAssistance({run,locale,selected,busy,rules,routes,moving}){
  const {room,current}=run,en=locale==='en',readout=roomReadout(room,current,locale);
  const kiln=run.verification?.quality?.kiln;
  const lifts=renderLifts(run,en,selected,busy,routes);
  const hourglass=renderHourglass(run,en,selected,busy||moving,routes);
  const comet=renderComet(run,en,selected,busy,routes);
  const yard=renderYard(run,en,selected,busy);
  const skyline=renderSkyline(run,en,selected,busy);
  const freight=renderFreight(run,en,selected,busy,routes);
  const plotter=renderPlotter(run,en,selected,busy||moving);
  if(lifts||hourglass||comet||yard||skyline||freight||plotter)element('counter-meter').hidden=true;
  else renderCounter(room,readout,rules,en,current,kiln,run.verification?.quality?.bells);
  renderGlazes(run,kiln,en,selected,busy);
  renderBells(run,en,selected,busy,rules,routes);
  renderSky(run,en,selected,busy,routes);
  const plateStatus=renderPlate(run,en,selected,busy);
  const convoy=renderConvoy(run,en,selected,busy);
  const magnet=renderMagnet(run,en,selected,busy||moving);
  const instrument=renderShift(run,en,selected,busy,routes)??convoy??lifts??hourglass??comet??yard??skyline??freight??plotter??magnet;
  renderLoom(room,current,rules,en);
  renderTrades(run,rules,en,magnet?.chart);
  renderBloom(run,en);
  const post=element('pulse-guide'),guide=pulseGuide(run,en);
  post.hidden=!guide;
  if(guide)renderChoices(post,room,guide,en,selected,busy);
  const beacon=beaconGuide(run,en),bar=element('beacon-guide');
  const prism=prismGuide(run,en),light=element('prism-guide');
  light.hidden=!prism;
  if(prism)renderChoices(light,room,prism,en,selected,busy);
  bar.hidden=!beacon;
  if(beacon){
    renderChoices(bar,room,beacon,en,selected,busy);
    const keep=element('beacon-memory');
    keep.hidden=beacon.phase!=='choice';keep.disabled=busy;
    keep.textContent=en?'Choose one fact':'选一句带回岸边';
  }
  renderFerry(run,en,selected,busy);
  renderCargo(run,en,selected,busy);
  const live=element('live-state');live.hidden=room.technique==='greenhouse';
  element('room-status').hidden=live.hidden;
  live.replaceChildren(...readout.filter(r=>!['water','power'].includes(r.field)).map(r=>{
    const chip=node('div',null,'state-chip');chip.dataset.timer=String(r.timer);chip.dataset.field=r.field;
    chip.classList.toggle('ticking',r.timer&&r.value>0);
    chip.append(node('span',r.label),node('strong',r.value+' / '+r.max+(r.timer?(en?' turns':' 回合'):'')));return chip;
  }));
  const goals=element('goal-conditions');goals.hidden=room.technique==='greenhouse';
  if(instrument||plateStatus)goals.replaceChildren(node('li',instrument?.goal??plateStatus,'met'));
  else goals.replaceChildren(...room.exit.when.map(c=>{
    const view=conditionView(room,current,c,locale);
    if(view.met&&view.currentText)return node('li','✓ '+view.text,'met');
    const item=node('li',(view.met?'✓ ':'○ ')+(en?'Goal · ':'目标 · ')+view.text,view.met?'met':'unmet');
    item.append(node('span',(en?'Now · ':'当前 · ')+(view.currentText??view.current),'goal-current'));
    return item;
  }));
  const details=element('device-rules'),forecast=element('operation-forecast'),content=element('rule-branches');
  details.hidden=!rules.branches.length;
  renderForecast(forecast,rules,room,current,en,bellForecast(run,selected,en,rules.route),instrument);
  if(!instrument&&run.verification?.quality?.journey==='spatial'&&rules.branches.some(b=>b.selected)){
    const end=bankForecast(room,run.startFact,rules.route?.arrival,selected);
    if(end)forecast.prepend(node('strong',en?'Exit (no reset) · Water '+end.water+' · Charge '+end.power:
      '不重置通关 · 水 '+end.water+' · 电 '+end.power,'bank-outcome'));
  }
  if(rules.branches.length){
    const arrival=Boolean(rules.route?.actions.length);
    const timing=arrival?(en?'on arrival ':'抵达时 '):(en?'now ':'当前 ');
    element('device-rules-title').textContent=(en?'Exact rules':'真实规则')+(arrival?(en?' · on arrival':' · 抵达时'):'')+' · '+rules.branches.length+(en?' operation(s)':' 种操作');
    content.replaceChildren(...rules.branches.map(b=>{
      const block=node('section',null,'rule-branch');block.dataset.selected=String(b.selected);
      block.append(node('h4',(en?'Operation ':'操作 ')+(b.index+1)+' · '+(b.selected?(en?'executes first':'优先执行'):b.eligible?
        (!rules.route?(en?'out of reach':'目前无法靠近'):(en?'another operation takes priority':'满足条件，上方操作优先')):(en?'requirements unmet':'条件未满足'))));
      const conditions=skyline?.printConditions?.(b)??b.conditions;
      const list=node('ul');list.append(...conditions.map(c=>node('li',(c.met?'✓ ':'○ ')+c.text+' · '+timing+(c.currentText??c.current),c.met?'met':'unmet')));
      block.append(list,node('p',b.effects.map(e=>effectText(e,en)).join(en?'; ':'；')||
        (en?'No numeric change at the current values.':'当前数值不会改变。')));return block;
    }));
    const object=room.objects.find(o=>o.id===selected),field=readout.find(r=>r.field===object?.stateField);
    if(!prism&&!magnet&&field&&(field.mode||field.max>1)&&!liftGateStatus(run,selected,en))
      element('inspection-status').textContent=(field.mode?(en?'Mode ':'档位 '):'')+field.value+' / '+field.max;
  }else content.replaceChildren();
  element('undo-turn').disabled=busy||!(run.undoHistory?.length);
  element('request-hint').disabled=busy||current.won;
  element('director-panel').hidden=!current.won;
  element('director-mode').disabled=busy;element('director-inspiration').disabled=busy;
  const fulfilled=element('director-fulfilled'),contract=run.verification?.director;
  const automatic=!contract||contract.mode==='auto';
  const route=automatic?readFactRoute(run.verification?.factRoute):contract.mode;
  fulfilled.hidden=!route;
  fulfilled.textContent=route?(en?'Verified challenge · ':'已验证挑战 · ')+directorLabel(route,locale):'';
}
