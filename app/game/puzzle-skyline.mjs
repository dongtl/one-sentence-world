// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle,programRules} from './puzzle-program.mjs';
import {makeState} from './engine.mjs';
import {walkDevices,walkToExit} from './navigation.mjs';

export function recentMirrorLoop(history){
  return history.slice(-12).some(h=>h.title==='Prism return room'||
    (/^exchange\+ordering\+resource\+routing(?:\+timed)?$/.test(h.profile)&&/^abc(?:bd|bde|dbe|dce|dbce)$/.test(h.pattern)));
}

// Replay both exchanges and the return to the selector. The balancer can
// trade on either side of the switches. Match roles by the program, without
// trusting object numbers, the name, or the shortest solution's order.
export function copiedMirrorRoute(room,fact){
  const devices=room.objects.filter(o=>o.actions.length);
  const trades=devices.filter(o=>o.actions.some(({add})=>add.water*add.power<0));
  if(trades.length<2)return false;
  const start=makeState(room,fact);
  for(const incident of trades){
    const charged=walkDevices(room,start,[incident]);
    if(!charged)continue;
    for(const mirror of trades){
      if(mirror===incident)continue;
      for(const selector of devices){
        if(selector===incident||selector===mirror||selector.actions.length<2)continue;
        const rest=devices.filter(d=>![incident,selector,mirror].includes(d));
        for(const seal of rest){
          const wins=steps=>walkToExit(room,walkDevices(room,charged,[...steps,seal]))?.won;
          const route=[selector,mirror,selector];
          if(wins(route))return true;
          for(const trade of rest){
            if(trade===seal||!trades.includes(trade))continue;
            // Up to two exchanges, including one on each route.
            for(let i=0;i<=route.length;i++){
              const once=route.toSpliced(i,0,trade);
              if(wins(once))return true;
              for(let j=i+1;j<=once.length;j++)
                if(wins(once.toSpliced(j,0,trade)))return true;
            }
          }
        }
      }
    }
  }
  return false;
}

const pair=(zh,en)=>({zh,en});
const title=pair('叠影剧场','Skyline theatre');
const masks=['123','132','213','231','312','321'];
export function skylineOffer({director,target,remembered,history=[]}){
  return director?.mode==='auto'&&target?.avoidMirrorLoop===true&&target.factRoute==='routing'&&
    remembered?.definition?.field==='power'&&!history.slice(-6).some(h=>h.title===title.en);
}

export function outline({a,b},i,j){
  return Array.from({length:6},(_,x)=>Math.max(a[x-i]||0,b[x-j]||0)).join('');
}
// Check every placement before filtering. Even an excluded starting
// position or a perfect overlap could cast the same visible shadow.
function designs(a,b,charge){
  const positions=[];
  for(let i=0;i<4;i++)for(let j=0;j<4;j++)positions.push({i,j,shape:outline({a,b},i,j)});
  const unique=positions.filter(p=>p.i!==charge&&p.i!==p.j&&Math.abs(p.i-p.j)<3&&
    positions.every(q=>q===p||q.shape!==p.shape));
  const options=[];
  for(let rail=0;rail<4;rail++){
    const goals=unique.filter(p=>p.j!==rail&&Math.abs(p.i-charge)+Math.abs(p.j-rail)>=3);
    for(const w of goals)for(const p of goals)if(w.i!==p.i&&w.j!==p.j)
      options.push({spec:{a,b,rail,water:w.shape,power:p.shape},goals:[w,p]});
  }
  return options;
}
export function skylineSpec({remembered,seed,index,attempt=0}){
  const code=(Math.imul(seed,31)+Math.imul(index,13)+attempt*7)>>>0;
  const a=masks[code%6],b=masks.filter(m=>m!==a)[Math.floor(code/6)%5];
  const options=designs(a,b,remembered.value);
  return options[(Math.floor(code/30)+attempt+index)%options.length].spec;
}
export function expandSkyline(input,context){
  if(!skylineOffer(context)||!input||Array.isArray(input)||Object.keys(input).length!==1||!Object.hasOwn(input,'skyline'))
    throw Error('Only use skyline for the offered automatic routing job.');
  return skylinePuzzle(context,input.skyline??null);
}

const eq=(key,v)=>[key,'=',v];
const field=(start,max,zh,en)=>({start,max,label:pair(zh,en)});
const action=(when,set,zh,en)=>({when,set,add:{},text:pair(zh,en)});
const live=[eq('lit',1),eq('printed',0)];
function slider(key,direction){
  const right=direction>0,name=key.toUpperCase(),arrow=right?'→':'←';
  const zh=name+(right?' 右移':' 左移'),en=name+(right?' right':' left');
  return {key:key+(right?'_right':'_left'),kind:'switch',at:[right?5:3,key==='a'?2:4],
    label:pair(name+' '+arrow+' 滑轨',name+' '+arrow+' rail'),
    hint:pair('点灯后，将影板 '+zh+'一格。反向可移回。','After lighting, slide '+en+' one step. Use the opposite rail to reverse.'),
    actions:[0,1,2,3].filter(x=>right?x<3:x>0).map(x=>action([...live,eq(key,x)],{[key]:x+direction},
      '影板 '+zh+'一格。','Moved '+en+' one step.'))};
}

