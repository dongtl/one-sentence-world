// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {testConditions} from './engine.mjs';
import {planWalk} from './navigation.mjs';

// Only display a linked-light guide when all three lights, the imprint
// and the two exits can be identified in the compiled rules. No room IDs.
export function loomGuide(room,state,rules={}){
  if(room.technique!=='generated')return null;
  const fields=Object.entries(room.fields);
  const ids=['A','B','C'].map(label=>fields.find(([,d])=>d.max===1&&d.label===label)?.[0]);
  if(ids.some(id=>!id))return null;
  const [exit]=room.exit.when;
  if(room.exit.when.length!==1||exit[1]!=='='||exit[2]!==1||state.values[exit[0]]===1)return null;
  const actions=room.objects.flatMap(o=>o.actions);
  const equal=(a,id)=>a.when.find(([field,op])=>field===id&&op==='=')?.[2];
  const bits=a=>ids.map(id=>equal(a,id));
  const patterns=actions.filter(a=>bits(a).every(v=>v!=null));
  if(patterns.length!==3)return null;
  const base=patterns.find(a=>a.set[exit[0]]===undefined);
  const finishes=patterns.filter(a=>a.set[exit[0]]===1);
  const water=finishes.find(a=>a.add.water>0&&a.add.power<0);
  const power=finishes.find(a=>a.add.power>0&&a.add.water<0);
  if(!base||!water||!power)return null;
  const stamp=Object.keys(base.set).find(id=>room.fields[id].max===1&&base.set[id]===1&&
    equal(base,id)===0&&finishes.every(a=>equal(a,id)===1));
  if(!stamp)return null;
  const [clock]=room.timers;
  if(room.timers.length>1||clock&&!finishes.every(a=>a.when.some(([f,op,v])=>f===clock&&op==='>='&&v===1)))return null;
  const recorded=state.values[stamp]===1;
  const now=ids.map(id=>state.values[id]);
  const changes=rules.branches?.find(b=>b.selected)?.effects??[];
  const forecast=ids.map((id,i)=>changes.find(e=>e.field===id)?.after??now[i]);
  const next=forecast.some((bit,i)=>bit!==now[i])?forecast:null;
  function mapGoal([id,action]){
    // A clock can expire en route. An earlier rule can also win even
    // when every light matches the requested pattern.
    const device=room.objects.find(o=>o.actions.includes(action));
    const route=planWalk(room,state,device.at,true);
    const ready=Boolean(route&&device.actions.find(a=>testConditions(a.when,route.arrival.values))===action);
    return {id,bits:bits(action),ready};
  }
  const goals=(recorded?[['water',water],['power',power]]:[['base',base]]).map(mapGoal);
  const blocked=!recorded&&!testConditions(base.when.filter(([id])=>!ids.includes(id)),state.values);
  const lostDevice=blocked&&room.memoryFacts?.some(d=>d.type==='boolean'&&
    base.when.some(c=>c[0]===d.field&&!testConditions([c],state.values)));
  return {now,next,goals,blocked,...(lostDevice?{lostDevice:true}:{}),...(recorded&&clock?{
    beats:state.values[clock],arrival:rules.route?.arrival.values[clock]??state.values[clock]
  }:{})};
}
