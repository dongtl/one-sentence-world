// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {restingHourglass} from './puzzle-hourglass.mjs';
import {makeState,restoreFact} from './engine.mjs';
import {captureFact} from './facts.mjs';
import {walkDevices,walkToExit} from './navigation.mjs';
import {resetOutcomes} from './reset-outcomes.mjs';
import {compilePuzzle,programRules} from './puzzle-program.mjs';

const pair=(zh,en)=>({zh,en});
const eq=(k,v)=>[k,'=',v];
const field=(max,zh,en)=>({start:0,max,label:pair(zh,en)});
const action=(when,set,zh,en)=>({when,set,add:{},text:pair(zh,en)});
const title=pair('彗星快照','Comet snapshots');
const keys=['water','power'];
export const tracks=[['57','76'],['75','56']].flatMap(([a,b])=>[{water:a,power:b},{water:b,power:a}]);

export function playedLinearReset(rows){
  return rows.slice(-16).some(r=>r.profile.split('+').includes('timed')&&r.profile.split('+').includes('reset')&&
    (r.pattern?/^aRbcd?$/.test(r.pattern):/^(Pressure|Condensate|Afterglow|Echo) reconstruction room$/.test(r.title)));
}

// Rest a particular alternative independently of the repeated job.
export function recentLinearReset(rows){
  if(rows.slice(-6).some(r=>r.title===title.en))return false;
  // If the glass already had its turn, let the observatory cover the
  // longer replay window too. Otherwise the same mirror can win by default.
  return playedLinearReset(restingHourglass(rows)?rows:rows.slice(-8));
}

// Play the old one-button route, regardless of the designer's names,
// station numbers or a shorter witness. A split with two proven, distinct
// outcomes is a real choice even if one arm uses familiar controls.
export function repeatsChargeRoute(room,fact){
  const start=makeState(room,fact),devices=room.objects.filter(d=>d.actions.length);
  function finish(state,remaining,depth){
    if(depth>=2&&walkToExit(room,state)?.won)return true;
    if(depth===3)return false;
    return remaining.some(d=>{
      const next=walkDevices(room,state,[d]);
      return next&&finish(next,remaining.filter(o=>o!==d),depth+1);
    });
  }
  for(const first of devices){
    const split=walkDevices(room,start,[first]);
    if(!split||split.values.power===start.values.power)continue;
    const kept=restoreFact(room,split,captureFact(room,split,'resource_power'));
    if(finish(kept,devices.filter(d=>d!==first),0)&&!resetOutcomes(room,split))return true;
  }
  return false;
}

export function cometOffer({director,target,remembered}){
  return director?.mode==='auto'&&target?.avoidLinearReset===true&&target.factRoute==='timed'&&
    remembered?.definition?.field==='power';
}
export function expandComet(input,ctx){
  if(!cometOffer(ctx)||!input||Array.isArray(input)||Object.keys(input).length!==1||
    !Object.hasOwn(input,'comet'))throw Error('Use comet only for the offered timed charge challenge.');
  return cometPuzzle(ctx,input.comet??null);
}