export function skylinePuzzle(context,spec=skylineSpec(context)){
  const k=context.remembered.value;
  const design=spec&&Object.keys(spec).length===5&&masks.includes(spec.a)&&masks.includes(spec.b)&&spec.a!==spec.b&&
    designs(spec.a,spec.b,k).find(d=>Object.keys(d.spec).every(key=>Object.hasOwn(spec,key)&&spec[key]===d.spec[key]));
  if(!design)throw Error('Invalid skyline. Use distinct permutations of 123 and two unique partially overlapping targets. Both rails must move, at least three shifts total, and both final offsets must differ between goals.');
  const {a,b,rail,water,power}=spec;
  const fields={lit:field(0,1,'投影灯','Projector'),a:field(k,3,'A 左侧空格','Space before A'),
    b:field(rail,3,'B 左侧空格','Space before B'),printed:field(0,1,'已印影','Printed')};
  const devices=[
    {key:'lamp',at:[1,3],kind:'lamp',label:pair('投影灯','Projector'),stateField:'lit',
      hint:pair('继承的 '+k+' 格电决定 A 的起点。用 1 格水点灯。','The inherited charge ('+k+') sets A’s starting offset. Spend 1 water to light the screen.'),
      actions:[action([eq('memory',k),eq('water',1),eq('lit',0),eq('printed',0)],{lit:1,water:0},
        '投影灯亮起。滑动两片影板，重叠处只看更高的楼。','Screen lit. Slide both strips. The taller building wins each column.')]},
    slider('a',-1),slider('a',1),slider('b',-1),slider('b',1),
    {key:'print',at:[7,3],kind:'lock',stateField:'printed',label:pair('印影台','Print station'),
      hint:pair('六列与任一目标完全相同就可印影。只能印一次。','Match all six columns of either target. You can print once.'),
      actions:design.goals.map(({i,j},n)=>action([...live,eq('a',i),eq('b',j)],
        {printed:1,water:n?1:3,power:n?3:1},n?'电城印成，满电、1 格水。':'水城印成，满水、1 格电。',
        n?'Power skyline printed. Full charge, 1 water.':'Water skyline printed. Full water, 1 charge.'))}
  ];
  return {programVersion:1,title:{...title},layout:'open',resources:{water:1,power:0},fields,devices,
    intro:pair('到 3 号点灯，移动两片影板，拼出水城或电城。重叠时每列只看较高的楼。去 8 号印影。',
      'Light #3. Slide both strips to match either skyline. Each column shows the taller building. Print at #8.'),
    challenge:pair('数字表示楼高，0 是空地。水城 '+water+' 得满水和 1 格电，电城 '+power+' 得满电和 1 格水。印影前可随时反向移动。',
      'Digits give heights. Zero is empty. Water '+water+' gives full water and 1 charge. Power '+power+' gives full charge and 1 water. Reverse any slide before printing.'),
    exit:[eq('printed',1),eq('lit',1)],
    outgoing:{device:'print',field:'printed',property:'sky_'+a+b+rail+'_'+water+power,
      label:pair('城市剪影','City skyline'),statements:{zh:['城市剪影尚未印成','城市剪影已经印成'],
        en:['The skyline is waiting to be printed.','The skyline is printed.']}}};
}

// The compact property stores the two masks, B's starting rail and the
// outlines. Verify the actual room before attaching a dedicated instrument.
const cache=new WeakMap();
export function skylineChart({room,startFact,index,seed}){
  if(startFact?.definition?.field!=='power'||room?.objects?.length!==8)return;
  const id=room.memoryFacts?.at(-1)?.property;
  const match=/^sky_([123]{3})([123]{3})([0-3])_([0-3]{6})([0-3]{6})$/.exec(id);
  if(!match)return;
  const [,a,b,rail,water,power]=match,spec={a,b,rail:Number(rail),water,power};
  const charge=startFact.value,ctx={remembered:startFact,index,seed};
  try{
    const known=cache.get(room),rules=programRules(room);
    if(known?.fact===startFact&&known.index===index&&known.seed===seed&&known.charge===charge&&known.rules===rules)return known.chart;
    const plan=compilePuzzle(skylinePuzzle(ctx,spec),ctx);
    if(programRules(plan.room)!==rules)return;
    const chart={...spec,fields:plan.aliases,brief:plan.brief,skylineSource:plan.room};
    cache.set(room,{fact:startFact,index,seed,charge,rules,chart});
    return chart;
  }catch{/* Noncanonical programs keep the ordinary inspector. */}
}
