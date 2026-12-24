// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

// Enumerate the 4 × 4 × 2 mechanism before offering any delivery. #4 only
// releases at the marked floor. Dispatch starts the timer after steering.
const clamp=n=>Math.max(0,Math.min(3,n));
const docks=['water','power'];
const axis=gate=>gate[0]==='A'?0:1;
const pose=(a,b,r)=>''+a+b+r;
const begin=(charge,start)=>pose(charge,3-charge,Number(start==='opposite'));
function move(at,gate,key){
  const [a,b,reverse]=[...at].map(Number);
  if(key==='4')return at[axis(gate)]===gate[1]?pose(a,b,1-reverse):null;
  const d=key==='5'?1:-1;
  const next=pose(clamp(a+d),clamp(b+(reverse?-d:d)),reverse);
  return next===at?null:next;
}

const tracks=new Map();
function routes(charge,gate,start){
  const cacheKey=charge+gate+start;
  if(tracks.has(cacheKey))return tracks.get(cacheKey);
  const queue=[[begin(charge,start),'',0]],seen=new Map(),orders=new Map();
  for(const [at,word,changes] of queue){
    // Keep all shortest paths plus later arrivals with fewer changes.
    // A longer detour using just one change still counts as a shortcut.
    const prior=seen.get(at);
    if(prior&&prior.length<word.length&&prior.changes<=changes)continue;
    seen.set(at,{length:prior?.length??word.length,changes:Math.min(prior?.changes??Infinity,changes)});
    const dock=at.slice(0,2);
    if(!orders.has(dock))orders.set(dock,{dock,length:word.length,changes,paths:[]});
    const order=orders.get(dock);
    order.changes=Math.min(order.changes,changes);
    if(word.length===order.length)order.paths.push(word);
    for(const key of '456'){
      const next=move(at,gate,key);
      if(next)queue.push([next,word+key,changes+Number(key==='4')]);
    }
  }
  tracks.set(cacheKey,orders);
  return orders;
}

const catalogue=new Map();
function designs(charge){
  if(catalogue.has(charge))return catalogue.get(charge);
  const all=[];
  for(const start of ['together','opposite'])for(const car of 'AB')for(let i=0;i<4;i++){
    const gate=car+i,orders=[...routes(charge,gate,start).values()].filter(o=>
      o.length>=5&&o.length<=8&&o.paths.some(w=>w.split('4').length-1===o.changes));
    for(const a of orders)for(const b of orders){
      if(a.changes!==1||b.changes!==2||a.dock[0]===b.dock[0]||a.dock[1]===b.dock[1])continue;
      if(a.paths.some(u=>b.paths.some(v=>v.startsWith(u)||u.startsWith(v))))continue;
      all.push({gate,start,water:a.dock,power:b.dock},{gate,start,water:b.dock,power:a.dock});
    }
  }
  catalogue.set(charge,all);
  return all;
}

export const orderCode=o=>o.gate.toLowerCase()+o.start[0]+o.water+o.power;
export function decodeOrder(charge,code){
  if(!Number.isInteger(charge)||charge<0||charge>3||typeof code!=='string'||!/^([ab][0-3])[ot][0-3]{4}$/.test(code))return;
  const spec=designs(charge).find(o=>orderCode(o)===code);
  if(spec)return {...spec};
}
export function liftEvidence(stamp){
  if(typeof stamp==='string'&&/^[0-3][ab][0-3][ot][0-3]{4}$/.test(stamp)&&decodeOrder(Number(stamp[0]),stamp.slice(1)))
    return {liftStop:stamp};
  return {};
}

export const seenLifts=row=>row.title==='Twin lifts'||row.title==='Switchback lifts'||Boolean(row.liftStop);
function previousOrders(history){
  const paths=new Set();
  let lastGate;
  for(const {liftStop} of history){
    if(!liftStop)continue;
    const charge=Number(liftStop[0]),spec=decodeOrder(charge,liftStop.slice(1));
    if(!spec)continue;
    lastGate=spec.gate;
    const map=routes(charge,spec.gate,spec.start);
    for(const kind of docks)for(const word of map.get(spec[kind]).paths)paths.add(word);
  }
  return {lastGate,paths};
}

// Resolve earlier solutions against this mechanism before choosing orders.
// Rotate through the available gates, keeping the model's menu compact.
export function switchOrders({history=[],remembered:{value:p},seed,index}){
  const {lastGate,paths}=previousOrders(history);
  const all=designs(p),ban=new Map(),options=[];
  const offset=(Math.imul(seed,41)+index*13+p)>>>0;
  for(let i=0;i<all.length;i++){
    const spec=all[(offset+i)%all.length],{gate,start}=spec,key=gate+start;
    if(gate===lastGate)continue;
    if(!ban.has(key)){
      const used=new Set();
      for(const word of paths){
        let at=begin(p,start);
        for(const k of word){at=move(at,gate,k);if(!at)break;}
        if(at)used.add(at.slice(0,2));
      }
      ban.set(key,used);
    }
    if(docks.every(k=>!ban.get(key).has(spec[k])))options.push(spec);
  }
  const result=[];
  for(const spec of options)if(!result.some(o=>o.gate===spec.gate))result.push(spec);
  for(const spec of options)if(result.length<8&&!result.includes(spec))result.push(spec);
  return result.map(spec=>({...spec}));
}