// Both ends are within four moves of any starting tile at #4. From the
// outside of the east lens the return leg takes a two-step detour.
function schedule(charge,path){
  // A pair that starts from opposite ends also needs different shutter
  // timing. The 75 route always needs the full six moves after its shot.
  const first=path==='75'?8:path==='76'?8-charge%2:7+charge%2;
  const travel={'57':4,'75':6,'56':2,'76':4}[path];
  const spare=path==='75'?0:Math.floor(charge/2);
  const beats=[first,first-1-travel-spare];
  return [...path].map((n,i)=>({station:Number(n),beat:beats[i]}));
}
const describe=steps=>steps.map(s=>'#'+s.station+' @ '+s.beat).join(' → ');
export function cometPuzzle({remembered,seed,index,attempt=0},spec){
  const charge=remembered.value,base=charge===0?1:0,supply=charge===3?2:3;
  if(spec===undefined)spec=tracks[((seed+index+attempt)>>>0)%tracks.length];
  if(!spec||Array.isArray(spec)||Object.keys(spec).length!==2||
    !tracks.some(t=>keys.every(k=>Object.hasOwn(spec,k)&&spec[k]===t[k])))
    throw Error('Choose one comet track pair from '+JSON.stringify(tracks));
  const routes=keys.map(k=>schedule(charge,spec[k]));
  const [water,power]=routes.map(describe);
  const fields={track:field(2,'彗星轨道','Comet track'),clock:field(12,'观测倒计时','Exposure clock'),
    shots:field(2,'已拍照片','Photos taken'),album:field(1,'已冲印','Developed')};
  const fresh=[eq('track',0),eq('album',0)];
  const stations=[5,6,7].map((n,i)=>({
    key:'camera'+n,kind:'lamp',at:[2+i*2,2],label:pair(['西镜','中镜','东镜'][i],['West lens','Center lens','East lens'][i]),
    hint:pair('倒计时正好到标记的数字时拍摄。抵达太早可以等待。','Shoot exactly at the marked count. Wait if you arrive early.'),actions:[]
  }));
  for(const [t,route] of routes.entries())for(const [i,{station,beat}] of route.entries()){
    const when=[eq('track',t+1),eq('shots',i),eq('clock',beat)];
    stations[station-5].actions.push(i===0?
      action(when,{shots:1},'第一张已拍。快去下一台镜头。','First photo taken. Head to the next lens.'):
      action(when,{shots:2,clock:0,water:t?1:3,power:t?3:1},'两张都拍到了。回 4 号冲印。','Both shots captured. Develop at #4.'));
  }
  const devices=[
    {key:'split',kind:'relay',at:[1,3],label:pair('分光器','Beam splitter'),
      hint:pair('用继承的 '+charge+' 电分光。留水或留电重置，选择观测路线。',
        'Split the beam with the inherited '+charge+' charge. Keep water or charge to choose your track.'),
      actions:[action([...fresh,eq('water',1),eq('memory',charge)],{water:3,power:supply},
        '分光完成。留水或留电重置，再去 4 号。','Beam split. Reset with water or charge, then go to #4.')]},
    {key:'lab',kind:'console',at:[4,4],label:pair('观测钟','Observatory'),
      hint:pair('留一句后启动 12 回合倒计时。可免费重拍，集齐两张后在此冲印。',
        'After resetting, start the 12-turn clock. Retry for free. Return with two photos to develop.'),
      actions:[
        action([...fresh,eq('water',3),eq('power',base)],{track:1,clock:12,water:0,power:0},'水轨开始。','Water track started.'),
        action([...fresh,eq('water',1),eq('power',supply)],{track:2,clock:12,water:0,power:0},'电轨开始。','Charge track started.'),
        action([['track','>=',1],['shots','<=',1],['clock','<=',11]],{shots:0,clock:12},
          '已免费重拍，本次从第一张开始。','Free retry. Start again with the first shot.'),
        action([eq('shots',2),eq('album',0)],{album:1},'照片已冲印，出口已开。','Photos developed. Exit open.')
      ]},...stations
  ];
  return {programVersion:1,title:{...title},layout:'open',resources:{water:1,power:0},fields,devices,timers:['clock'],
    intro:pair('3 号分光，留一句重置。去 4 号开钟，拍下彗星的两个位置，再回 4 号冲印。',
      'Split at #3. Reset with one fact. Start the clock at #4, photograph the comet twice and return to develop.'),
    challenge:pair('留水走 '+water+'，得满水。留电走 '+power+'，得满电。@ 表示按快门时的倒计时。走一步、等待或拍第一张各花 1 回合。错过可回 4 号重拍。',
      'Keep water for '+water+' and full water. Keep charge for '+power+' and full charge. Shoot at the count after @. Each move, wait or first shot costs one turn. Missed it? Retry at #4.'),
    exit:[eq('shots',2),eq('album',1)],
    outgoing:{device:'lab',field:'album',property:'photographed',label:pair('彗星照片','Comet photos'),
      statements:{zh:['彗星照片尚未冲印','彗星照片已冲印'],en:['The comet photos await development.','The comet photos have been developed.']}}};
}

const cache=new WeakMap();
export function cometChart({room,startFact,index,seed}){
  if(startFact?.definition?.field!=='power'||room?.memoryFacts?.at(-1)?.property!=='photographed'||room.objects.length!==7)return;
  const charge=startFact.value,ctx={remembered:startFact,index,seed},known=cache.get(room);
  try{
    const rules=programRules(room);
    if(known?.fact===startFact&&known.index===index&&known.seed===seed&&known.charge===charge&&known.rules===rules)return known.chart;
    let chart;
    for(const spec of tracks){
      const plan=compilePuzzle(cometPuzzle(ctx,spec),ctx);
      if(programRules(plan.room)!==rules)continue;
      chart={water:schedule(charge,spec.water),power:schedule(charge,spec.power),
        fields:plan.aliases,brief:plan.brief,cometSource:plan.room};
      break;
    }
    cache.set(room,{fact:startFact,index,seed,charge,rules,chart});
    return chart;
  }catch{/* An unrelated program has only the ordinary inspector. */}
}
