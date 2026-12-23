// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {translate} from './i18n.mjs';

const key=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\u200b-\u200d\ufeff]/gu,'');

function unique(base,limit,conflict,wrap){
  let candidate=base;
  for(let i=1;conflict(candidate);i++){
    // Letters distinguish names without using room-specific map numbers.
    const suffix=wrap(i<26?String.fromCharCode(65+i):String(i+1));
    candidate=base.slice(0,limit-suffix.length).replace(/[\uD800-\uDBFF]$/u,'').trimEnd()+suffix;
  }
  return candidate;
}

export function exitName(room,locale){
  const en=locale==='en';
  const taken=new Set(room.objects.map(o=>key(translate(o.label,locale,room))));
  const name=en?'Exit':'出口';
  if(!taken.has(key(name)))return name;
  return unique(en?'Room exit':'房间出口',28,s=>taken.has(key(s)),tag=>en?' ('+tag+')':'（'+tag+'）');
}

// A room's dictionary is indexed by Chinese text. Reserve the original
// subject first, even when it is placed after the resource gauges.
export function stationLabels(fact,en){
  const chinese=new Set(),english=new Set();
  function reserve(zh,name){chinese.add(key(zh));english.add(key(name));}
  reserve('出口','Exit');
  if(fact.subject)reserve(fact.subject.label,translate(fact.subject.label,'en',fact));
  return value=>{
    const name=unique(value.en.trim(),100,s=>english.has(key(s)),tag=>' ('+tag+')');
    const label=unique(value.zh.trim(),28,s=>chinese.has(key(s))||s==='__proto__'||
      (Object.hasOwn(en,s)&&en[s]!==name),tag=>'（'+tag+'）');
    reserve(label,name);
    en[label]=name;
    return label;
  };
}
